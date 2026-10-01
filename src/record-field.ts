/**
 * Purpose: project native occurrence lifetimes into each frame's stored field.
 * Guarantees: fields advance through the same run's mutation IDs; equal stored
 * atoms retain separate occurrence keys. No expression is evaluated to read a field
 * [source 2026-09-29T08:04:09+10:00: src/record-field.ts:RecordedField].
 * Decides: show the program's space and the fullest remaining spaces, at most
 * FIELD_SPACES, with the newest FIELD_LIMIT occurrences of each. Occurrences
 * referenced by the run remain visible regardless of background limits or
 * hidden-store policy, and local-space aliases never collapse their owners.
 * What the engine's specializer stores, a residue's equation or its type
 * declaration, is never shown, referenced or not, so a space shows what the
 * program wrote; the engine's type lookups read a residue's declaration, which
 * kept it on view as a second declaration of the function it specializes.
 * [source 2026-09-29T06:24:56+10:00: record-storage.ts native_rows/storage_changed;
 * record-run.ts recordedReferences; reduction.ts selfForRecord]
 */
import { Expression, byCodePoint, type Atom } from "tsmetta";
import { ANALYSIS_SPACE } from "./analysis.js";
import { canonicalAtom } from "./canonical.js";
import type { Closures } from "./closures.js";
import { text } from "./engine.js";
import { recordedReferences, type RecordedEvent } from "./record-run.js";
import type { RecordedProgram } from "./record-program.js";
import { selfForRecord, type RecordedSpace } from "./reduction.js";
import { DIRECTIVE_SPACE, splitDirectives } from "./serialize.js";

export const FIELD_LIMIT = 32;
export const FIELD_SPACES = 4;
export const LIBRARY_SPACE = "&metta";
export type FieldEntry = readonly [key: string, atom: Atom, space: string];
export type RecordedStore = readonly (readonly [string, readonly (readonly [Atom, Atom])[]])[];

/** Engine implementation stores are excluded from unrelated background context. */
export function isInfrastructure(name: string): boolean {
  return name === LIBRARY_SPACE || name === "&catalogs" || name === ANALYSIS_SPACE;
}

interface Occurrence { readonly atom: Atom; readonly order: number }

export class RecordedField {
  readonly #spaces = new Map<string, Map<string, Occurrence>>();
  readonly #own: string;
  readonly #root: string;
  readonly self: RecordedSpace;
  readonly #keys = new Map<string, number>();
  readonly #closures: Closures;
  readonly #named: ReadonlyMap<string, string>;
  readonly #events: readonly RecordedEvent[];
  #cursor = 0;
  #view: readonly FieldEntry[] | null = null;
  readonly #generated = new Set<string>();
  readonly #required = new Set<string>();
  readonly #requiredSpaces = new Set<string>();

  constructor(record: Pick<RecordedProgram, "stores" | "events" | "space" | "self">, closures: Closures, named: ReadonlyMap<string, string>) {
    this.#own = record.space.name;
    this.#root = record.self.name;
    this.self = selfForRecord(record.space, record.self, record.events);
    this.#closures = closures;
    this.#named = named;
    this.#events = record.events;
    for (const [space, token] of recordedReferences(record.events)) {
      this.#required.add(this.#key(text(space), token));
      this.#requiredSpaces.add(text(space));
    }
    for (const event of record.events) if (event.kind === "spelling") this.#generated.add(text(event.name));
    for (const [name, rows] of record.stores) {
      if (this.#hidden(name) && !this.#requiredSpaces.has(name)) continue;
      this.#spaces.set(name, new Map());
      for (const [atom, token] of rows) this.#store(name, atom, token);
    }
  }

  #hidden(name: string): boolean {
    return isInfrastructure(name) || name === DIRECTIVE_SPACE || (this.#own !== this.#root && name === this.#root);
  }

  #key(space: string, token: Atom): string { return JSON.stringify([space, text(token)]); }

  #store(space: string, atom: Atom, token: Atom): void {
    const key = this.#key(space, token);
    if (!this.#required.has(key) && (this.#hidden(space) ||
      splitDirectives([{ atom, source: "", bang: false }]).content.length === 0)) return;
    let order = this.#keys.get(key);
    if (order === undefined) { order = this.#keys.size; this.#keys.set(key, order); }
    const rows = this.#spaces.get(space) ?? new Map<string, Occurrence>();
    rows.set(key, { atom, order });
    this.#spaces.set(space, rows);
  }

  /** A monotone event cursor costs O(E) across the run, not O(E) per frame. */
  at(moment: number): readonly FieldEntry[] {
    while (this.#cursor < this.#events.length && this.#events[this.#cursor]!.id <= moment) {
      const event = this.#events[this.#cursor++]!;
      if ((event.kind === "added" || event.kind === "removed") && event.term instanceof Expression) {
        this.#view = null;
        const [owner, atom, token] = event.term.items;
        if (owner === undefined || atom === undefined || token === undefined) throw new Error(`incomplete stored occurrence event ${event.id}`);
        const space = text(owner);
        if (event.kind === "added") this.#store(space, atom, token);
        else this.#spaces.get(space)?.delete(this.#key(space, token));
      }
    }
    if (this.#view !== null) return this.#view;
    const names = [...this.#spaces.keys()].sort(byCodePoint);
    const room = FIELD_SPACES - Number(names.includes(this.#own));
    const others = names.filter(name => name !== this.#own && !this.#hidden(name)).sort((a, b) =>
      this.#spaces.get(b)!.size - this.#spaces.get(a)!.size ||
      byCodePoint(this.#named.get(a) ?? a, this.#named.get(b) ?? b));
    const shown = new Set([this.#own, ...others.slice(0, room), ...this.#requiredSpaces]);
    const field: FieldEntry[] = [];
    for (const name of names) {
      if (!shown.has(name)) continue;
      const all = [...this.#spaces.get(name)!].sort(([, a], [, b]) => a.order - b.order);
      const rows = all.filter(([key], index) => this.#required.has(key) ||
        (!this.#hidden(name) && index >= all.length - FIELD_LIMIT));
      for (const [, { atom, order }] of rows) {
        if (atom instanceof Expression && ["=", ":"].includes(text(atom.items[0]))) {
          const declared = atom.items[1];
          const head = declared instanceof Expression ? declared.items[0] : declared;
          if (head !== undefined && this.#generated.has(text(head))) continue;
        }
        const drawn = canonicalAtom(this.#closures.drawn(atom));
        field.push([`s${order}:${text(drawn)}`, drawn, name === this.#own ? this.self.name : name]);
      }
    }
    return this.#view = field;
  }
}
