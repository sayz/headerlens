# Engineering decisions

Date: 2026-12-27. Scope: one small useful tool with no accounts, no paid service, no scanning, and a publicly auditable repository.

| Candidate                                     | Real value | Free feasibility | Single-session quality | Engineering/UX | Total /20 |
| --------------------------------------------- | ---------: | ---------------: | ---------------------: | -------------: | --------: |
| HeaderLens: local HTTP response header review |          5 |                5 |                      5 |              5 |        20 |
| JSON compare and structure explorer           |          4 |                5 |                      5 |              4 |        18 |
| Time-zone meeting overlap planner             |          4 |                5 |                      5 |              3 |        17 |
| OpenAPI spec local lint explorer              |          5 |                5 |                      3 |              4 |        17 |
| Anonymous shared checklist                    |          4 |                3 |                      3 |              4 |        14 |

## Why HeaderLens

Many remote scanners request a URL and cannot inspect private or authenticated responses. HeaderLens accepts a pasted response block; it does not fetch URLs and does not need an account. It gives actionable, context-aware findings rather than a misleading security grade. Its sanitized Markdown report omits all raw values and cookie names. This is a focused developer tool, not a general security scanner.

## Decisions and trade-offs

- **Static assets, no Worker script.** Cloudflare recommends Workers Static Assets for new static projects. The entire analysis is pure TypeScript in the browser. No backend, SSR, React/Hono, database, telemetry, network scan, persistence or API endpoint receiving data. The public API is the typed local function; health is a static JSON asset.
- **Vanilla platform + esbuild.** No production dependency or external font/image. Native forms, textarea, details, live status, text labels and keyboard actions keep the interface small. Bundling produces hashed JS/CSS. Vite was initially considered but removed because its transitive MPL-2.0 CSS engine is outside permissive license scope.
- **Conservative analysis.** HTTP token parser normalizes header names, keeps separate Set-Cookie lines, rejects duplicate HTTP blocks and malformed lines, bounds work and avoids interpolating raw input into exported reports. Multiple CSP policies combine restrictively, so flagged patterns are review cues, not a proof that execution is allowed. Cookies and CORS need application context. No security score.
- **Original utility-first design.** A single workbench with a compact dark header, light paper-like surfaces, real examples, concise finding/action pairs and mobile stacking. No stock photos, excessive badges, gradient hero, generic dashboard charts or distracting animation.
- **Security/accessibility.** Same-origin static assets only, restrictive CSP including same-origin-only connections (static metadata discoverability; application initiates no network calls), HSTS, no-sniff and no-referrer, view-source reproducibility. Text-only DOM insertion prevents pasted HTML execution. Visible focus, semantic controls, text companions for color, 44px action targets, responsive layouts and 320px reflow. No analytics or input storage; Cloudflare may keep ordinary network service logs unrelated to input.
- **CI and licensing.** Node's built-in test runner and coverage, esbuild, ESLint, Prettier and Playwright are development tools. No runtime dependencies. Lockfile reviewed; MIT/Apache-2.0/BSD/ISC plus the [OSI-approved permissive Blue Oak 1.0.0 license](https://opensource.org/license/blueoak-1.0.0) of ESLint's minimatch dependency (development-only). No reciprocal app dependencies.
- **Release.** GitHub Actions public standard runners, scoped read-only workflow permissions, tested source and pinned versions. Cloudflare free static delivery. No custom domain or paid add-on. A deploy credential must be scoped to this single new Worker; prefer its project-scoped hook if the UI does not support an isolated credential. Do not create an account-wide deploy credential merely to automate one project.

## References used

- [OWASP HTTP Headers Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html)
- [OWASP CSP](https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html)
- [OWASP HSTS](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Strict_Transport_Security_Cheat_Sheet.html)
- [MDN CSP implementation](https://developer.mozilla.org/en-US/docs/Web/Security/Practical_implementation_guides/CSP)
- [MDN cookies](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Cookies)
- [WCAG 2.1](https://www.w3.org/TR/WCAG21/)
- [Cloudflare Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/)
