# Nylo

A calm self-reflection app for daily check-ins, journaling, gentle activities, weekly review, reading, and crisis support.

## Stack
- Vite and vanilla JavaScript/CSS
- Express API, MongoDB/Mongoose storage
- bcrypt password hashing, signed HTTP-only session cookies
- Server-enforced admin role for publishing

## MongoDB setup
MongoDB uses a server-side **connection URI**, not a browser API key. Copy `.env.example` to `.env`, then set:
- `MONGODB_URI`: your MongoDB connection string
- `JWT_SECRET`: a random secret, at least 32 characters
- `ADMIN_EMAIL` and `ADMIN_PASSWORD`: the private editor account (password 12–72 bytes)

The API creates the admin on first connection. Public sign-up can only create regular users. `.env` is Git-ignored. Keep credentials out of frontend variables and source control. Restrict MongoDB network access.

Run `npm run config:check` to check the required settings without printing their values. `TRUST_PROXY_HOPS` defaults to `0` locally and is automatically set to at least one hop on Vercel so request throttling and secure origin checks see the real deployment host.

## Run locally
After filling in `.env`, run the combined local development command:

```sh
npm install
npm run dev
```

`npm run dev` starts the local API, waits for `/api/health`, and then launches Vite, preventing API proxy requests from racing API startup. If you prefer separate terminals, run `npm run api:watch` first, wait for its listening message, then run `npm run dev:web`. Vite proxies `/api` to the same `PORT` used by Express. `/api/health` should return `200` with `database: "idle"` before the first database-backed request. A working MongoDB connection is required to sign in and use account data; Nylo does not save guest data in the browser.

Build the web app with `npm run build`.

## Deploy on Vercel

The project includes a Vercel function at `api/[...path].js` for the Express API and a SPA rewrite for direct visits to routes such as `/login`, `/journal`, and `/learn`. The API connects to MongoDB on demand and reuses the connection while a function instance stays warm.

In Vercel Project Settings → Environment Variables, add `MONGODB_URI`, `JWT_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` for Production and Preview as needed. A local `.env` file is Git-ignored and is not a substitute for Vercel's project variables. Keep credentials server-only: do not prefix them with `VITE_`, commit `.env`, or include credential values in client code. `CLIENT_ORIGIN` is only needed when serving the API from a separate origin; same-origin Vercel deployments are checked against the request host. Allow the Vercel function to reach the MongoDB cluster through your database network settings.

Do not set `NODE_ENV=development` in Vercel. Let Vercel set its runtime mode; the API uses secure session cookies on Vercel even if that variable was previously imported from a local `.env` file.

Set `PUBLIC_SITE_URL` to your canonical HTTPS domain if you have a custom domain. Otherwise the Vite build uses Vercel's `VERCEL_PROJECT_PRODUCTION_URL`; enable automatic exposure of Vercel system environment variables in Project Settings. The build writes absolute Open Graph and Twitter image URLs to `dist/index.html`, pointing to `public/nylo-og.png`.

After changing environment variables, trigger a new deployment; old Vercel deployments keep their original variable values. Keep the Vercel project root set to this directory and use the Vite defaults (`npm run build`, output directory `dist`). If MongoDB is in a specific region, place the Vercel function near it to reduce request latency.

## Included
- Mood, energy, stress, sleep and emotion check-ins; seven-day mood strip and insights
- Journal, activity ideas, and weekly review
- MongoDB-backed registration, sign-in, logout, and per-user reflection sync
- Starter reading collection and Medium-like admin authoring/publishing screen
- Crisis-support page with region-labeled official phone resources
- Responsive desktop and mobile layouts

## Care and privacy
Nylo is a self-reflection tool, not clinical care. It does not diagnose, treat, monitor safety, or replace professional help. Crisis links are region-specific; use local emergency services in an immediate emergency. Guest data stays in the browser. Signed-in data is sent to the configured MongoDB database through the Nylo API.
