# FlyFF Community Blacklist

Browser extension ([Chrome](https://chromewebstore.google.com/detail/flyff-community-blacklist/ekcaicakjmcbjoaidmbhikldjefjbbhn), [Firefox](https://addons.mozilla.org/fr/firefox/addon/flyff-community-blacklist/), [Opera](https://chromewebstore.google.com/detail/flyff-community-blacklist/ekcaicakjmcbjoaidmbhikldjefjbbhn)) with a **free hosted community database** ([Supabase](https://supabase.com)).

Repository: [github.com/thibbo/uflyff-community-blacklist-extension](https://github.com/thibbo/uflyff-community-blacklist-extension)

## Hosting: no PC running 24/7

The blacklist lives on **Supabase** (cloud servers, **free** tier). Your computer only runs the browser; it does not host the database.

| Not this | This project |
|----------|----------------|
| A server at home | A free cloud service |
| Firebase required | Supabase (already integrated) |
| Paid subscription to start | Supabase Free plan |

**Why Supabase?** [docs/HOSTING.md](docs/HOSTING.md)  
**Step-by-step setup:** [docs/SETUP.md](docs/SETUP.md)

## Features

- **Category votes**: scam, toxicity, RMT, griefing (+ “vouch” counter-vote)
- **Optional comment** when voting
- **3 severity levels**: 🟡 Suspect → 🟠 Avoid → 🔴 Confirmed
- **Vote weight** from internal voter trust (not shown in the UI)
- **Rate limits**: 1 vote/hour, 5 votes/day
- **Anti-brigade**: >10 votes in 1h → alert + reduced weight
- **Moderation**: panel for whitelisted moderators (Discord sign-in)

## Project layout

```
uflyff-community-blacklist-extension/
├── extension/          # Browser extension
├── supabase/           # SQL schema + Edge Functions (deploy to Supabase)
├── docs/
│   ├── HOSTING.md      # Why Supabase, free tier, no home server
│   └── SETUP.md        # Installation guide
└── scripts/            # use-chrome.ps1, use-firefox.ps1, package-extension.ps1
```

## Quick start

1. Create a free project on [supabase.com](https://supabase.com)
2. Follow [docs/SETUP.md](docs/SETUP.md)
3. Copy `extension/shared/config-bg.example.js` → `config-bg.js` and set **Project URL** + **anon** key
4. Load the `extension/` folder in your browser (`scripts/use-chrome.ps1` or `use-firefox.ps1`)

> **Secrets:** `config-bg.js` and `config.js` are gitignored. Never commit `service_role` keys or Discord client secrets.

## Packaging (distribution)

When the backend and config are ready:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/package-extension.ps1
```

ZIP files land in `dist/` — see [docs/PACKAGING.md](docs/PACKAGING.md)

## Usage

1. Open [Character Ranking](https://universe.flyff.com/sniegu/ranking/characters?server=29)
2. Extension popup → **Sign in with Discord**
3. Use ▲ vouch / ▼ report on each player row

## Scoring (reference)

| Setting | Value |
|---------|--------|
| Suspected brigade | >10 votes / 1h on one player |
| Normal pattern | ~7 reports / 1h |
| Suspect / Avoid / Confirmed | scores ≤ -3 / -8 / -15 |

## Disclaimer

**Unofficial community opinions** — not affiliated with Gala Lab or Wemade Connect.
