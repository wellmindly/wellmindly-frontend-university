import { test, expect, METRICS_OPEN, METRICS_SUPPRESSED } from "./fixtures";

/* ============================================================================
   Campus Overview: plain-language summary, activity over time, freshness,
   hidden-figure explanations and the loading / error states. Every value
   comes from the mocked API; nothing here is a real campus.
   ========================================================================= */

/** Three periods: a single week, a two-week merged period, and the open-ended latest one. */
const WITH_TREND = {
  ...METRICS_OPEN,
  submissionTrend: [
    { date: "2026-03-02", count: 130 },
    { date: "2026-03-09", count: 175 },
    { date: "2026-03-23", count: 160 },
  ],
};

test("summarises the cohort in plain sentences built only from the API figures", async ({ page, api, signIn, pageErrors }) => {
  api.json("GET", "/university/metrics", WITH_TREND);
  await signIn();
  await page.goto("/dashboard");

  const glance = page.getByRole("region", { name: "At a glance" });
  await expect(glance).toContainText("417 of 1,234 enrolled students (34%) have completed at least one assessment.");
  await expect(glance).toContainText("the most taken is Stress Check CI (811)");
  await expect(glance).toContainText(
    "160 assessments completed in the latest period (from Mar 23, 2026), compared with 175 in the period before (Mar 9 – Mar 22, 2026, 2 weeks).",
  );
  // Every tile explains what it measures.
  await expect(page.getByText("Share of enrolled students who have completed at least one assessment.")).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test("activity chart labels merged periods honestly and has a table view", async ({ page, api, signIn }) => {
  api.json("GET", "/university/metrics", WITH_TREND);
  await signIn();
  await page.goto("/dashboard");

  await expect(page.getByRole("img", { name: /Bar chart of completed assessments for the latest 3 periods/ })).toBeVisible();
  await page.getByText("Show as a table").click();
  const rows = page.getByRole("table", { name: "Completed assessments per period" }).getByRole("row");
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(1)).toHaveText(/From Mar 23, 2026\s*160/);
  await expect(rows.nth(2)).toHaveText(/Mar 9 – Mar 22, 2026, 2 weeks\s*175/);
  await expect(rows.nth(3)).toHaveText(/Week of Mar 2, 2026\s*130/);
});

test("shows the daily-update and rounding note when the API sends asOf", async ({ page, api, signIn }) => {
  api.json("GET", "/university/metrics", { ...METRICS_OPEN, asOf: "2026-12-10T00:00:00.000Z", updateFrequency: "daily" });
  await signIn();
  await page.goto("/dashboard");
  await expect(page.getByTestId("freshness")).toHaveText(
    "Updated daily · figures rounded to the nearest 5 · includes activity up to Dec 9, 2026 (UTC)",
  );
});

test("without asOf (older API) it shows when the figures were fetched", async ({ page, api, signIn }) => {
  api.json("GET", "/university/metrics", METRICS_OPEN);
  await signIn();
  await page.goto("/dashboard");
  await expect(page.getByTestId("freshness")).toContainText("Figures as of");
  await expect(page.getByText(/rounded to the nearest 5/)).toHaveCount(0);
});

test("a failed load explains itself and Try again recovers", async ({ page, api, signIn, pageErrors }) => {
  api.json("GET", "/university/metrics", { error: "Failed to fetch university metrics" }, 500);
  await signIn();
  await page.goto("/dashboard");

  const alert = page.getByRole("alert").filter({ hasText: "Campus figures could not be loaded" });
  await expect(alert).toBeVisible();
  await expect(page.getByText("Enrolled Students", { exact: true })).toHaveCount(0);

  api.json("GET", "/university/metrics", METRICS_OPEN);
  await alert.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("1,234", { exact: true })).toBeVisible();
  await expect(alert).toHaveCount(0);
  expect(api.count("GET", "/university/metrics")).toBe(2);
  expect(pageErrors).toEqual([]);
});

test("the hidden-figures explanation is open when the cohort is under 10", async ({ page, api, signIn }) => {
  api.json("GET", "/university/metrics", METRICS_SUPPRESSED);
  await signIn();
  await page.goto("/dashboard");
  await expect(
    page.getByText("Every figure on this page describes at least 10 students. A figure about fewer could point to one person, so it is hidden."),
  ).toBeVisible();
  await expect(page.getByText('"Hidden" means held back, not zero.', { exact: false })).toBeVisible();
});

for (const width of [390, 768, 1440]) {
  test(`Campus Overview has no horizontal scroll at ${width}px`, async ({ page, api, signIn }) => {
    await page.setViewportSize({ width, height: 900 });
    api.json("GET", "/university/metrics", WITH_TREND);
    await signIn();
    await page.goto("/dashboard");
    await expect(page.getByRole("region", { name: "At a glance" })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}
