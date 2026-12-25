# Daily tracker

A small web app for one person: workouts, spending, things done and a journal. No build step.

- `index.html` is the app, `store.js` is sign-in and storage, `supabase.js` is the supabase-js 2.120.0 browser build, unchanged.
- Data lives in one Supabase table, `entries` (see `schema.sql`). Row level security lets each account reach only its own rows, and a database trigger allows a single email to have an account. The key in `store.js` is the public one.
- It is served by GitHub Pages from `main`.
