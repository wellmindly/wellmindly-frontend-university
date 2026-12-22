# CLAUDE.md - WellMindly University Portal

Partner-university SPA for university.wellmindly.com. University staff see anonymous campus aggregates only.
Cross-repo rules (branch + draft PR, never push to `main`, test DB and dummy keys only): `../wellmindly-workspace/CLAUDE.md`.
Super admins use admin.wellmindly.com (`wellmindly-admin`). This portal has no admin sign-in.

## Stack
React 19, TypeScript ~6, Vite 8, Tailwind v4 (`@tailwindcss/vite`, CSS-first in `src/index.css`), react-router-dom 7,
axios, framer-motion, jspdf (PDF report, loaded on demand), jwt-decode, lucide-react. ESLint 10 flat config.
Browser tests live in `e2e-ci/` (Playwright, API mocked, never touches a backend): `npm run build` then `npm run e2e:ci`.

## Commands
```bash
npm ci
cp .env.example .env        # do this first, see Gotchas
npm run dev                 # http://localhost:5176 (strictPort)
npm run build               # tsc -b && vite build -> dist/
npm run lint                # eslint .
npm run preview
VITE_API_URL=https://api.ci.invalid/api npm run build && npm run e2e:ci   # browser tests (CI runs them on every PR)
```
Local backend: `wellmindly-backend` on :5000 (`VITE_API_URL=http://localhost:5000/api`).

## Structure
- `src/App.tsx`: `/login`, `/dashboard` (ProtectedRoute, role UNIVERSITY only), `/` -> `/login`, anything else -> `/`.
- `src/pages/Login.tsx`: university sign-in and emailed-code password reset. Sends `role: 'UNIVERSITY'` to `/auth/login` and `/auth/reset-password`.
- `src/pages/UniversityDashboard.tsx`: shell, Previews, Reports and the PDF. Campus Overview, the only live tab (`GET /university/metrics`), is
  `src/components/CampusOverview.tsx`; label and period helpers shared with the PDF are in `src/lib/metrics.ts`.
  Its Mood trends section (`src/components/MoodTrends.tsx`, labels in `src/lib/mood.ts`) shows `moodTrend` (12 complete weeks) and, with the
  All students / By year picker, `GET /university/metrics?groupBy=yearOfStudy` (`groups`). Year is the only group view (the API refuses
  faculty: two dimensions can be subtracted to isolate small groups); hidden weeks, groups and bands
  read "Hidden: fewer than 10 students"; mood bands are campus-wide only (the API never splits them by group).
  The four sample pages (Previews: Engagement, Landscape, Early Warning, Outcomes) are `src/components/Previews.tsx`, with order and demo copy in `src/lib/previews.ts`. They are a sales demo for a fictional campus: keep the
  sticky "Sample data — not your students" banner, invented numbers only, region-neutral wording (no currency, country or term system),
  no FERPA/HIPAA/GDPR claims, and "counselor" (never "coach"). PDF sections 3-4 of the sample pack are illustrative. Keep those badges.
- `src/services/api.ts`: axios; base is `VITE_API_URL` normalised to end in `/api`. A 401 on an authenticated call outside `/auth/`
  clears the session and redirects to `/login`, which then says "Your session expired. Please sign in again." (sessionStorage flag, also set when a stored token has run out). Use `apiErrorMessage()` for error text: it returns the connection sentence when nothing answered and the page's own fallback for 5xx, never raw server text. Sign-in uses `loginErrorMessage()` ("Incorrect…" only for a 401; a 403 says "This account can't sign in to the University Portal.").
- `src/components/ErrorBoundary.tsx`: one around the routes and one around the dashboard tab content (sidebar and tabs stay; switching tabs clears it).
- `src/components/StaffNotice.tsx`: the staff acceptable-use notice ("Before you start"), mounted with the dashboard route. Shown until
  `GET /university/me/notice` says this text's version was accepted; "I understand" posts `{ version: NOTICE_VERSION }`. Change the text,
  `NOTICE_VERSION` and the backend's `POLICY_VERSIONS.university_staff_notice` together. A failed check never blocks the portal, a server
  version other than `NOTICE_VERSION` shows nothing (separate deploys and rollbacks must not lock staff out), a 409 on accept closes it with a reload hint, and after any other failed save "Continue for now" closes it for the session without recording anything.
- `src/context/AuthContext.tsx`: session in `localStorage` (`token`, `user`); JWT expiry is checked on load.
- `src/components/ProtectedRoute.tsx`: role gate; other roles see a 403 page.
- `src/types/index.ts`: API shapes, including the small-cohort contract (`suppressed`, `minCohortSize`, nullable fields).
- `src/lib/analytics.ts`, `AnalyticsTracker.tsx`, `CookieConsentBanner.tsx`: consent-gated GA4 (`loadClarity` is a no-op here, so Clarity never loads).
- Not imported: `src/App.css`, `src/assets/*`, `tailwind.config.js` (Tailwind v4 reads `src/index.css`). Check before deleting.

## Data-protection rules (binding)
- Universities see aggregates for cohorts of at least 10 students. The backend enforces this (`MIN_COHORT_SIZE = 10` in
  `wellmindly-backend` `src/lib/universityCohort.ts`, used by `src/routes/university.ts`) and returns `null` for any value that would describe fewer students.
- `null` means hidden, not zero. Show it as "Hidden: fewer than 10 students" (`hiddenCaption`). When `suppressed` is true, show the
  "not enough responses" state and never display `clusterAverage`.
- Never add a view, export, tooltip, drill-down or table of individual students: no names, emails, per-student rows,
  single-student scores, min/max scores or check-in and chat content.
- No cohort filters unless the server applies the same suppression to the filtered result. The only one is the year-of-study
  group view, which the server suppresses across all year groups. Never add a second dimension (faculty or any other) or a cross filter.
- Copy must stay true for the aggregates-only promise. Do not describe any sample figure as this campus's data.

## Deploy
- `.github/workflows/deploy.yml`: push to `main` (or manual dispatch) -> Node 20, `npm ci`, `npm run build` with
  `VITE_API_URL` from a repo secret, then AWS credentials via GitHub OIDC role `wellmindly-deploy-university`
  (`arn:aws:iam::483591406664:role/wellmindly-deploy-university`, ap-south-1).
- S3 sync to `university.wellmindly.com`: hashed `assets/` are immutable for a year; HTML is `no-cache`; `--delete` for the rest.
  Then CloudFront invalidation `/*` on distribution `E36RHEZKOKXO07`.
- A merge to `main` is a production deploy.
- `.github/workflows/ci.yml` runs `npm run build`, `npm run lint` and the `e2e-ci` browser tests on every pull request. Run all three locally before pushing.

## Env vars (build time, `import.meta.env`)
- `VITE_API_URL` (`src/services/api.ts`): unset in dev falls back to `http://localhost:5000/api`. Unset in a production build
  falls back to `https://api.wellmindly.com/api`.
- `VITE_GA_MEASUREMENT_ID`, `VITE_CLARITY_PROJECT_ID` (`src/lib/analytics.ts`): leave blank in dev.
- Every `VITE_*` value is public in the bundle. Never put secrets in them.

## Gotchas
- Create `.env` before local work so the app talks to your local backend, not production.
- Ports: 5174 is the counselor portal, 5175 is auraflow, this app is 5176.
- Login rejects passwords under 8 characters before calling the API.
- jsPDF is loaded with a dynamic `import("jspdf")` in `handleDownloadSampleReport` (UniversityDashboard.tsx). Keep it lazy so it stays out of the main chunk.
- Copy rules: avoid journey, wellness, mental health, resilience, transform, empower.
- Never use personal emails, real passwords or demo credentials in code, docs or PR text.
