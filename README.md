# HeaderLens

**Private HTTP response header review, locally in your browser.**

[Live tool](https://headerlens.ben-ba7.workers.dev/) · [Design](docs/DESIGN.md) · [Decisions](docs/DECISIONS.md)

Paste a single HTTP response header block, inspect its security-related fields and copy a sanitized Markdown report. No URL scanning, uploads, analytics or user accounts. No overall security score: each finding is an actionable indicator, not a vulnerability or compliance certification.

## Usage

1. In browser Developer Tools → Network, copy an authorized response's headers, or run curl -I https://example.com.
2. Paste one final response block. Remove actual credentials before pasting. Try the built-in examples if you are learning.
3. Inspect. Pass/review/missing/context labels distinguish configuration checks from contextual questions.
4. Copy the sanitized report. No raw cookie names or values, credentials, host, or raw policies are included.

## Stack

Vanilla TypeScript (strict), semantic HTML/CSS, esbuild, Node test runner, Playwright, ESLint and Prettier. Cloudflare Workers Static Assets only: one small static project, no Worker compute, server-side APIs or storage.

## Local development

Node 24+ and npm.

    npm ci
    npm run dev
    # http://127.0.0.1:4173

    npm run lint
    npm run typecheck
    npm test
    npm run build
    npm run format:check
    npx playwright install chromium
    # terminal 1: node scripts/local-server.mjs
    # terminal 2:
    npm run smoke -- http://127.0.0.1:4173
    npm run test:e2e -- http://127.0.0.1:4173

Local server emulates static security headers. Live smoke checks actual Cloudflare headers separately. Tests include malformed data, duplicate fields, report-only CSP, cookies, CORS and malicious-looking markup, keyboard and responsive flows.

## Deployment

All build checks must pass. Wrangler deploys assets only:

    npm ci
    npm run lint && npm run typecheck && npm test && npm run build
    npm run deploy
    npm run smoke -- https://headerlens.ben-ba7.workers.dev/

Use an API token restricted to this Worker or the narrowly scoped existing Cloudflare build integration. Never commit credentials or account IDs. GitHub CI runs a release gate on every PR/push. See the deployment workflow and [design](docs/DESIGN.md).

## Limits and privacy

Storage, CPU and dynamic requests are zero. Static asset requests are unlimited on Cloudflare Free; no paid services. Input is bounded to 32,768 characters and 256 lines, and exists only in browser memory. A copied report has only derived findings. The tool is not a full HTTP parser, browser CSP simulator, remote scanner, or guarantee of security. Do not paste sensitive information into a shared or untrusted device.

MIT · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md)
