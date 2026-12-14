import type { Locator } from "@playwright/test";
import { test, expect, METRICS_OPEN } from "./fixtures";

/* ============================================================================
   Contrast and tap targets for the text and controls a campus administrator
   reads and uses on every visit (WCAG AA: 4.5:1 for normal text; 44 px
   targets on touch layouts).
   ========================================================================= */

/** Contrast of an element's text colour against the first opaque background behind it. */
async function contrast(el: Locator): Promise<number> {
  return el.evaluate((node) => {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 1;
    const cx = cv.getContext("2d", { willReadFrequently: true })!;
    const rgba = (c: string) => {
      cx.clearRect(0, 0, 1, 1);
      cx.fillStyle = "#000";
      cx.fillStyle = c;
      cx.fillRect(0, 0, 1, 1);
      const d = cx.getImageData(0, 0, 1, 1).data;
      return [d[0], d[1], d[2], d[3] / 255];
    };
    const lum = ([r, g, b]: number[]) =>
      [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; })
        .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    let bg = [255, 255, 255, 1];
    for (let e: Element | null = node; e; e = e.parentElement) {
      const c = rgba(getComputedStyle(e).backgroundColor);
      if (c[3] > 0.5) { bg = c; break; }
    }
    const a = lum(rgba(getComputedStyle(node).color)), b = lum(bg);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });
}

test("login text and the Sign in button meet 4.5:1", async ({ page }) => {
  await page.goto("/login");
  // The button shows an animated shadow; wait for the entrance to settle.
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  for (const el of [
    page.locator("form").getByRole("button", { name: /sign in/i }),
    page.getByRole("button", { name: "Forgot password?" }),
    page.getByRole("link", { name: "Request access" }),
  ]) {
    expect(await contrast(el), await el.innerText()).toBeGreaterThanOrEqual(4.5);
  }
  await page.locator("form").getByRole("button", { name: /sign in/i }).click();
  expect(await contrast(page.locator("#email-error"))).toBeGreaterThanOrEqual(4.5);
});

test("dashboard header text, tabs and the report button meet 4.5:1", async ({ page, api, signIn }) => {
  api.json("GET", "/university/metrics", METRICS_OPEN);
  await signIn();
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { level: 1, name: "Campus Overview" })).toBeVisible();
  expect(await contrast(page.getByText(/^Aggregates only\./))).toBeGreaterThanOrEqual(4.5);
  for (const name of ["Campus Overview", "Previews", "Reports"]) {
    expect(await contrast(page.getByRole("button", { name, exact: true }).first()), name).toBeGreaterThanOrEqual(4.5);
  }
  await page.getByRole("button", { name: "Reports", exact: true }).first().click();
  const download = page.getByRole("button", { name: "Download your report" });
  await expect(download).toBeEnabled();
  expect(await contrast(download)).toBeGreaterThanOrEqual(4.5);
});

for (const width of [768, 1024, 1440]) {
  test(`sidebar tabs are at least 44 px tall at ${width}`, async ({ page, api, signIn }) => {
    api.json("GET", "/university/metrics", METRICS_OPEN);
    await signIn();
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/dashboard");
    const nav = page.locator("aside nav button");
    await expect(nav).toHaveCount(3);
    for (const box of await nav.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) {
      expect(box).toBeGreaterThanOrEqual(44);
    }
  });
}
