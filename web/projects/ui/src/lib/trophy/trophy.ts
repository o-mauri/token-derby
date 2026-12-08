import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, computed, input, viewChild } from '@angular/core';
import type { TrophyKind } from '@token-derby/shared';
import { paintTrophy, spritePixels, trophySprite, type TrophyTier } from './sprites';

/** Sprite scales are whole numbers of at least 1, so pixels stay square. */
export const trophyScale = (v: unknown) => Math.max(1, Math.round(Number(v) || 1));

/** One trophy's pixel-art sprite, drawn at a whole-number scale so every pixel stays square. */
@Component({
  selector: 'td-trophy',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', '[style.width.px]': 'size().w', '[style.height.px]': 'size().h' },
  template: `<canvas #canvas></canvas>`,
  styles: `
    :host { display: inline-block; flex: none; }
    canvas { display: block; width: 100%; height: 100%; image-rendering: pixelated; }
  `,
})
export class TrophyIcon {
  readonly kind = input.required<TrophyKind>();
  readonly tier = input<TrophyTier>(1);
  readonly scale = input(3, { transform: trophyScale });

  protected readonly size = computed(() => {
    const { w, h } = spritePixels(trophySprite(this.kind(), this.tier()));
    return { w: w * this.scale(), h: h * this.scale() };
  });
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  constructor() {
    afterRenderEffect(() => paintTrophy(this.canvas().nativeElement, this.kind(), this.tier()));
  }
}
