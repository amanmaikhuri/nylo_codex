# Nylo

Nylo is a responsive self-reflection prototype for daily check-ins, journaling, gentle activity experiments, and weekly review.

## Run locally

```sh
npm install
npm run dev
```

Create a production bundle with `npm run build`.

## What is implemented

- Daily mood, energy, stress, sleep, emotions, context, and gratitude check-ins
- Journal create, edit, delete, tags, search, and guided prompts
- Mood chart, check-in history, and a deterministic sleep/stress observation
- Optional wellness activities with personal notes
- Weekly averages and a saved weekly reflection
- Profile preferences, local data export, and local data deletion
- Responsive desktop and mobile layouts
- A supportive safety notice for selected crisis-related phrases

The app starts with empty history; it does not seed example wellness data. Pattern observations use recorded check-ins and explain their limits.

## Current storage and security boundary

This build stores entries in this browser's localStorage. There is no registration, login, cloud sync, backend, AI service, or account-level authorization configured. Anyone using the same browser profile may be able to access this data. Do not treat the current build as secure storage for sensitive production use.

The supplied blueprint's React, TypeScript, Supabase Auth, Express, PostgreSQL, and Prisma stack could not be installed because npm registry DNS was unavailable in the project environment. The working prototype therefore stays on the existing Vite starter and uses browser-native JavaScript and CSS. Before multi-user or cross-device use, migrate to the blueprint stack, add server-side ownership checks for every user record, and configure secure authentication and database storage.

Nylo is a self-reflection and wellness tool, not a clinical or crisis service. It does not diagnose, treat, or monitor a person's safety.
