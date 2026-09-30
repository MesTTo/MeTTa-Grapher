/**
 * Purpose: the path a camera move takes between two views of the workspace
 *   plane when it zooms and pans at once, and how far along it the move is at
 *   each moment.
 * Assumes: a view is a pan in canvas pixels and a positive, finite zoom, as
 *   the workspace keeps it: a plane point p is drawn at p * scale + pan.
 * [source 2026-10-01T01:23:19+10:00: src/workspace/app/drawing.ts:paintWorld,
 *   src/workspace/app/camera.ts:current, src/workspace/zoom-path.ts:View]
 * Guarantees: `zoomPath(from, to, room)` answers `from` at 0 and exactly `to`
 *   at 1. Between them the plane point at the middle of the canvas moves along
 *   the straight line from where it starts to where it ends and never turns
 *   back, and the zoom stays positive and finite; two views with the same
 *   middle zoom about it evenly in log scale; two at one zoom zoom out on the
 *   way; a pan far smaller than the change of zoom goes as far as the zoom
 *   takes it [tested 2026-09-28T22:03:41+10:00: test/workspace.test.ts "a
 *   camera move", 59 of 59 on 95edf2b in ai-battery-1; the pan and zoom each
 *   eased in a straight line fail the log-scale, zoom-out and small-pan tests,
 *   and d3's own arithmetic the finite-path and small-pan ones
 *   (2026-09-28T22:04:50+10:00 and 22:04:19, ai-tmp/ai-camera/ai-mutants.mjs)].
 *   `moveShare(elapsed, duration)` is 0 until the move begins and 1 from
 *   `duration` on, and between them rises without turning back, leaving and
 *   arriving at rest [tested 2026-09-29T13:53:56+10:00: test/workspace.test.ts
 *   "a camera move", 61 of 61 on camera-clock].
 * Fails when: a view's zoom is not positive and finite, with a RangeError,
 *   since the path is measured in plane widths, which such a zoom has none of.
 * [tested 2026-09-29T14:03:59+10:00: test/workspace.test.ts invalid camera
 *   zoom checks; ai-battery-1/ai-tmp/ai-camera-187-test.log]
 * Decides: the curvature rho is sqrt(2), d3-interpolate's default, which zooms
 *   out while a move pans far and back in as it arrives
 *   [source: https://github.com/d3/d3-interpolate/blob/2eeffc0d02f2947552cf0a0b73bdf26fe90e1c28/src/zoom.js,
 *   `zoomRho(Math.SQRT2, 2, 4)`].
 */

/** Where the plane is looked at from: the pan, in canvas pixels, and the zoom. */
export interface View { readonly x: number; readonly y: number; readonly scale: number }

const RHO = Math.SQRT2;
const RHO2 = RHO * RHO;
const RHO4 = RHO2 * RHO2;

/**
 * How far along a camera move taking `duration` ms it is, `elapsed` ms after
 * the move began: smoothstep of the share of the time gone, 3t^2 - 2t^3 for t
 * clamped to [0, 1], which has no slope at either end, so the camera leaves and
 * arrives at rest [source: The OpenGL Shading Language 4.60, section 8.3
 * "Common Functions", smoothstep,
 * https://registry.khronos.org/OpenGL/specs/gl/GLSLangSpec.4.60.html#common-functions].
 * The share is a function of the clock alone, so a page that draws fewer frames
 * shows the same move at fewer moments rather than a slower one.
 */
export function moveShare(elapsed: number, duration: number): number {
  const t = Math.min(1, Math.max(0, elapsed) / Math.max(1, duration));
  return t * t * (3 - 2 * t);
}

/**
 * The view a share `t` of the way along the move from `from` to `to`, on a
 * canvas of `room`'s size.
 *
 * The path is van Wijk and Nuij's: the view is the plane point u at the middle
 * of the canvas and the width w of plane it shows, and u and w follow the
 * curve that is optimal, smooth and efficient, in a metric of simultaneous
 * zooming and panning built on an estimate of perceived velocity, rho being
 * the zoom/pan trade-off their user experiment set [source: J. J. van Wijk and
 * W. A. A. Nuij, "Smooth and efficient zooming and panning", IEEE InfoVis 2003,
 * doi:10.1109/INFVIS.2003.1249004, abstract], in the form d3 writes it, where
 * w is the larger side of the canvas over the zoom [source: d3-interpolate
 * 2eeffc0 src/zoom.js, and d3-zoom
 * https://github.com/d3/d3-zoom/blob/c8df708b78b46553bc4a0fbf1baf4ffc10cef8bd/src/zoom.js
 * lines 159-172, which also answers the end view itself at t = 1 rather than
 * one rounded on the way]. Easing the pan and the zoom each in a straight
 * line keeps u on the same line, but zooms unevenly in log scale, 0.25 to 4
 * being 56% of the way in log scale a quarter of the way through, and never
 * zooms out, so a pan of many canvases rushes the plane past at full zoom.
 *
 * Two rewrites of d3's arithmetic, each equal to it: r = -asinh(b) for
 * log(sqrt(b^2 + 1) - b), and u = w0 sinh(rho s) / (rho^2 d cosh(rho s + r0))
 * for w0 / (rho^2 d) (cosh(r0) tanh(rho s + r0) - sinh(r0)), by
 * sinh(a - b) = sinh a cosh b - cosh a sinh b. d3's forms subtract two numbers
 * of about e^|r0| / 2 when the pan d is small against the change of width and
 * lose their digits there: between widths of 1,000 and 4,000 plane units, d3's
 * r0 is log(0) for d = 1e-6, just past its own threshold for a zoom about one
 * point, and for d = 1e-4 its u half way along is 0.186 where it is 0.2; these
 * forms answer 0.2 at every d from 1e-9 to 1 [measured 2026-09-28T21:57:49+10:00:
 * ai-tmp/ai-camera/ai-d3-cancel.mjs]. So the zoom about one point is taken
 * only where d is below what a number of the widths' size can hold.
 *
 * Time: O(1) arithmetic to build the path and O(1) per point asked.
 */
export function zoomPath(from: View, to: View, room: { readonly width: number; readonly height: number }): (t: number) => View {
  for (const view of [from, to]) {
    if (!(view.scale > 0 && Number.isFinite(view.scale))) {
      throw new RangeError(`a camera view's zoom must be positive and finite, got ${view.scale}`);
    }
  }
  const size = Math.max(room.width, room.height);
  // A canvas with no size shows nothing, so nothing lies between the two views.
  if (!(size > 0 && Number.isFinite(size))) return (t) => (t <= 0 ? from : to);
  const cx = room.width / 2;
  const cy = room.height / 2;
  const ux0 = (cx - from.x) / from.scale;
  const uy0 = (cy - from.y) / from.scale;
  const w0 = size / from.scale;
  const dx = (cx - to.x) / to.scale - ux0;
  const dy = (cy - to.y) / to.scale - uy0;
  const w1 = size / to.scale;
  const view = (u: number, w: number): View => {
    const scale = size / w;
    return { x: cx - (ux0 + u * dx) * scale, y: cy - (uy0 + u * dy) * scale, scale };
  };
  const d2 = dx * dx + dy * dy;
  let along: (t: number) => View;
  if (d2 <= (Number.EPSILON * Math.min(w0, w1)) ** 2) {
    // The middles are the same point to the widths' precision: a zoom about it.
    const S = Math.log(w1 / w0) / RHO;
    along = (t) => view(t, w0 * Math.exp(RHO * t * S));
  } else {
    const d = Math.sqrt(d2);
    const r0 = -Math.asinh((w1 * w1 - w0 * w0 + RHO4 * d2) / (2 * w0 * RHO2 * d));
    const r1 = -Math.asinh((w1 * w1 - w0 * w0 - RHO4 * d2) / (2 * w1 * RHO2 * d));
    const S = (r1 - r0) / RHO;
    const coshR0 = Math.cosh(r0);
    along = (t) => {
      const s = t * S;
      const spread = Math.cosh(RHO * s + r0);
      return view((w0 * Math.sinh(RHO * s)) / (RHO2 * d * spread), (w0 * coshR0) / spread);
    };
  }
  return (t) => (t <= 0 ? from : t >= 1 ? to : along(t));
}
