# Privacy Policy — FlyFF Community Blacklist

**Last updated:** May 2026

This privacy policy applies to the **FlyFF Community Blacklist** browser extension and its community backend. The extension is **not affiliated** with Gala Lab, Wemade Connect, or FlyFF Universe.

## What we collect

### When you sign in with Discord

- Discord user ID and username (and avatar URL if provided by Discord)
- OAuth tokens stored **locally in your browser** so you stay signed in

We use Discord only for authentication and to link votes to one account per person.

### When you vote or report a player

- Server, character hashtag, display name, vote direction (up/down), category, and optional comment
- Technical data needed for abuse prevention (rate limits, brigade detection)

### When you browse without signing in

- The public blacklist and ranking flags can be loaded **without** creating an account
- We do not require Discord sign-in to view the list

## What we do not collect

- Passwords (sign-in is handled by Discord and Supabase Auth)
- Full browsing history outside FlyFF Universe ranking pages where you use the extension
- Payment or financial information

## Where data is stored

- **On your device:** session tokens and profile summary (via the extension’s local storage)
- **In the cloud:** votes, scores, and comments on **Supabase** (PostgreSQL), operated by the community running this project

Data is used only to operate the community blacklist and moderation features.

## How data is shared

- **Discord** — OAuth sign-in ([Discord Privacy Policy](https://discord.com/privacy))
- **Supabase** — hosting and API ([Supabase Privacy Policy](https://supabase.com/privacy))

We do **not** sell your personal data. We do not use your data for advertising.

## Firefox data collection disclosure

On Firefox, the extension declares:

- **No required data collection** to browse the public blacklist and ranking flags.
- **Optional collection** (only if you sign in and vote): Discord authentication info, account identifiers, and player/report content you submit (names, hashtags, comments).

You can use the extension without opting in to optional collection by not signing in with Discord.

## Data retention

Votes and comments remain in the community database for as long as the service is maintained. You may ask the project operators to review or remove data tied to your Discord account where technically and legally possible.

## Security

Access to write votes requires sign-in. Database access is protected by row-level security and server-side APIs. Only the **public Supabase anon key** is embedded in the extension; administrative keys are never included in the client.

## Children

This service is not directed at children under 13. Do not use it if you are under the minimum age required by Discord and your local laws.

## Changes

We may update this policy. The “Last updated” date will change when we do. Continued use of the extension after changes means you accept the updated policy.

## Contact

For privacy questions or deletion requests, contact the **community administrator** who distributes this extension (e.g. your Discord server staff or the publisher listed on the Chrome Web Store listing).

---

*Community tool — reports reflect player opinions, not official game sanctions.*
