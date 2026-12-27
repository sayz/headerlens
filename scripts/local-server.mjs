import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".txt": "text/plain; charset=utf-8",
};
const rules = (await readFile("dist/_headers", "utf8")).split("\n");
const headers = {};
for (const line of rules) {
  if (line === "/assets/*") break;
  if (line.startsWith("  ")) {
    const i = line.indexOf(":");
    headers[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
}
const server = http.createServer(async (req, res) => {
  let path = new URL(req.url ?? "/", "http://localhost").pathname;
  if (path === "/") path = "/index.html";
  let code = 200,
    bytes;
  if (!/^\/[a-zA-Z0-9_./-]+$/.test(path) || path.includes("..") || path.startsWith("/_")) {
    path = "/404.html";
    code = 404;
  }
  try {
    bytes = await readFile(join("dist", path));
  } catch {
    path = "/404.html";
    bytes = await readFile("dist/404.html");
    code = 404;
  }
  res.writeHead(code, {
    ...headers,
    "Content-Type": types[extname(path)] ?? "application/octet-stream",
    ...(path.startsWith("/assets/")
      ? { "Cache-Control": "public, max-age=31536000, immutable" }
      : {}),
  });
  res.end(req.method === "HEAD" ? undefined : bytes);
});
server.listen(Number(process.env.PORT ?? 4173), "127.0.0.1", () =>
  console.log("HeaderLens local test server ready"),
);
