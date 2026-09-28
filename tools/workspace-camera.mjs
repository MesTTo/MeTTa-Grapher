// Purpose: wait, in a page check, until the workspace's camera has come to rest.
// Guarantees: `untilStill` returns once the camera's pan and scale have stayed
//   the same across five animation frames, and fails naming what it waited for
//   after 120 looks. A camera easing onto what a press brought into view moves
//   for the morph duration, so what a check remembers of it before then is a
//   point on the way [measured 2026-09-28T14:22:16+10:00: two runs of
//   node tools/workspace-page.mjs --check on 9eb917e, the Play press's reveal
//   remembered at scale 1.32992 and left at 1.32950 in one, passing in the other].
// Assumes: the page exposes the active workspace as `globalThis.workspaceApp`.

/**
 * Whether the camera held still across five animation frames. Asked through
 * `evaluate`, which awaits the page's promise, where `waitForFunction` counts a
 * returned promise as an answer at once [source: playwright-core 1.63.0
 * lib/coreBundle.js waitForFunctionExpression, `if (success) fulfill(success)`].
 */
function still(page) {
  return page.evaluate(() => new Promise((resolve) => {
    const seen = [];
    const look = () => {
      const { pan, scale } = globalThis.workspaceApp.workspace;
      seen.push(`${pan.x} ${pan.y} ${scale}`);
      if (seen.length < 6) requestAnimationFrame(look);
      else resolve(new Set(seen.slice(1)).size === 1);
    };
    requestAnimationFrame(look);
  }));
}

/** Wait until the camera is at rest, failing with `why` if it never comes to rest. */
export async function untilStill(page, why) {
  for (let tries = 0; !(await still(page)); tries += 1) {
    if (tries >= 120) throw new Error(`the camera never came to rest: ${why}`);
  }
}
