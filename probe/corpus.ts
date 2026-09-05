// The corpus index, from the TypeScript.
import { open } from "../src/engine.js";
import { scan } from "../src/corpus.js";
const engine = await open();
const found = await scan(engine, process.argv[2] as string);
console.log(JSON.stringify({
  count: found.length,
  examples: found.map((e) => ({
    slug: e.slug, chapter: e.chapter, name: e.name,
    heads: [...e.heads], refusal: e.refusal,
  })),
}));
engine.dispose();
