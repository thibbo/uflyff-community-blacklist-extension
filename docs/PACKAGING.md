# Packaging the extension

Build ready-to-share ZIP files for Chrome, Opera, and Firefox.

## Prerequisites

1. Backend deployed on Supabase ([SETUP.md](./SETUP.md) steps 1–4).
2. `extension/shared/config-bg.js` filled with your **Project URL** and **anon** key (not `service_role`).
3. Python 3 (for icon generation during packaging).

## Build

From the project root:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/package-extension.ps1
```

Output:

| File | Browser |
|------|---------|
| `dist/flyff-blacklist-chrome.zip` | Chrome, Opera, Edge |
| `dist/flyff-blacklist-firefox.zip` | Firefox |

Each ZIP contains a single extension root with `manifest.json` already set for that browser.

> **Firefox (AMO):** ZIP entry paths must use `/`, not `\`. The packaging script handles this on Windows. If you zip manually, use forward slashes or re-run `package-extension.ps1`.

## Test before sharing

**Chrome / Opera**

1. Unzip `flyff-blacklist-chrome.zip` to a folder.
2. `chrome://extensions` → Developer mode → **Load unpacked** (or drag the folder).
3. Open [Character Ranking](https://universe.flyff.com/en/ranking/character?server=29).
4. Check: flags on names, ▲/▼ (after Discord sign-in), **View blacklist** (works without sign-in).

**Firefox**

1. Unzip `flyff-blacklist-firefox.zip`.
2. `about:debugging` → **This Firefox** → **Load Temporary Add-on** → pick `manifest.json`.

## What is included in the ZIP

- All extension pages (popup, content script, blacklist, moderator).
- Your `config-bg.js` (Supabase anon key — safe to ship for a **single-community** backend; never ship `service_role`).
- Generated icons (`icons/icon16.png`, etc.).

**Excluded:** example configs, duplicate manifests, unused `config.js`.

## Publishing to stores (optional)

| Store | Notes |
|-------|--------|
| **Chrome Web Store** | Upload `flyff-blacklist-chrome.zip`. Privacy policy URL required — use hosted [privacy.html](./privacy.html) or [PRIVACY.md](./PRIVACY.md). Discord OAuth redirect URLs must include production extension ID if using a fixed `key` in manifest. |
| **Firefox Add-ons** | Upload `flyff-blacklist-firefox.zip`. `gecko.id` must stay stable. Requires Firefox **142+** (`data_collection_permissions`). Lint should show 0 errors; warnings about `innerHTML` were removed in favor of DOM APIs. |
| **Opera** | Usually accepts Chrome package; test OAuth redirects. |

For a **private community** (Discord server, guild), distributing the ZIP or an unpacked folder is often enough — no store required.

## Version bumps

Edit `version` in:

- `extension/manifest.json`
- `extension/manifest.chrome.json`
- `extension/manifest.firefox.json`

Then rebuild with `package-extension.ps1`.

## Security reminder

- **anon key** in the extension is expected (client-side, RLS-protected data).
- **Never** put the Supabase `service_role` key in the extension.
- Rotate the anon key in Supabase if it was ever committed to a public repo.
