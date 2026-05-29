# Installation guide (free Supabase)

Estimated time: **20–40 minutes**, one-time setup. No server at home.

## Prerequisites

- A [Supabase](https://supabase.com) account (free)
- A [Discord Developer](https://discord.com/developers/applications) application (free)
- Chrome, Firefox, or Opera to load the extension

---

## Step 1 — Supabase project

1. Go to [supabase.com](https://supabase.com) → **Start your project** → sign in (GitHub or email).
2. **New project**:
   - Name: `flyff-blacklist` (or any name)
   - Database password: save it in a password manager
   - Region: closest to your players (e.g. `West EU`)
3. Wait for provisioning (~2 min).

4. Copy credentials:
   - **Project Settings** → **API**
   - **Project URL** → e.g. `https://abcdefgh.supabase.co`
   - **anon public** key → long string starting with `eyJ...`

You will paste these into `extension/shared/config-bg.js` later.

---

## Step 2 — Discord OAuth

1. [Discord Developer Portal](https://discord.com/developers/applications) → **New Application** → name it (e.g. `FlyFF Community Blacklist`).
2. **OAuth2** tab:
   - **Redirects** → add:
     ```
     https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback
     ```
     (your Project URL + `/auth/v1/callback`)
   - Copy **Client ID** and **Client Secret**.

3. In Supabase: **Authentication** → **Providers** → **Discord**:
   - Enable Discord
   - Paste Client ID and Client Secret
   - Save

4. **Authentication** → **URL Configuration**:
   - **Site URL**: `https://YOUR_PROJECT.supabase.co` (not `localhost`)
   - **Redirect URLs** (required for sign-in):
     - **Chrome / Opera**: add the wildcard (recommended) or the exact URL from the error message if Discord fails (`https://xxxx.chromiumapp.org/`):
       ```
       https://*.chromiumapp.org/**
       ```
     - **Firefox**: same idea (`*.extensions.allizom.org` or your Firefox extension URL)
   - Click **Save**

   > Without this URL, Chrome shows *Authorization page could not be loaded* and sign-in fails.

---

## Step 3 — Create tables

1. Supabase → **SQL Editor** → **New query**
2. Paste the full file `supabase/migrations/001_initial_schema.sql` from this repo
3. **Run**

If errors mention `auth.users`, run only the `CREATE TYPE` and table statements first, then retry (the schema links `profiles.id` to Supabase Auth).

Apply later migrations in order (`002_…`, `003_…`, `004_…`) if you are setting up a fresh project.

---

## Step 4 — Deploy the API (Edge Functions)

Install [Node.js](https://nodejs.org/), then in a terminal:

```bash
npm install -g supabase
cd path/to/uflyff-community-blacklist-extension
supabase login
supabase link --project-ref YOUR_PROJECT_REF
```

The **project ref** is in the dashboard URL: `https://supabase.com/dashboard/project/abcdefgh` → ref = `abcdefgh`.

Deploy functions:

```bash
supabase functions deploy submit-vote
supabase functions deploy get-scores
supabase functions deploy list-blacklist
supabase functions deploy ensure-profile
supabase functions deploy moderator
```

> `get-scores` and `list-blacklist` are public (read without Discord). `submit-vote` and `moderator` require sign-in.

`SUPABASE_URL` and keys are injected automatically by Supabase when you deploy. Do not commit them to git.

---

## Step 5 — First moderator

1. Sign in once via the extension to create your profile in the database.
2. Supabase → **SQL Editor**, list profiles to find yours:

```sql
SELECT id, discord_id, discord_username, is_moderator FROM profiles;
```

3. Promote your account (replace with **your** `discord_id` from the query above):

```sql
UPDATE profiles SET is_moderator = TRUE WHERE discord_id = '123456789012345678';
```

4. Verify:

```sql
SELECT discord_username, is_moderator FROM profiles WHERE is_moderator = TRUE;
```

5. **Reopen** the extension popup (or sign out and back in with Discord). You should see:
   - the orange **Moderator** badge
   - the **Moderator panel** button

> If the button does not appear, the `discord_id` in SQL probably does not match the row in the database — copy the correct value from `SELECT`.

---

## Step 6 — Configure the extension

Copy the example:

```powershell
copy extension\shared\config-bg.example.js extension\shared\config-bg.js
```

Edit `extension/shared/config-bg.js`:

```javascript
CONFIG: {
  SUPABASE_URL: "https://abcdefgh.supabase.co",   // no /rest/v1/ !
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
},
```

> **Important:** the URL must be `https://xxx.supabase.co` only — **not** `.../rest/v1/`.

---

## Step 7 — Load the extension

> **Firefox and Chrome use different manifest formats.**  
> `manifest.json` defaults to **Chrome / Opera** (`service_worker`).

**Firefox**

1. **Required:** `powershell scripts/use-firefox.ps1` (copies the Firefox manifest)
2. `about:debugging` → **This Firefox** → **Load Temporary Add-on**
3. Select `extension/manifest.json`

**Chrome / Opera**

1. **Required** before first load:
   ```powershell
   powershell scripts/use-chrome.ps1
   ```
2. `chrome://extensions` → **Developer mode** → **Load unpacked**
3. Folder: `uflyff-community-blacklist-extension/extension`

Test: open [Character Ranking](https://universe.flyff.com/en/ranking/character?server=29) → extension icon → **Sign in with Discord** → vote on a player.

---

## Troubleshooting

| Issue | What to try |
|-------|-------------|
| *Receiving end does not exist* (blacklist / votes) | Chrome: `manifest.json` must use `service_worker` → `powershell scripts/use-chrome.ps1` then reload. Firefox: `scripts/use-firefox.ps1` |
| *Invalid API key* | Supabase → **Project Settings** → **API**: copy **Project URL** + **anon public** into `extension/shared/config-bg.js` (not `service_role`, no `/rest/v1/` in the URL), reload extension |
| *Authorization page could not be loaded* | Supabase → Auth → Redirect URLs: add the URL from the popup (`.chromiumapp.org/`); check Discord enabled under Providers |
| Empty popup (Chrome/Opera) | Run `scripts/use-chrome.ps1`, reload extension; check `shared/config-bg.js` |
| Firefox: `background.service_worker is disabled` | Run `scripts/use-firefox.ps1`, reload `manifest.json` |
| Discord sign-in fails | Discord redirect URI = your Supabase `.../auth/v1/callback` |
| « Receiving end does not exist » | Reload extension; ensure `config-bg.js` is filled in |
| « API error 401 » / Not signed in | 1) Sign in via Discord 2) Add browser redirect URL in Supabase → Auth → Redirect URLs 3) Redeploy `get-scores` if needed |
| « Wait X minutes » | Normal: 1 vote/hour, 5/day |
| No flags on names | No votes yet, or score above threshold |
| Moderator panel missing | Run SQL `is_moderator = TRUE` for your Discord id |

---

## Maintenance

- **Backups**: Supabase Free has limited backups; for critical communities, export periodically via SQL Editor.
- **Cost**: stay on Free while quotas are enough (dashboard **Usage**).

Hosting context: [HOSTING.md](./HOSTING.md)
