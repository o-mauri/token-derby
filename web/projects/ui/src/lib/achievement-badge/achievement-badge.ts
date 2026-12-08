import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, booleanAttribute, inject, input, viewChild } from '@angular/core';
import { MediaMatcher } from '@angular/cdk/layout';
import type { AchievementRing, Tier } from '@token-derby/shared';
import { FRAME_CLOCK } from '../race/track/auto-scroll';
import { BADGE_GRID, paintBadge, ringKey } from './ring';

const FRAME_MS = 110;

/** An achievement's pixel-art badge: a scene inside a ring coloured by tier or kind.
 *  Earned legendaries animate; locked badges are greyscale and always still. */
@Component({
  selector: 'td-achievement-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', '[style.--size]': 'size()' },
  template: `<canvas #canvas [width]="grid" [height]="grid"></canvas>`,
  styles: `
    :host { display: inline-block; width: var(--size); height: var(--size); }
    canvas { display: block; width: 100%; height: 100%; image-rendering: pixelated; }
  `,
})
export class AchievementBadge {
  readonly scene = input.required<string>();
  readonly ring = input.required<AchievementRing>();
  readonly tier = input<Tier | undefined>(undefined);
  readonly locked = input(false, { transform: booleanAttribute });
  readonly size = input('3rem');

  protected readonly grid = BADGE_GRID;
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly clock = inject(FRAME_CLOCK);
  private readonly reducedMotion = inject(MediaMatcher).matchMedia('(prefers-reduced-motion: reduce)');

  constructor() {
    afterRenderEffect((onCleanup) => {
      const [canvas, scene, ring, tier, locked] = [this.canvas().nativeElement, this.scene(), this.ring(), this.tier(), this.locked()];
      paintBadge(canvas, scene, ring, tier, locked, 0);
      if (locked || ringKey(ring, tier) !== 'legendary' || this.reducedMotion.matches) return;
      let frame = 0, last = this.clock.now(), id = 0;
      const tick = () => {
        id = this.clock.request(tick);
        const now = this.clock.now();
        if (now - last < FRAME_MS) return;
        last = now;
        paintBadge(canvas, scene, ring, tier, locked, ++frame);
      };
      id = this.clock.request(tick);
      onCleanup(() => this.clock.cancel(id));
    });
  }
}
