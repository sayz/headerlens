import { build } from "esbuild";
import { readFile, writeFile, cp, rm, mkdir } from "node:fs/promises";
import path from "node:path";
await rm("dist", { recursive: true, force: true });
await mkdir("dist/assets", { recursive: true });
await cp("public", "dist", { recursive: true });
const output = await build({
  entryPoints: ["src/main.ts"],
  outdir: "dist/assets",
  entryNames: "app-[hash]",
  assetNames: "[name]-[hash]",
  bundle: true,
  minify: true,
  target: "es2022",
  format: "esm",
  metafile: true,
  legalComments: "none",
});
const assets = Object.keys(output.metafile.outputs);
const js = assets.find((p) => p.endsWith(".js")),
  css = assets.find((p) => p.endsWith(".css"));
if (!js || !css) throw new Error("Missing compiled JS or CSS");
const html = (await readFile("index.html", "utf8"))
  .replace("</head>", '<link rel="stylesheet" href="/assets/' + path.basename(css) + '">\n</head>')
  .replace("/src/main.ts", "/assets/" + path.basename(js));
await writeFile("dist/index.html", html);
console.log(
  JSON.stringify({
    event: "build",
    assets,
    bytes: Object.values(output.metafile.outputs).reduce((a, v) => a + v.bytes, 0),
  }),
);
