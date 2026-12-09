# AGENTS.md

The **SIS** is the student information system of a school that runs on an ibl.ai platform:
students, staff, courses (a section is a course run), groups, terms, grades, credentials, reports
and messages, one platform at a time under `/platform/[tenantKey]`. It ports the first SIS onto
the `@iblai/iblai-js` SDK (Next.js 16.4, React 19, RTK Query, next-intl). It is web only and
English only, and it adds no backend: the pages call the platform's existing endpoints from the
browser with the signed-in person's session.

## Read first

1. `.specify/memory/constitution.md`: the rules every change keeps. It wins over everything else,
   this file included. Its principles: I Looks and Behaves Like the OS · II Existing Endpoints
   Only · III Fail Loudly, Never Fake · IV Student Records Stay Private · V English for Now, One
   Vocabulary · VI Done Means Proven End to End · VII Saves Are Exact.
2. `specs/001-port-existing-sis/spec.md`: the routes, the journeys (`STU-12`, …), the deliberate
   differences (`D-nn`) and what waits on the platform. A change in behaviour edits it first
   (README, "Working from the spec"); the `speckit-*` skills are in `.claude/skills/`.
3. `docs/development.md`: sign-in and platforms, the three backends, roles, the LMS probe, the
   journeys, the release.
4. The README's Architecture section: the tree, the data flow and the endpoint contract.

Runtime guidance beyond the repo: the workspace `CLAUDE.md` files and the knowledge base
(`smooth find -p sis <term>`), as the constitution's Governance says.

## Map

- `app/platform/[tenantKey]/`: every page inside one platform. `app/page.tsx` and
  `app/[...legacy]/` send a path without a platform to the person's own;
  `app/sso-login-complete/` and `app/api/auth-redirect/` are the sign-in round trip.
- `providers/iblai-providers.tsx`: the data layer, the membership read, then `AuthProvider` and
  `TenantProvider`.
- `lib/sis/`: the three RTK Query slices on one `base-query.ts` (`api.ts` for the DM, `lms-api.ts`
  and `studio-api.ts` for the LMS and Studio through the DM's edX proxy), plus `errors.ts`,
  `permissions.ts`, `metadata.ts` and the pure helpers.
- `lib/iblai/`: config, `sign-in.ts` (the one way into sign-in), `session-check.ts`, platform
  resolution (`tenant.ts`).
- `components/sis/`: the shell and shared widgets, one folder per area. `messages/en.json`: the
  only catalog. `e2e/`: the journeys, `helpers.ts`, the gate. `__tests__/`: Vitest.

## Rules that bite

- A gap in the platform goes under "Waiting on the Platform" in the spec, never into a workaround.
- The school's own data lives in the platform metadata under `sis`. The DM's PATCH replaces
  arrays, so a list is written whole after a fresh read (`hooks/use-sis-metadata.ts`).
- Students, staff, courses, groups, terms: never "tenant", "pupil" or "class period" in anything a
  person sees (`pnpm i18n:check`).
- A journey's ID names its one test (`"STU-12 · …"`), and `pnpm e2e:gate` holds that.
- Development and e2e run on a throwaway platform, never `main`.
- No `nextjs-agent-rules` block in this file: `next.config.ts` sets `agentRules: false`, so
  `next dev` would strip it.

## A 403 can be a dead session

The DM answers an expired or revoked `dm_token` with 403 `{"detail":"Invalid token."}` on most
views; only views behind `IsAdminUserOrStudentDRFMixin` answer 401. So every DM 403 first goes
through `signInIfSessionEnded()` (`lib/iblai/session-check.ts`, D-157): it asks
`recently-accessed-mentors`, which answers a dead token 401, and signs in again only on that 401.
`lib/sis/base-query.ts`, the data layer's `403` handler and the providers' membership read use it,
and a new call path to the DM must too. An e2e expiry fakes what the DM sends (`expireSession`:
403 on the call, 401 on the check), never a bare 401. It goes when the DM answers a dead token 401
(iblai-platform#3111).

## Checks

```bash
pnpm typecheck && pnpm lint && pnpm format:check && pnpm i18n:check && pnpm test:coverage && pnpm build
pnpm e2e:gate   # one test per journey, every route visited, 95 % line reach
pnpm test:e2e   # the journeys; e2e/.env.development holds APP_HOST and the test accounts
```

Every file in `vitest.config.ts` `coverage.include` stays at 95 % lines or more; a new pure module
joins that list. A change in behaviour comes with a journey that fails before it and passes after,
and a feature is done only when its journeys pass on the throwaway platform against the build that
would ship (Principle VI).

## Release and deploy

Every push to `main` runs release-it (`.github/workflows/release.yml`): the version from the
conventional commit subjects, `CHANGELOG.md`, a `chore(release)` commit, the tag and the GitHub
Release. Nothing deploys on push: sis.iblai.me is the Vercel project `iblai-sis`, published by hand
with `vercel --prod` from a linked checkout (`.vercelignore` decides what is uploaded).
