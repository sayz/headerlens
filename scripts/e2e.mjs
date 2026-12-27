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
} finally {
  await browser.close();
}
