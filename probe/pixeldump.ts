// One frame's raw RGBA from the TypeScript's resvg.
import { readFileSync, writeFileSync } from "node:fs";
import { nodeSvgRasterizer } from "../src/raster.js";
const svg = (JSON.parse(readFileSync(process.argv[2] as string, "utf8")) as string[])[0] as string;
const rasterize = await nodeSvgRasterizer();
writeFileSync(process.argv[3] as string, await rasterize(svg, 800, 440, "#1b1d23"));
