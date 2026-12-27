import assert from "node:assert/strict";
const base = process.argv[2] ?? process.env.BASE_URL;
if (!base || !/^https?:\/\//.test(base))
  throw new Error("Usage: npm run smoke -- https://your-site.example");
const url = new URL(base);
const request = (path) =>
  fetch(new URL(path, url), { signal: AbortSignal.timeout(15000), redirect: "manual" });
const checks = [
  ["/", 200, "text/html"],
  ["/health.json", 200, "application/json"],
  ["/favicon.svg", 200, "image/svg+xml"],
  ["/__headerlens-not-a-route", 404, "text/html"],
];
for (const [path, expected, type] of checks) {
  const r = await request(path);
  assert.equal(r.status, expected, path);
  assert.ok(r.headers.get("content-type")?.includes(type), `content type: ${path}`);
  for (const [h, value] of [
    ["content-security-policy", "connect-src 'self'"],
    ["strict-transport-security", "max-age=31536000"],
    ["x-content-type-options", "nosniff"],
    ["referrer-policy", "no-referrer"],
    ["x-frame-options", "DENY"],
  ])
    assert.ok(r.headers.get(h)?.includes(value), `Missing ${h} on ${path}`);
  if (path === "/health.json") assert.equal((await r.json()).status, "ok");
  if (path === "/") {
    const body = await r.text();
    assert.match(body, /HeaderLens/);
    const assets = [...body.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
    assert.ok(assets.length >= 2, "compiled JS and CSS linked");
    for (const asset of assets) {
      const ar = await request(asset);
      assert.equal(ar.status, 200);
      assert.match(ar.headers.get("cache-control") ?? "", /immutable/);
    }
  }
  console.log(JSON.stringify({ event: "smoke_pass", route: path, status: expected }));
}
