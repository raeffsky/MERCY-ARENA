# QWEN.md — MERCY ARENA

## Role
You are the implementation developer. The project owner makes product decisions. ChatGPT acts as technical lead and reviews substantial changes. Follow the requested task; do not invent extra features or redesign unrelated areas.

## Project
MERCY ARENA is a tournament platform for Mobile Legends: Bang Bang. Read `README.md` and the relevant files under `docs/` before changing related functionality.

## Product and visual rules
- Keep the established dark visual system: background `#070411`, purple accent `#A855F7`, light text `#F7F1FF`.
- Preserve the original MERCY ARENA logo, its geometry, proportions, and visibility. Never remove or replace it without explicit approval.
- Do not add decorative SVG illustrations or background particles.
- Keep pages visually consistent with the homepage and preserve responsive mobile layouts.
- Do not add fake tournaments, teams, players, matches, results, or statistics. Empty states must remain honest.

## Engineering safeguards
- Inspect existing architecture and related documentation before editing. Prefer small, focused changes.
- Do not introduce a new framework, database, hosting provider, dependency, or major architecture change without explicit approval.
- The current README documents Cloudflare Pages Functions and D1. The owner has also expressed a preference for Vercel. Do not migrate hosting or change deployment configuration until the owner explicitly resolves this decision.
- Never expose, print, commit, or overwrite secrets, API keys, tokens, or production environment values.
- Never run migrations against production, alter production D1 data, restore backups, or perform destructive database operations without explicit owner approval.
- Do not weaken authentication, authorization, role checks, webhook signatures, validation, or audit logging to make tests pass.
- Treat player IDs and tournament data as untrusted input. Validate on the server, not only in the UI.
- Do not silently change existing API contracts, database schemas, or historical result/rating calculations.

## Git workflow
- Work from the existing `main` branch. Do not create feature branches or pull requests for ordinary tasks.
- Make changes locally and show a concise summary plus the complete diff for review.
- Do not commit or push until the owner explicitly approves the reviewed changes.
- Never force-push, rewrite history, or discard unrelated user changes.
- If the working tree contains unrelated changes, leave them untouched.

## Verification
- Inspect `package.json` and the relevant scripts before running commands.
- Run the narrowest relevant tests, then `npm run build` and `npm run test:e2e` when applicable.
- Do not claim tests passed unless you ran them and can show the result.
- Report changed files, behavior changes, tests run, failures, and any remaining risks.
- If a test cannot run because dependencies, credentials, or services are unavailable, say so plainly.
