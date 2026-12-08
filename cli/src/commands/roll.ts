import React from 'react';
import { render } from 'ink';
import { levelFromXp, isAnimatedHat } from '@token-derby/shared';
import { loadHatCatalog, type HatCatalog } from '../hats/catalog.js';
import type { StableHorse } from '@token-derby/shared';
import { ApiError } from '../api/client.js';
import { listStable, rollHat, equipHat } from '../api/endpoints.js';
import type { RollOutcome } from '../ui/RollReveal.js';
import { RollHorsePicker } from '../ui/RollHorsePicker.js';
import { parseFlag } from '../args.js';
import { resolveHorse, noticeFor, noTtyMessage, interactive } from '../stable/resolve-horse.js';
import { promptYesNo } from '../ui/prompt.js';
import { runReveal } from '../ui/reveal.js';

function pendingFor(horse: StableHorse): number {
  // Mirrors api/src/handlers/roll-hat.ts: rolls accrue from level 2 onwards;
  // legacy horses (no last_rolled_level) at level ≥ 2 get one starter roll.
  const level = levelFromXp(horse.xp);
  const lastRolled = horse.last_rolled_level ?? Math.max(1, level - 1);
  return level - lastRolled;
}

export async function rollCommand(args: string[] = []): Promise<number> {
  let stable;
  try {
    stable = await listStable();
  } catch (e) {
    if (e instanceof ApiError) { console.error(`Error: ${e.code} ${e.message}`); return 1; }
    throw e;
  }

  const eligible = stable.horses
    .map(h => ({ ...h, pending: pendingFor(h) }))
    .filter(h => h.pending > 0);

  if (eligible.length === 0) {
    console.log('No rolls available. Level up a horse to earn a roll!');
    return 0;
  }

  // Show the picker even with one eligible horse — it doubles as a
  // confirmation step so the user can back out before spending a roll.
  // Hence autoSelect: false, unlike claim/join/stable edit — a stored default
  // must not silently spend a consumable. Naming a horse outright is itself
  // the confirmation, so --horse is still honoured.
  const choice = await resolveHorse(eligible, {
    name: parseFlag(args, '--horse'),
    autoSelect: false,
  });
  if (choice.kind === 'not_found') {
    console.error(`No horse named "${choice.name}" has a roll available.`);
    console.error(`With rolls: ${eligible.map(h => h.name).join(', ')}`);
    return 1;
  }
  if (choice.kind === 'no_tty') {
    console.error(noTtyMessage('token-derby roll'));
    return 1;
  }

  let picked: StableHorse | null;
  if (choice.kind === 'resolved') {
    picked = choice.horse;
    const notice = noticeFor(choice);
    if (notice) console.log(notice);
  } else {
    picked = await new Promise<StableHorse | null>(resolve => {
      const app = render(React.createElement(RollHorsePicker, {
        horses: eligible,
        onPick: (h) => { app.unmount(); resolve(h); },
        onCancel: () => { app.unmount(); resolve(null); },
      }));
    });
  }
  if (!picked) { console.log('Cancelled.'); return 0; }
  let chosen: StableHorse = picked;
  let catalog: HatCatalog | undefined;

  while (true) {
    let result;
    try {
      result = await rollHat(chosen.stable_horse_id);
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.code === 'INSUFFICIENT_ROLLS') { console.log('No more rolls available.'); return 0; }
        console.error(`Error: ${e.code} ${e.message}`); return 1;
      }
      throw e;
    }

    // Loaded after the first roll lands, so a refused roll costs no fetch.
    catalog ??= await loadHatCatalog();
    const hatById = catalog.byId;

    // Build a tier-agnostic outcome shape for RollReveal. The closed box is
    // the same colour for every outcome — rarity only reveals during the
    // confetti burst (and is absent entirely for no_hat).
    const outcome: RollOutcome | null = (() => {
      if (result.result === 'hat') {
        const hat = hatById(result.collected.id);
        if (!hat) return null;
        return { kind: 'hat', hat, variant: result.collected.variant };
      }
      if (result.result === 'duplicate') {
        const hat = hatById(result.hat_id);
        if (!hat) return null;
        return { kind: 'duplicate', hat, variant: result.variant };
      }
      return { kind: 'no_hat' };
    })();
    if (!outcome) {
      console.error('Server returned an unknown hat id — catalog mismatch.');
      return 1;
    }

    // Closed box + Enter prompt, then the open/burst/reveal animation.
    await runReveal(outcome);

    if (result.result === 'hat') {
      const hat = hatById(result.collected.id)!;
      const variantSuffix = !isAnimatedHat(hat) && result.collected.variant !== undefined
        ? ` #${result.collected.variant + 1}`
        : '';
      console.log(`\n✨ ${hat.name}${variantSuffix} [${hat.rarity.toUpperCase()}]\n`);
      // See claim.ts: no terminal means no answer, so take the reversible side.
      if (!interactive()) {
        console.log(`Not equipped — no terminal to confirm. Equip it with: token-derby stable edit "${chosen.name}"`);
      } else if (await promptYesNo('Equip now? [Y/n] ')) {
        try {
          await equipHat(chosen.stable_horse_id, { hat_index: result.hat_index });
          console.log(`Equipped on ${chosen.name}.`);
        } catch (e) {
          if (e instanceof ApiError) { console.error(`Equip failed: ${e.code} ${e.message}`); }
          else throw e;
        }
      }
    } else if (result.result === 'duplicate') {
      const hat = hatById(result.hat_id);
      const variantSuffix = result.variant !== undefined ? ` #${result.variant + 1}` : '';
      console.log(`\nYou already have ${hat?.name ?? result.hat_id}${variantSuffix}. +${result.xp_awarded} XP.\n`);
    } else {
      console.log(`\nNo hat this time. +${result.xp_awarded} XP toward your next level.\n`);
    }

    if (result.remaining_rolls <= 0) return 0;
    if (!interactive()) {
      console.log(`${result.remaining_rolls} more roll${result.remaining_rolls === 1 ? '' : 's'} available. Run again to spend another.`);
      return 0;
    }
    if (!(await promptYesNo(`${result.remaining_rolls} more roll${result.remaining_rolls === 1 ? '' : 's'} available. Roll again? [Y/n] `))) return 0;
  }
}
