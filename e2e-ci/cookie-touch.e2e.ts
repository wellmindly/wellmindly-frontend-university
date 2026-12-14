import { test, expect } from "./fixtures";

/* ============================================================================
   Cookie banner buttons: 44 px on touch screens at every width; mouse
   layouts (640 px and up) keep the compact buttons.
   ========================================================================= */

test.use({ cookieBar: "keep" });

const NAMES = ["Options", /^Essentials/, "Accept all"];

test.describe("touch screen (pointer: coarse)", () => {
  test.use({ hasTouch: true });
  for (const width of [375, 768, 1024]) {
    test(`buttons are at least 44 px tall at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/login");
      expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
      const bar = page.getByRole("region", { name: "Cookie and Privacy Consent" });
      for (const name of NAMES) {
        const box = (await bar.getByRole("button", { name }).boundingBox())!;
        expect(box.height, String(name)).toBeGreaterThanOrEqual(44);
      }
    });
  }
});

test("with a mouse at 1024 the buttons stay compact", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto("/login");
  expect(await page.evaluate(() => matchMedia("(pointer: fine)").matches)).toBe(true);
  const bar = page.getByRole("region", { name: "Cookie and Privacy Consent" });
  const box = (await bar.getByRole("button", { name: "Accept all" }).boundingBox())!;
  expect(box.height).toBeLessThan(44);
});
