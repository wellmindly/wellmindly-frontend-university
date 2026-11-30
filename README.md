# WellMindly University Portal

The partner-university portal for WellMindly, served at university.wellmindly.com. University staff sign in to see
anonymous campus aggregates. Figures for cohorts under 10 students are hidden by the backend, and no individual student
data is shown.

Built with React 19, TypeScript, Vite 8 and Tailwind v4. See [CLAUDE.md](CLAUDE.md) for architecture, data-protection
rules and deploy details.

## Run locally

```bash
npm ci
cp .env.example .env     # set VITE_API_URL to your local backend
npm run dev              # http://localhost:5176
```

The backend (`wellmindly-backend`) runs on port 5000 by default. Use test data and dummy keys only.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server on port 5176 |
| `npm run build` | Type-check (`tsc -b`) and build to `dist/` |
| `npm run lint` | ESLint |
| `npm run preview` | Serve the production build locally |

## Environment

| Variable | Purpose |
|---|---|
| `VITE_API_URL` | Backend base URL (`/api` is appended if missing) |
| `VITE_GA_MEASUREMENT_ID` | Google Analytics 4 ID, optional |
| `VITE_CLARITY_PROJECT_ID` | Microsoft Clarity project ID, optional |

`VITE_*` values are public in the built bundle. Do not put secrets in them.

## Deploy

Pushes to `main` deploy to production. The workflow builds the app, syncs it to S3 and invalidates CloudFront. Pull
requests run build and lint checks. Work on a branch and open a draft pull request.
