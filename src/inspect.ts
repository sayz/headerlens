/** Pure, bounded, side-effect-free analysis. No network or storage. */
export type Status = "pass" | "review" | "missing" | "info";
export interface Finding {
  id: string;
  title: string;
  status: Status;
  detail: string;
  action: string;
}
export interface Report {
  findings: Finding[];
  headerCount: number;
  statusCode: number | null;
  duplicates: string[];
}
export type Result =
  { ok: true; report: Report } | { ok: false; error: { code: string; message: string } };
export const MAX_INPUT = 32_768;
const MAX_LINES = 256;
const TOKEN = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;
const STATUS = /^HTTP\/\d(?:\.\d)?\s+([1-5]\d{2})(?:\s+.*)?$/i;
type Fields = Map<string, string[]>;

function fail(code: string, message: string): Result {
  return { ok: false, error: { code, message } };
}
function finding(
  id: string,
  title: string,
  status: Status,
  detail: string,
  action: string,
): Finding {
  return { id, title, status, detail, action };
}
function parsePolicies(values: string[]): Map<string, string[]>[] {
  return values
    .flatMap((v) => v.split(","))
    .map((policy) => {
      const parts = new Map<string, string[]>();
      for (const entry of policy.split(";")) {
        const [name, ...tokens] = entry.trim().split(/\s+/);
        if (name && !parts.has(name.toLowerCase())) parts.set(name.toLowerCase(), tokens);
      }
      return parts;
    });
}
function csp(fields: Fields): Finding {
  const values = fields.get("content-security-policy") ?? [];
  if (!values.length) {
    return finding(
      "csp",
      "Content Security Policy",
      "missing",
      fields.has("content-security-policy-report-only")
        ? "Report-only policy is present; it does not enforce restrictions."
        : "No enforcing CSP header found.",
      "Start with report-only, then enforce a policy tailored to the application.",
    );
  }
  const policies = parsePolicies(values);
  const issues = new Set<string>();
  for (const p of policies) {
    const source = p.get("script-src-elem") ?? p.get("script-src") ?? p.get("default-src");
    const attr = p.get("script-src-attr") ?? p.get("script-src") ?? p.get("default-src");
    if (!source?.length || !attr?.length) issues.add("script sources are not explicitly bounded");
    for (const token of [...(source ?? []), ...(attr ?? [])]) {
      const t = token.toLowerCase();
      if (
        ["*", "'unsafe-inline'", "'unsafe-eval'", "data:", "http:", "https:"].includes(t) ||
        t.includes("*") ||
        t.endsWith(":")
      )
        issues.add("broad or unsafe script source");
    }
    const object = p.get("object-src") ?? p.get("default-src");
    if (!object?.length || object.some((t) => t !== "'none'"))
      issues.add("object-src is not explicitly disabled");
    const base = p.get("base-uri");
    if (!base?.length || base.some((t) => !["'none'", "'self'"].includes(t)))
      issues.add("base-uri is absent or not restrictive");
  }
  return finding(
    "csp",
    "Content Security Policy",
    issues.size ? "review" : "pass",
    issues.size
      ? `Review: ${[...issues].join("; ")}. Multiple policies may restrict one another.`
      : "Enforcing policy includes bounded script and object sources and base-uri.",
    "Validate actual enforcement in the browser. A nonce or hash is preferable to allowing inline scripts; this is a heuristic, not a CSP validator.",
  );
}
function hsts(fields: Fields): Finding {
  const v = fields.get("strict-transport-security") ?? [];
  if (!v.length)
    return finding(
      "hsts",
      "Strict Transport Security",
      "missing",
      "No HSTS header found.",
      "For HTTPS-only deployments, evaluate a suitable max-age. Roll out includeSubDomains cautiously.",
    );
  const directives = v[0].split(";").map((x) => x.trim());
  const ageParts = directives.filter((x) => /^max-age\s*=/i.test(x));
  const match = ageParts[0]?.match(/^max-age\s*=\s*"?([0-9]+)"?$/i);
  const age = match ? Number(match[1]) : NaN;
  const valid =
    v.length === 1 && ageParts.length === 1 && Number.isSafeInteger(age) && age >= 31_536_000;
  return finding(
    "hsts",
    "Strict Transport Security",
    valid ? "pass" : "review",
    valid
      ? "A single HSTS policy has max-age of at least one year."
      : "Absent, duplicate, invalid or short max-age; review the rollout policy.",
    "HSTS only takes effect over HTTPS. Check subdomain readiness before adding includeSubDomains or preload.",
  );
}
function framing(fields: Fields): Finding {
  const policies = parsePolicies(fields.get("content-security-policy") ?? []);
  const frame = policies.flatMap((p) =>
    p.get("frame-ancestors") ? [p.get("frame-ancestors")!] : [],
  );
  if (frame.length) {
    const bounded = frame.every(
      (s) => s.length > 0 && s.every((t) => ["'none'", "'self'"].includes(t.toLowerCase())),
    );
    return finding(
      "framing",
      "Frame embedding",
      bounded ? "pass" : "review",
      bounded
        ? "Restrictive frame-ancestors directive present."
        : "frame-ancestors allows or contains other sources.",
      "Review permitted framing origins; use 'none' or 'self' where appropriate.",
    );
  }
  const xfo = fields.get("x-frame-options") ?? [];
  if (!xfo.length)
    return finding(
      "framing",
      "Frame embedding",
      "missing",
      "Neither enforcing frame-ancestors nor X-Frame-Options found.",
      "Set CSP frame-ancestors and consider X-Frame-Options for legacy clients.",
    );
  const valid = xfo.length === 1 && ["DENY", "SAMEORIGIN"].includes(xfo[0].trim().toUpperCase());
  return finding(
    "framing",
    "Frame embedding",
    valid ? "pass" : "review",
    valid
      ? "Recognized single X-Frame-Options value."
      : "Conflicting or unsupported X-Frame-Options value.",
    "Prefer CSP frame-ancestors; check intended embedding.",
  );
}
function simple(
  fields: Fields,
  id: string,
  title: string,
  header: string,
  accepted: string[],
  action: string,
): Finding {
  const values = fields.get(header) ?? [];
  if (!values.length) return finding(id, title, "missing", "Header not present.", action);
  const valid = values.length === 1 && accepted.includes(values[0].trim().toLowerCase());
  return finding(
    id,
    title,
    valid ? "pass" : "review",
    valid ? "Recognized restrictive value." : "Unrecognized, permissive or repeated value.",
    action,
  );
}
function cookies(fields: Fields): Finding {
  const values = fields.get("set-cookie") ?? [];
  if (!values.length)
    return finding(
      "cookies",
      "Cookie attributes",
      "info",
      "No Set-Cookie headers in this response.",
      "Inspect actual authenticated responses if cookies are used.",
    );
  let missingSecure = 0,
    missingHttpOnly = 0,
    missingSameSite = 0,
    noneWithoutSecure = 0,
    malformed = 0;
  for (const value of values) {
    const [pair, ...attrs] = value.split(";");
    if (!pair.includes("=") || !TOKEN.test(pair.slice(0, pair.indexOf("=")).trim())) malformed++;
    const a = new Map(
      attrs.map((attr) => {
        const [name, ...parts] = attr.trim().split("=");
        return [name.toLowerCase(), parts.join("=").trim().toLowerCase()];
      }),
    );
    if (!a.has("secure")) missingSecure++;
    if (!a.has("httponly")) missingHttpOnly++;
    if (!["lax", "strict", "none"].includes(a.get("samesite") ?? "")) missingSameSite++;
    if (a.get("samesite") === "none" && !a.has("secure")) noneWithoutSecure++;
  }
  const problems = [
    missingSecure && `${missingSecure} without Secure`,
    missingHttpOnly && `${missingHttpOnly} without HttpOnly`,
    missingSameSite && `${missingSameSite} without explicit valid SameSite`,
    noneWithoutSecure && `${noneWithoutSecure} SameSite=None without Secure`,
    malformed && `${malformed} malformed cookie pairs`,
  ].filter(Boolean);
  return finding(
    "cookies",
    "Cookie attributes",
    problems.length ? "review" : "pass",
    problems.length
      ? `${values.length} Set-Cookie line(s): ${problems.join("; ")}. Values and names are never included in the report.`
      : `${values.length} Set-Cookie line(s) include Secure, HttpOnly and an explicit SameSite mode.`,
    "Apply Secure and HttpOnly to session cookies where possible. Choose SameSite for the actual login/cross-site flow; not every cookie is sensitive.",
  );
}
function cors(fields: Fields): Finding {
  const origins = fields.get("access-control-allow-origin") ?? [];
  const credential = fields.get("access-control-allow-credentials") ?? [];
  if (!origins.length && !credential.length)
    return finding(
      "cors",
      "Cross-origin access",
      "info",
      "No CORS allow headers in this response.",
      "No conclusion about other paths or preflight responses.",
    );
  const broad = origins.includes("*");
  const creds = credential.some((x) => x.trim().toLowerCase() === "true");
  return finding(
    "cors",
    "Cross-origin access",
    "review",
    broad && creds
      ? "Wildcard origin with credentials is not accepted by browsers for credentialed CORS."
      : broad
        ? "Wildcard origin is present; verify this response is intended to be public."
        : "CORS headers present. A single response cannot establish origin validation.",
    "Inspect preflight and allowlist handling on authorized endpoints. This tool does not send requests.",
  );
}
export function inspectHeaders(input: unknown): Result {
  if (typeof input !== "string") return fail("type", "Paste response headers as text.");
  if (input.length > MAX_INPUT)
    return fail("size", `Input exceeds ${MAX_INPUT.toLocaleString("en-US")} characters.`);
  if (/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(input))
    return fail("control", "Input contains a disallowed control character.");
  if (!input.trim()) return fail("empty", "Paste at least one response header.");
  const lines = input.replace(/\r\n/g, "\n").trim().split("\n");
  if (lines.length > MAX_LINES) return fail("lines", "Maximum 256 lines.");
  const fields: Fields = new Map();
  let count = 0,
    statusCode: number | null = null,
    ended = false;
  for (const [i, line] of lines.entries()) {
    if (/[\x00-\x08\x0A-\x1F\x7F]/.test(line.replace(/\t/g, "")))
      return fail("control", `Control character on line ${i + 1}.`);
    if (!line.trim()) {
      ended = true;
      continue;
    }
    if (ended)
      return fail(
        "multiple",
        "Paste one response header block only; remove the response body or earlier redirect blocks.",
      );
    const status = line.match(STATUS);
    if (status) {
      if (i !== 0 || statusCode !== null)
        return fail("multiple", "Paste only the final HTTP response header block.");
      statusCode = Number(status[1]);
      continue;
    }
    const colon = line.indexOf(":");
    if (colon <= 0 || !TOKEN.test(line.slice(0, colon)))
      return fail(
        "syntax",
        `Invalid header line ${i + 1}. Use Name: value, with an optional HTTP status line.`,
      );
    const name = line.slice(0, colon).toLowerCase();
    const value = line.slice(colon + 1).trim();
    const list = fields.get(name) ?? [];
    list.push(value);
    fields.set(name, list);
    count++;
  }
  if (!count) return fail("empty", "No response headers found.");
  const duplicates = [...fields.entries()]
    .filter(([name, v]) => name !== "set-cookie" && v.length > 1)
    .map(([name]) => name);
  const findings = [
    csp(fields),
    hsts(fields),
    framing(fields),
    simple(
      fields,
      "nosniff",
      "MIME sniffing",
      "x-content-type-options",
      ["nosniff"],
      "Set X-Content-Type-Options: nosniff and serve correct Content-Type values.",
    ),
    simple(
      fields,
      "referrer",
      "Referrer policy",
      "referrer-policy",
      ["no-referrer", "same-origin", "strict-origin", "strict-origin-when-cross-origin"],
      "Choose an explicit privacy-preserving Referrer-Policy suited to your navigation.",
    ),
    cookies(fields),
    cors(fields),
  ];
  if (duplicates.length)
    findings.push(
      finding(
        "duplicates",
        "Repeated headers",
        "info",
        `${duplicates.length} header name(s) occur more than once. Some repeatable fields are legitimate.`,
        "Inspect repeated singleton headers and HTTP field combination semantics.",
      ),
    );
  return { ok: true, report: { findings, headerCount: count, statusCode, duplicates } };
}
/** Sanitized report: no raw field values, host, cookie names or pasted content. */
export function markdownReport(report: Report): string {
  const lines = [
    "# HeaderLens review",
    "",
    `Headers inspected: ${report.headerCount}`,
    `HTTP status: ${report.statusCode ?? "not supplied"}`,
    "",
    "Not a penetration test or compliance certification. Review is context-dependent.",
    "",
  ];
  for (const f of report.findings)
    lines.push(`## ${f.title} — ${f.status.toUpperCase()}`, f.detail, f.action, "");
  return lines.join("\n");
}
