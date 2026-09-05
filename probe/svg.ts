// Every corpus program drawn as SVG, from the TypeScript.
import { readFileSync } from "node:fs";
import { open } from "../src/engine.js";
import { programForms } from "../src/serialize.js";
import { graphSvg } from "../src/graph.js";

const engine = await open();
for (const path of process.argv.slice(2)) {
  const forms = programForms(engine, readFileSync(path, "utf8"));
  console.log(JSON.stringify({ svg: graphSvg(forms.map((form) => form.atom)) }));
}
engine.dispose();
