import { test, expect } from "./fixtures";

/* ============================================================================
   Staff acceptable-use and confidentiality notice: shown after sign-in until
   accepted, stored on the server, shown again when its version changes, and
   never blocking the portal when the API cannot answer.
   ========================================================================= */

const VERSION = "2026-12-22";
const TITLE = "Before you start";
const BODY =
  "This portal shows campus figures for groups of 10 or more students. It never shows individual students. Please keep these figures within your university's student-support work, do not try to identify any student from them, and do not share your sign-in with anyone. Questions: Runita@wellmindly.com.";

// The notice covers the page, cookie banner included, until it is accepted; the auto-dismiss of the
// banner would wait behind it, so these tests leave the banner alone.
test.use({ cookieBar: "keep" });

test.beforeEach(({ api }) => {
  api.json("GET", "/university/metrics", { error: "not needed here" }, 500);
});

test("shown after sign-in until accepted, with the exact text, and stored on the server", async ({ page, api, signIn, pageErrors }) => {
  api.json("GET", "/university/me/notice", { version: VERSION, accepted: false });
  api.json("POST", "/university/me/notice", { version: VERSION, accepted: true });
  await signIn();
  await page.goto("/dashboard");

  const dialog = page.getByRole("dialog", { name: TITLE });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute("aria-modal", "true");
  await expect(dialog.getByRole("heading", { name: TITLE })).toBeVisible();
  await expect(dialog).toContainText(BODY);
  await expect(dialog).toHaveAccessibleDescription(BODY);
  // Focus is inside, Tab stays inside, and Escape does not dismiss it.
  await expect(dialog).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: "I understand" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: "I understand" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  expect(api.count("POST", "/university/me/notice")).toBe(0);

  await dialog.getByRole("button", { name: "I understand" }).click();
  await expect(dialog).toHaveCount(0);
  expect(api.lastBody("POST", "/university/me/notice")).toEqual({ version: VERSION });
  expect(pageErrors).toEqual([]);
});

test("not shown again once accepted", async ({ page, api, signIn }) => {
  api.json("GET", "/university/me/notice", { version: VERSION, accepted: true });
  await signIn();
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("dialog", { name: TITLE })).toHaveCount(0);
});

test("a new version on the server is shown again; accepting old text is refused with a reload message", async ({ page, api, signIn }) => {
  api.json("GET", "/university/me/notice", { version: "2027-01-15", accepted: false });
  api.json("POST", "/university/me/notice", { error: "This notice has been updated.", version: "2027-01-15" }, 409);
  await signIn();
  await page.goto("/dashboard");
  const dialog = page.getByRole("dialog", { name: TITLE });
  await dialog.getByRole("button", { name: "I understand" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("This notice has been updated. Please reload the page and read it again.");
  await expect(dialog).toBeVisible();
});

test("a failed save keeps the notice open with a plain message, and a retry works", async ({ page, api, signIn }) => {
  api.json("GET", "/university/me/notice", { version: VERSION, accepted: false });
  api.json("POST", "/university/me/notice", { error: "Internal server error" }, 500);
  await signIn();
  await page.goto("/dashboard");
  const dialog = page.getByRole("dialog", { name: TITLE });
  await dialog.getByRole("button", { name: "I understand" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Could not save your answer. Please try again.");
  api.json("POST", "/university/me/notice", { version: VERSION, accepted: true });
  await dialog.getByRole("button", { name: "I understand" }).click();
  await expect(dialog).toHaveCount(0);
});

test("never blocks the portal when the API cannot answer (older API or offline)", async ({ page, api, signIn }) => {
  // Unmocked: the CI mock answers 404, as an API without the route would.
  await signIn();
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("dialog", { name: TITLE })).toHaveCount(0);
  api.on("GET", "/university/me/notice", (route) => route.abort("internetdisconnected"));
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("dialog", { name: TITLE })).toHaveCount(0);
});

test("on a 375 px phone the notice fits and its button is 44 px", async ({ page, api, signIn }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  api.json("GET", "/university/me/notice", { version: VERSION, accepted: false });
  await signIn();
  await page.goto("/dashboard");
  const dialog = page.getByRole("dialog", { name: TITLE });
  await expect(dialog).toBeInViewport({ ratio: 1 });
  const box = (await dialog.getByRole("button", { name: "I understand" }).boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
});
