import { test, expect, UNIVERSITY_USER, METRICS_OPEN } from "./fixtures";

/* ============================================================================
   Login. If the Sign In button is covered by the consent bar or the error is
   lost, a campus administrator cannot reach their reports.
   ========================================================================= */

test.describe("login page", () => {
  // The consent bar must stay on screen here: the point is that Sign In is
  // still reachable with it showing.
  test.use({ cookieBar: "keep" });

  for (const vp of [
    { name: "375x667", width: 375, height: 667 },
    { name: "1280x720", width: 1280, height: 720 },
  ]) {
    test(`renders and Sign In is tappable with the consent bar showing at ${vp.name}`, async ({ page, api, pageErrors }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/login");

      await expect(page.getByRole("heading", { level: 1, name: "Enterprise Access" })).toBeVisible();
      const bar = page.getByRole("region", { name: "Cookie and Privacy Consent" });
      await expect(bar).toBeVisible();

      await page.getByLabel("Enterprise Email Address").fill("campus.admin@ci-campus.example.test");
      await page.getByLabel("Password", { exact: true }).fill("not-a-real-password");

      const signIn = page.getByRole("button", { name: "Sign In to Wellmindly" });
      await signIn.scrollIntoViewIfNeeded();
      // The button must sit fully above the fixed consent bar, not behind it.
      const btn = (await signIn.boundingBox())!;
      const barBox = (await bar.boundingBox())!;
      expect(btn.y + btn.height).toBeLessThanOrEqual(barBox.y + 1);
      expect(btn.y).toBeGreaterThanOrEqual(0);

      api.json("POST", "/auth/login", { error: "Invalid email or password." }, 401);
      // A real (non-forced) click: Playwright fails it if another element would receive it.
      await signIn.click();

      await expect(page.getByRole("alert").filter({ hasText: "Invalid email or password." })).toBeVisible();
      expect(api.count("POST", "/auth/login")).toBe(1);
      expect(api.lastBody("POST", "/auth/login")).toEqual({
        email: "campus.admin@ci-campus.example.test",
        password: "not-a-real-password",
        role: "UNIVERSITY",
      });
      expect(pageErrors).toEqual([]);
    });
  }
});

test("a successful sign-in lands on Campus Overview", async ({ page, api, pageErrors }) => {
  api.json("POST", "/auth/login", {
    token: `e30.${Buffer.from(JSON.stringify({ exp: 4102444800 })).toString("base64url")}.ci`,
    user: UNIVERSITY_USER,
  });
  api.json("GET", "/university/metrics", METRICS_OPEN);

  await page.goto("/login");
  await page.getByLabel("Enterprise Email Address").fill("campus.admin@ci-campus.example.test");
  await page.getByLabel("Password", { exact: true }).fill("not-a-real-password");
  await page.getByRole("button", { name: "Sign In to Wellmindly" }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { level: 1, name: "Campus Overview" })).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test("an expired session on the dashboard returns to login", async ({ page, api, signIn }) => {
  api.json("GET", "/university/metrics", { error: "Token has expired" }, 401);
  await signIn();
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
  expect(await page.evaluate(() => localStorage.getItem("token"))).toBeNull();
});
