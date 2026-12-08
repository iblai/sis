# Implementation Plan: Port the First SIS

**Branch**: `001-port-existing-sis` | **Date**: 2026-12-01 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/001-port-existing-sis/spec.md`

## Summary

Rebuild the first SIS in this repository with every route and journey it has, the 146 deliberate
differences fixed (clarified 2026-12-01: none deferred; D-84 to D-113 answer the QA pass of
2026-11-25, `qa/Q1-2026-11-25.md`, and D-136 onward the pass of 2026-12-08, `qa/Q2-2026-12-08.md`), English only for now (D-80), and one
automated test per journey. The approach (research R1): import `iblai/sis` at `42a9317` plus the
uncommitted snapshot unchanged, prove it passes the static gates, then refactor it in place story
by story — the course list becomes the courses the catalog search lists plus every course the school
placed in a term (FR-027), the locale is pinned to English with every string kept as an `en` key
(R14), the first SIS's ledger gives way to a journey gate that reads the spec's IDs (R3), and
platform states the throwaway platform can't produce are simulated at the network boundary (R4).
The SIS stays a client of the ibl.ai platform: no backend, no new endpoint, the learning platform
and Studio through the DM's edX proxy. A few differences need the SDK: the credit badge's checkout
link (D-21) and the shared-component fixes of D-90 and D-120 to D-123, made in a paired SDK change and taken with the release that carries them (R10).

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 26 with pnpm 12 (the first SIS's `.tool-versions`)

**Primary Dependencies**: Next.js 16.4.6 (App Router), React 19.3.0, `@iblai/iblai-js` 4.0.2
exact (web-containers 3.0.2, web-utils 3.2.0, data-layer 2.4.0), Redux Toolkit 2.13 with RTK
Query, next-intl 4.14, Tailwind CSS 4 with shadcn on Base UI 1.8, lucide-react, recharts 2.15,
cmdk, date-fns 4, sonner; `@tauri-apps/plugin-os` only because web-utils imports it (T194);
security floors for 18 transitive packages in `pnpm-workspace.yaml` `overrides:` (R22)

**Storage**: None of its own. The DM (directory, records, field definitions, the `sis` school data
in platform metadata, groups, invitations, guardians, credentials, reports, notifications,
analytics, course search), the learning platform and Studio through the DM's edX proxy; the
browser holds only the SDK's session, the page saved before sign-in, the User-mode choice and the sidebar cookie (data-model.md)

**Testing**: Vitest 5 with V8 coverage (≥ 95 % lines on every pure module a change touches; pages
and components are proven by their journeys, constitution VI); Playwright 1.63 journeys (desktop
Chromium; phone pass at 412 px, and every page and dialog at 320 px too) with axe-core at WCAG 2.1
AA and the alignment check (R20); the journey gate (R3); oxlint, oxfmt, `pnpm typecheck` for a missing `en` key and `pnpm i18n:check` for
banned words ("Skills AI" among them), empty values, ASCII apostrophes, labels not in Title Case
and counts without a plural form

**Target Platform**: Current desktop and phone browsers, installable as a web app; no native shell
(removed 2026-12-05)

**Project Type**: Web application with no backend of its own

**Performance Goals**: In the journey runs, 95 % of pages show their complete first view within 10
seconds and none takes longer than 30 (SC-009, measured per R16); nothing changes on a page after
its first complete view without the person's action, except home's analytics filling their own
places and a refresh after the connection returns (SC-008)

**Constraints**: Constitution 7.1.0 — existing endpoints only, with the community sample on `main`
its one exception; SDK components as shipped; spinner-only loading, home's analytics in their own places; English only for now; WCAG
2.1 AA; phones at 320 and 412 px; journeys run on the throwaway platform against the build that would ship,
not in CI, and the sample school's journeys on `main`; the school-data format stays version 1
exactly, because the first SIS writes it too during the changeover (data-model.md); every QA finding
answered in the spec and tagged (FR-070); no open dependency advisory, the audit failing at every
severity (FR-080, FR-081)

**Scale/Scope**: 21 routes; 16 user stories; 364 journeys; 146 deliberate differences; two QA passes, of 91 and 148 rows; one `en`
catalog of 714 strings (R14); about 760 KB of first-SIS source to bring over

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Rule                               | How the plan holds it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Before research | After design                                                                                                                                                                                                                                           |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| I. Looks and Behaves Like the OS   | The imported shell is already the SDK's `SidebarProvider` → `PlatformSidebar` + `SidebarInset`; SDK components stay as shipped, and an SDK gap found while fixing a difference goes to a paired SDK checkout, never a fork (R10); spinner-only loading kept, home's analytics holding it in their own places as 7.0.0 allows (D-84) and the spinner in the visible part of what loads (X-03); page titles and whole-character initials (A11Y-05, A11Y-06); the first run stays the SDK `OnboardingShell` inside the app shell, as 4.0.0 allows; every page a journey opens is measured for alignment (R20); WCAG 2.1 AA with nothing excluded (R17)                                                             | Pass            | Pass — one difference needs the SDK: D-21's credit badge (R10); D-81 replaces every skeleton and loading caption with the spinner and T128 deletes the component; HOME-06's dimmed cards beside a spinner stay, with no caption and nothing half-built |
| II. Existing Endpoints Only        | Every call is in `contracts/platform-endpoints.md`; no database and no endpoint of the SIS's own that holds or serves records (`/api/auth-redirect` only forwards to the sign-in app, T023); the course list uses the search, the school data and course metadata (R7); gaps live in the spec's Waiting on the Platform; a community-only person lands on the sample school on `main`, 4.0.0's one exception, where every SIS write opens the upgrade dialog                                                      | Pass            | Pass                                                                                                                                                                                                                                                   |
| III. Fail Loudly, Never Fake       | The differences that silence failures (D-09, D-22, D-24, D-41, D-49, D-50, D-53) are in scope; the sample school is the one stand-in allowed; the learning-platform probe (`scripts/probe-lms.mjs`) stays for operator settings; errors in the SIS's words (FR-028, ERR-07) and true counts (FR-065), as 7.0.0 adds                                                                                                                                                                                                                                                                                   | Pass            | Pass — where the spec is silent on a failure (`checklists/failure-and-privacy.md` CHK001–CHK009), the build follows this principle                                                                                                                     |
| IV. Student Records Stay Private   | Sign-in and tokens from the SDK; every write, Setup and Messages need Admin mode, and the other admin pages open read-only in User mode, as 4.0.0 reads it; on the sample school a community-only person acts as its admin, as 6.0.0 allows; nothing copied to storage, logs or third parties; fixtures synthetic; test evidence never published (R18); AUTH-24 shows the platform refusing a member's admin writes, as 7.0.0 adds                                                                                                                                                            | Pass            | Pass — the sign-in landing's weaknesses are SDK follow-ups (`checklists/failure-and-privacy.md` CHK010)                                                                                                                                                |
| V. English for Now, One Vocabulary | The locale is pinned to `en`, the profile-language sync and the other three catalogs go, and every string stays an `en` key (R14); `pnpm typecheck` fails on a missing `en` key, and `i18n:check` on "tenant", "pupil", "section", "class period", an empty value, an ASCII apostrophe or a label not in Title Case; 7.0.0 adds "Skills AI" and a count without a plural form to `i18n:check`, and codes in words (FR-066)                                                                                                                                                                                               | Pass            | Pass                                                                                                                                                                                                                                                   |
| VI. Done Means Proven End to End   | The six static gates; ≥ 95 % lines on every pure module a change touches, and pages and components proven by journeys that fail before their task and pass after, with the gate's line reach ≥ 95 %; one journey test per ID passing in a named run against the build that would ship; the hand-checked steps — AUTH-22 and AUTH-23 past the email (R6) — recorded in the hand-over; no `--no-verify`; an SDK upgrade is its own change; each QA pass kept under `qa/`, its findings answered and tagged, and the gate failing otherwise (FR-070, `/speckit-qa`) | Pass            | Pass                                                                                                                                                                                                                                                   |
| Platform & Stack Constraints       | Next.js App Router, TypeScript, `@iblai/iblai-js` pinned exactly, next-intl with `en` only, Vitest, Playwright, pnpm; learning platform and Studio only through the DM's edX proxy; the shell loads the live host; dev and e2e on a throwaway platform, and the sample school's journeys on `main` with the sign-up account 4.0.0 allows (R5)                                                                                                                                                                     | Pass            | Pass                                                                                                                                                                                                                                                   |
| VII. Saves Are Exact               | Added by 7.0.0: input checked before it is sent, saves proven by a reload, unsaved changes kept and asked about before leaving, one write per intent, writes shown at once (FR-060–FR-064; SHELL-38, D-85 through the dropdown's own callbacks (R10), D-93, D-96, D-97, D-109) | — | Pass |
| Development Workflow               | Spec Kit flow, with `/speckit-qa` before a release; endpoints named in the plan; paired checkouts for SDK changes; every task names what it touches                                                                                                                                                                                                                                                                                                                                                                                                    | Pass            | Pass — the SIS takes the SDK change only in the release that carries it, as its own change                                                                                                                                                             |

Re-checked against constitution 7.0.0 on 2026-12-02: I lets home's analytics fill their own places
(D-84), VI keeps each QA pass under `qa/` with the gate checking its answers (FR-070), and VII is
held by FR-060 to FR-064; the QA pass of 2026-11-25 added 7 journeys and 30 differences. No violation.

Re-checked on 2026-12-08 for FR-080 and FR-081: the security floors change which release of a
transitive package the SDK's components import, never their code, so I holds (R22); they are a
dependency change, so every journey re-runs (VI). No violation.

Checked against constitution 6.0.0 on 2026-12-01: IV lets a community-only person act as the sample school's admin, VI holds pure modules to line coverage and pages
and components to their journeys, V gives a missing `en` key to `pnpm typecheck`, and D-81 removes
the skeletons and loading captions I forbids. The first plan marked I to IV Pass against 2.0.1, which forbade the
first run inside the shell, the sample school on `main` and read-only admin pages in User mode;
4.0.0 allows all three. No violation; Complexity Tracking stays empty.

## Project Structure

### Documentation (this feature)

```text
specs/001-port-existing-sis/
├── spec.md
├── plan.md               # this file
├── research.md           # Phase 0: R1–R22
├── data-model.md         # Phase 1
├── quickstart.md         # Phase 1: validation guide
├── contracts/
│   ├── routes.md               # the URLs the SIS answers
│   ├── platform-endpoints.md   # the existing endpoints it uses
│   └── journey-tests.md        # test titles, the journey gate, runs
├── reference/
│   └── first-sis-uncommitted.diff
├── checklists/
│   ├── requirements.md
│   ├── consistency-and-tests.md
│   ├── failure-and-privacy.md
│   └── ux-and-clarity.md
└── tasks.md              # Phase 2 (/speckit-tasks)
```

### Source Code (repository root)

The first SIS's layout, imported and refactored in place, so each route keeps its file:

```text
app/                          # routes (contracts/routes.md)
├── layout.tsx  page.tsx  manifest.ts
├── [...legacy]/  api/auth-redirect/  error/[code]/  sso-login-complete/
└── platform/[tenantKey]/     # layout, home, students, staff, courses, grades, groups,
                              # messages, notifications, credentials, reports, setup, onboarding
components/
├── sis/                      # shell, shared widgets; students/ courses/ groups/ setup/ dashboard/
├── house/                    # first run, preview, sample notice, upgrade, credit badge
└── ui/                       # shadcn primitives on Base UI
hooks/
lib/
├── iblai/                    # config, sign-in, platform resolution
└── sis/                      # API slices, course list, school data, grades, CSV, sample school
providers/  store/  i18n/
messages/                     # en.json only (R14)
proxy.ts  next.config.ts
scripts/                      # i18n check, learning-platform probe, screenshots
__tests__/                    # Vitest
e2e/
├── journeys/                 # one spec per user story; titles start with the journey ID
├── helpers.ts  auth.setup.ts  create-accounts.mjs  login.mjs  playwright.config.ts
├── hand-checks.md            # AUTH-22 and AUTH-23 past the email (R6)
└── gate.mjs                  # the journey gate (R3)
docs/development.md  README.md  CONTRIBUTING.md  LICENSE
.github/workflows/            # static gates, release, security — no e2e workflow
```

**Structure Decision**: One Next.js application, as in the first SIS without its Tauri shell. Keeping
the layout makes the side-by-side walk (SC-004) and every route's file obvious, and leaves the
refactor to the code that changes. Not imported: `TODOS.md`, the old coverage ledger, `AGENTS.md`
and its `CLAUDE.md` link (research R1).

## Complexity Tracking

No constitution violation needs justifying.
