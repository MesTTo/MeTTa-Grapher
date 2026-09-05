import { completionsFor } from "../src/completions.js";
const out: Record<string, string[]> = {};
for (const prefix of ["le","let","if","col","sup","a","sp","xyz","&","=","ma","get","ATOM","+","not","st"]) {
  for (const limit of [1, 3, 9]) {
    out[`${prefix}/${limit}`] = completionsFor(prefix, { limit });
    out[`${prefix}/${limit}+names`] = completionsFor(prefix, {
      limit, names: ["fact", "factorial", "myState", "let-me"],
    });
  }
}
console.log(JSON.stringify(out));
