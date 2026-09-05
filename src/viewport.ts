/**
 * Purpose: the editor's world-to-screen transform, its pan, and its
 *   cursor-centred zoom.
 * Assumes: screen coordinates are pixels and world coordinates are the drawing's
 *   own units; a viewport is a pan offset in SCREEN space and a scale.
 * Guarantees: `toWorld` and `toScreen` are inverses at any scale, zooming keeps
 *   the world point under the cursor exactly where it was, and the scale stays
 *   between its bounds however far a zoom is asked to go.
 * Fails when: a viewport or a zoom factor is not a positive finite number, which
 *   is refused rather than clamped, because a scale of zero is not a view.
 * [source: pettagrapher/viewport.py, the Python this was ported from;
 *   commit=65a9fc32472b90a44867369a7cb0d0f704604f61]
 * [tested: build/test/viewport.test.js; commit=65a9fc32472b90a44867369a7cb0d0f704604f61]
 */

export const MIN_SCALE = 0.1;
export const MAX_SCALE = 4;

/** A screen-space pan offset and a world-to-screen scale. */
export interface Viewport {
  readonly panX: number;
  readonly panY: number;
  readonly scale: number;
}

/** One viewport, checked. */
export function viewport(panX = 0, panY = 0, scale = 1): Viewport {
  for (const value of [panX, panY, scale]) {
    if (!Number.isFinite(value)) {
      throw new RangeError(`viewport values must be finite numbers, got ${value}`);
    }
  }
  if (scale <= 0) {
    throw new RangeError(`viewport scale must be positive, got ${scale}`);
  }
  return { panX, panY, scale };
}

/** The identity viewport. */
export function initialViewport(): Viewport {
  return viewport();
}

/** One screen point in world coordinates. */
export function toWorld(
  view: Viewport,
  screenX: number,
  screenY: number,
): readonly [number, number] {
  return [(screenX - view.panX) / view.scale, (screenY - view.panY) / view.scale];
}

/** One world point in screen coordinates. */
export function toScreen(
  view: Viewport,
  worldX: number,
  worldY: number,
): readonly [number, number] {
  return [worldX * view.scale + view.panX, worldY * view.scale + view.panY];
}

/** The same view, moved by a screen-space delta. */
export function pan(view: Viewport, deltaX: number, deltaY: number): Viewport {
  return viewport(view.panX + deltaX, view.panY + deltaY, view.scale);
}

/**
 * Zoom toward a screen point, keeping the world point under it fixed.
 *
 * Which is what makes a wheel zoom feel like a lens rather than a jump: the
 * thing being pointed at is the thing that stays still.
 */
export function zoomAt(
  view: Viewport,
  screenX: number,
  screenY: number,
  factor: number,
): Viewport {
  if (!Number.isFinite(factor) || factor <= 0) {
    throw new RangeError(`a zoom factor must be a positive finite number, got ${factor}`);
  }
  const [worldX, worldY] = toWorld(view, screenX, screenY);
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, view.scale * factor));
  return viewport(screenX - worldX * scale, screenY - worldY * scale, scale);
}
