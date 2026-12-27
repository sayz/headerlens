# HeaderLens design

## Architecture

Browser → Cloudflare global static asset cache → HTML, CSS, JS, icon and static health document. Analysis happens entirely inside the browser. The bundle contains no dependency runtime, remote fetch, analytics, upload, form action or local storage. The CSP prohibits cross-origin connections. Same-origin static metadata remains readable for discoverability audits; app code does not initiate any network request after load, verified in browser tests. src/inspect.ts is a pure module; the UI renders derived text via DOM textContent, not HTML. public/_headers applies response headers to Cloudflare static assets. Fingerprinted JS/CSS are immutable-cacheable.

## Data and API contract

inspectHeaders(input: unknown): Result accepts a string of at most 32,768 characters, at most 256 lines, and exactly one response block with an optional HTTP status line. Returns either object {ok:true, report:{findings, headerCount, statusCode, duplicates}} (in-memory only) or {ok:false,error:{code,message}}. A finding has id, title, status (pass/review/missing/info), detail and action. markdownReport(report) produces a value-free report. Duplicate field names are retained in the local typed result but never shown or exported; only the count is included. No request data is sent to a remote API.

- GET / → 200 HTML.
- GET /health.json → 200 JSON with static version.
- GET /favicon.svg, /assets/* → 200 known assets.
- GET /robots.txt, /llms.txt, /.well-known/ai-catalog.json, /.well-known/ard.json and /result-schema.json → static discovery and local function contract. No remotely callable tool.
- Unknown path → 404. No SPA fallback.
- No data submission or application server. No persisted records. Input disappears on reload (the browser may independently restore its own form/session state).

## Budget (official documentation checked 2026-12-27)

| Item                           |                                                Expected use | Free limit / behavior                                     |
| ------------------------------ | ----------------------------------------------------------: | --------------------------------------------------------- |
| Static HTTP requests           |                         ~5 per cold page; repeat cache hits | Free and unlimited; no Worker-script invocations          |
| Worker dynamic requests/CPU    |                                                    0 / 0 ms | 100,000/day and 10 ms per invocation, not used            |
| Static assets                  | ~12 files, target <40 KB total; actual build recorded in QA | 20,000 files/Worker version, 25 MiB/file                  |
| Storage / database / compute   |                               0 DB, KV, R2, Durable Objects | None provisioned; assets storage has no extra cost        |
| Worker slots                   |                                               1 new project | 100 per Free account                                      |
| Workers Builds (if integrated) |                          ≤10 changes/month × 3 min = 30 min | 3,000 min/month; builds stop at free quota                |
| GitHub Actions                 |                 ~2–4 min per change, standard public runner | Public repository standard runners free; no large runners |

Sources: [Static assets billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/), [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [Builds limits](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/), [GitHub billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions).

## Abuse protection and security

No server execution means requests cannot drain dynamic Workers or DB quota; edge caching, immutable hashed assets, and 404 handling avoid heavy origin work. Input length/line caps bound browser memory and parsing work. The tool cannot perform SSRF, scanning or outbound header requests. A report excludes names and values of cookies, credentials, raw CSP tokens and header values. No structured application telemetry as it would undermine privacy; build, CI and smoke logs are structured JSON containing only known route/status/viewport, never user input.

## Failure modes

- Invalid or multiple responses: error code and readable remediation, discard stale output, focus input.
- Unrecognized CSP and header implications: conservative heuristic and review note; not proof of vulnerability.
- Clipboard unavailable: sanitized Markdown file downloads instead.
- JS disabled: inspection unavailable; static instructions remain. Cloudflare quota cannot bill dynamic compute (none). Failed CI prevents release; Cloudflare version rollback keeps existing project intact.
- Shared proxy/CDN may add headers and non-HTTPS responses do not establish HSTS efficacy. Inspect authorized final GET/authenticated flows separately.
