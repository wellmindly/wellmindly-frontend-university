import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { test, expect, METRICS_OPEN, METRICS_SUPPRESSED } from "./fixtures";

/* ============================================================================
   Campus Overview, Previews and the PDF report.

   HARD RULE for this portal: a university only ever sees aggregates that
   describe at least 10 students. When the API withholds a figure (null, or
   `suppressed: true`) the page must say it is hidden and must never render a
   number for it, on screen or in the PDF. No per-student field may be shown
   even if the API sends one.
   ========================================================================= */

const HIDDEN_NOTICE = "Hidden: fewer than 10 students have completed an assessment.";
const SAMPLE_BANNER = "Sample data — not your students";

/** Numbers that exist only in the invented Previews pages (src/pages/UniversityDashboard.tsx). */
const SAMPLE_ONLY_TEXT = [
  "$1,420,000", "93%", "86%", "88%", "64%", "57%", "49%", "91%", "76%", "61%",
  "3.4", "72%", "58%", "46%", "Critical Strain", "Stress Spike", "Belonging Dip",
  "Academic Pressure", "Touchpoints / Term",
];

const mainText = (page: Page) => page.getByRole("main").innerText();

/** Digits in `text` other than the threshold "10" that the hidden notices quote. */
const digitsBesideThreshold = (text: string) => text.replace(/\b10\b/g, "").match(/\d+/g) ?? [];

/** The visible strings of a jsPDF document. jsPDF writes text uncompressed, as `(text) Tj`. */
async function pdfText(path: string): Promise<string[]> {
  const raw = (await readFile(path)).toString("latin1");
  expect(raw.startsWith("%PDF")).toBe(true);
  return [...raw.matchAll(/\(((?:\\.|[^\\)])*)\)\s*Tj/g)].map((m) => m[1].replace(/\\([()\\])/g, "$1"));
}

async function downloadLiveReport(page: Page): Promise<string[]> {
  await page.getByRole("button", { name: "Reports" }).first().click();
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download your report" }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe("WellMindly_Ci_Campus_University_Report.pdf");
  return pdfText((await download.path())!);
}

test.describe("fewer than 10 students (suppressed)", () => {
  // Stale figures a buggy or older API could still send alongside `suppressed: true`.
  const withStaleFigures = {
    ...METRICS_SUPPRESSED,
    quizMetrics: [
      { quizId: "x", title: "Canary Quiz 7731", category: "c", maxScore: 40, totalSubmissions: 7731, averageScore: 7731, minScore: null, maxObservedScore: null },
    ],
    submissionTrend: [{ date: "2026-03-02", count: 7731 }],
  };

  test("shows the hidden notice and no number anywhere on Campus Overview", async ({ page, api, signIn, pageErrors }) => {
    api.json("GET", "/university/metrics", withStaleFigures);
    await signIn();
    await page.goto("/dashboard");

    await expect(page.getByRole("heading", { level: 1, name: "Campus Overview" })).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: HIDDEN_NOTICE })).toBeVisible();

    const text = await mainText(page);
    expect(digitsBesideThreshold(text)).toEqual([]);
    expect(text).not.toContain("Canary Quiz");
    await expect(page.getByRole("progressbar")).toHaveCount(0);
    expect(pageErrors).toEqual([]);
  });

  test("the PDF report carries the hidden notice, not the withheld figures", async ({ page, api, signIn, pageErrors }) => {
    api.json("GET", "/university/metrics", withStaleFigures);
    await signIn();
    await page.goto("/dashboard");

    const lines = await downloadLiveReport(page);
    const all = lines.join("\n");

    expect(lines).toContain("Enrolled Students: Hidden (fewer than 10 students)");
    expect(lines).toContain("Cohort Coverage / Active: Hidden (fewer than 10 students)");
    // The two score cards print the word "Hidden" where a number would go.
    expect(lines.filter((l) => l === "Hidden").length).toBe(2);
    expect(all).toContain(HIDDEN_NOTICE);
    expect(all).not.toContain("7731");
    expect(all).not.toContain("Canary Quiz");
    expect(all).not.toContain("ILLUSTRATIVE");
    expect(pageErrors).toEqual([]);
  });
});

test.describe("individual figures withheld while the rest is shown", () => {
  // Complementary suppression: the API nulls a figure whose value would expose a small remainder.
  const withNulls = {
    ...METRICS_OPEN,
    totalStudents: null,
    participatingStudents: null,
    participationRate: null,
    totalSubmissions: null,
  };

  test("tiles for null fields read Hidden and never show a digit", async ({ page, api, signIn, pageErrors }) => {
    api.json("GET", "/university/metrics", withNulls);
    await signIn();
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { level: 1, name: "Campus Overview" })).toBeVisible();

    for (const label of ["Enrolled Students", "Cohort Coverage", "Assessments Completed"]) {
      const tile = page.getByText(label, { exact: true }).locator("xpath=..");
      await expect(tile).toContainText("Hidden");
      const tileText = await tile.innerText();
      expect(digitsBesideThreshold(tileText), `${label} tile: ${tileText}`).toEqual([]);
    }
    expect(pageErrors).toEqual([]);
  });

  test("the PDF report does not print values for the null fields", async ({ page, api, signIn }) => {
    api.json("GET", "/university/metrics", withNulls);
    await signIn();
    await page.goto("/dashboard");

    const lines = await downloadLiveReport(page);
    expect(lines).toContain("Enrolled Students: Hidden (fewer than 10 students)");
    expect(lines).toContain("Cohort Coverage / Active: Hidden (fewer than 10 students)");
    expect(lines.filter((l) => l === "Hidden").length).toBe(2); // Assessments Completed, Student Cohort Coverage
    expect(lines.join("\n")).not.toMatch(/1,?234|2,?951|417/);
  });
});

test.describe("10 or more students", () => {
  test("shows the figures, with mean bars that have accessible labels", async ({ page, api, signIn, pageErrors }) => {
    api.json("GET", "/university/metrics", METRICS_OPEN);
    await signIn();
    await page.goto("/dashboard");

    await expect(page.getByText("1,234", { exact: true })).toBeVisible();
    await expect(page.getByText("34%", { exact: true })).toBeVisible();
    await expect(page.getByText("2,951", { exact: true })).toBeVisible();
    await expect(page.getByText(HIDDEN_NOTICE)).toHaveCount(0);

    const stress = page.getByRole("progressbar", {
      name: "Stress Check CI: submissions compared with the most-taken assessment",
    });
    await expect(stress).toHaveAttribute("aria-valuenow", "100");
    await expect(stress).toHaveAttribute("aria-valuetext", "Stress Check CI: 811 submissions, mean 17 of 40");
    await expect(page.getByText("Mean 17 of 40")).toBeVisible();

    // Stored on another scale than its maximum: the mean is left out, not rescaled.
    const sleep = page.getByRole("progressbar", {
      name: "Sleep Habits CI: submissions compared with the most-taken assessment",
    });
    await expect(sleep).toHaveAttribute("aria-valuenow", "50");
    await expect(sleep).toHaveAttribute("aria-valuetext", "Sleep Habits CI: 405 submissions");
    await expect(page.getByText(/Mean 62/)).toHaveCount(0);
    expect(pageErrors).toEqual([]);
  });

  test("the live PDF carries live figures and nothing illustrative", async ({ page, api, signIn }) => {
    api.json("GET", "/university/metrics", METRICS_OPEN);
    await signIn();
    await page.goto("/dashboard");

    const lines = await downloadLiveReport(page);
    const all = lines.join("\n");
    expect(lines).toContain("Enrolled Students: 1,234");
    expect(all).toContain("Stress Check CI");
    expect(all).not.toContain("ILLUSTRATIVE");
    expect(all).not.toMatch(/64%|24%|12%/);
  });
});

test.describe("sample data stays separate from live data", () => {
  test("Campus Overview contains no sample number or sample banner", async ({ page, api, signIn }) => {
    api.json("GET", "/university/metrics", METRICS_OPEN);
    await signIn();
    await page.goto("/dashboard");
    await expect(page.getByText("1,234", { exact: true })).toBeVisible();

    const text = await mainText(page);
    for (const sample of SAMPLE_ONLY_TEXT) expect(text, `sample value "${sample}" on Campus Overview`).not.toContain(sample);
    expect(text).not.toContain(SAMPLE_BANNER);
  });

  test("every Previews page carries the sample banner and none shows live figures", async ({ page, api, signIn, pageErrors }) => {
    api.json("GET", "/university/metrics", METRICS_OPEN);
    await signIn();
    await page.goto("/dashboard");
    await page.getByRole("button", { name: "Previews" }).first().click();

    await expect(page.getByRole("heading", { level: 1, name: "Previews" })).toBeVisible();
    const index = page.getByRole("note").filter({ hasText: SAMPLE_BANNER });
    await expect(index).toBeVisible();
    const cards = ["Emotional Landscape", "Early Warning", "Engagement & Coverage", "Outcomes & ROI"];
    // One chip per card on the index.
    await expect(page.getByText(SAMPLE_BANNER, { exact: true })).toHaveCount(1 + cards.length);

    for (const name of cards) {
      await page.getByRole("button", { name: new RegExp(`^${name.replace("&", "\\&")}`) }).click();
      await expect(page.getByRole("heading", { level: 1, name: `Preview: ${name}` })).toBeVisible();
      await expect(page.getByRole("note").filter({ hasText: SAMPLE_BANNER })).toBeVisible();
      const text = await mainText(page);
      expect(text).not.toMatch(/1,234|2,951|417/);
      await page.getByRole("button", { name: "All previews" }).click();
      await expect(index).toBeVisible();
    }
    expect(pageErrors).toEqual([]);
  });
});

test.describe("no per-student data", () => {
  test("a response that includes student rows is not rendered, on any tab or in the PDF", async ({ page, api, signIn, pageErrors }) => {
    const leak = { email: "leaked.student@example.test", firstName: "Leakyfirst", lastName: "Studentlast" };
    const LEAKS = [leak.email, leak.firstName, leak.lastName];
    api.json("GET", "/university/metrics", {
      ...METRICS_OPEN,
      students: [leak],
      studentList: [leak],
      users: [leak],
      quizMetrics: METRICS_OPEN.quizMetrics.map((q) => ({ ...q, students: [leak] })),
      submissionTrend: METRICS_OPEN.submissionTrend.map((p) => ({ ...p, email: leak.email })),
    });
    await signIn();
    await page.goto("/dashboard");
    await expect(page.getByText("1,234", { exact: true })).toBeVisible();

    const assertClean = async (where: string) => {
      const body = await page.evaluate(() => document.body.innerText + "\n" + document.documentElement.outerHTML);
      for (const s of LEAKS) expect(body, `${s} on ${where}`).not.toContain(s);
    };

    await assertClean("Campus Overview");
    await page.getByRole("button", { name: "Previews" }).first().click();
    await assertClean("Previews");
    for (const name of ["Emotional Landscape", "Early Warning", "Engagement & Coverage", "Outcomes & ROI"]) {
      await page.getByRole("button", { name: new RegExp(`^${name.replace("&", "\\&")}`) }).click();
      await assertClean(`Preview: ${name}`);
      await page.getByRole("button", { name: "All previews" }).click();
    }

    const lines = await downloadLiveReport(page);
    await assertClean("Reports");
    for (const s of LEAKS) expect(lines.join("\n")).not.toContain(s);

    // The portal asks for aggregates only: no student endpoint is ever called.
    // The staff notice check (GET /university/me/notice) carries no student data.
    expect(api.calls.filter((c) => c !== "GET /university/metrics" && c !== "GET /university/me/notice")).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
