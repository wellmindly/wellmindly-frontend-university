import { test, expect, METRICS_OPEN } from "./fixtures";

/* ============================================================================
   Previews: the sales-demo walk-through of four sample pages. Every number on
   them is invented, so the sample banner must stay on screen, the copy must be
   region-neutral and free of compliance claims, and live figures never appear.
   ========================================================================= */

const SAMPLE_BANNER = "Sample data — not your students";
const ORDER = ["Engagement & Coverage", "Emotional Landscape", "Early Warning", "Outcomes & ROI"];
const BANNED = /journey|wellness|mental health|resilien|transform|empower|\bcoach|FERPA|HIPAA|GDPR|\$|£|€|AED|tuition|enrol|faculty|teaching week|results week|escalat|\bYear \d/i;

test("the demo walks through all four pages in order with Next", async ({ page, api, signIn, pageErrors }) => {
  api.json("GET", "/university/metrics", METRICS_OPEN);
  await signIn();
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Previews" }).first().click();

  const cards = page.getByRole("main").getByRole("listitem").getByRole("button");
  await expect(cards).toHaveCount(4);
  for (const [i, name] of ORDER.entries()) await expect(cards.nth(i)).toHaveAccessibleName(new RegExp(`^${name.replace("&", "\\&")}`));
  expect(await page.getByRole("main").innerText()).not.toMatch(BANNED);

  await cards.first().click();
  for (const [i, name] of ORDER.entries()) {
    await expect(page.getByRole("heading", { level: 1, name: `Preview: ${name}` })).toBeVisible();
    await expect(page.getByRole("note").filter({ hasText: SAMPLE_BANNER })).toBeVisible();
    await expect(page.getByText(`Step ${i + 1} of 4`, { exact: false })).toBeVisible();
    await expect(page.getByText("What this shows", { exact: true })).toBeVisible();
    await expect(page.getByText("What you would do with it", { exact: true })).toBeVisible();
    const text = await page.getByRole("main").innerText();
    expect(text, `copy on ${name}`).not.toMatch(BANNED);
    expect(text).not.toMatch(/1,234|2,951|417/);
    const next = ORDER[i + 1];
    if (next) await page.getByRole("button", { name: `Next: ${next}` }).click();
    else await expect(page.getByRole("button", { name: /^Next:/ })).toHaveCount(0);
  }
  // The staff notice check (GET /university/me/notice) carries no student data.
  expect(api.calls.filter((c) => c !== "GET /university/metrics" && c !== "GET /university/me/notice")).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("the sample banner stays on screen while scrolling a preview on a phone", async ({ page, api, signIn }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  api.json("GET", "/university/metrics", METRICS_OPEN);
  await signIn();
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Previews" }).first().click();
  await page.getByRole("button", { name: /^Early Warning/ }).click();

  await page.getByRole("button", { name: "Next: Outcomes & ROI" }).scrollIntoViewIfNeeded();
  const banner = page.getByRole("note").filter({ hasText: SAMPLE_BANNER });
  const box = (await banner.boundingBox())!;
  // Below the 64px sticky app bar, not hidden behind it.
  expect(box.y).toBeGreaterThanOrEqual(64);
  expect(box.y).toBeLessThan(700);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("a printed preview carries the sample marking on every page and drops the controls", async ({ page, api, signIn }) => {
  api.json("GET", "/university/metrics", METRICS_OPEN);
  await signIn();
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Previews" }).first().click();
  await page.getByRole("button", { name: /^Outcomes/ }).click();
  await page.emulateMedia({ media: "print" });

  const footer = page.getByTestId("print-sample-footer");
  await expect(footer).toBeVisible();
  await expect(footer).toContainText(SAMPLE_BANNER);
  // position: fixed is what makes the browser repeat it on every printed page.
  expect(await footer.evaluate((el) => getComputedStyle(el).position)).toBe("fixed");
  await expect(page.getByRole("note").filter({ hasText: SAMPLE_BANNER })).toBeVisible();
  await expect(page.getByRole("button", { name: "All previews" })).toBeHidden();
  await expect(page.getByRole("banner")).toBeHidden();

  await page.emulateMedia({ media: "screen" });
  await expect(footer).toBeHidden();
});
