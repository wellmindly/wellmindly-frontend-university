import { test, expect, METRICS_OPEN } from "./fixtures";

/* ============================================================================
   Launch audit fixes: sign-in tells a network failure from a wrong password,
   an expired session explains itself on the sign-in page, a broken view shows
   a calm message, and server text is never shown raw.
   ========================================================================= */

async function submitLogin(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByLabel("University email").fill("campus.admin@ci-campus.example.test");
  await page.getByLabel("Password", { exact: true }).fill("not-a-real-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

test("sign-in that cannot reach the API says so, not 'Incorrect'", async ({ page, api, pageErrors }) => {
  api.on("POST", "/auth/login", (route) => route.abort("failed"));
  await submitLogin(page);
  const alert = page.getByRole("alert").filter({ hasText: "We couldn't reach WellMindly. Check your connection and try again." });
  await expect(alert).toBeVisible();
  await expect(page.getByText(/incorrect/i)).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});

test("a server fault on sign-in reads as a plain sentence, not the server's text", async ({ page, api }) => {
  api.json("POST", "/auth/login", { error: "Internal server error" }, 500);
  await submitLogin(page);
  await expect(page.getByRole("alert").filter({ hasText: "Sign-in is not available right now. Please try again in a few minutes." })).toBeVisible();
  await expect(page.getByText("Internal server error")).toHaveCount(0);
  await expect(page.getByText(/incorrect/i)).toHaveCount(0);
});

test("a 401 without a message falls back to 'Incorrect email or password.'", async ({ page, api }) => {
  api.json("POST", "/auth/login", {}, 401);
  await submitLogin(page);
  await expect(page.getByRole("alert").filter({ hasText: "Incorrect email or password." })).toBeVisible();
});

test("a session rejected on the dashboard lands on sign-in with a session-expired message", async ({ page, api, signIn }) => {
  api.json("GET", "/university/metrics", { error: "Token has expired" }, 401);
  await signIn();
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("status").filter({ hasText: "Your session expired. Please sign in again." })).toBeVisible();
  // Once only: a reload no longer shows it.
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("Your session expired. Please sign in again.")).toHaveCount(0);
});

test("a token that ran out while away shows the session-expired message", async ({ page, context }) => {
  const expired = `e30.${Buffer.from(JSON.stringify({ exp: 1_000_000_000 })).toString("base64url")}.ci`;
  await context.addInitScript(([t]) => {
    if (sessionStorage.getItem("ci-expired-set")) return;
    sessionStorage.setItem("ci-expired-set", "1");
    localStorage.setItem("token", t);
    localStorage.setItem("user", JSON.stringify({ id: "u1", role: "UNIVERSITY", email: "campus.admin@ci-campus.example.test" }));
  }, [expired] as const);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByText("Your session expired. Please sign in again.")).toBeVisible();
});

test("a fresh visit to sign-in shows no session message", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("Your session expired")).toHaveCount(0);
});

test("a tab that throws while rendering shows a calm message; the tabs stay and switching clears it", async ({ page, api, signIn }) => {
  // An assessment title that is an object makes React throw inside the overview tab.
  api.json("GET", "/university/metrics", { ...METRICS_OPEN, quizMetrics: [{ ...METRICS_OPEN.quizMetrics[0], title: { odd: true } }] });
  await signIn();
  await page.goto("/dashboard");
  const alert = page.getByRole("alert").filter({ hasText: "This page did not load properly" });
  await expect(alert).toBeVisible();
  await expect(alert.getByRole("button", { name: "Reload page" })).toBeVisible();
  await page.getByRole("button", { name: "Reports", exact: true }).first().click();
  await expect(page.getByRole("heading", { level: 2, name: "Reports" })).toBeVisible();
  await expect(page.getByText("This page did not load properly")).toHaveCount(0);
});

test("an error outside the tabs is caught by the app-level boundary, never a blank page", async ({ page, api, signIn }) => {
  // The campus name renders in the dashboard shell, outside the tab boundary.
  api.json("GET", "/university/metrics", { ...METRICS_OPEN, university: { ...METRICS_OPEN.university, name: { odd: true } } });
  await signIn();
  await page.goto("/dashboard");
  const alert = page.getByRole("alert").filter({ hasText: "This page did not load properly" });
  await expect(alert).toBeVisible();
  await expect(alert.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(alert.getByRole("button", { name: "Reload page" })).toBeVisible();
});

test("Reports headings follow the page heading in order", async ({ page, api, signIn }) => {
  api.json("GET", "/university/metrics", METRICS_OPEN);
  await signIn();
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Reports", exact: true }).first().click();
  await expect(page.getByRole("heading", { level: 2, name: "Reports" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 3, name: "Download your report" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 3, name: "Download sample pack" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 4 })).toHaveCount(0);
});
