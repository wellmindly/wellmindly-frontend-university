import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { test, expect, METRICS_OPEN, METRICS_SUPPRESSED } from "./fixtures";

/* ============================================================================
   Sharing with leadership: the live PDF and the printed Campus Overview.
   Both carry live aggregates only, with the same wording as the screen.
   ========================================================================= */

async function liveReportText(page: Page): Promise<string> {
  await page.getByRole("button", { name: "Reports" }).first().click();
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download your report" }).click();
  const raw = (await readFile((await (await pending).path())!)).toString("latin1");
  return [...raw.matchAll(/\(((?:\\.|[^\\)])*)\)\s*Tj/g)].map((m) => m[1].replace(/\\([()\\])/g, "$1")).join("\n");
}

test("the live PDF adds at a glance, activity over time and definitions", async ({ page, api, signIn, pageErrors }) => {
  api.json("GET", "/university/metrics", METRICS_OPEN);
  await signIn();
  await page.goto("/dashboard");
  const text = await liveReportText(page);

  expect(text).toContain("4. At a glance");
  expect(text).toContain("417 of 1,234 enrolled students (34%) have completed at least one assessment.");
  expect(text).toContain("5. Assessments completed over time (latest periods)");
  expect(text).toContain("From Mar 9, 2026");
  expect(text).toContain("Week of Mar 2, 2026");
  expect(text).toContain("6. What these figures mean");
  expect(text).toContain("Figures as of");
  expect(text).toContain("Page 1 of 1");
  expect(text).not.toContain("ILLUSTRATIVE");
  expect(pageErrors).toEqual([]);
});

test("the live PDF states daily updates and rounding when the API sends asOf", async ({ page, api, signIn }) => {
  api.json("GET", "/university/metrics", { ...METRICS_OPEN, asOf: "2026-12-10T00:00:00.000Z", updateFrequency: "daily" });
  await signIn();
  await page.goto("/dashboard");
  const text = await liveReportText(page);
  expect(text).toContain("Updated daily · figures rounded to the nearest 5 · includes activity up to Dec 9, 2026 (UTC)");
});

test("a long history flows onto a second page with numbered footers", async ({ page, api, signIn }) => {
  const quizzes = Array.from({ length: 8 }, (_, i) => ({
    quizId: `q${i}`, title: `Check ${i} CI`, category: "c", maxScore: 40, totalSubmissions: 900 - i * 50, averageScore: 20, minScore: null, maxObservedScore: null,
  }));
  const trend = Array.from({ length: 14 }, (_, i) => ({ date: new Date(Date.UTC(2026, 0, 5 + i * 7)).toISOString().slice(0, 10), count: 100 + i }));
  api.json("GET", "/university/metrics", { ...METRICS_OPEN, quizMetrics: quizzes, submissionTrend: trend });
  await signIn();
  await page.goto("/dashboard");
  const text = await liveReportText(page);
  expect(text).toContain("Page 1 of 2");
  expect(text).toContain("Page 2 of 2");
  expect(text).toContain("6. What these figures mean");
});

test("the suppressed live PDF adds nothing beyond the hidden notice", async ({ page, api, signIn }) => {
  api.json("GET", "/university/metrics", METRICS_SUPPRESSED);
  await signIn();
  await page.goto("/dashboard");
  const text = await liveReportText(page);
  expect(text).not.toContain("At a glance");
  expect(text).not.toContain("over time");
  expect(text).toContain("Page 1 of 1");
});

test.describe("printing Campus Overview", () => {
  test.use({ cookieBar: "keep" });

  test("prints without app chrome or cookie bar, with a campus heading and every explanation open", async ({ page, api, signIn }) => {
    api.json("GET", "/university/metrics", METRICS_OPEN);
    await signIn();
    await page.goto("/dashboard");
    await expect(page.getByRole("button", { name: "Print or save as PDF" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Cookie and Privacy Consent" })).toBeVisible();

    await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    await page.emulateMedia({ media: "print" });

    await expect(page.getByText(/^Ci Campus University · Campus Overview · printed /)).toBeVisible();
    await expect(page.getByRole("banner")).toBeHidden();
    await expect(page.getByRole("region", { name: "Cookie and Privacy Consent" })).toBeHidden();
    await expect(page.getByRole("button", { name: "Print or save as PDF" })).toBeHidden();
    await expect(page.getByRole("table", { name: "Completed assessments per period" })).toBeVisible();
    await expect(page.getByText("Every figure on this page describes at least 10 students.", { exact: false })).toBeVisible();

    await page.emulateMedia({ media: "screen" });
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    await expect(page.getByRole("table", { name: "Completed assessments per period" })).toBeHidden();
  });
});
