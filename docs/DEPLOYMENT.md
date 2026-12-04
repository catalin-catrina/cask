# CASK — where everything runs

Everything is on free tiers (December 2026). **No secret values in this file.** They live in Bitwarden, in the CASK entry (JWT secrets, Neon connection string, Stripe webhook secret, cron-job.org login).

## The map

```
visitor ──► cask.catalincatrina.com (Vercel: React build)
                └─ /api/* ──proxy──► cask-api.onrender.com (Render: Express API) ──► Neon (Postgres)
Stripe ──webhook──────────────────────► cask-api.onrender.com/api/stripe/webhook
cron-job.org ──every 10 min──────────► cask-api.onrender.com/api/health (keeps the API awake)
```

| Piece | Service | Name there | Region | Log in with |
|---|---|---|---|---|
| Code | GitHub | `catalin-catrina/cask`, branch `main` | — | GitHub |
| Website (`ui/`) | Vercel (Hobby) | project `cask` | global | GitHub |
| API (`api/`) | Render (Free) | web service `cask-api` | Frankfurt | GitHub |
| Database | Neon (Free) | project `CASK`, database `neondb` | Frankfurt (AWS eu-central-1) | GitHub |
| Payments | Stripe (sandbox / test mode) | account "Whiskey Store App", webhook destination `cask-production` | — | Stripe login |
| Keep-awake ping | cron-job.org | job `CASK API keep-awake` | — | email + password (Bitwarden) |
| Domain | Vercel (registrar + DNS) | `catalincatrina.com` | — | GitHub (Vercel) |

## URLs

- Live site: https://cask.catalincatrina.com (also https://cask-three.vercel.app)
- API: https://cask-api.onrender.com, health check: `/api/health` → `{"ok":true}`
- Dashboards: vercel.com · dashboard.render.com · console.neon.tech · dashboard.stripe.com · console.cron-job.org

## How each piece is set up

### Website: Vercel project `cask`
- Root Directory `ui`, framework Vite, build `npm run build`, output `dist`.
- **No Vercel environment variables.** Build-time values are in `ui/.env.production` (in git, all public): `VITE_API_URL=/api`, `VITE_STRIPE_PUBLISHABLE_KEY=pk_test_…`.
- `ui/vercel.json`: forwards `/api/*` to `https://cask-api.onrender.com/api/*`, and sends every other path to `index.html` (React Router). Because of the proxy the browser only talks to one origin, so the refresh-token cookie is first-party (`SameSite=Lax`).
- Domains (project → Settings → Domains): `cask.catalincatrina.com` and `cask-three.vercel.app`, both Production.
- Deploys automatically on every push to `main`.

### API: Render web service `cask-api`
- Root Directory `api`, Node **22** (pinned via `engines` in `api/package.json`; Node 26 breaks `jsonwebtoken`'s dependencies).
- Build: `npm ci && npm run build && npm run migrate:deploy` (installs, `prisma generate`, applies new migrations to Neon).
- Start: `npm start` (`tsx server.js`). Health check path `/api/health`.
- Environment variables (Render → cask-api → Environment). Values in Bitwarden or the noted source:

| Key | Value / source |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Neon → CASK → Connect, **pooling off** (no `-pooler`) |
| `JWT_ACCESS_SECRET` | Bitwarden (production-only, not the local one) |
| `JWT_REFRESH_SECRET` | Bitwarden (production-only) |
| `STRIPE_SECRET_KEY` | Stripe sandbox `sk_test_…` (same as local `api/.env`) |
| `STRIPE_WEBHOOK_SECRET` | Stripe → Workbench → Webhooks → `cask-production` → Signing secret |
| `CLIENT_URL` | `https://cask.catalincatrina.com,https://cask-three.vercel.app` |

- The API refuses to start if a required variable is missing (`api/config/env.js`); the Render log names it.
- Deploys automatically on pushes to `main` that change something in `api/`.
- **Free plan:** sleeps after 15 min idle; 750 instance hours/month per account (this always-awake service uses ~744).

### Database: Neon project `CASK`
- Free plan: 1 GB storage, scales to zero when idle (wakes in about a second).
- Schema comes from `api/prisma/migrations`, applied on every Render deploy. Data was seeded once from a laptop (`npx prisma db seed` with `DATABASE_URL` pointed at Neon).

### Payments: Stripe sandbox
- Test mode only. Test card `4242 4242 4242 4242`, any future date, any CVC.
- Webhook destination `cask-production` → `https://cask-api.onrender.com/api/stripe/webhook` (straight to Render, not through Vercel), Snapshot payload, API version `2026-09-30.endive`, events:
  `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`.
- The secret key's last 4 characters must match across Stripe, `api/.env` and Render (same sandbox).

### Keep-awake: cron-job.org
- Job `CASK API keep-awake`: GET `https://cask-api.onrender.com/api/health` every 10 min, emails on failure.
- `/api/health` doesn't touch the database, so Neon still sleeps when nobody shops.
- To share Render's 750 h with a second always-on service, switch to working hours only: crontab `*/10 8-19 * * 1-5` (~265 h/month).

### Domain: `catalincatrina.com`
- Bought through Vercel, DNS managed by Vercel, **auto-renews April 20, 2027** (paid).
- `cask.catalincatrina.com` → Vercel project `cask`.
- `portfolio.catalincatrina.com` → Vercel project `portfolio`.
- `catalincatrina.com` and `www` → 308 redirect to `portfolio.catalincatrina.com` (set on the `portfolio` project), until a new portfolio takes the bare domain.

## Common tasks

| I want to… | Do this |
|---|---|
| Ship a change | Push to `main`. Vercel rebuilds `ui`, Render rebuilds `api` (if `api/` changed). |
| Change the database schema | Locally `npx prisma migrate dev --name …`, commit the new migration folder, push. Render's build applies it to Neon. |
| Add an environment variable | Add it to `api/.env.example`, your local `api/.env`, **and** Render → Environment (then Save, rebuild, and deploy). |
| See why the API is down | Render → cask-api → Logs. A missing variable or a crash shows there. |
| See why an order stayed "Awaiting payment" | Stripe → Workbench → Webhooks → `cask-production` → event deliveries (400 = wrong signing secret, 404 = wrong URL, timeout = Render was asleep; Stripe retries). |
| Sign everyone out / rotate JWT secrets | Generate new ones (`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`), update Bitwarden + Render. Users just log in again. |
| Run something against the live DB from my laptop | In a Git Bash terminal: `export DATABASE_URL="<Neon string>"`, run the command, close the terminal. |
| Check the ping works | cron-job.org → job → History: entries every 10 min with status 200. |
