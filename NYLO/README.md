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

Run `npm run config:check` to check the required settings without printing their values. If the app sits behind a reverse proxy, set `TRUST_PROXY_HOPS` to the exact number of trusted proxy hops; keep it at `0` for local development.

## Run locally
After filling in `.env`, use two terminals:

```sh
npm install
npm run api:watch
```

```sh
npm run dev
```

Open the Vite URL. Vite proxies `/api` to Express. Without a working MongoDB connection, guest mode still runs with data saved in that browser; login, sync, and publishing need the API and database.

Build the web app with `npm run build`. For deployment, configure `CLIENT_ORIGIN`, HTTPS and secure cookies, and a restricted database URI.

## Included
- Mood, energy, stress, sleep and emotion check-ins; seven-day mood strip and insights
- Journal, activity ideas, and weekly review
- MongoDB-backed registration, sign-in, logout, and per-user reflection sync
- Starter reading collection and Medium-like admin authoring/publishing screen
- Crisis-support page with region-labeled official phone resources
- Responsive desktop and mobile layouts

## Care and privacy
Nylo is a self-reflection tool, not clinical care. It does not diagnose, treat, monitor safety, or replace professional help. Crisis links are region-specific; use local emergency services in an immediate emergency. Guest data stays in the browser. Signed-in data is sent to the configured MongoDB database through the Nylo API.
