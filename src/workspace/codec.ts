/** Purpose: carry plain workspace records and interned atoms across a worker boundary.
 * Guarantees: atoms use TSMeTTa's flat codec, preserving numeric kinds and deep terms.
 * [source: tsmetta@0.0.1-alpha.1 dist/wire.js encodeEngine/decodeEngine; commit=f5c62c268702fa2f1a5349a2b5218b9e7edee350]
 * Fails when: an atom holds a nonportable host object; the upstream codec names it.
 */
import { Atom } from "tsmetta";
import { encodeEngine, decodeEngine } from "tsmetta/wire";
import { ProgressCurve, SettleCurve } from "../motion.js";

export interface Packet { readonly atoms: readonly unknown[][]; readonly data: unknown }

/** Record depth is schema-bounded; atom depth lives in flat token arrays.
 * Time and space: O(R + A), R record entries, A tokens in distinct atom roots.
 */
function records(value: unknown, atom: (value: unknown) => unknown): unknown {
  const replaced = atom(value);
  if (replaced !== value) return replaced;
  if (Array.isArray(value)) return value.map((one) => records(one, atom));
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, one]) => [key, records(one, atom)]));
  }
  return value;
}

export function pack(value: unknown): Packet {
  const atoms: unknown[][] = [];
  const ids = new Map<Atom, number>();
  const data = records(value, (one) => {
    if (one instanceof ProgressCurve || one instanceof SettleCurve) {
      return { $curve: one instanceof ProgressCurve ? "progress" : "settle", samples: one.samples };
    }
    if (!(one instanceof Atom)) return one;
    let id = ids.get(one);
    if (id === undefined) { id = atoms.length; ids.set(one, id); atoms.push(encodeEngine(one)); }
    return { $atom: id };
  });
  return { atoms, data };
}

export function unpack(packet: Packet): unknown {
  const atoms = packet.atoms.map((tokens) => decodeEngine(tokens, {}));
  return records(packet.data, (one) => {
    if (one === null || typeof one !== "object") return one;
    if ("$curve" in one && "samples" in one) {
      const samples = one.samples as number[];
      if (one.$curve === "progress") return new ProgressCurve(samples);
      if (one.$curve === "settle") return new SettleCurve(samples);
      throw new RangeError("invalid worker motion curve");
    }
    if (!("$atom" in one)) return one;
    const atom = atoms[Number(one.$atom)];
    if (atom === undefined) throw new RangeError("invalid worker atom reference");
    return atom;
  });
}
