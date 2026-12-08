/**
 * Purpose: the export panel: the popover a card's Share button opens beside
 *   itself, where a reader picks what to take off the canvas -- a picture, a
 *   GIF or a video, its lane, size and background, and under Advanced the file
 *   type, encoding, frame rate, quality, speed and final hold -- sees the
 *   drawing as it will be written, and watches or cancels the export while it
 *   is made.
 * Assumes: one panel per page. Every card's Share button names it with
 *   `popovertarget`, so the browser opens and closes it, closes it on a press
 *   elsewhere or on Escape, and never mistakes the button's own press for one
 *   elsewhere [source: https://html.spec.whatwg.org/multipage/popover.html,
 *   "popover target attributes" and "light dismiss"]. The button that opened it
 *   carries `ws-export-anchor`, which names the CSS anchor it is placed
 *   against, so a transport the host rebuilds keeps the panel where it was
 *   [source: src/workspace/style.css `.ws-export-anchor`; Popover and CSS
 *   Anchor Positioning are Baseline from Chrome 125, Safari 26 and Firefox
 *   147, https://web.dev/blog/web-platform-01-2026].
 * Guarantees: an export is made from the choices as they were when it was
 *   asked for, whatever is chosen while it runs; a card runs one export at a
 *   time; an export that fails says why in a notice and saves nothing, and so
 *   does one that is cancelled. What the panel says an export will be, its size,
 *   length and frames, is computed by the functions the export is made with
 *   [tested 2026-09-29T23:05:00+10:00: tools/workspace-export.mjs after
 *   tools/workspace-interactions.mjs and tools/workspace-typography.mjs, in
 *   Chrome 154 against this build with the page check's instrumentation;
 *   tools/workspace-page.mjs --check runs them in that order].
 * Owns resources: the panel element, which the host puts on the page once;
 *   one AbortController per running export, dropped when it settles.
 * Guarded by: nothing needed: one thread, and a job is written only by its
 *   own promise chain.
 * Decides: that the lane is not kept between visits but opens on the card's
 *   own, since the panel exports the drawing the reader is looking at; the
 *   other choices are kept (`DEFAULT_CHOICES` until one is made).
 */

import { CANVAS_BG } from "../color.js";
import type { Pace } from "../gif.js";
import type { GrapherSettings } from "../settings.js";
import { draw, element } from "./dom.js";
import {
  canvasHolds,
  fileName,
  gifOf,
  pictureOf,
  save,
  TRANSPARENT,
  vectorOf,
  videoEncoder,
  videoOf,
  type Size,
} from "./export.js";
import {
  DEFAULT_CHOICES,
  END_HOLDS,
  EXPORT_KINDS,
  FRAME_RATES,
  MAX_CUSTOM_WIDTH,
  PICTURE_TYPES,
  QUALITIES,
  SPEEDS,
  VIDEO_ENCODINGS,
  atSpeed,
  containerOf,
  decodeChoices,
  keepsAlpha,
  outputSize,
  presetName,
  presetsOf,
  videoLength,
  videoSamples,
  type Backdrop,
  type ExportChoices,
  type ExportKind,
  type SizeChoice,
  type VideoEncoding,
} from "./export-options.js";
import { icon } from "./icons.js";
import type { Program, Run } from "./model.js";
import { pageStorage, preference } from "./preferences.js";
import {
  animationOf,
  animationTiming,
  exportDrawing,
  exportFrame,
  exportSize,
  scaledAnimation,
  type ExportView,
  type Plate,
} from "./run.js";
import type { VideoPlan } from "./video.js";

/** The panel's id, which every Share button's `popovertarget` names. */
export const EXPORT_PANEL = "ws-export";

/** What the panel needs of the workspace it sits in. */
export interface ExportHost {
  /** The workspace's settings, asked for when an export is planned or drawn. */
  settings(): GrapherSettings;
  /** The program a card holds, or null once it is gone. */
  program(id: string): Program | null;
  /** The run as the card draws it, or null before it has one. */
  run(id: string): Run | null;
  /**
   * Whether the card's run is laid out as blocks, asking for it when it is
   * not; the panel is drawn again once it is (`refresh`).
   */
  blocksReady(id: string): boolean;
  /** How the card dresses its drawings: its ids apart and the nodes a hand moved. */
  plate(id: string): Plate;
  /** The card's Share button as it is on the page now, or null when the card is not open. */
  share(id: string): HTMLElement | null;
  notice(message: string, kind: "error" | "word"): void;
}

/** An export being made: what, how far along, and how to stop it. */
export interface ExportJob {
  readonly file: string;
  done: number;
  total: number;
  readonly started: number;
  readonly stop: AbortController;
}

/** The panel, as the host holds it. */
export interface ExportPanel {
  readonly element: HTMLElement;
  /** A card's Share button was pressed: the panel is about to open for it, or close. */
  pressed(id: string): void;
  close(): void;
  /** The card the panel is open for, or null. */
  openFor(): string | null;
  /** The export a card is making, or null. */
  job(id: string): ExportJob | null;
  /** Draw the open panel again, as when a run the panel waits on is laid out as blocks. */
  refresh(): void;
}

const KIND_NAMES: Readonly<Record<ExportKind, string>> = { picture: "Picture", gif: "GIF", video: "Video" };
const LANES: readonly { value: ExportView; label: string; title: string }[] = [
  { value: "graph", label: "Graph", title: "The graph lane" },
  { value: "blocks", label: "Blocks", title: "The block lane" },
  { value: "side-by-side", label: "Both", title: "Both lanes, side by side" },
];
const ENCODING_NAMES: Readonly<Record<VideoEncoding, { readonly label: string; readonly title: string }>> = {
  "mp4-h264": { label: "MP4 · H.264", title: "Plays almost everywhere: phones, slides, QuickTime and video sites" },
  "webm-vp9": { label: "WebM · VP9", title: "Keeps transparency; plays in Chrome, Edge and Firefox" },
  "mp4-av1": { label: "MP4 · AV1", title: "The smallest file, for recent players" },
};

/** A file type as it is written in prose. */
const FILE_NAMES: Readonly<Record<string, string>> = { png: "PNG", svg: "SVG", gif: "GIF", mp4: "MP4", webm: "WebM" };

/** Bytes as a reader reads a file's size. */
function bytes(count: number): string {
  if (count < 1024) return `${count} B`;
  if (count < 1024 * 1024) return `${Math.round(count / 1024)} KB`;
  return `${(count / (1024 * 1024)).toFixed(1)} MB`;
}

/** Milliseconds as m:ss. */
function clock(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** A row of choices one of which is on: native radio buttons, so the arrow keys move between them and a reader hears a group. */
interface Segmented {
  readonly field: HTMLFieldSetElement;
  readonly inputs: ReadonlyMap<string, HTMLInputElement>;
}

function segmented(
  name: string,
  legend: string,
  options: readonly { readonly value: string; readonly label: string; readonly title?: string }[],
  pick: (value: string) => void,
): Segmented {
  const inputs = new Map<string, HTMLInputElement>();
  const row = element("div", { class: "ws-seg-row" });
  for (const option of options) {
    const input = element("input", { type: "radio", name: `${EXPORT_PANEL}-${name}`, value: option.value });
    input.addEventListener("change", () => {
      if (input.checked) pick(option.value);
    });
    inputs.set(option.value, input);
    row.append(element("label", option.title === undefined ? {} : { title: option.title }, [input, element("span", {}, [option.label])]));
  }
  return { field: element("fieldset", { class: "ws-seg" }, [element("legend", {}, [legend]), row]), inputs };
}

/** Which of a row's choices is on, and which cannot be chosen, with why. */
function show(row: Segmented, on: string, unavailable: ReadonlyMap<string, string> = new Map()): void {
  for (const [value, input] of row.inputs) {
    input.checked = value === on;
    const why = unavailable.get(value);
    input.disabled = why !== undefined;
    const label = input.parentElement as HTMLElement;
    if (why === undefined) label.removeAttribute("data-unavailable");
    else label.setAttribute("data-unavailable", why);
  }
}

/** What an export will be, before it is made. */
interface Planned {
  readonly kind: ExportKind;
  readonly view: ExportView;
  /** The drawing's own size. */
  readonly drawing: Size;
  /** The file's size. */
  readonly output: Size;
  readonly frames: number;
  readonly durationMs: number;
  readonly extension: string;
  readonly background: string;
}

export function exportPanel(host: ExportHost): ExportPanel {
  /** The policy in force, asked for each time an export is planned or drawn. */
  const law = (): GrapherSettings => host.settings();
  const kept = preference("export", decodeChoices, DEFAULT_CHOICES, pageStorage(), (message) => host.notice(message, "error"));
  let chosen: ExportChoices = kept.read();
  /** The card the panel is open for. */
  let bound: string | null = null;
  /** The card whose Share button was just pressed, which the panel opens for. */
  let pending: string | null = null;
  let lane: ExportView = "graph";
  const jobs = new Map<string, ExportJob>();
  /** What this browser can encode, by the plan asked about: true, false, or not yet answered. */
  const encodable = new Map<string, boolean | "asking">();

  const choose = (next: Partial<ExportChoices>): void => {
    chosen = { ...chosen, ...next };
    // A transparent video can only be written where alpha can be kept.
    if (chosen.backdrop === "transparent" && !keepsAlpha(chosen.encoding)) chosen = { ...chosen, encoding: "webm-vp9" };
    kept.write(chosen);
    render();
  };
  const sized = (kind: ExportKind, size: SizeChoice): void => choose({ sizes: { ...chosen.sizes, [kind]: size } });

  const root = element("div", {
    id: EXPORT_PANEL,
    class: "ws-export",
    popover: "auto",
    role: "dialog",
    "aria-labelledby": `${EXPORT_PANEL}-title`,
  });
  const form = element("form", { novalidate: "" });
  const title = element("h2", { id: `${EXPORT_PANEL}-title` }, ["Export"]);
  const closer = element("button", { type: "button", class: "ws-icon", title: "Close", "aria-label": "Close export" }, [icon("x", 16)]);
  closer.addEventListener("click", () => close());
  const preview = element("div", { class: "ws-export-preview", "aria-hidden": "true" });

  const kinds = segmented("kind", "Format", EXPORT_KINDS.map((kind) => ({ value: kind, label: KIND_NAMES[kind] })),
    (value) => choose({ kind: value as ExportKind }));
  const lanes = segmented("lane", "Lane", LANES, (value) => {
    lane = value as ExportView;
    render();
  });
  // Each kind has its own presets, so the size row is made again when the kind changes.
  const sizeSlot = element("div", { class: "ws-export-size" });
  let sizes: Segmented | null = null;
  let sizesFor: ExportKind | null = null;
  const width = element("input", {
    type: "number",
    min: "2",
    max: String(MAX_CUSTOM_WIDTH),
    step: "1",
    inputmode: "numeric",
    "aria-label": "Width in pixels",
  });
  width.addEventListener("change", () => {
    const wanted = Math.round(Number(width.value));
    if (!Number.isFinite(wanted) || wanted < 2 || wanted > MAX_CUSTOM_WIDTH) {
      host.notice(`A width is a whole number of pixels from 2 to ${MAX_CUSTOM_WIDTH}`, "error");
      render();
      return;
    }
    sized(chosen.kind, { width: chosen.kind === "video" ? 2 * Math.round(wanted / 2) : wanted });
  });
  const custom = element("label", { class: "ws-export-custom" }, [width, element("span", {}, ["px wide"])]);
  const backdrops = segmented("backdrop", "Background", [
    { value: "canvas", label: "Canvas", title: "The canvas's own colour behind the drawing" },
    { value: "transparent", label: "Transparent", title: "Nothing behind the drawing" },
  ], (value) => choose({ backdrop: value as Backdrop }));

  const pictureTypes = segmented("picture-type", "File", PICTURE_TYPES.map((type) => ({
    value: type,
    label: type.toUpperCase(),
    title: type === "png" ? "Pixels, at the size chosen" : "The drawing itself, sharp at any size, carrying its faces",
  })), (value) => choose({ pictureType: value as ExportChoices["pictureType"] }));
  const encodings = segmented("encoding", "Encoding", VIDEO_ENCODINGS.map((encoding) => ({ value: encoding, ...ENCODING_NAMES[encoding] })),
    (value) => choose({ encoding: value as VideoEncoding }));
  const rates = segmented("fps", "Frame rate", FRAME_RATES.map((fps) => ({ value: String(fps), label: `${fps} fps` })),
    (value) => choose({ fps: Number(value) as ExportChoices["fps"] }));
  const qualities = segmented("quality", "Quality", QUALITIES.map((quality) => ({
    value: quality,
    label: quality.charAt(0).toUpperCase() + quality.slice(1),
  })), (value) => choose({ quality: value as ExportChoices["quality"] }));
  const speeds = segmented("speed", "Speed", SPEEDS.map((speed) => ({ value: String(speed), label: `${speed}×` })),
    (value) => choose({ speed: Number(value) as ExportChoices["speed"] }));
  const holds = segmented("hold", "Hold the end", END_HOLDS.map((hold) => ({ value: String(hold), label: hold === 0 ? "None" : `${hold} s` })),
    (value) => choose({ endHold: Number(value) as ExportChoices["endHold"] }));
  const advancedRows = element("div", { class: "ws-export-rows" });
  const advanced = element("details", { class: "ws-export-advanced" }, [element("summary", {}, ["Advanced"]), advancedRows]);

  const facts = element("p", { class: "ws-export-facts", role: "status" });
  const notes = element("ul", { class: "ws-export-notes" });
  const source = element("button", { type: "button", class: "ws-export-quiet", title: "Save the program's MeTTa source" }, [
    icon("file-plus", 14),
    element("span", {}, ["Save source"]),
  ]);
  source.addEventListener("click", () => {
    const program = bound === null ? null : host.program(bound);
    if (program !== null) save(new Blob([program.source], { type: "text/plain;charset=utf-8" }), fileName(program.name, "metta"));
  });
  const copy = element("button", { type: "button", class: "ws-export-quiet", title: "Copy the picture to the clipboard" }, [
    icon("copy", 14),
    element("span", {}, ["Copy"]),
  ]);
  copy.addEventListener("click", () => {
    if (bound !== null) void copyPicture(bound);
  });
  const go = element("button", { type: "submit", class: "ws-export-go" });
  const progress = element("progress", { "aria-label": "Export progress" });
  const progressText = element("span", { class: "ws-export-progress-text" });
  const cancel = element("button", { type: "button", class: "ws-export-quiet" }, ["Cancel"]);
  cancel.addEventListener("click", () => {
    if (bound !== null) jobs.get(bound)?.stop.abort();
  });
  const idle = element("div", { class: "ws-export-actions" }, [source, copy, go]);
  const busy = element("div", { class: "ws-export-busy" }, [
    element("div", { class: "ws-export-progress" }, [progress, cancel]),
    progressText,
  ]);

  form.append(
    element("header", {}, [title, closer]),
    preview,
    kinds.field,
    lanes.field,
    sizeSlot,
    backdrops.field,
    advanced,
    facts,
    notes,
    idle,
    busy,
  );
  root.append(form);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (bound !== null) void start(bound);
  });
  root.addEventListener("beforetoggle", (event) => {
    // Both directions are handled as the browser is about to show or hide the
    // panel, in the same turn, so nothing reads a half-closed panel's state;
    // `toggle` comes a task later.
    // [source: https://html.spec.whatwg.org/multipage/popover.html#hide-popover-algorithm, "fire beforetoggle"]
    if ((event as ToggleEvent).newState === "closed") {
      const hadFocus = root.contains(document.activeElement);
      const was = release();
      // Focus goes back to what opened the panel, unless the reader put it somewhere else.
      if (was !== null && hadFocus) host.share(was)?.focus();
      return;
    }
    const id = pending;
    pending = null;
    const program = id === null ? null : host.program(id);
    if (id === null || program === null) {
      // Opened by something other than a card's press: there is nothing to export.
      event.preventDefault();
      return;
    }
    bound = id;
    lane = program.view;
    delete preview.dataset["drawn"];
    const share = host.share(id);
    share?.classList.add("ws-export-anchor");
    share?.setAttribute("aria-expanded", "true");
    render();
    // The browser focuses a popover's autofocus descendant as it shows it, in
    // the same turn, so the reader lands on the chosen format.
    // [source: https://html.spec.whatwg.org/multipage/popover.html#popover-focusing-steps]
    for (const [value, input] of kinds.inputs) input.autofocus = value === chosen.kind;
  });

  /** Let go of the card the panel was open for, answering which it was. */
  function release(): string | null {
    const was = bound;
    bound = null;
    for (const anchor of document.querySelectorAll(".ws-export-anchor")) anchor.classList.remove("ws-export-anchor");
    if (was !== null) host.share(was)?.setAttribute("aria-expanded", "false");
    return was;
  }

  /** The run's paces at the chosen speed, and its hold at that speed, under the policy given. */
  function paced(run: Run, choices: ExportChoices, settings: GrapherSettings): { readonly paces: Pace[]; readonly holdMs: number } {
    return { paces: atSpeed(run.paces, choices.speed), holdMs: settings.holdMs / choices.speed };
  }

  /** What the export would be, from the choices as they are now. */
  function planned(id: string): Planned | null {
    const run = host.run(id);
    if (run === null || lane !== "graph" && !host.blocksReady(id)) return null;
    const kind = chosen.kind;
    const size = chosen.sizes[kind];
    const background = chosen.backdrop === "transparent" ? TRANSPARENT : CANVAS_BG;
    const drawing = exportSize(run, lane, law());
    const output = outputSize(kind, drawing, size);
    if (kind === "gif") {
      const { frames, durationMs } = animationTiming(run, law());
      return { kind, view: lane, drawing, output, frames, durationMs, extension: "gif", background };
    }
    if (kind === "picture") {
      return { kind, view: lane, drawing, output, frames: 1, durationMs: 0, extension: chosen.pictureType, background };
    }
    const { paces, holdMs } = paced(run, chosen, law());
    const { durationMs, frames } = videoLength(paces, holdMs, chosen.endHold * 1000, chosen.fps);
    return { kind, view: lane, drawing, output, frames, durationMs, extension: containerOf(chosen.encoding).extension, background };
  }

  function videoPlan(plan: Planned, choices: ExportChoices, encoding = choices.encoding): VideoPlan {
    return {
      encoding,
      width: plan.output.width,
      height: plan.output.height,
      fps: choices.fps,
      quality: choices.quality,
      transparent: plan.background === TRANSPARENT,
    };
  }

  /**
   * Which encodings this browser cannot write at the planned size, and why.
   * Each is asked of the encoder once per size, quality, rate and alpha, and
   * the panel is drawn again when the answer comes.
   */
  function refusedEncodings(plan: Planned): { readonly refused: Map<string, string>; readonly asking: boolean } {
    const refused = new Map<string, string>();
    let asking = false;
    for (const encoding of VIDEO_ENCODINGS) {
      const asked = videoPlan(plan, chosen, encoding);
      if (asked.transparent && !keepsAlpha(encoding)) {
        refused.set(encoding, `${containerOf(encoding).extension.toUpperCase()} cannot carry transparency`);
        continue;
      }
      const key = JSON.stringify(asked);
      const known = encodable.get(key);
      if (known === undefined) {
        encodable.set(key, "asking");
        videoEncoder()
          .then((video) => video.writable(asked))
          .then(
            (can) => encodable.set(key, can),
            (error: unknown) => {
              encodable.delete(key);
              host.notice((error as Error).message, "error");
            },
          )
          .finally(() => render());
      }
      if (known === undefined || known === "asking") {
        if (encoding === chosen.encoding) asking = true;
      } else if (!known) {
        refused.set(encoding, `This browser cannot encode ${ENCODING_NAMES[encoding].label} at ${asked.width} × ${asked.height}`);
      }
    }
    return { refused, asking };
  }

  /** The size row for a kind: its presets, and Custom. */
  function sizeRow(kind: ExportKind): Segmented {
    if (sizes !== null && sizesFor === kind) return sizes;
    sizesFor = kind;
    sizes = segmented("size", "Size", [
      ...presetsOf(kind).map((preset) => ({ value: String(preset), label: presetName(kind, preset) })),
      { value: "custom", label: "Custom" },
    ], (value) => {
      if (value !== "custom") {
        sized(kind, { preset: Number(value) });
        return;
      }
      // Custom starts from the size the preset gave, so nothing changes until a width is typed.
      const plan = bound === null ? null : planned(bound);
      sized(kind, { width: plan === null ? 1280 : plan.output.width });
      width.focus();
      width.select();
    });
    sizes.field.append(custom);
    sizeSlot.replaceChildren(sizes.field);
    return sizes;
  }

  function render(): void {
    if (bound === null) return;
    const id = bound;
    const program = host.program(id);
    if (program === null) {
      close();
      return;
    }
    title.replaceChildren("Export ", element("span", { class: "ws-export-name" }, [program.name]));
    const job = jobs.get(id) ?? null;
    const plan = planned(id);
    const kind = chosen.kind;
    show(kinds, kind);
    show(lanes, lane);
    const size = chosen.sizes[kind];
    show(sizeRow(kind), "preset" in size ? String(size.preset) : "custom");
    custom.hidden = !("width" in size);
    if ("width" in size && document.activeElement !== width) width.value = String(size.width);
    show(backdrops, chosen.backdrop);

    // Advanced holds only what the chosen kind has.
    const rows: HTMLElement[] = [];
    let ready = plan !== null;
    let refusal: string | null = null;
    if (kind === "picture") {
      show(pictureTypes, chosen.pictureType);
      rows.push(pictureTypes.field);
    } else if (kind === "video" && plan !== null) {
      const { refused, asking } = refusedEncodings(plan);
      show(encodings, chosen.encoding, refused);
      show(rates, String(chosen.fps));
      show(qualities, chosen.quality);
      show(speeds, String(chosen.speed));
      show(holds, String(chosen.endHold));
      rows.push(encodings.field, rates.field, qualities.field, speeds.field, holds.field);
      refusal = refused.get(chosen.encoding) ?? null;
      ready &&= refusal === null && !asking;
    }
    advancedRows.replaceChildren(...rows);
    advanced.hidden = rows.length === 0;

    // What it will be, and anything the reader should know before it is made.
    const warned: string[] = [];
    if (plan === null) {
      facts.textContent = program.error !== null ? "The program did not run, so there is nothing to export." :
        host.run(id) !== null ? "Laying out the blocks…" : "Nothing to export until the program has run.";
    } else {
      const said = kind === "picture" && chosen.pictureType === "svg"
        ? [`opens at ${plan.output.width} × ${plan.output.height}`, "sharp at any size"]
        : [`${plan.output.width} × ${plan.output.height} px`];
      if (kind !== "picture") said.push(`${(plan.durationMs / 1000).toFixed(1)} s`, `${plan.frames} frames`);
      if (kind === "video") said.push(`${chosen.fps} fps`);
      facts.textContent = said.join(" · ");
      if (plan.background === TRANSPARENT) {
        warned.push("The drawing is coloured for a dark page, so it needs something dark behind it wherever it goes.");
        if (kind === "gif") warned.push("A GIF has one level of transparency, so the drawing's soft edges come out hard.");
        if (kind === "video") warned.push("Transparent video is WebM with an alpha channel: Chrome, Edge and Firefox show it, and Safari plays it without the transparency.");
      }
      if (refusal !== null) warned.push(`${refusal}. Choose another encoding or a smaller size.`);
    }
    notes.replaceChildren(...warned.map((line) => element("li", {}, [line])));

    // The drawing as it will be written, at the card's current drawing.
    const run = host.run(id);
    preview.classList.toggle("ws-export-clear", chosen.backdrop === "transparent");
    const drawn = `${lane} ${plan?.background} ${program.cursor}`;
    if (run === null || plan === null) {
      preview.replaceChildren();
      delete preview.dataset["drawn"];
    } else if (preview.dataset["drawn"] !== drawn) {
      preview.dataset["drawn"] = drawn;
      draw(preview, exportDrawing(run, program.cursor, lane, law(), {
        ...host.plate(id),
        background: plan?.background ?? CANVAS_BG,
        idPrefix: `${EXPORT_PANEL}-preview-`,
      }));
    }

    const extension = kind === "video" ? containerOf(chosen.encoding).extension : kind === "gif" ? "gif" : chosen.pictureType;
    const noun = FILE_NAMES[extension] ?? extension.toUpperCase();
    go.replaceChildren(icon("download", 15), element("span", {}, [`Export ${noun}`]));
    go.disabled = !ready || job !== null;
    copy.hidden = !(kind === "picture" && chosen.pictureType === "png");
    copy.disabled = plan === null || job !== null;
    idle.hidden = job !== null;
    busy.hidden = job === null;
    root.setAttribute("aria-busy", String(job !== null));
    if (job !== null) paintProgress(job);
  }

  function paintProgress(job: ExportJob): void {
    progress.max = Math.max(1, job.total);
    progress.value = job.done;
    const spent = performance.now() - job.started;
    const left = job.done > 0 ? (spent / job.done) * (job.total - job.done) : Number.NaN;
    progressText.textContent = job.total <= 1
      ? `Writing ${job.file}`
      : `Frame ${job.done} of ${job.total}${Number.isFinite(left) ? ` · about ${clock(left)} left` : ""}`;
  }

  /** The card's Share button shows how far its export has got, wherever the panel is. */
  function paintShare(id: string): void {
    const share = host.share(id);
    if (share === null) return;
    const job = jobs.get(id);
    share.classList.toggle("ws-exporting", job !== undefined);
    if (job === undefined) share.style.removeProperty("--done");
    else share.style.setProperty("--done", String(job.total === 0 ? 0 : job.done / job.total));
  }

  const painting = new Map<string, number>();
  /** Progress is painted at most once a display frame, however fast frames are drawn. */
  function progressed(id: string): void {
    if (painting.has(id)) return;
    painting.set(id, requestAnimationFrame(() => {
      painting.delete(id);
      const job = jobs.get(id);
      if (job !== undefined && bound === id) paintProgress(job);
      paintShare(id);
    }));
  }

  async function copyPicture(id: string): Promise<void> {
    const program = host.program(id);
    const run = host.run(id);
    const plan = planned(id);
    if (program === null || run === null || plan === null) return;
    const settings = host.settings();
    const svg = exportDrawing(run, program.cursor, plan.view, settings, { ...host.plate(id), background: plan.background });
    try {
      // Handed a promise, the item keeps the press's permission to write while the picture is drawn.
      await navigator.clipboard.write([new ClipboardItem({ "image/png": pictureOf(svg, plan.drawing, plan.output, plan.background) })]);
      host.notice(`Copied ${program.name} as a ${plan.output.width} × ${plan.output.height} picture`, "word");
    } catch (error) {
      host.notice(`${program.name}: the picture could not be copied (${(error as Error).message})`, "error");
    }
  }

  /** Make the export the panel describes, save it, and say so. */
  async function start(id: string): Promise<void> {
    const program = host.program(id);
    const run = host.run(id);
    const plan = planned(id);
    if (program === null || run === null || plan === null || jobs.has(id)) return;
    // Everything the export needs, fixed now: choices and settings made while it runs are for the next one.
    const choices = chosen;
    const settings = host.settings();
    const plate: Plate = { ...host.plate(id), background: plan.background };
    const file = fileName(program.name, plan.extension);
    const job: ExportJob = { file, done: 0, total: plan.frames, started: performance.now(), stop: new AbortController() };
    jobs.set(id, job);
    render();
    paintShare(id);
    const heard = (done: number, total: number): void => {
      job.done = done;
      job.total = total;
      progressed(id);
    };
    try {
      let blob: Blob;
      if (plan.kind === "picture") {
        const svg = exportDrawing(run, program.cursor, plan.view, settings, plate);
        blob = choices.pictureType === "svg"
          ? await vectorOf(svg, plan.drawing, plan.output)
          : await pictureOf(svg, plan.drawing, plan.output, plan.background);
        heard(1, 1);
      } else if (plan.kind === "gif") {
        const animation = scaledAnimation(animationOf(run, plan.view, settings, plate), plan.output.width / plan.drawing.width);
        if (!canvasHolds(animation)) {
          throw new RangeError(`this browser cannot draw a ${animation.width} × ${animation.height} frame; choose a smaller size`);
        }
        blob = await gifOf(animation, heard, job.stop.signal);
      } else {
        const { paces, holdMs } = paced(run, choices, settings);
        const frames = (function* drawn(): Generator<string> {
          let index = 0;
          for (const sample of videoSamples(paces, holdMs, choices.endHold * 1000, choices.fps)) {
            // Each frame names its ids apart, since a batch of frames shares one document.
            yield exportFrame(run, sample, plan.view, settings, { ...plate, idPrefix: `${plate.idPrefix ?? ""}v${index}-` });
            index += 1;
          }
        })();
        blob = await videoOf({ count: plan.frames, drawing: plan.drawing, background: plan.background, frames },
          videoPlan(plan, choices), heard, job.stop.signal);
      }
      save(blob, file);
      host.notice(`Saved ${file} · ${bytes(blob.size)}`, "word");
    } catch (error) {
      if ((error as Error).name === "AbortError") host.notice(`${program.name}: export cancelled, nothing saved`, "word");
      else host.notice(`${program.name}: ${(error as Error).message}`, "error");
    } finally {
      jobs.delete(id);
      const frame = painting.get(id);
      if (frame !== undefined) cancelAnimationFrame(frame);
      painting.delete(id);
      paintShare(id);
      if (bound === id) render();
    }
  }

  function close(): void {
    if (root.matches(":popover-open")) root.hidePopover();
  }

  function pressed(id: string): void {
    // The press opens the panel for this card, or closes it if it is already
    // open for this card; open for another, it closes now so the press opens
    // it again, for this one.
    if (bound !== null && bound !== id) close();
    pending = id;
  }

  return {
    element: root,
    pressed,
    close,
    openFor: () => bound,
    job: (id) => jobs.get(id) ?? null,
    refresh: render,
  };
}
