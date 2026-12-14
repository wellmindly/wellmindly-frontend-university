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

test.describe("sidebar campus name", () => {
  test.beforeEach(async ({ page }) => page.setViewportSize({ width: 1024, height: 800 }));

  test("is a placeholder while loading, then the API's name; never a guess from the domain", async ({ page, api, signIn }) => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    api.on("GET", "/university/metrics", async (route) => {
      await gate;
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(METRICS_OPEN) });
    });
    await signIn();
    await page.goto("/dashboard");
    const aside = page.locator("aside");
    await expect(aside.getByTestId("campus-name-loading")).toBeVisible();
    await expect(page.getByText(/ci-campus university/i)).toHaveCount(0);
    release();
    await expect(aside.getByTestId("campus-name")).toHaveText("Ci Campus University");
    await expect(aside.getByTestId("campus-name-loading")).toHaveCount(0);
  });

  test("reads \"Your campus\" when the figures fail to load", async ({ page, api, signIn }) => {
    api.json("GET", "/university/metrics", { error: "Server error" }, 500);
    await signIn();
    await page.goto("/dashboard");
    await expect(page.getByRole("alert").filter({ hasText: "Campus figures could not be loaded" })).toBeVisible();
    await expect(page.locator("aside").getByTestId("campus-name")).toHaveText("Your campus");
    await expect(page.getByText(/ci-campus university/i)).toHaveCount(0);
  });
});
