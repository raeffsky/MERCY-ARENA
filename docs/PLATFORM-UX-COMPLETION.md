# MERCY ARENA — platform completion specification

Status: implementation workstream on `feature/platform-ux-and-player-flow`.
This document records the requested product behavior and the verified repository baseline. A requirement listed here is not considered implemented until its code, regression tests, and validation are merged.

## 1. Product rules

- MERCY ARENA is a Mobile Legends: Bang Bang tournament platform, not a collection of unrelated landing-page sections.
- The public experience must explain what is happening and expose the next useful action without making visitors hunt through repeated blocks.
- Preserve the existing dark/violet brand system, rounded component language, Russian UI copy, real API data, and current Cloudflare Pages + Functions + D1 deployment model.
- Never seed fake tournaments, teams, players, matches, results, prize values, or statistics.
- Do not silently replace a missing backend feature with a fake UI control.

## 2. Home page and navigation

Required order:
1. Compact MERCY ARENA hero with one clear route into tournaments.
2. Upcoming tournaments, with real poster/logo fallback, status, date, tier, capacity, and prize amount plus currency.
3. Nearest matches immediately after upcoming tournaments, with both teams, tournament, date/time, status, and one-tap match-room link.
4. Contextual personal hub: My tournaments, Statistics, Awards, My profile. Guests see sign-in/register actions instead.
5. Actual news/events feed with a dedicated destination. A news link must never point to Seasons.
6. Current season and rankings.
7. Secondary destinations (teams, players, scout, crown, etc.) below the primary flows.

Rules:
- Remove the Settings shortcut from the player home hub and replace it with My profile.
- Do not duplicate tournament/season navigation in multiple prominent sections.
- Bottom navigation remains compact and every item has a visible icon; secondary sections stay under More.
- Every home block must have loading, populated, empty, and API-failure states.
- The home page must remain useful on narrow mobile screens without long, noisy vertical repetition.

## 3. Tournament lifecycle and event page

- Tournament cards and details use one consistent registration-state calculation.
- Registration is available only when status, opening time, closing time, and capacity all allow it.
- Once registration is closed, full, cancelled, or otherwise unavailable, the public page is read-only: no application dialog or submit action; visitor can still inspect the tournament.
- Opening a tournament defaults to the Overview tab, never How to play.
- Overview is the first tab. Other tabs: How to play, Broadcast, Rules, Schedule, Bracket, Teams.
- The public event page must show its poster or a designed fallback, tier, prize with currency, format, schedule, registration state, teams, matches, and available broadcast.
- Server-side application validation remains authoritative; hiding the button is not an authorization rule.
- Tournament tier is a simple label only for launch: T1, T2, T3. No rating ladder, ELO, tier-based matchmaking, or automatic tier promotion in this scope.
- Prize data must be modeled as amount plus currency (RUB or diamonds). Preserve and safely read legacy `prize_pool` values while migration/backfill is planned; never infer currency from the symbol or silently treat diamonds as rubles.

## 4. Broadcasts and tournament staff

- Keep the existing safe YouTube embed and external-open fallback.
- Organizers can set and update the broadcast URL from their tournament workspace.
- Add an explicit commentator staff role with tournament-scoped permissions, separate from global organizer access.
- Commentators can access the broadcast/production information for only the tournaments to which they are assigned. They must not gain authority to edit brackets, approve applications, change results, or administer teams unless separately assigned that role.
- The organizer workspace must make assignments, role scope, stream URL, stream status, and missing-stream states clear.
- Do not claim that MERCY ARENA hosts or produces a live stream itself. It embeds a supplied supported broadcast URL.

## 5. Teams

- A team has one public profile for every visitor, with a role-aware management surface for its members.
- Public team profile: identity, logo, tag, region, captain, verified roster, current tournament participation, confirmed match record, and history.
- Captain view: edit permitted team details, invite players, review pending invites, manage roster, remove members, transfer captaincy, and prepare tournament lineups.
- Member view: see team data, invitations, roster and own membership actions; cannot access captain-only controls.
- A player can belong to only one active team. Roster capacity, captain transfer, invite acceptance, and removal must remain race-safe and server-authorized.
- Keep roster history and tournament registration snapshots intact when a player leaves or a captain changes.

## 6. Player profile and account identity

- The product should expose one coherent Player Profile experience, not make users think they have a separate generic account and a separate game profile.
- The profile screen is the player's home for identity, verified MLBB identity, role, avatar, team, stats, tournament history, achievements, notifications, and account security/logout.
- Public profile and private self-profile are two views of the same player identity. Private credentials, email, session details, and security controls must never be exposed on the public profile.
- Keep the internal `users` identity and session model separate from the `players` game profile in the database. This is a security/data-model boundary, not a reason to show two disconnected profiles in the UI.
- Registration and sign-in must have a reliable way to prove control of the MLBB identity. The current repository verifies MLBB ID + Server/Zone ID through a configured external lookup provider; it does not currently send a verification code into the MLBB game. The retrieved conversation history about private MLBB tournaments referred to tournament IDs/QR invitations and manual readiness checks, not an in-game account-verification code.
- Do not remove the current secure login method or invent an in-game OTP flow. Before changing authentication to MLBB-only sign-in, verify the remembered provider/API and its supported proof-of-ownership flow, recovery path, rate limits, account-linking behavior, and production credentials. If the provider only performs profile lookup, it is not proof that the registrant owns the game account.
- Avoid duplicate player profiles for the same game ID + server ID and provide a safe account-recovery/linking path.

## 7. Current verified repository baseline

Already present in the repository:
- Hash-routed SPA with home, tournaments, tournament detail, matches/brackets, teams, team detail, players, public player profiles, seasons, rankings, scout, crown, notifications, organizer, referee, and rules/about destinations.
- MLBB ID + Server/Zone ID lookup endpoint and registration flow, backed by `MLBB_LOOKUP_API_KEY` and configurable lookup URL.
- Separate secure email/password session identity and player profile record.
- Team creation, invites, member acceptance/decline, captain transfer, member exit/removal, roster capacity enforcement, and audit/notifications.
- Tournament applications with selected starters/substitutes and captain note.
- Tournament poster upload/cropping, prize_pool text, and optional YouTube stream URL.
- Organizer and referee workspaces, tournament staff assignments, check-in, match rooms, result submissions and confirmation, bracket progression, and ranking/circuit systems.

Verified gaps or mismatches:
- The tournament page currently initializes the How to play tab instead of Overview.
- Home shortcuts label the profile route as Settings.
- The home match section is below the season block instead of directly after upcoming tournaments.
- The home news card previously linked to Seasons. The branch now points it to a dedicated events feed assembled from published tournaments, seasons, and matches. Editorial articles still need their own content model if a true newsroom is required.
- Tournament prize was a legacy text field without a currency column. The branch adds explicit RUB/DIAMONDS metadata, shows the selected currency, and leaves legacy values unclassified until an owner/editor selects their currency.
- Tournament creation now includes a simple T1/T2/T3 tier selector, defaulting to T3.
- The branch adds a tournament-scoped commentator role and a dedicated broadcast workspace. Commentators can update only the YouTube URL for tournaments where they are assigned; they do not inherit organizer or referee permissions.
- The branch adds a dedicated My Tournaments page backed by the current user's team registrations, instead of sending that shortcut to the profile page.
- Team profiles now distinguish captain, member, and visitor views; captains get an audited team-settings form, while members get a direct route into their own team workspace.
- Player profiles now include tournament participation history and milestone badges derived only from verified match statistics.
- The branch adds one rounded component override across index, match, and referee entry points; the tournament home cards use the actual poster URL and a branded fallback.
- Registration uses email/password plus MLBB ID lookup. The current MLBB lookup is not an in-game verification-code delivery flow.

## 8. Engineering and delivery constraints

- Work on this feature branch; do not commit directly to main.
- Trace each UI action to its API, authorization check, database columns, and test before changing it.
- Any schema change requires a new forward-only migration, schema compatibility review, D1 fixture test, and a production backup/owner-approved deployment plan. Never run migrations against production as part of code work.
- Add regression coverage for mobile and desktop, guest and authenticated users, captain and ordinary member, organizer and commentator, registration-open and registration-closed, missing and valid posters, missing and valid broadcast URLs, and API errors.
- Run JavaScript syntax checks, Pages build, and full Playwright suite. CI must be green before merge.
- Keep changes in independently reviewable commits. A completed UI pass does not mean the backend lifecycle is complete.
