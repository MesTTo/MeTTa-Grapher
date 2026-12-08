/**
 * Purpose: every mark the workspace's chrome is drawn with, as geometry.
 * Assumes: a DOM that can make SVG elements.
 * Guarantees: an icon is built from shape data, never from parsed markup, and
 *   every one uses a 24-unit grid. Colour is inherited, so a button says what colour
 *   its icon is.
 * Fails when: never. Every name in `IconName` has shapes, which a test holds.
 * Decides: Lucide's strokes and Octicons' filled GitHub mark, rather than a font or character
 *   from the emoji block. An emoji is drawn by whichever font the reader's
 *   system reaches for, at a size and weight this file does not choose, and it
 *   carries a colour of its own that ignores the button it is in.
 * [source: lucide-icons/lucide, icons/<name>.svg at commit
 *   94e4cb9d9db5907053ebf3636a97c45529cf776b, ISC licence; the stroke settings
 *   below are that project's own; commit=f5c62c268702fa2f1a5349a2b5218b9e7edee350]
 * [source: https://github.com/primer/octicons/blob/90af1f14984832de34e94b2d530043fbcf85eb7f/icons/mark-github-24.svg;
 *   MIT terms in THIRD-PARTY-NOTICES.md; commit=729ce066859b70e6d15ccd0342b33d2e3059dd1c]
 */

import { svg } from "./dom.js";

/** One shape of an icon: its tag and its attributes. */
export type Shape = readonly [keyof SVGElementTagNameMap, Record<string, string>];

const path = (d: string): Shape => ["path", { d }];
const circle = (cx: number, cy: number, r: number): Shape => [
  "circle",
  { cx: String(cx), cy: String(cy), r: String(r) },
];
const box = (x: number, y: number, width: number, height: number, rx = 2): Shape => [
  "rect",
  { x: String(x), y: String(y), width: String(width), height: String(height), rx: String(rx) },
];

export const ICON_SHAPES = {
  "chevron-down": [path("m6 9 6 6 6-6")],
  "circle-question-mark": [circle(12, 12, 10), path("M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"), path("M12 17h.01")],
  settings: [
    path("M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"),
    circle(12, 12, 3),
  ],
  "share-2": [circle(18, 5, 3), circle(6, 12, 3), circle(18, 19, 3),
    path("M8.59 13.51 15.42 17.49"), path("M15.41 6.51 8.59 10.49")],
  // GitHub's mark, MIT licensed; the notice is in THIRD-PARTY-NOTICES.md.
  // https://github.com/primer/octicons/blob/90af1f14984832de34e94b2d530043fbcf85eb7f/icons/mark-github-24.svg
  github: [["path", { fill: "currentColor", stroke: "none", d: "M10.226 17.284c-2.965-.36-5.054-2.493-5.054-5.256 0-1.123.404-2.336 1.078-3.144-.292-.741-.247-2.314.09-2.965.898-.112 2.111.36 2.83 1.01.853-.269 1.752-.404 2.853-.404 1.1 0 1.999.135 2.807.382.696-.629 1.932-1.1 2.83-.988.315.606.36 2.179.067 2.942.72.854 1.101 2 1.101 3.167 0 2.763-2.089 4.852-5.098 5.234.763.494 1.28 1.572 1.28 2.807v2.336c0 .674.561 1.056 1.235.786 4.066-1.55 7.255-5.615 7.255-10.646C23.5 6.188 18.334 1 11.978 1 5.62 1 .5 6.188.5 12.545c0 4.986 3.167 9.12 7.435 10.669.606.225 1.19-.18 1.19-.786V20.63a2.9 2.9 0 0 1-1.078.224c-1.483 0-2.359-.808-2.987-2.313-.247-.607-.517-.966-1.034-1.033-.27-.023-.359-.135-.359-.27 0-.27.45-.471.898-.471.652 0 1.213.404 1.797 1.235.45.651.921.943 1.483.943.561 0 .92-.202 1.437-.719.382-.381.674-.718.944-.943" }]],
  eye: [
    path(
      "M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0",
    ),
    circle(12, 12, 3),
  ],
  "eye-off": [
    path("M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"),
    path("M14.084 14.158a3 3 0 0 1-4.242-4.242"),
    path("M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"),
    path("m2 2 20 20"),
  ],
  lock: [box(3, 11, 18, 11), path("M7 11V7a5 5 0 0 1 10 0v4")],
  "lock-open": [box(3, 11, 18, 11), path("M7 11V7a5 5 0 0 1 9.9-1")],
  play: [path("M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z")],
  pause: [box(14, 3, 5, 18, 1), box(5, 3, 5, 18, 1)],
  "step-back": [
    path("M13.971 4.285A2 2 0 0 1 17 6v12a2 2 0 0 1-3.029 1.715l-9.997-5.998a2 2 0 0 1-.003-3.432z"),
    path("M21 20V4"),
  ],
  "step-forward": [
    path("M10.029 4.285A2 2 0 0 0 7 6v12a2 2 0 0 0 3.029 1.715l9.997-5.998a2 2 0 0 0 .003-3.432z"),
    path("M3 4v16"),
  ],
  plus: [path("M5 12h14"), path("M12 5v14")],
  minus: [path("M5 12h14")],
  ellipsis: [circle(12, 12, 1), circle(19, 12, 1), circle(5, 12, 1)],
  trash: [
    path("M10 11v6"),
    path("M14 11v6"),
    path("M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"),
    path("M3 6h18"),
    path("M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"),
  ],
  image: [box(3, 3, 18, 18), circle(9, 9, 2), path("m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21")],
  film: [
    box(3, 3, 18, 18),
    path("M7 3v18"),
    path("M3 7.5h4"),
    path("M3 12h18"),
    path("M3 16.5h4"),
    path("M17 3v18"),
    path("M17 7.5h4"),
    path("M17 16.5h4"),
  ],
  video: [
    path("m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"),
    box(2, 6, 14, 12),
  ],
  "layout-grid": [box(3, 3, 7, 7, 1), box(14, 3, 7, 7, 1), box(14, 14, 7, 7, 1), box(3, 14, 7, 7, 1)],
  maximize: [
    path("M8 3H5a2 2 0 0 0-2 2v3"),
    path("M21 8V5a2 2 0 0 0-2-2h-3"),
    path("M3 16v3a2 2 0 0 0 2 2h3"),
    path("M16 21h3a2 2 0 0 0 2-2v-3"),
  ],
  "panel-left-close": [box(3, 3, 18, 18), path("M9 3v18"), path("m16 15-3-3 3-3")],
  "panel-left-open": [box(3, 3, 18, 18), path("M9 3v18"), path("m14 9 3 3-3 3")],
  "file-plus": [
    path("M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"),
    path("M14 2v5a1 1 0 0 0 1 1h5"),
    path("M9 15h6"),
    path("M12 18v-6"),
  ],
  x: [path("M18 6 6 18"), path("m6 6 12 12")],
  copy: [box(8, 8, 14, 14, 2), path("M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2")],
  download: [path("M12 15V3"), path("M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"), path("m7 10 5 5 5-5")],
} as const satisfies Record<string, readonly Shape[]>;

export type IconName = keyof typeof ICON_SHAPES;

/** Every name there is, which is what a test walks. */
export const ICON_NAMES = Object.keys(ICON_SHAPES) as readonly IconName[];

/** How heavy every icon's line is on screen, in pixels, at any size. */
const WEIGHT = 1.35;

/**
 * One icon, at the size asked for.
 *
 * The stroke does not scale with the box: a 16-pixel icon and a 20-pixel one
 * are drawn with the same weight of line, which is what keeps a row of them
 * from looking like two different sets. That means dividing the weight back out
 * of the size, because a stroke is in the viewBox's units.
 */
export function icon(name: IconName, size = 16): SVGSVGElement {
  const made = svg("svg", {
    width: String(size),
    height: String(size),
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": ((WEIGHT * 24) / size).toFixed(3),
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
    focusable: "false",
  });
  for (const [tag, attributes] of ICON_SHAPES[name]) made.append(svg(tag, attributes));
  return made;
}
