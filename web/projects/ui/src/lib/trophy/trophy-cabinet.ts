import {
  ChangeDetectionStrategy, Component, DOCUMENT, DestroyRef, ElementRef, Injector, Renderer2, afterNextRender, computed, inject, input, signal,
} from '@angular/core';
import { CdkConnectedOverlay, createCloseScrollStrategy, type ConnectedOverlayPositionChange, type ConnectedPosition } from '@angular/cdk/overlay';
import { trophyTier, type Trophy, type TrophyKind } from '@token-derby/shared';
import { RESIZE_OBSERVER } from '../layout/resize-observer';
import { spritePixels, trophySprite, type TrophyTier } from './sprites';
import { SHELF_GAP, SHELF_PAD, TROPHY_SHELVES, shelfRows, slotsPerRow, sortShelf, trophyKey, trophyLines, trophyTitle } from './shelf';
import { TrophyIcon, trophyScale } from './trophy';

const TIP_GAP = 12;
// Above the trophy, centred; slid to one side near the viewport edges; below when there's no room above.
const TIP_POSITIONS: ConnectedPosition[] = (['top', 'bottom'] as const).flatMap((originY) =>
  (['center', 'start', 'end'] as const).map((x) => ({
    originX: x, overlayX: x, originY, overlayY: originY === 'top' ? 'bottom' : 'top', offsetY: originY === 'top' ? -TIP_GAP : TIP_GAP,
  } as ConnectedPosition)));

type Item = { key: string; kind: TrophyKind; tier: TrophyTier; title: string; lines: string[]; label: string };
type Tip = { item: Item; width: number };

const toItem = (t: Trophy): Item => {
  const title = trophyTitle(t), lines = trophyLines(t);
  return { key: trophyKey(t), kind: t.kind, tier: trophyTier(t.division), title, lines, label: [title, ...lines].join(', ') };
};

/** The trophy room: a shelf each for season titles, race wins and division wins, best first.
 *  Rows fill the width, two show before "+N more", and each trophy explains itself on hover, focus or tap. */
@Component({
  selector: 'td-trophy-cabinet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TrophyIcon, CdkConnectedOverlay],
  host: { '[style.--gap.px]': 'gap', '[style.--pad.px]': 'pad' },
  templateUrl: './trophy-cabinet.html',
  styleUrl: './trophy-cabinet.scss',
})
export class TrophyCabinet {
  readonly trophies = input.required<readonly Trophy[]>();
  readonly scale = input(3, { transform: trophyScale });

  protected readonly gap = SHELF_GAP;
  protected readonly pad = SHELF_PAD;
  protected readonly positions = TIP_POSITIONS;
  protected readonly scrollStrategy = createCloseScrollStrategy(inject(Injector));

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly width = signal(0);
  private readonly open = signal<ReadonlySet<TrophyKind>>(new Set());
  protected readonly tip = signal<Tip | null>(null);
  // Kept after the tip hides, so the overlay never loses its origin mid-close.
  protected readonly tipOrigin = signal<HTMLElement | null>(null);
  protected readonly tipX = signal<'center' | 'start' | 'end'>('center');
  protected readonly tipBelow = signal(false);

  protected readonly shelves = computed(() => TROPHY_SHELVES.flatMap(({ kind, label }) => {
    const items = sortShelf(this.trophies().filter((t) => t.kind === kind)).map(toItem);
    if (!items.length) return [];
    // Every slot is as wide as the shelf's widest trophy, so the columns line up plank to plank.
    const itemWidth = Math.max(...items.map((i) => spritePixels(trophySprite(i.kind, i.tier)).w)) * this.scale();
    const open = this.open().has(kind);
    return [{ kind, label, itemWidth, open, ...shelfRows(items, slotsPerRow(this.width(), itemWidth + SHELF_GAP), open) }];
  }));

  protected readonly arrow = computed(() => {
    const tip = this.tip(), x = this.tipX();
    if (!tip || x === 'center') return '50%';
    return x === 'start' ? `${tip.width / 2}px` : `calc(100% - ${tip.width / 2}px)`;
  });

  constructor() {
    const Observer = inject(RESIZE_OBSERVER);
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (!Observer) return;
      const ro = new Observer(([entry]) => this.width.set(entry?.contentRect.width ?? 0));
      ro.observe(this.host.nativeElement);
      destroyRef.onDestroy(() => ro.disconnect());
    });
    // A tap anywhere but a trophy hides the tip; mice hide it on leave instead.
    const stop = inject(Renderer2).listen(inject(DOCUMENT), 'pointerdown', (e: PointerEvent) => {
      const item = (e.target as Element | null)?.closest?.('.item');
      if (e.pointerType !== 'mouse' && !(item && this.host.nativeElement.contains(item))) this.hide();
    });
    destroyRef.onDestroy(stop);
  }

  protected toggle(kind: TrophyKind): void {
    this.open.update((s) => {
      const next = new Set(s);
      if (!next.delete(kind)) next.add(kind);
      return next;
    });
  }

  protected show(el: HTMLElement, item: Item, width: number): void {
    this.tipOrigin.set(el);
    this.tip.set({ item, width });
  }

  protected hide(): void {
    this.tip.set(null);
  }

  protected onEnter(e: PointerEvent, el: HTMLElement, item: Item, width: number): void {
    if (e.pointerType === 'mouse') this.show(el, item, width);
  }

  protected onLeave(e: PointerEvent): void {
    if (e.pointerType === 'mouse') this.hide();
  }

  /** Touch and pen: a tap toggles this trophy's tip. */
  protected onTap(e: PointerEvent, el: HTMLElement, item: Item, width: number): void {
    if (e.pointerType === 'mouse') return;
    if (this.tip()?.item.key === item.key) this.hide();
    else this.show(el, item, width);
  }

  protected onPosition(change: ConnectedOverlayPositionChange): void {
    this.tipX.set(change.connectionPair.overlayX);
    this.tipBelow.set(change.connectionPair.originY === 'bottom');
  }
}
