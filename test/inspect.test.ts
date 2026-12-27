import assert from "node:assert/strict";
import { test } from "node:test";
import { inspectHeaders, markdownReport, MAX_INPUT, type Report } from "../src/inspect.ts";
import { example, reviewExample } from "../src/examples.ts";

function good(input: unknown): Report {
  const r = inspectHeaders(input);
  assert.ok(r.ok, r.ok ? "" : r.error.message);
  return r.report;
}
function state(input: string, id: string) {
  return good(input).findings.find((f) => f.id === id)?.status;
}
function bad(input: unknown, code: string) {
  const r = inspectHeaders(input);
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.error.code, code);
}
test("valid policy, normalized names, status and clean report", () => {
  const r = good(example.replaceAll("\n", "\r\n"));
  assert.equal(r.headerCount, 6);
  assert.equal(r.statusCode, 200);
  assert.deepEqual(
    r.findings.map((f) => f.status),
    ["pass", "pass", "pass", "pass", "pass", "pass", "info"],
  );
  assert.equal(good("x-Test: value").statusCode, null);
});
test("input bounds and syntax", () => {
  bad(null, "type");
  bad("", "empty");
  bad(" ".repeat(MAX_INPUT + 1), "size");
  bad(Array.from({ length: 257 }, () => "X: a").join("\n"), "lines");
  bad("HTTP/2 200", "empty");
  bad("X bad: a", "syntax");
  bad("X", "syntax");
  bad("X: a\x00", "control");
  bad("X: a\rY: b", "control");
  bad("X: a\n\n<h1>Body</h1>", "multiple");
  bad("HTTP/2 301\nLocation: https://example.com\n\nHTTP/2 200\nX: a", "multiple");
  bad("X: a\nHTTP/2 200", "multiple");
  assert.equal(good("x: a\t b").headerCount, 1);
});
test("review example distinguishes report-only, missing, and review", () => {
  const r = good(reviewExample);
  assert.equal(r.statusCode, 200);
  for (const id of ["csp", "hsts", "nosniff"])
    assert.equal(r.findings.find((f) => f.id === id)?.status, "missing");
  for (const id of ["framing", "referrer", "cookies", "cors"])
    assert.equal(r.findings.find((f) => f.id === id)?.status, "review");
  assert.match(r.findings[0].detail, /Report-only/);
});
test("CSP checks effective script elements and attributes, unsafe and wildcard sources", () => {
  for (const policy of [
    "default-src *",
    "script-src 'self'; script-src-attr 'unsafe-inline'; object-src 'none'; base-uri 'self'",
    "default-src 'self'; script-src-elem https:; object-src 'none'; base-uri 'none'",
    "default-src 'self'; object-src *; base-uri *",
    "default-src 'self'; object-src 'none'; base-uri 'none'; script-src",
    "default-src 'self'; script-src *.example.org; object-src 'none'; base-uri 'none'",
  ])
    assert.equal(state("Content-Security-Policy: " + policy, "csp"), "review");
  assert.equal(
    state(
      "Content-Security-Policy: default-src 'self'; object-src 'none'; base-uri 'self'; script-src 'none'; script-src 'unsafe-inline'",
      "csp",
    ),
    "pass",
  );
  assert.equal(
    state(
      "Content-Security-Policy: default-src 'none'; base-uri 'none', default-src 'none'; base-uri 'none'",
      "csp",
    ),
    "pass",
  );
});
test("HSTS malformed, duplicate, short, sufficiently long", () => {
  for (const v of [
    "max-age=0",
    "max-age=abc",
    "includeSubDomains",
    "max-age=31536000; max-age=31536000",
    "max-age=99999999999999999",
  ])
    assert.equal(state("Strict-Transport-Security: " + v, "hsts"), "review");
  assert.equal(
    state('STRICT-TRANSPORT-SECURITY: MAX-AGE="31536000"; includeSubDomains', "hsts"),
    "pass",
  );
  assert.equal(
    state(
      "Strict-Transport-Security: max-age=31536000\nStrict-Transport-Security: max-age=0",
      "hsts",
    ),
    "review",
  );
});
test("framing and singleton duplicate detection", () => {
  assert.equal(
    state("Content-Security-Policy: frame-ancestors https://example.com", "framing"),
    "review",
  );
  assert.equal(state("X-Frame-Options: SAMEORIGIN", "framing"), "pass");
  assert.equal(state("X-Frame-Options: DENY\nX-Frame-Options: SAMEORIGIN", "framing"), "review");
  const r = good("X-Content-Type-Options: nosniff\nx-content-type-options: nosniff");
  assert.equal(r.findings.find((f) => f.id === "nosniff")?.status, "review");
  assert.deepEqual(r.duplicates, ["x-content-type-options"]);
  assert.equal(r.findings.at(-1)?.id, "duplicates");
  assert.equal(state("Referrer-Policy: no-referrer", "referrer"), "pass");
});
test("cookies preserve lines; redact name, value, host and arbitrary header", () => {
  const secret = "VERY_PRIVATE_TOKEN_VALUE",
    name = "private-cookie-name",
    url = "private-host.invalid";
  const r = good(
    `Set-Cookie: ${name}=${secret}; Secure; HttpOnly; SameSite=None; Expires=Wed, 21 Oct 2030 07:28:00 GMT\nSet-Cookie: other=${secret}; SameSite=Strict\nLocation: https://${url}\nAuthorization: Bearer ${secret}`,
  );
  assert.deepEqual(r.duplicates, []);
  assert.equal(r.findings.find((f) => f.id === "cookies")?.status, "review");
  const text = markdownReport(r);
  for (const s of [secret, name, url]) assert.ok(!text.includes(s));
  assert.match(text, /HTTP status: not supplied/);
  assert.equal(state("Set-Cookie: broken", "cookies"), "review");
  assert.equal(state("Set-Cookie: a=b; Secure; HttpOnly; SameSite=Strict", "cookies"), "pass");
  assert.equal(state("X: y", "cookies"), "info");
});
test("CORS requires context, no remote request or vulnerability verdict", () => {
  const r = good("Access-Control-Allow-Origin: *\nAccess-Control-Allow-Credentials: true");
  assert.match(r.findings.find((f) => f.id === "cors")!.detail, /not accepted/);
  assert.equal(state("Access-Control-Allow-Origin: *", "cors"), "review");
  assert.equal(state("Access-Control-Allow-Origin: https://example.com", "cors"), "review");
  assert.equal(state("Access-Control-Allow-Credentials: true", "cors"), "review");
  assert.equal(state("X: y", "cors"), "info");
});
test("malicious markup is data and cannot leak into report", () => {
  const r = good(
    "X-Custom: <img src=x onerror=alert(1)>\nContent-Security-Policy: script-src https://private.test/; base-uri 'none'",
  );
  assert.ok(!markdownReport(r).includes("<img"));
  assert.ok(!markdownReport(r).includes("private.test"));
});
