# QA checklist

Give this list to the build subagent (to keep from the start) and to the QA subagent (to verify). Each line is a bug class that has shipped before. Project-specific limits (platform quotas, DB limits, design-system rules) are in growth.md under "QA extras": add them.

## How to run

Prefer curl against a dev server plus direct access to the **local** dev database over clicking through login. Keep scripts in a scratch dir, never commit them. Seed data with an obvious test prefix (ids `qa...`, emails `*-qa@example.test`) so it can be removed. Fake a login by inserting a session for a seeded user and signing the cookie with the dev secret, per the project's auth library. Generate large datasets with a script (for example 30 users, 400 customers, 6,000 records over 60 days). Clean `qa*` data from the local DB when it clutters the founder's screens.

## Limits and performance

- Measure any new per-request code against the platform's CPU / time budget with the large dataset. No nested loops over long lists; reuse data already loaded.
- Respect database limits on bound parameters and queries per request (see QA extras). Query count per endpoint must be constant, not grow with the number of rows.
- Seed the large dataset, call every changed endpoint again: all return 200.

## Correct data under repeated and parallel actions

- The same button twice, or 3 parallel requests: only one has effect (e.g. Accept reports `changed` only for the request that really changed state).
- Multi-table writes run in one transaction/batch and are scoped to the tenant; no loose single updates.
- A failing secondary step (e.g. assignment after accept) must not turn the whole request into a 500: return the main result and report the secondary failure.
- Malformed bodies (missing field, wrong type) give 400 and never delete or overwrite data.
- A retry after the user edits a form sends the new values (idempotency key changes with the input).

## Client and cache

- Changed API response shape: bump the client cache prefix/version, or stale caches crash screens.
- Screens reading a new field tolerate it being absent (old response, old user).
- Back returns to the previous screen (history back when there is history), not to a fixed route.

## Permissions and privacy

- New endpoint: logged out -> 401; wrong role -> 403; another tenant's id -> 404.
- Multi-user plans: a member sees only the data window they are allowed; banners, notifications and counts must not leak names of customers, pets or records outside it.
- Do not log or send to analytics any end-customer personal data (names, emails, addresses, phones, access codes, medical or other sensitive notes).

## UI

- 320px and 390px widths: no horizontal scroll, buttons do not cut text, long names and emoji do not break layout.
- Empty, loading and network-error states all have clear text.
- Follow the project's design system (tokens, fonts, colour contrast).
- Toggle and undo flows (away, remove then re-invite...) return to the exact original state.

## Regression

- Free tier: create something, hit the limit, get the limit response and upgrade UI.
- Each paid tier: the core flow and its edge cases (overlap, force, decline, cancel, upcoming, shareable outputs).
- Team / multi-seat tier: owner and member, invitations, assignment, permissions.
- The public, no-login page of the product still accepts a submission.

## Analytics

- New events or properties go in the project docs if they belong to a funnel; never include end-customer personal data.
