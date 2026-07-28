# Community database hosting

## What you need

| Need | Solution |
|------|----------|
| Database available 24/7 | **Cloud** server on the internet |
| Free to start | Provider free tier |
| No PC always on | **No** self-hosting at home |

You do **not** need to leave your computer running. The database runs on the provider’s servers; the extension connects over the internet.

## What is Supabase?

**Supabase** is an online service (free tier with limits) that provides:

- a **PostgreSQL** database (votes, players, moderators);
- an **API** to read and write that data;
- **Discord authentication** for voters.

It is similar to **Firebase** (Google), but this project uses Supabase because:

- the free tier is enough for a FlyFF community;
- **Discord OAuth** is built in;
- the codebase is already written for Supabase.

You do not install anything on your PC to run the database: create an account at [supabase.com](https://supabase.com), then point the extension at your project URL and **anon** key.

## Cost: free (Free plan)

The Supabase **Free** plan includes roughly:

- 500 MB database;
- 50,000 monthly active users (auth);
- limited bandwidth, usually enough to get started.

For a FlyFF community blacklist, that is typically **more than enough**. If the community grows a lot, Supabase offers paid plans; you are not required to upgrade immediately.

A credit card is usually **not required** for a Free project (check current terms on supabase.com).

## Simple diagram

```
  Your browser                         Internet                    Supabase (free)
 ┌─────────────────┐                                              ┌──────────────────┐
 │ Extension       │  ─── votes, scores, Discord sign-in ───►   │ PostgreSQL       │
 │ (Chrome/Firefox)│                                              │ + API + Auth     │
 └─────────────────┘                                              └──────────────────┘
         │
         ▼
  FlyFF Universe ranking page
```

## Free alternatives (if you are comparing)

| Service | Free? | For this project |
|---------|-------|------------------|
| **Supabase** | Yes (Free) | ✅ Already implemented, Discord is straightforward |
| **Firebase** | Yes (Spark) | Possible but rewrite + harder Discord setup |
| **PC at home** | “Free” | ❌ PC on 24/7 — not your case |
| **Free VPS** | Rare / limited | Needs server admin skills |

**Recommendation:** stay on **Supabase** and follow [SETUP.md](./SETUP.md).

## Your responsibilities

1. **Create** the Supabase project (once, ~15–30 min).
2. **Deploy** the SQL schema and Edge Functions (step-by-step in SETUP).
3. **Configure** `extension/shared/config-bg.js` with the project URL and **public** (anon) key.
4. **Never** put the `service_role` key in the extension — it stays on Supabase only.

The **anon** key in the extension is expected: it is public; security rules live on the server.

## Free plan auto-pause

Supabase **pauses Free projects** after about **7 days with little or no database activity**. Dashboard visits alone are not enough — you need real API/DB requests.

A daily keep-alive is already in this repo: [`.github/workflows/keep-alive.yml`](../.github/workflows/keep-alive.yml). It runs a tiny REST `SELECT` on the `players` table.

**Setup (once):**

1. GitHub repo → **Settings** → **Secrets and variables** → **Actions**
2. Add:
   - `SUPABASE_URL` — e.g. `https://abcdefgh.supabase.co`
   - `SUPABASE_ANON_KEY` — anon public key (never `service_role`)
3. Optionally run **Actions** → **Keep Supabase Alive** → **Run workflow** to test

Do **not** rely on `pg_cron` inside the database for this: if the project pauses, those jobs stop too. An external scheduler (GitHub Actions) is required.

Paid plans are never auto-paused for inactivity.

## Next step

Detailed installation: **[SETUP.md](./SETUP.md)**
