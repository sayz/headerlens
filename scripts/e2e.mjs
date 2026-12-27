import { chromium } from "playwright";
import assert from "node:assert/strict";
const base = process.argv[2] ?? process.env.BASE_URL ?? "http://127.0.0.1:4173/";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ["--no-sandbox"],
});
try {
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [768, 1024],
    [1440, 900],
  ]) {
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    const outgoing = [];
    const requests = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      requests.push(r.url());
      if (new URL(r.url()).origin !== new URL(base).origin) outgoing.push(r.url());
    });
    await page.goto(base);
    await page.getByRole("heading", { name: "HTTP header review." }).waitFor();
    await page.waitForLoadState("networkidle");
    const before = requests.length;
    await page.getByRole("button", { name: "Review example" }).click();
    assert.equal(await page.locator(".finding").count(), 7);
    assert.ok(await page.getByText("Report-only policy", { exact: false }).isVisible());
    await page.getByRole("button", { name: "Good example" }).click();
    assert.equal(await page.locator(".finding .pill.pass").count(), 6);
    assert.equal(await page.locator(".finding .pill.info").count(), 1);
    const input = page.getByRole("textbox", { name: "HTTP response headers" });
    await input.fill("X-Bad <script>: test");
    assert.ok(await page.getByRole("button", { name: "Copy report" }).isDisabled());
    await input.press("Control+Enter");
    assert.ok(await page.getByRole("alert").isVisible());
    await input.fill("Set-Cookie: private=VERY_PRIVATE_VALUE; Secure; HttpOnly; SameSite=Lax");
    await input.press("Control+Enter");
    assert.ok(!(await page.locator("#report").innerText()).includes("VERY_PRIVATE_VALUE"));
    await page.getByRole("button", { name: "Clear", exact: true }).click();
    assert.equal(await input.inputValue(), "");
    await page.getByRole("button", { name: "Good example" }).click();
    assert.ok(await page.getByRole("button", { name: "Copy report" }).isEnabled());
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      "horizontal overflow " + width,
    );
    assert.deepEqual(errors, []);
    assert.deepEqual(outgoing, []);
    assert.equal(requests.length, before, "processing must not initiate requests");
    if (process.env.SHOTS)
      await page.screenshot({
        path: `${process.env.SHOTS}/headerlens-${width}.png`,
        fullPage: true,
      });
    await page.close();
    console.log(JSON.stringify({ event: "browser_pass", width, height }));
  }
  {
    const context = await browser.newContext({
      permissions: ["clipboard-read", "clipboard-write"],
    });
    const page = await context.newPage();
    const req = [];
    page.on("request", (r) => req.push(r.url()));
    await page.goto(base);
    await page.waitForLoadState("networkidle");
    const before = req.length;
    const fake = "HL_FAKE_COOKIE_843fd",
      auth = "HL_FAKE_AUTH_12e0fd",
      host = "example-private.invalid";
    const source =
      "Set-Cookie: session=" +
      fake +
      "; Secure; HttpOnly; SameSite=Lax; Expires=Wed, 21 Oct 2030 07:28:00 GMT\nSet-Cookie: other=demo; SameSite=None\nAuthorization: Bearer " +
      auth +
      "\nLocation: https://" +
      host +
      "/\nContent-Security-Policy-Report-Only: default-src 'self'\nContent-Security-Policy: default-src 'none'; base-uri 'none'\nContent-Security-Policy: script-src *; base-uri 'none'; object-src 'none'";
    const input = page.getByRole("textbox", { name: "HTTP response headers" });
    await input.fill(source);
    await page.getByRole("button", { name: "Inspect headers" }).click();
    await page.getByRole("button", { name: "Copy report" }).click();
    const clipboard = await page.evaluate(() => navigator.clipboard.readText());
    for (const s of [fake, auth, host])
      assert.ok(
        !clipboard.includes(s) &&
          !page.url().includes(s) &&
          !(await page.locator("#report").innerText()).includes(s),
      );
    assert.match(clipboard, /2 Set-Cookie line/);
    assert.match(clipboard, /Multiple policies may restrict/);
    await context.setOffline(true);
    await input.fill(source);
    await input.press("Control+Enter");
    assert.ok(await page.getByText("7 headers inspected", { exact: false }).isVisible());
    assert.equal(req.length, before);
    const persisted = await page.evaluate(async () => ({
      local: Object.entries(localStorage),
      session: Object.entries(sessionStorage),
      cookies: document.cookie,
      db: await indexedDB.databases(),
      history: history.length,
      url: location.href,
    }));
    assert.deepEqual(persisted.local, []);
    assert.deepEqual(persisted.session, []);
    assert.deepEqual(persisted.db, []);
    assert.equal(persisted.cookies, "");
    assert.ok(!JSON.stringify(persisted).includes(fake));
    await context.close();
    console.log(
      JSON.stringify({
        event: "privacy_acceptance_pass",
        onsiteRequestsDuringAnalysis: req.length - before,
        offline: true,
        reportRedacted: true,
        storageEmpty: true,
      }),
    );
  }
} finally {
  await browser.close();
}
