import { test as base, expect, type Route } from "@playwright/test";

/* ============================================================================
   Shared fixtures for the CI suite.

   Every request that does not go to the preview origin is intercepted:

     - `/api/...` is answered from the table registered with `api.on(...)`;
       a route nobody registered gets a 404 `{ error }` (the app has to cope).
     - anything else (fonts, analytics) is aborted.

   So the suite works without network access and can never hit production.
   Paths are relative to /api, so the metrics route is `/university/metrics`.

   Everything the mocked API returns is invented. Nothing here is a real
   campus, student or token.
   ========================================================================= */

type Handler = (route: Route) => Promise<void> | void;

export interface RecordedRequest {
  method: string;
  path: string;
  body: unknown;
}

export class ApiMock {
  private table = new Map<string, Handler>();
  /** Every API call the page made, as "METHOD /path". */
  readonly calls: string[] = [];
  /** The same calls with their parsed JSON bodies, in order. */
  readonly requests: RecordedRequest[] = [];

  /** Register a handler for `METHOD /path` (path relative to /api, no query string). */
  on(method: string, path: string, handler: Handler): this {
    this.table.set(`${method.toUpperCase()} ${path}`, handler);
    return this;
  }

  json(method: string, path: string, body: unknown, status = 200): this {
    return this.on(method, path, (route) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) }),
    );
  }

  /** How many times `METHOD /path` was called. */
  count(method: string, path: string): number {
    return this.calls.filter((c) => c === `${method.toUpperCase()} ${path}`).length;
  }

  /** The body of the most recent `METHOD /path` call, or undefined. */
  lastBody(method: string, path: string): unknown {
    const hits = this.requests.filter((r) => r.method === method.toUpperCase() && r.path === path);
    return hits[hits.length - 1]?.body;
  }

  async handle(route: Route): Promise<void> {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.replace(/^\/api/, "");
    const key = `${req.method()} ${path}`;
    this.calls.push(key);
    let body: unknown = undefined;
    try {
      body = req.postDataJSON();
    } catch {
      body = req.postData();
    }
    this.requests.push({ method: req.method(), path, body });
    const handler = this.table.get(key);
    if (handler) return handler(route);
    return route.fulfill({
      status: 404,
      contentType: "application/json",
      body: JSON.stringify({ error: "not mocked in CI" }),
    });
  }
}

export const UNIVERSITY_USER = {
  id: "ci-university-admin",
  email: "campus.admin@ci-campus.example.test",
  firstName: "Casey",
  lastName: "Registrar",
  role: "UNIVERSITY",
  universityId: "ci-university",
  universityDomain: "ci-campus.example.test",
  universityVerified: true,
};

/** An unsigned JWT-shaped token that expires far in the future. The app only decodes `exp`. */
function fakeToken(): string {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub: UNIVERSITY_USER.id, role: "UNIVERSITY", exp: 4102444800 })}.ci`;
}

interface Fixtures {
  api: ApiMock;
  /** Uncaught exceptions thrown in the page. */
  pageErrors: string[];
  /** Native dialogs (alert/confirm/prompt) the page opened. The app must never use them. */
  nativeDialogs: string[];
  /** Whether the cookie bar is dismissed automatically (default) or left on screen. */
  cookieBar: "dismiss" | "keep";
  /** Sign in as a fake university admin (localStorage token + user) before the page loads. */
  signIn: () => Promise<void>;
}

export const test = base.extend<Fixtures>({
  cookieBar: ["dismiss", { option: true }],

  // Auto: network isolation must apply to every test, including ones that never
  // register a mock, or an unmocked call would reach the real API.
  api: [async ({ context, baseURL }, use) => {
    const api = new ApiMock();
    const appOrigin = new URL(baseURL!).origin;
    await context.route(
      (url) => url.origin !== appOrigin,
      (route) => {
        if (new URL(route.request().url()).pathname.startsWith("/api/")) return api.handle(route);
        return route.abort("blockedbyclient");
      },
    );
    await use(api);
  }, { auto: true }],

  // Auto: choose "Essentials" whenever the cookie banner appears, so it never
  // covers the page under test. Tests about the banner opt out with cookieBar "keep".
  page: async ({ page, cookieBar }, use) => {
    if (cookieBar === "dismiss") {
      await page.addLocatorHandler(
        page.getByRole("region", { name: "Cookie and Privacy Consent" }).getByRole("button", { name: /^Essentials/ }),
        (essentials) => essentials.click(),
      );
    }
    await use(page);
  },

  pageErrors: [async ({ page }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await use(errors);
  }, { auto: true }],

  // Auto, and every dialog is dismissed so the page cannot hang on one; tests assert the list is empty.
  nativeDialogs: [async ({ page }, use) => {
    const seen: string[] = [];
    page.on("dialog", (d) => {
      seen.push(`${d.type()}: ${d.message()}`);
      void d.dismiss();
    });
    await use(seen);
  }, { auto: true }],

  signIn: async ({ context }, use) => {
    await use(async () => {
      const token = fakeToken();
      await context.addInitScript(
        ([t, u]) => {
          // Once per tab: the app signs out with a full reload, which must not sign back in.
          if (sessionStorage.getItem("ci-signed-in")) return;
          sessionStorage.setItem("ci-signed-in", "1");
          localStorage.setItem("token", t);
          localStorage.setItem("user", u);
        },
        [token, JSON.stringify(UNIVERSITY_USER)] as const,
      );
    });
  },
});

export { expect };

/* ---------------------------------------------------------------------------
   Canned `GET /university/metrics` bodies (see UniversityMetrics in src/types).
   --------------------------------------------------------------------------- */

const UNIVERSITY = { id: "ci-university", name: "Ci Campus University", domain: "ci-campus.example.test" };

/** k = 10 or more students: every figure is shown. Values avoid the sample-page numbers. */
export const METRICS_OPEN = {
  university: UNIVERSITY,
  suppressed: false,
  minCohortSize: 10,
  totalStudents: 1234,
  participatingStudents: 417,
  participationRate: 34,
  totalSubmissions: 2951,
  clusterAverage: 11.5,
  classificationDistribution: [{ label: "Steady", count: 300, percentage: 29 }],
  quizMetrics: [
    // Mean fits its maximum: quoted.
    { quizId: "q1", title: "Stress Check CI", category: "stress", maxScore: 40, totalSubmissions: 811, averageScore: 17, minScore: null, maxObservedScore: null },
    // Stored on another scale than its maximum (BUGS B-157): the mean must not be quoted.
    { quizId: "q2", title: "Sleep Habits CI", category: "sleep", maxScore: 10, totalSubmissions: 405, averageScore: 62, minScore: null, maxObservedScore: null },
  ],
  submissionTrend: [
    { date: "2026-03-02", count: 130 },
    { date: "2026-03-09", count: 175 },
  ],
};

/** Fewer than 10 students have participated: the API withholds everything and sends nulls. */
export const METRICS_SUPPRESSED = {
  university: UNIVERSITY,
  suppressed: true,
  minCohortSize: 10,
  totalStudents: null,
  participatingStudents: null,
  participationRate: null,
  totalSubmissions: null,
  clusterAverage: 0,
  classificationDistribution: [],
  quizMetrics: [],
  submissionTrend: [],
};
