import { test, expect, METRICS_OPEN } from "./fixtures";

/* ============================================================================
   Reports tab states. Both PDFs are built from the live figures, so without
   them the downloads wait; a PDF that cannot be built says so.
   ========================================================================= */

test("when campus figures fail to load, downloads wait and Try again recovers", async ({ page, api, signIn, pageErrors }) => {
  api.json("GET", "/university/metrics", { error: "Server error" }, 500);
  await signIn();
  await page.goto("/dashboard");
  // The API's message reads as its own sentence before the explanation.
  await expect(page.getByRole("alert").filter({ hasText: "Campus figures could not be loaded" })).toContainText("Server error. Nothing is wrong");
  await page.getByRole("button", { name: "Reports", exact: true }).first().click();

  const live = page.getByRole("button", { name: "Download your report" });
  const sample = page.getByRole("button", { name: "Download sample pack" });
  await expect(page.getByRole("alert").filter({ hasText: "Your campus figures could not be loaded" })).toBeVisible();
  await expect(live).toBeDisabled();
  await expect(sample).toBeDisabled();

  api.json("GET", "/university/metrics", METRICS_OPEN);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(live).toBeEnabled();
  await expect(sample).toBeEnabled();
  await expect(page.getByText("Your campus figures could not be loaded")).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});

test("a PDF that cannot be built is reported, and the buttons come back", async ({ page, api, signIn, pageErrors }) => {
  api.json("GET", "/university/metrics", METRICS_OPEN);
  // jsPDF is loaded on demand; simulate losing the connection before it arrives.
  await page.route(/\/assets\/jspdf[^/]*\.js$/, (route) => route.abort("internetdisconnected"));
  await signIn();
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Reports", exact: true }).first().click();

  const live = page.getByRole("button", { name: "Download your report" });
  await live.click();
  await expect(page.getByRole("alert").filter({ hasText: "The PDF could not be created." })).toBeVisible();
  await expect(live).toBeEnabled();
  expect(pageErrors).toEqual([]);
});
