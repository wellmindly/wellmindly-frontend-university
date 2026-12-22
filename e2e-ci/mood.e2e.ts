import { readFile } from "node:fs/promises";
import type { Page, Route } from "@playwright/test";
import { test, expect, METRICS_OPEN, METRICS_SUPPRESSED } from "./fixtures";

/* ============================================================================
   Mood trends on Campus Overview: campus weeks, the one-at-a-time year or
   faculty view, and every hidden state. The API decides what is hidden; the
   page shows "Hidden: fewer than 10 students" for each null, never a zero.
   ========================================================================= */

const HIDDEN = "Hidden: fewer than 10 students";
const BANDS = [
  { id: "low", label: "Mostly low (Awful or Down)" },
  { id: "okay", label: "Mostly okay" },
  { id: "good", label: "Mostly good (Good or Great)" },
];
const MONDAYS = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2026, 8, 28 + i * 7)).toISOString().slice(0, 10));
const hiddenWeek = (weekStart: string) => ({ weekStart, hidden: true, students: null, averageRating: null, bands: null });

const CAMPUS_WEEKS = MONDAYS.map((weekStart, i) =>
  i === 0
    ? hiddenWeek(weekStart)
    : {
        weekStart,
        hidden: false,
        students: 40 + i * 5,
        averageRating: i === 11 ? 3.5 : 3,
        bands: [
          { id: "low", share: i === 11 ? null : 20 },
          { id: "okay", share: i === 11 ? null : 45 },
          { id: "good", share: 35 },
        ],
      },
);
const MOOD = { scale: { min: 1, max: 5 }, bands: BANDS, weeks: CAMPUS_WEEKS };

const groupWeeks = (shown: boolean) =>
  MONDAYS.map((weekStart, i) => (shown && i > 0 ? { weekStart, hidden: false, students: 15, averageRating: 4, bands: null } : hiddenWeek(weekStart)));

const YEAR_GROUPS = {
  dimension: "yearOfStudy",
  notGivenKey: "NOT_GIVEN",
  items: [
    { key: "FIRST", hidden: false, students: 25, quizMetrics: [], moodTrend: groupWeeks(true) },
    { key: "SECOND", hidden: true, students: null, quizMetrics: [], moodTrend: groupWeeks(false) },
    { key: "THIRD", hidden: true, students: null, quizMetrics: [], moodTrend: groupWeeks(false) },
    { key: "FOURTH_PLUS", hidden: true, students: null, quizMetrics: [], moodTrend: groupWeeks(false) },
    { key: "POSTGRADUATE", hidden: true, students: null, quizMetrics: [], moodTrend: groupWeeks(false) },
    { key: "NOT_GIVEN", hidden: false, students: 20, quizMetrics: [], moodTrend: groupWeeks(true) },
  ],
};
const FACULTY_GROUPS = {
  dimension: "faculty",
  notGivenKey: "NOT_GIVEN",
  items: [
    { key: "LAW", hidden: false, students: 30, quizMetrics: [], moodTrend: groupWeeks(true) },
    { key: "SCIENCES", hidden: true, students: null, quizMetrics: [], moodTrend: groupWeeks(false) },
    { key: "NOT_GIVEN", hidden: true, students: null, quizMetrics: [], moodTrend: groupWeeks(false) },
  ],
};

const METRICS = { ...METRICS_OPEN, moodTrend: MOOD };

/** Answers /university/metrics like the API: `groups` only when `groupBy` is asked for. */
function metricsRoute(seen: (string | null)[], fail: { yearOfStudy?: number } = {}) {
  return (route: Route) => {
    const groupBy = new URL(route.request().url()).searchParams.get("groupBy");
    seen.push(groupBy);
    if (groupBy === "yearOfStudy" && fail.yearOfStudy) {
      fail.yearOfStudy--;
      return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "Internal server error" }) });
    }
    const groups = groupBy === "yearOfStudy" ? YEAR_GROUPS : groupBy === "faculty" ? FACULTY_GROUPS : undefined;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ...METRICS, ...(groups ? { groups } : {}) }) });
  };
}

const section = (page: Page) => page.getByRole("region", { name: "Mood trends" }).or(page.locator('section[aria-labelledby="mood-heading"]'));

test("campus weeks: average, bands and every hidden state", async ({ page, api, signIn, pageErrors }) => {
  const seen: (string | null)[] = [];
  api.on("GET", "/university/metrics", metricsRoute(seen));
  await signIn();
  await page.goto("/dashboard");

  const mood = section(page);
  await expect(mood.getByRole("heading", { level: 2, name: "Mood trends" })).toBeVisible();
  await expect(mood).toContainText("11 of 12 weeks are shown; the others had fewer than 10 students.");
  const table = mood.getByRole("table");
  // Newest first: the latest week has two hidden bands.
  const latest = table.getByRole("row").nth(1);
  await expect(latest).toContainText("Week of Dec 14, 2026");
  await expect(latest).toContainText("3.5 out of 5");
  await expect(latest.getByRole("cell", { name: `Mostly low (Awful or Down): ${HIDDEN}` })).toBeVisible();
  await expect(latest.getByRole("cell", { name: "Mostly good (Good or Great): 35%" })).toBeVisible();
  // The oldest week is hidden as a whole.
  const oldest = table.getByRole("row").last();
  await expect(oldest).toContainText("Week of Sep 28, 2026");
  await expect(oldest).toContainText(HIDDEN);
  await expect(oldest).not.toContainText("0%");
  // The group note only belongs to the group view.
  await expect(mood).not.toContainText("Year and faculty are optional");
  expect(seen).toEqual([null]);
  expect(pageErrors).toEqual([]);
});

test("By year asks for that one dimension and shows hidden groups and weeks as hidden", async ({ page, api, signIn, pageErrors }) => {
  const seen: (string | null)[] = [];
  api.on("GET", "/university/metrics", metricsRoute(seen));
  await signIn();
  await page.goto("/dashboard");
  const mood = section(page);

  await mood.getByText("By year", { exact: true }).click();
  await expect(mood).toContainText("Year and faculty are optional; figures cover students who chose to share them.");
  const groupsList = mood.getByRole("list").filter({ hasText: "First year" });
  await expect(groupsList.getByRole("listitem").filter({ hasText: "First year" })).toContainText("25");
  await expect(groupsList.getByRole("listitem").filter({ hasText: "Second year" })).toContainText(HIDDEN);
  await expect(groupsList.getByRole("listitem").filter({ hasText: "Not given" })).toContainText("20");

  const table = mood.getByRole("table", { name: /Average mood per week/ });
  const latest = table.getByRole("row").nth(1);
  await expect(latest.getByRole("cell").nth(0)).toHaveText("4.0 (15 students)");
  await expect(latest.getByRole("cell").nth(1)).toHaveText(HIDDEN);
  await expect(table.getByRole("row").last()).toContainText(HIDDEN);
  // Bands are never split by group: no band columns in the group table.
  await expect(table).not.toContainText("Mostly low");
  await expect(mood).toContainText("Mood bands are shown for the whole campus only");
  expect(seen).toEqual([null, "yearOfStudy"]);

  // By faculty replaces it (never both); All students goes back without another request.
  await mood.getByText("By faculty", { exact: true }).click();
  await expect(mood.getByRole("list").filter({ hasText: "Law" })).toBeVisible();
  await expect(mood).not.toContainText("First year");
  await mood.getByText("All students", { exact: true }).click();
  await expect(mood.getByRole("table")).toContainText("Week of Dec 14, 2026");
  expect(seen).toEqual([null, "yearOfStudy", "faculty"]);
  expect(pageErrors).toEqual([]);
});

test("a failed group request says so in plain words and Try again recovers", async ({ page, api, signIn }) => {
  const seen: (string | null)[] = [];
  api.on("GET", "/university/metrics", metricsRoute(seen, { yearOfStudy: 1 }));
  await signIn();
  await page.goto("/dashboard");
  const mood = section(page);
  await mood.getByText("By year", { exact: true }).click();
  const alert = mood.getByRole("alert");
  await expect(alert).toContainText("Group figures are unavailable right now. Please try again in a few minutes.");
  await expect(alert).not.toContainText("Internal server error");
  await alert.getByRole("button", { name: "Try again" }).click();
  await expect(mood.getByRole("list").filter({ hasText: "First year" })).toBeVisible();
});

test("every week hidden: one plain sentence, no chart or table", async ({ page, api, signIn }) => {
  api.json("GET", "/university/metrics", { ...METRICS_OPEN, moodTrend: { ...MOOD, weeks: MONDAYS.map(hiddenWeek) } });
  await signIn();
  await page.goto("/dashboard");
  const mood = section(page);
  await expect(mood).toContainText("Hidden: fewer than 10 students checked in during each of the last 12 weeks.");
  await expect(mood.getByRole("table")).toHaveCount(0);
  await expect(mood.getByRole("img")).toHaveCount(0);
});

test("an older API without mood figures shows no Mood trends section", async ({ page, api, signIn }) => {
  api.json("GET", "/university/metrics", METRICS_OPEN);
  await signIn();
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { level: 1, name: "Campus Overview" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Mood trends" })).toHaveCount(0);
});

test("mood trends still show when assessment figures are withheld", async ({ page, api, signIn }) => {
  api.json("GET", "/university/metrics", { ...METRICS_SUPPRESSED, moodTrend: MOOD });
  await signIn();
  await page.goto("/dashboard");
  await expect(page.getByText("Hidden: fewer than 10 students have completed an assessment.")).toBeVisible();
  await expect(section(page).getByRole("heading", { name: "Mood trends" })).toBeVisible();
});

/** The visible strings of a jsPDF document. jsPDF writes text uncompressed, as `(text) Tj`. */
async function pdfText(path: string): Promise<string[]> {
  const raw = (await readFile(path)).toString("latin1");
  return [...raw.matchAll(/\(((?:\\.|[^\\)])*)\)\s*Tj/g)].map((m) => m[1].replace(/\\([()\\])/g, "$1"));
}

test("the live PDF carries the campus mood weeks, hidden ones as hidden", async ({ page, api, signIn }) => {
  api.json("GET", "/university/metrics", METRICS);
  await signIn();
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Reports" }).first().click();
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download your report" }).click();
  const text = (await pdfText((await (await pending).path())!)).join("\n");
  expect(text).toMatch(/\d\. Mood trends \(whole campus, by week\)/);
  expect(text).toContain("Week of Dec 14, 2026");
  expect(text).toContain("3.5 out of 5");
  expect(text).toContain("Low hidden · Okay hidden · Good 35%");
  expect(text).toMatch(/Week of Sep 28, 2026\nHidden: fewer than 10 students/);
  expect(text).not.toMatch(/First year|Law\b/);
});

test("a 403 on sign-in says the account cannot use this portal, not the server's words", async ({ page, api }) => {
  api.json("POST", "/auth/login", { error: "Unauthorized role access" }, 403);
  await page.goto("/login");
  await page.getByLabel("University email").fill("campus.admin@ci-campus.example.test");
  await page.getByLabel("Password", { exact: true }).fill("not-a-real-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "This account can't sign in to the University Portal." })).toBeVisible();
  await expect(page.getByText("Unauthorized role access")).toHaveCount(0);
});

test("on a 375 px phone the picker targets are 44 px and the page does not scroll sideways", async ({ page, api, signIn }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  const seen: (string | null)[] = [];
  api.on("GET", "/university/metrics", metricsRoute(seen));
  await signIn();
  await page.goto("/dashboard");
  const mood = section(page);
  for (const name of ["All students", "By year", "By faculty"]) {
    const box = (await mood.locator("label").filter({ hasText: name }).boundingBox())!;
    expect(box.height, name).toBeGreaterThanOrEqual(44);
  }
  await mood.getByText("By faculty", { exact: true }).click();
  await expect(mood.getByRole("table", { name: /Average mood per week/ })).toBeVisible();
  // Wide tables scroll inside their own region, never the page.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  // The radio is keyboard reachable and keeps one choice.
  await expect(mood.getByRole("radio", { name: "By faculty" })).toBeChecked();
  await expect(mood.getByRole("radio", { name: "All students" })).not.toBeChecked();
});
