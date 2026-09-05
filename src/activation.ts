/**
 * Purpose: the one policy for how an active expression's glow is drawn.
 * Guarantees: activation is a slightly dilated and softly blurred copy of the
 *   active silhouette, so it keeps the shape rather than adding one; invalid
 *   geometry is refused before anything is drawn.
 * [source: https://github.com/performous/performous/blob/4451926e81e0988eca4989dbae9f9ab9a0c996be/data/themes/default/notebarfs_hi.svg#L70-L121]
 */

/** Geometry and opacity for the active expression's silhouette. */
export interface ActivationGlow {
  readonly expansion: number;
  readonly blur: number;
  readonly opacity: number;
}

/** The policy, checked. */
export function activationGlow(
  expansion = 2.5,
  blur = 0.85,
  opacity = 0.52,
): ActivationGlow {
  for (const [name, value] of [
    ["expansion", expansion],
    ["blur", blur],
    ["opacity", opacity],
  ] as const) {
    if (!Number.isFinite(value)) {
      throw new RangeError(`${name} must be a finite number, got ${value}`);
    }
  }
  if (expansion <= 0) throw new RangeError("expansion must be greater than 0");
  if (blur < 0) throw new RangeError("blur must be non-negative");
  if (opacity < 0 || opacity > 1) {
    throw new RangeError("opacity must be from 0 through 1");
  }
  return { expansion, blur, opacity };
}

/** What an active expression glows like unless a program says otherwise. */
export const DEFAULT_ACTIVATION_GLOW = activationGlow();
