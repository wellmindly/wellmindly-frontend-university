import { test, expect, METRICS_OPEN } from "./fixtures";

/* ============================================================================
   Header title by width, and the sidebar campus name: only the name the API
   returns, never one guessed from the email domain.
   ========================================================================= */

const title = (page: import("@playwright/test").Page) => page.locator("header span.font-extrabold").first();

for (const [width, text] of [[375, "WellMindly"], [639, "WellMindly"], [640, "WellMindly University Portal"], [1024, "WellMindly University Portal"]] as const) {
  test(`header title at ${width} px reads "${text}" in full`, async ({ page, api, signIn }) => {
    api.json("GET", "/university/metrics", METRICS_OPEN);
    await signIn();
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/dashboard");
    // innerText: what is rendered, not the hidden alternative.
    await expect.poll(() => title(page).evaluate((e) => (e as HTMLElement).innerText.trim())).toBe(text);
    // Not truncated: the text fits its box.
    expect(await title(page).evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  });
}
