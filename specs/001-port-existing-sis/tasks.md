---
description: "Task list for porting the first SIS"
---

# Tasks: Port the First SIS

**Input**: Design documents from `specs/001-port-existing-sis/`

**Prerequisites**: plan.md, spec.md, research.md (R1–R22), data-model.md, contracts/ (routes,
platform-endpoints, journey-tests), quickstart.md; constitution 7.1.0

**Tests**: Required. FR-050 asks for exactly one automated end-to-end test per journey ID (364),
and constitution VI for ≥ 95 % line coverage on the pure modules a change touches. Each story
writes its journey file first: journeys without a `D-nn` tag should pass on the imported code
(SC-004), and D-tagged ones fail until their task lands.

**Organization**: Tasks are grouped by user story, in spec.md's order (P1 → P4), so each story can
be implemented and proven on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, `messages/en.json` included; no dependency on an
  unfinished task)
- **[Story]**: The user story the task belongs to (US1 … US16)
- `(inferred)` after a `D-nn`: the row waits on T005's confirmation (research R8)

## Conventions

- **Paths** are from the repository root. From T001 on, the tree is the first SIS (`iblai/sis` at
  `42a9317` plus `reference/first-sis-uncommitted.diff`) refactored in place, so a named file
  exists unless the task creates it; `git -C <first-sis> show 42a9317:<path>` shows the original.
- **Copy**: every new or changed string is a key in `messages/en.json` only (constitution V, R14).
  `pnpm typecheck` fails on a missing key (`global.d.ts` types the messages from `en.json`);
  `pnpm i18n:check` fails on a banned word, an empty value, an ASCII apostrophe or a label not in
  Title Case.
- **Unit tests**: a pure module a task adds or changes gets its cases in `__tests__/` and an entry
  in `vitest.config.ts` `coverage.include` (≥ 95 % lines). Pages and components are proven by their
  journeys: a D-row's journeys fail before its task and pass after, and the gate's line reach stays
  ≥ 95 % (R3, constitution VI).
- **Sample school**: a task that adds a platform read makes `lib/sis/sample/respond.ts` answer it
  (HOUSE-02); on the community platform a write opens the upgrade dialog (FR-030).
- **Journey tests**: titled `"<ID> · <short sentence>"`; pages opened with `open()` (T013); states
  the platform can't produce simulated with T014's helpers (R4, FR-053); what a test changes
  undone, in an `afterEach` when a failure would leave it changed (FR-052); a missing precondition
  skipped by name (FR-054); phone journeys tagged `{ tag: "@phone" }`, which runs them in the
  `mobile` project (T012). `[was X]` in spec.md names the first SIS's test to start from. A journey
  that fails the accessibility or alignment check is fixed in that story. A D-81 journey holds its
  read back with T014's slow answer and expects the loading indicator, never a skeleton, until it
  answers.
- **Done per task**: the six static gates pass (quickstart §3). The maintainer commits.

---

## Phase 1: Setup (the import, research R1)

**Purpose**: Bring the first SIS over file for file and prove the bare import passes the six static
gates before anything changes.

- [x] T001 Import `iblai/sis` at `42a9317` into the repository root with `git -C <first-sis> archive 42a9317 | tar -x -C .` (any clone or the GitHub remote), then apply `specs/001-port-existing-sis/reference/first-sis-uncommitted.diff` with `git apply` before removing anything: the diff also patches `AGENTS.md`, `TODOS.md` and the three non-English catalogs. Untracked secret and generated files (`.env.local`, `iblai.env`, `e2e/.env.development`, `playwright/`, `test-results/`, `.next/`, `node_modules/`, `.vercel/`, `tsconfig.tsbuildinfo`) never leave `git archive`; the import also overwrites this repository's `README.md`, so put its "Working from the spec" section back after the first SIS's header (`git show HEAD:README.md`)
- [x] T002 Delete what R1 leaves out — `.mcp.json`, `AGENTS.md`, `CLAUDE.md`, `TODOS.md`, `e2e/COVERAGE.md`, `e2e/coverage.json` — plus `__tests__/e2e-coverage.test.ts`, which reads the deleted ledger (T010 replaces it), and the `e2e:coverage` script in `package.json`; keep the templates `.env.example`, `iblai.env.example` and `e2e/.env.development.example`, which the imported `.gitignore` commits on purpose
- [x] T003 Fit the import to Spec Kit: drop the `.claude/` and `.claude/skills` lines from the imported `.gitignore` (this repository tracks `.claude/skills/speckit-*`), and add `specs/**`, `.specify/**` and `.claude/**` to `ignorePatterns` in `.oxfmtrc.json` (oxfmt formats Markdown; the first SIS ignores `CHANGELOG.md` for that reason)
- [x] T004 Run `pnpm install --frozen-lockfile`, then `pnpm typecheck && pnpm lint && pnpm format:check && pnpm i18n:check && pnpm test:coverage && pnpm build` on the bare import, and check FR-005 with `rg -n --hidden -g '!node_modules' -g '!.git' '/home/|/Users/|C:\\Users'` (no match); a gate that fails here is fixed at its root before Phase 2

**Checkpoint**: The first SIS runs from this repository and passes every static gate.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: What every story's code and tests stand on: English only, the muted-text contrast the
accessibility check needs, the journey gate, the e2e harness, the accounts and seed, the course
list, and the inferred rows confirmed.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete; a task for an
`(inferred)` row waits for T005.

- [x] T005 [P] Confirm on a scratch build of `42a9317` plus the snapshot, in a directory of its own and against the throwaway platform, the 17 rows marked "(inferred)" — D-05, D-07, D-18, D-23, D-29, D-31, D-37, D-38, D-39, D-46, D-48, D-49, D-50, D-60, D-71, D-74, D-75 — and the two points spec.md left for planning (a group holding someone who has left the platform, under Edge Cases; whether course-report download links open without sign-in, under Waiting on the Platform); record each result under R8 in `specs/001-port-existing-sis/research.md`. A row that doesn't reproduce is removed from spec.md by editing it in place (`/speckit-specify` would start a new feature), its journeys keep their text without the tag, and its task here goes
- [x] T006 [P] Pin the locale to English (R14, FR-022, D-80): `i18n/request.ts` always loads `messages/en.json` and stops reading `openedx-language-preference` and `NEXT_LOCALE`; `i18n/config.ts` keeps `SUPPORTED_LOCALES = ["en"]`; `components/web-containers-locale-provider.tsx` hands the SDK components `en`; delete `components/language-preference-sync.tsx` and its mount in `app/platform/[tenantKey]/layout.tsx`, `lib/locale-cookie.ts` once nothing imports it (with its `vitest.config.ts` entry), and `messages/es.json`, `messages/fr.json`, `messages/zh.json`; update `__tests__/locale.test.ts`. The coverage thresholds are global over a fixed list, so a removal alone can turn them red: read `pnpm exec vitest run --coverage --coverage.reporter=text` and cover the lowest file, never lower a threshold
- [x] T007 [P] Rewrite `scripts/validate-i18n.mjs` for one catalog: `messages/en.json` must exist, and the check fails on "tenant", "pupil", "section" or "class period", on an empty value (kept from the first SIS), on an ASCII apostrophe and on a label not in Title Case; drop the four-locale parity and the "identical to English" check, since `pnpm typecheck` fails on a missing key (constitution V)
- [x] T008 [P] Raise the light theme's `--muted-foreground` in `app/iblai-styles.css` (now `#717985`, about 4.4:1 on white) to at least 4.5:1 on white and on `#f5f7fb` while it still reads as secondary (D-73, R17); muted text that an SDK component colours itself is changed in the paired SDK checkout instead (constitution I)
- [x] T009 Turn `e2e/coverage.mjs` into the journey gate `e2e/gate.mjs` with `git mv` (R3, contracts/journey-tests.md): read the journey IDs from `specs/001-port-existing-sis/spec.md` (lines `N. **ID** — …`), every `test(` title in `e2e/journeys/**/*.spec.ts` (each must start `"<ID> · "`), the `"NAT-xx · "` checks in `scripts/shell-test*.sh` and `scripts/shell-test*.ps1`, and the routes from `app/**/page.tsx` and `app/**/route.ts`; fail on a journey with no test or more than one, a test or check naming no journey, a route no journey visits (keep `routeOf`, `namesPath` and `importsOf`), and line reach under 95 %; drop the ledger but keep the floor of six journeys per 1,000 app lines (`MIN_PER_KLOC`, the maintainer's rule of 2026-10-28), now counted in journey tests; add `"e2e:gate": "node e2e/gate.mjs"` to `package.json`
- [x] T010 Write `__tests__/journey-gate.test.ts` on temporary fixture trees — one case per failure T009 names (a missing, duplicate or unknown ID, an unvisited route, low reach, a suite under the floor) and one passing tree — and add `e2e/gate.mjs` to `vitest.config.ts` coverage. The assertion that this repository passes its own gate joins `pnpm test` in T123, once every story has its tests; until then `pnpm e2e:gate` lists what is missing
- [x] T011 [P] Create `e2e/run-report.ts`, a Playwright reporter printing what contracts/journey-tests.md's Run report names: the build (short commit, or "snapshot" on a dirty tree), the browser, journeys passed, skipped with each reason, failed, the duration, the page-load summary from T013's annotations (share within 10 seconds, the slowest, any over 30 — SC-009, R16), and the routes of contracts/routes.md no test opened in that project (SC-003)
- [x] T012 Reshape `e2e/playwright.config.ts` to the runs contracts/journey-tests.md names: `setup-chromium`, `chromium` (Desktop Chrome, `grepInvert: /@phone/`) and `mobile` (Pixel 7, `grep: /@phone/`), both over every `journeys/**/*.spec.ts`; drop the Firefox and WebKit projects; add T011's reporter; confirm `.gitignore` keeps `playwright/`, `test-results/` and `playwright-report/` and that no workflow in `.github/workflows/` uploads them (R18, FR-059)
- [x] T013 Extend `e2e/helpers.ts`, keeping every existing export's signature so the imported journeys still compile: `open()` annotates the route and the time to the first complete view (the page gate opening, R16), then runs axe at WCAG 2.1 AA with nothing excluded (`@axe-core/playwright`), the alignment check of R20 on what is painted at the current width, and at phone width the no-sideways-scroll check; the test fails if the page gate (`components/sis/page-gate.tsx`) shows its indicator again after that first view (SC-008); add `expectAccessible(page)` for dialogs and `skipUnless(condition, precondition)` (FR-054), and a switch that turns the accessibility and alignment checks off for T127's run against the first SIS's build
- [x] T014 Add the platform states of R4 to `e2e/helpers.ts`, one helper each, answered with Playwright route handlers: an expiry mid-page (401), a refusal (403), throttling (429 with a wait), a server error (500), no connection, a list or the school data changed by another admin, a newer school-data version, an unknown id, an operator setting off (gradebook, course email, announcement text, automated sign-ups), the community platform's and the preview's membership lists, a slow answer (one read held back, for D-81's journeys), an empty answer (MEM-05), and school data carrying a current and a past term that place the seeded course (GRD-02, GRD-05, STU-44, STU-45; the seed's only term is in 2099)
- [x] T015 [P] Extend `e2e/create-accounts.mjs` with the second admin (`PLAYWRIGHT_ADMIN2_USERNAME`, `PLAYWRIGHT_ADMIN2_PASSWORD`; the target of STF-09 and STF-10), and `e2e/.env.development.example` with those keys and `PLAYWRIGHT_COMMUNITY_USERNAME`, `PLAYWRIGHT_COMMUNITY_PASSWORD` (R5); update `__tests__/e2e-accounts.test.ts`
- [x] T016 [P] Make the community-only account once by signing up through the sign-in app — a person's step, since no platform token can make an account that holds only the community platform (R5, constitution Platform & Stack Constraints) — and keep its credentials only in the gitignored `e2e/.env.development`
- [x] T017 Update `e2e/auth.setup.ts`: save the sign-ins of the admin, the student and the community-only account under `playwright/.auth/`, and keep the seed idempotent as contracts/journey-tests.md lists it (a 2099 year and term, a grade level with its cohort group, the default student fields, the student's required values, one enrollment), reading the cohort group's id from its link (`/groups/<id>`) rather than the "Group #id" text that D-19 and D-69 replace
- [x] T018 [P] Build the course list FR-027 asks for in `lib/sis/sections.ts` and `hooks/use-sections.ts` (R7, D-36): the DM course search read to its last page, joined with every course the school data places (data-model.md School data.sections; Course.id `course-v1:ORG+NUMBER+RUN`); a placed course the search doesn't return takes its name, number and run from `GET /api/course_home/v1/course_metadata/<C>` in `lib/sis/lms-api.ts`, read only for rows shown; sorted newest term first, then by name, with courses outside any term last (CRS-02). Every list and picker FR-027 names reads this hook; extend `__tests__/sections.test.ts`, and let `lib/sis/sample/respond.ts` answer course metadata

**Checkpoint**: English only, the harness measures every page, the gate lists every journey still
missing a test, and the shared course list is in place. User stories can begin.

---

## Phase 3: User Story 1 - Sign in and land in the right school (Priority: P1) 🎯 MVP

**Goal**: A person signs in once, lands on their platform or the page they asked for, and every
failure says what happened and offers a way on.

**Independent Test**: From a fresh browser profile, open the SIS and a deep link, sign in as the
test admin and as the test student, sign out, and make the session and the platform's answers fail.

### Tests for User Story 1

- [x] T019 [P] [US1] Rewrite `e2e/journeys/auth.journey.spec.ts` in place for AUTH-01 to AUTH-13: signed-out cases in a fresh context, deep links keeping query and fragment, `/platform/main` with the community-only account (AUTH-12), and the preview and community memberships simulated (AUTH-10, AUTH-11)
- [x] T020 [US1] Add AUTH-14 to AUTH-21 to `e2e/journeys/auth.journey.spec.ts`, with the refusal, expiry and crash simulated, and AUTH-22 and AUTH-23 run up to the email — the invitation sent, the reset requested — where they pass (FR-056, R6)
- [x] T021 [US1] Move the first SIS's E* checks from `e2e/journeys/errors.journey.spec.ts` into `e2e/journeys/auth.journey.spec.ts` as ERR-01 to ERR-06, each state simulated, then delete `e2e/journeys/errors.journey.spec.ts`
- [x] T022 [P] [US1] Write `e2e/hand-checks.md`: under AUTH-22 and AUTH-23, the numbered steps in the email and the sign-in app that a person checks before each release and records in its hand-over, until the DM's AgentMail API lets the tests read the email (R6)

### Implementation for User Story 1

- [x] T023 [P] [US1] Narrow the sign-in hop (D-55, AUTH-09): `app/api/auth-redirect/route.ts` and `lib/iblai/auth-redirect.ts` forward only to the sign-in app's sign-in, sign-out and join pages, and answer anything else with a readable error page, such as the existing `/error/400`, instead of JSON; extend `__tests__/auth-redirect.test.ts`
- [x] T024 [US1] Open every `/error/<code>` page signed out, kept out of the sign-in check around it, with "Something went wrong" and "Please try again." for an unknown code (D-55, AUTH-19), and give the 403 page "No access to this platform" naming the platform, with Organizations, Go Home and Sign In Again (D-52, AUTH-14), in `app/error/[code]/page.tsx`
- [x] T025 [US1] Add `app/error.tsx`: the SIS's own card for a page that crashes, the `NoticeCard` of `components/notice-card.tsx` with Go Home and Sign In Again, as `app/error/[code]/page.tsx` renders it (D-54, AUTH-20)
- [x] T026 [P] [US1] Land on the page asked for after any sign-in (D-48 (inferred), R9; AUTH-02, AUTH-04, AUTH-13): `resolveSsoRedirectPath` in `lib/iblai/sso-redirect.ts` takes the page saved before sign-in first, then an explicit return path other than `/`, then `/`, each only as a plain same-origin path; `app/sso-login-complete/page.tsx` hands it to `SsoLogin` as `resolveRedirectPath`; extend `__tests__/sso-redirect.test.ts`; and the landing shows the loading indicator alone: `components/loading-screen.tsx` stops rendering its `message` as text and keeps it as the accessible name, so "Completing sign-in…" is no longer a visible caption (D-81, AUTH-01)
- [x] T027 [US1] Create `lib/iblai/sign-in.ts`, one sign-in function with a latch (D-49 (inferred), R10, AUTH-16): concurrent "not signed in" answers share one round trip through `redirectToAuthSpa` with `forceRedirect: true`, `logout: false` and `redirectPathStorageKey: "redirect-to"`, and a second 401 straight after the round trip shows an error instead of looping; no token refresher (data-model.md Session.tokens: never minted, refreshed or stored); add `__tests__/sign-in.test.ts` and its coverage entry
- [x] T028 [US1] Route every sign-in caller through T027's function: the 401 handler, both `redirectToAuthSpa` props and `onAuthFailure` in `providers/iblai-providers.tsx`, `redirectToAuthSpa` and `handleTenantSwitch` in `lib/iblai/auth-utils.ts`, `lib/sis/base-query.ts`, `components/tenant-redirect.tsx`, and the chat socket's 401 where the SIS wires one (R10)
- [x] T029 [US1] Check memberships in the SIS (D-50 (inferred), R10; AUTH-10, AUTH-15): `app/platform/[tenantKey]/layout.tsx` reads the list with the data layer's `useUserPlatformsQuery`, and a failed read shows a load error with Try Again — never "no access", never a sign-out; the `TenantProvider` in `providers/iblai-providers.tsx` gets only a platform the list holds, with the custom-domain override off; `components/house/organization-preview.tsx` renders outside the provider, so nothing joins a person from a link; the decisions live in `lib/iblai/tenant.ts` with `__tests__/tenant.test.ts`
- [x] T030 [US1] Fail reads and writes loudly (D-53; ERR-01, ERR-04; ERR-02 and ERR-03 as the first SIS has them): `lib/sis/base-query.ts` retries a 429 after the platform's wait (up to about 30 seconds) while the page keeps loading, and turns no connection into "No connection to the server."; `lib/sis/errors.ts` gives a server error the platform's words or "Something went wrong" and a refusal "You don’t have permission to do that"; `components/sis/load-error.tsx` always offers Try Again; `store/iblai-store.ts` refetches reads on reconnect (`setupListeners`); extend `__tests__/errors.test.ts`

**Checkpoint**: `pnpm test:e2e auth.journey` passes against the build that would ship.

---

## Phase 4: User Story 2 - Find your way around (Priority: P1)

**Goal**: The sidebar, top bar, breadcrumbs, ⌘K palette, menus and help tips work for admins and
members, and User mode is exactly a member's view.

**Independent Test**: Sign in as the test admin and as the test student, then walk every sidebar
row, footer action, palette action, profile-menu item and help tip at desktop and phone width.

### Tests for User Story 2

- [x] T031 [P] [US2] Rewrite `e2e/journeys/shell.journey.spec.ts` in place for SHELL-01 to SHELL-15 (sidebar, footer, ⌘B, the phone sheet, top bar, credit badge, breadcrumbs); SHELL-07, SHELL-08, SHELL-09, SHELL-12 and SHELL-15 carry `@phone`, and SHELL-15 sets each width it names; the paywall, monetization, a failing logo and an unnamed platform are simulated (FR-053)
- [x] T032 [US2] Add SHELL-16 to SHELL-28 (the mode switch and the palette) to `e2e/journeys/shell.journey.spec.ts`; SHELL-28 carries `@phone`, and SHELL-21 sets the phone width inside the test for its phone clause
- [x] T033 [US2] Add SHELL-29 to SHELL-37 (the avatar menu, Profile, Account, Organizations, Help, help tips) to `e2e/journeys/shell.journey.spec.ts`; SHELL-31 saves Spanish as the profile's language and expects English everywhere (D-80), then restores it; a second platform, help turned off and chat privacy on are simulated (FR-053)

### Implementation for User Story 2

- [x] T034 [US2] In `components/sis/app-sidebar.tsx` and `components/sis/nav-row.tsx`, name the platform when its logo can't load, "Platform" when it has no name (D-01, SHELL-01, SHELL-14), and make every sidebar row a link, marked as the current page and able to open in a new tab (D-02, SHELL-03)
- [x] T035 [US2] Open the phone sheet on the first tap after a sheet row navigated, where `components/sis/app-sidebar.tsx` closes it with `setOpenMobile` (D-03, SHELL-08) — D-03 didn't reproduce on the imported build (research R8): the row left spec.md and nothing changed here
- [x] T036 [US2] Make User mode a member's view (D-04; SHELL-19, SHELL-27): no Account in `components/sis/user-menu.tsx` (`showAccountTab` follows Admin mode), and only the admin's own courses — their active enrollments on this platform, as a member's — in `components/sis/command-palette.tsx`
- [x] T037 [US2] In `components/sis/command-palette.tsx`, put a page whose name starts with the typed text (ignoring case) before members, courses and Create, so Enter opens it (D-05 (inferred), SHELL-25); give a member's palette, and an admin's in User mode, the placeholder "Search your courses and pages…" (D-06, SHELL-21); and return focus to the menu button when the palette opened from the phone sheet's Search closes (D-83 (inferred), SHELL-26)
- [x] T038 [US2] Copy the same per-agent onboarding links from the avatar menu's Account as from the footer's account window (`<SIS address>/platform/<key>/onboarding/<agent>`): pass `UserProfileDropdown` the `onboardingBasePath` that `components/sis/account-sheet.tsx` gives `PlatformAccountSheet`, in `components/sis/user-menu.tsx` (D-07 (inferred); SHELL-32, ONB-10; research R10)
- [x] T039 [US2] Name each help tip "About <the title it sits beside>" ("About Members") wherever `components/sis/info-tip.tsx` is used, every where-tip "Where does this come from?" with its sentence as the description, and set each page's where-tip beside its heading, not inside it, in `components/sis/where-tip.tsx` and `components/sis/page-header.tsx` (D-08; SHELL-36, SHELL-37, A11Y-02)

**Checkpoint**: `pnpm test:e2e shell.journey` passes; US1 still passes.

---

## Phase 5: User Story 3 - See the school at a glance (Priority: P1)

**Goal**: Home shows members, courses, activity and grades for a period, and each failed read
fails on its own card or panel.

**Independent Test**: As the test admin, open home on the seeded platform, change the period, and
make each read fail in turn.

### Tests for User Story 3

- [x] T040 [P] [US3] Write `e2e/journeys/home.journey.spec.ts` for HOME-01 to HOME-07, HOME-09 and HOME-10, starting from the first SIS's S5, S34–S36 and E1–E3 checks, each failing read simulated; HOME-10 carries `@phone`

### Implementation for User Story 3

- [x] T041 [US3] On home, in `app/platform/[tenantKey]/page.tsx` and `components/sis/stat-card.tsx`: "Couldn’t load who joined" instead of "0 joined this period" (D-09, D-103, HOME-07); when the school data can't be read, every other card and panel stays, "Couldn’t load the school data" with Try Again takes the setup card's place and nothing offers to set the school up (D-10, HOME-02, HOME-07); "No learners yet." in the Learners panel (D-12, HOME-09); and the setup card's "Create Courses" step says courses are created in Studio and placed in terms here (D-35, HOME-02)

**Checkpoint**: `pnpm test:e2e home.journey` passes.

---

## Phase 6: User Story 4 - Keep student records (Priority: P1)

**Goal**: An admin finds, invites and imports students and keeps each record — personal details,
school record, enrollment, grades, credentials and guardians.

**Independent Test**: As the test admin, find the test student, walk every tab of their record,
change and restore a field, add and remove a guardian, and deactivate and reactivate the
membership.

### Tests for User Story 4

- [x] T042 [P] [US4] Rewrite `e2e/journeys/students.journey.spec.ts` in place for STU-01 to STU-19 (the directory, invitations, import); STU-09 carries `@phone`; a directory of more than one page and an empty one are simulated for STU-05 and STU-03 (FR-053)
- [x] T043 [US4] Add STU-20 to STU-30 (the record's frame, Deactivate and Reactivate, Overview) to `e2e/journeys/students.journey.spec.ts`; STU-25 carries `@phone`; STU-26 and STU-27 reactivate the test student in an `afterEach` (data-model.md Membership.active)
- [x] T044 [US4] Add STU-31 to STU-46 (Record, Enrollment, Grades) to `e2e/journeys/students.journey.spec.ts`, with T014's current and past terms for STU-44 and STU-45, and its slow answer for STU-46 (the loading indicator, never a row placeholder, until every row's progress has answered); STU-35's platform without the residence field and STU-41's pending course invitations are simulated (FR-053)
- [x] T045 [US4] Add STU-47 to STU-53 (Credentials, Guardians) to `e2e/journeys/students.journey.spec.ts`, skipping by name where the platform defines no credential

### Implementation for User Story 4

- [x] T046 [US4] Offer every change on Students only in Admin mode (D-14, STU-07): `?invite=1` and `?import=1` open nothing in User mode and stay in the address, so the dialog opens on switching back; User mode shows no Import, Invite, invitations banner or where-tips, in `app/platform/[tenantKey]/students/page.tsx`
- [x] T047 [P] [US4] Never claim "none" under a load error (D-20, STU-06) in `components/sis/pagination-bar.tsx`, the pager Students, Staff, Groups and Credentials share, and on Students count members across pages ("{from}–{to} of {count} members", D-20, STU-05)
- [x] T048 [US4] Make the invitations banner in `app/platform/[tenantKey]/students/page.tsx` count a new invitation at once, read "50+" past 50 (D-56, STU-12; data-model.md Invitation.state: pending, never revoked) and read "Couldn’t load the pending invitations." when they can't be read (D-22, STU-13)
- [x] T049 [US4] Describe import as it works and count only imported rows (D-57; STU-03, STU-17, STU-18) in `components/sis/students/import-dialog.tsx` and the empty state of `app/platform/[tenantKey]/students/page.tsx`; name the reason when the whole file is refused — a non-member, automated sign-ups or course-staff rights off — through `lib/sis/errors.ts` (D-24, STU-18); read "Couldn’t load the courses." with Import unavailable when "Into Course" can't be read (D-22, STU-15)
- [x] T050 [US4] In `app/platform/[tenantKey]/students/[username]/page.tsx`, keep the Record panel mounted so unsaved Record changes survive a tab switch while the other tabs remount (Grades back on the current term, STU-46), and User mode shows the stored values (D-38 (inferred), R13, STU-20); head another student's record "<platform> › Students › <name>" in User mode instead of "<platform> › Details" (D-62, STU-24)
- [x] T051 [US4] Name the part that couldn't be read instead of "—" or "0" in `components/sis/students/overview-tab.tsx` ("Couldn’t load the record", "…the courses", "…the guardians", "…the last access"; D-22, STU-30) and `components/sis/students/enrollment-tab.tsx` ("Couldn’t load the pending course invitations."; D-22, STU-43), and offer "Drop ↗" only on enrolled rows (D-58, STU-40; data-model.md Enrollment.status)
- [x] T052 [P] [US4] Show a course enrolled through "Enroll in a Course" on the record at once, without a reload, in `components/sis/students/enroll-dialog.tsx` (D-37 (inferred), STU-42; data-model.md Course invitation)
- [x] T053 [US4] In `components/sis/students/record-form.tsx`: name the field by its name and the reason, in the SIS's own words ("Enrollment Status is required."), for a required value left empty or a value the platform refuses (D-66, STU-33; data-model.md Student field.required); leave Save unavailable when the definitions can't be read, and link the empty state to Setup (D-59, D-69, STU-34); retry a failed cohort move on the next Save (D-59, STU-37; data-model.md School data.gradeLevels.groupId); keep read-merge-write so untouched fields keep their values (data-model.md Student record.primary language, Student record.nationality, Student record.country_of_residence)
- [x] T054 [US4] In `components/sis/students/grades-tab.tsx`, keep courses placed in a past term in that term with their credits, list unplaced ones under All Terms, and drop the Term select without Setup (D-36, STU-45; data-model.md Term GPA); hold the tab's loading indicator until every row's progress has answered, after a term change too, and drop the row `Skeleton` (D-81, STU-46)
- [x] T055 [P] [US4] Add `credentialStatus` — Valid, Revoked, or Expired once its expiry time has passed, a revoked one staying Revoked (data-model.md Issued credential.state) — to `lib/sis/format.ts` with its cases in `__tests__/format.test.ts` (D-13)
- [x] T056 [US4] In `components/sis/students/credentials-tab.tsx`: show Expired through `credentialStatus` (D-13, STU-47); list every credential the student holds and offer every credential of the platform, each read to the last page instead of the first 100 (D-25; STU-47, STU-48); open Issue and Revoke clean each time, and report a credential the student holds valid as already issued without sending, while a revoked or expired one may be issued again (D-30; STU-48, STU-49)
- [x] T057 [US4] Guardians (D-60 (inferred); STU-50 to STU-52; data-model.md Guardian.watch group, Guardian.watchers): ask before Remove Guardian; subscribe each guardian added to every event `watcher-event-choices` lists, name each guardian's events in the platform's words ("Receives nothing" for none), and subscribe a guardian who has none when picked again (PATCH); leave the student out of the picker; and find the student's "Guardians of <username>" group across every page before making one, in `components/sis/students/guardians-tab.tsx`, `hooks/use-guardians.ts` and `lib/sis/guardians.ts` with `__tests__/guardians.test.ts`

**Checkpoint**: `pnpm test:e2e students.journey` passes; with US1 to US3, the P1 increment is
complete.

---

## Phase 7: User Story 5 - Run the school's courses (Priority: P2)

**Goal**: An admin lists every current and placed course, places each in the school's term and
schedule, and manages its roster, teachers, gradebook and grading policy.

**Independent Test**: As the test admin, open the seeded course and walk Roster, Gradebook and
Settings, undoing every change.

### Tests for User Story 5

- [x] T058 [P] [US5] Rewrite `e2e/journeys/courses.journey.spec.ts` in place for CRS-01 to CRS-17 (the list and a course's frame); CRS-10 carries `@phone`
- [x] T059 [US5] Add CRS-18 to CRS-25 (Roster) to `e2e/journeys/courses.journey.spec.ts`
- [x] T060 [US5] Add CRS-26 to CRS-36 (Gradebook) to `e2e/journeys/courses.journey.spec.ts`, with the gradebook off and frozen grades simulated, and a skip naming the precondition where the platform has no gradebook
- [x] T061 [US5] Add CRS-37 to CRS-50 (Settings) to `e2e/journeys/courses.journey.spec.ts`; CRS-41's conflict comes from T014; CRS-49 carries `@phone`; CRS-50 opens a course run neither listed nor placed (simulated when the platform has none); every Settings test restores the stored values

### Implementation for User Story 5

- [x] T062 [US5] Show T018's list on `app/platform/[tenantKey]/courses/page.tsx` — every current course plus every placed one, with the line saying what doesn't appear (D-36; CRS-02, CRS-03) — and drop New Course, its unavailable note and `?new=1`, deleting `components/sis/courses/section-dialog.tsx`, and the `where.courses` tip's promise of a rerun here (D-35; CRS-01, CRS-06, CRS-08)
- [x] T063 [US5] In `app/platform/[tenantKey]/courses/[courseId]/page.tsx`: keep the tab panels mounted (D-38 (inferred), R13, CRS-14); make "Open in the Learning Platform" a link (D-02, CRS-12)
- [x] T064 [P] [US5] In `components/sis/courses/roster-tab.tsx`, make "Email the Roster" a link (D-02, CRS-21), and show a learner enrolled from "Pick a member to enroll" without a reload (D-37 (inferred), CRS-22; data-model.md Course invitation)
- [x] T065 [US5] In `components/sis/courses/gradebook-tab.tsx`: open an unattempted score without an error, hide the hint when grades can't change, and explain frozen grades (D-40; CRS-29 to CRS-31); report an override as sent and show it once the learning platform applies it (D-41, CRS-33; data-model.md Gradebook entry.override); name "Gradebook API not enabled" apart from other refusals (D-24, CRS-28); read "{shown} of {total} learners" (D-20, CRS-27); show History's loading indicator instead of its `Skeleton` (D-81, CRS-35)
- [x] T066 [US5] Term and Dates in `components/sis/courses/settings-tab.tsx` (D-42, CRS-39): refuse an end before its start, or an enrollment end before the enrollment start, with the reason; send unchanged days back exactly as stored, a changed start as the start of its day and a changed end as the end of its day, in UTC (data-model.md Course details.start, Course details.end, Course details.enrollment start, Course details.enrollment end)
- [x] T067 [US5] The Course card in `components/sis/courses/settings-tab.tsx` (D-43; CRS-40 to CRS-42, CRS-50): open on the stored placement by course id, for a course no longer listed too; with unreadable or newer school data say so and offer no Save (data-model.md School data.version); with no school data link to Setup; re-read before saving and refuse a stale save; keep 0 credits and seats and refuse negatives (data-model.md School data.sections), the rules in `lib/sis/sections.ts` with `__tests__/sections.test.ts`
- [x] T068 [US5] The Teachers card in `components/sis/courses/settings-tab.tsx` and `components/sis/user-picker.tsx` (D-44; CRS-44, CRS-45; data-model.md Course role): pick from every member by name, keep a failed removal's dialog open with its reason, and remove a teacher without an email by username
- [x] T069 [US5] The Grading Policy (D-45; CRS-46 to CRS-48; data-model.md Grading policy.assignment types, Grading policy.letter cutoffs): a Remove per cutoff and every input named by its row in `components/sis/courses/settings-tab.tsx`, and `gradingPolicyError` in `lib/sis/grades.ts` accepting weights that make 100 after rounding, with its cases in `__tests__/grades.test.ts`

**Checkpoint**: `pnpm test:e2e courses.journey` passes.

---

## Phase 8: User Story 6 - Set up the school (Priority: P2)

**Goal**: An admin keeps the school's own data — school, GPA scale, years, terms, grade levels,
periods, rooms, subjects and student fields — without losing an edit or another admin's change.

**Independent Test**: As the test admin, add, save, reload and remove a row on every Setup tab, and
add, toggle and delete a Student Field.

### Tests for User Story 6

- [x] T070 [P] [US6] Rewrite `e2e/journeys/setup.journey.spec.ts` in place for SET-01 to SET-12 (tabs, School, GPA scale), with the school-data failure and the newer format simulated
- [x] T071 [US6] Add SET-13 to SET-27 (years, terms, grade levels, periods, rooms, subjects and the save rules) to `e2e/journeys/setup.journey.spec.ts`; SET-25 takes "changed by another admin" from T014; every test removes what it added
- [x] T072 [US6] Add SET-28 to SET-36 (Student Fields) to `e2e/journeys/setup.journey.spec.ts`; SET-36 carries `@phone`

### Implementation for User Story 6

- [x] T073 [US6] Keep Setup's tab panels mounted and key each list on its own data, so unsaved changes survive a tab switch and a sibling list's save (D-38 (inferred), R13, SET-03), in `app/platform/[tenantKey]/setup/page.tsx` and `components/sis/setup/list-editor.tsx`
- [x] T074 [US6] Give School the lists' changed-only Save and stale-save refusal, and keep every change on screen after a refused stale save (D-63; SET-09, SET-25; data-model.md School data.school, written whole after a re-read), and describe School's fields without promising they are shown (D-70, SET-08), in `app/platform/[tenantKey]/setup/page.tsx`, `components/sis/setup/list-editor.tsx`, `hooks/use-sis-metadata.ts` and `lib/sis/metadata.ts`
- [x] T075 [US6] Name every problem, blank required cells included, in the SIS's own words instead of browser bubbles, and take "None" out of Terms' Year (D-66; SET-11, SET-15, SET-24): the GPA-scale rules in `lib/sis/metadata.ts` return every problem, with `__tests__/metadata.test.ts` (data-model.md School data.gpaScale), and the row rules in `app/platform/[tenantKey]/setup/page.tsx` (`useEndsBeforeStart` and blank cells) are all shown by `components/sis/setup/list-editor.tsx` (data-model.md School data.years, School data.terms, School data.periods, School data.rooms)
- [x] T076 [US6] Before a removal or a rename is saved, name the courses a removed term, period, room or subject places, and the students holding a removed or renamed level (D-64; SET-17, SET-20; data-model.md School data.sections, School data.gradeLevels), in `app/platform/[tenantKey]/setup/page.tsx` with the lookups in `lib/sis/metadata.ts`
- [x] T077 [US6] Grade levels in `app/platform/[tenantKey]/setup/page.tsx` (SET-18, SET-19; data-model.md School data.gradeLevels.groupId, Group.name): Create Cohort Group only with no other unsaved change, creating and linking "<level> cohort" in one step, saying so, and deleting the new group if the link fails (D-65); link each cohort group to `/groups/<id>` (D-69), and show a deleted one as gone instead of "Group #id" (D-19)
- [x] T078 [US6] Read school data in a newer format the same way on Setup and on home — "The school data on this platform is in a newer format than this app understands.", nothing written (D-68, SET-06; data-model.md School data.version) — and give a failed read Try Again and an offline save its changes kept (D-53; SET-06, SET-27), in `app/platform/[tenantKey]/setup/page.tsx`, `app/platform/[tenantKey]/page.tsx` and `lib/sis/metadata.ts`
- [x] T079 [US6] In `components/sis/setup/fields-tab.tsx`, ask for a Key when a Name yields none, show the platform's reason for a taken key, and let the same file be imported twice (D-67; SET-32, SET-35; data-model.md Student field.key, Student field.type, Student field.required, Student field.active)

**Checkpoint**: `pnpm test:e2e setup.journey` passes.

---

## Phase 9: User Story 7 - A student uses the SIS (Priority: P2)

**Goal**: A student, or an admin in User mode, sees their own courses, standing, credentials and
record, and nothing of anyone else's.

**Independent Test**: As the test student, walk home, Courses, the seeded course, Details and the
inbox, and try every admin address.

### Tests for User Story 7

- [x] T080 [P] [US7] Rewrite `e2e/journeys/member.journey.spec.ts` in place for MEM-01 to MEM-12 as the test student; MEM-06 opens a course the student isn't enrolled in; MEM-12 carries `@phone`; MEM-01 and MEM-03 set the phone width inside the test for their phone clause, MEM-02 takes T014's slow answer (D-81), and MEM-05 its empty answer (D-22)

### Implementation for User Story 7

- [x] T081 [US7] Show a student only this platform's active courses (D-46 (inferred), MEM-01), and a row's read error (D-22, MEM-02), in `components/sis/students/my-sections.tsx` and `hooks/use-sections.ts`, where `ProgressCells` drops its row `Skeleton`: the first view already waits for progress, and a later load shows the loading indicator in place of the list until every row has answered (D-81, MEM-02); greet a student without "your school" in `app/platform/[tenantKey]/page.tsx` (D-12, MEM-01)
- [x] T082 [US7] Show Expired through T055's `credentialStatus` in `components/sis/students/my-credentials.tsx` (D-13, MEM-03), and tell a member on a course they aren't enrolled in that they aren't, in `app/platform/[tenantKey]/courses/[courseId]/page.tsx` (D-22, MEM-06), and in My Standing show the loading indicator while progress loads and "Couldn’t load this" when it answers with nothing (D-22, MEM-05); its `Skeleton` goes for T128
- [x] T083 [US7] Show a student their own record with each field's name and stored value, enrollment status in words, or a message when nothing is stored (D-59, MEM-07), and leave Last Access and guardians out of their Overview, in `components/sis/students/record-form.tsx` and `components/sis/students/overview-tab.tsx`

**Checkpoint**: `pnpm test:e2e member.journey` passes.

---

## Phase 10: User Story 8 - Use the SIS on a phone and with assistive technology (Priority: P2)

**Goal**: Every page works at 320 and 412 px, with a keyboard alone and with a screen reader, and stays in
English whatever language the browser or profile names.

**Independent Test**: Open every page at phone width, with the browser and the test student's
profile set to another language; run the accessibility check on every page and dialog.

### Tests for User Story 8

- [x] T084 [P] [US8] Write `e2e/journeys/devices.journey.spec.ts` for X-01, X-02, LANG-08 and A11Y-01 to A11Y-04 from the first SIS's `e2e/journeys/mobile.journey.spec.ts` and `e2e/journeys/a11y.journey.spec.ts`, then delete both: X-01 (`@phone`) opens every route of contracts/routes.md, each written out, and every dialog reachable without a write, at 412 and 320 px; X-02 carries `@phone`; LANG-08 sets the browser and the shared `openedx-language-preference` cookie to Spanish, French and Chinese in turn and the student's profile to Spanish and French (its Language list has no Chinese), expects English, no banned word, Title Case labels and typographic apostrophes on every route (SC-007), and restores the profile

### Implementation for User Story 8

- [x] T085 [US8] Fix what T084's journeys find — sideways scrolling, an unnamed control, inputs in repeated rows named alike, a dialog that leaves the page reachable or drops focus on close, an action the keyboard can't reach (X-01, A11Y-02 to A11Y-04) — in the file under `app/` or `components/` that renders it; a fault inside an SDK component goes to the paired SDK checkout, never a fork (constitution I); a fix that changes what the first SIS did adds its row to the Deliberate Differences table in spec.md (SC-012)

**Checkpoint**: `pnpm test:e2e devices.journey` passes on both projects.

---

## Phase 11: User Story 9 - Manage staff (Priority: P3)

**Goal**: An admin lists staff, invites them, makes or removes admins, and sees the courses a person
teaches.

**Independent Test**: As the test admin, open Staff, promote the second test admin's account and
demote it again, and check the courses a teacher holds.

### Tests for User Story 9

- [x] T086 [P] [US9] Rewrite `e2e/journeys/staff.journey.spec.ts` in place for STF-01 to STF-16; STF-09 and STF-10 act on the second admin and restore its admin flag in an `afterEach` (data-model.md Membership.is_admin); STF-06 and STF-16 carry `@phone`

### Implementation for User Story 9

- [x] T087 [US9] Offer Invite Staff and `?invite=1` only in Admin mode (D-14, STF-05) in `app/platform/[tenantKey]/staff/page.tsx`
- [x] T088 [US9] In `app/platform/[tenantKey]/staff/[username]/page.tsx`, say the teacher role can't be changed here, in the `where.staffMember` tip too (D-61, STF-08), and give Courses Taught the loading indicator in place of its `Skeleton`, "Teaches no course" and an error, across current courses and those placed in past terms (D-61, D-36, D-81, STF-11; data-model.md Course role)

**Checkpoint**: `pnpm test:e2e staff.journey` passes.

---

## Phase 12: User Story 10 - Report grades (Priority: P3)

**Goal**: An admin reads class averages per course for a term, and a term report of letters and GPA
for a grade level.

**Independent Test**: As the test admin, open Grades on the seeded term and grade level.

### Tests for User Story 10

- [x] T089 [P] [US10] Rewrite `e2e/journeys/grades.journey.spec.ts` in place for GRD-01 to GRD-13, with T014's current and past terms for GRD-02 and GRD-05 and an empty, deleted or unreadable cohort group simulated for GRD-10; GRD-04 takes T014's slow answer after a term change (D-81); GRD-13 carries `@phone`

### Implementation for User Story 10

- [x] T090 [US10] In `app/platform/[tenantKey]/grades/page.tsx`: students' names in the term report, a heading on the refresh column, "No courses." under All Terms, a link to Reports after "Course Grade Report", and a hint naming a level without a cohort group (D-47; GRD-03, GRD-05 to GRD-07, GRD-09); past terms keep their placed courses (D-36, GRD-05); an empty, deleted or unreadable cohort group says which (D-19, GRD-10); the GPA stays `lib/sis/grades.ts`'s (data-model.md Term GPA); after a term change, hold the loading indicator until every average has answered and drop the row `Skeleton` (D-81, GRD-04), and show the term report behind the loading indicator alone until its group and every cell have answered, dropping their `Skeleton`s (D-81, GRD-07)

**Checkpoint**: `pnpm test:e2e grades.journey` passes.

---

## Phase 13: User Story 11 - Organize groups (Priority: P3)

**Goal**: An admin keeps homerooms, cohorts and clubs as groups of members and announces to them.

**Independent Test**: As the test admin, create a group, fill it, announce to it and delete it.

### Tests for User Story 11

- [x] T091 [P] [US11] Rewrite `e2e/journeys/groups.journey.spec.ts` in place for GRP-01 to GRP-12 (the list and New Group); each group a test creates is deleted in an `afterEach`
- [x] T092 [US11] Add GRP-13 to GRP-26 (a group's page, members, Add Many, Edit, Announce, Delete) to `e2e/journeys/groups.journey.spec.ts`, with unreadable members simulated for GRP-17 and the refusal naming a departed member simulated for GRP-26; GRP-25 carries `@phone`, and GRP-13 sets the phone width inside the test for its phone clause

### Implementation for User Story 11

- [x] T093 [US11] On `app/platform/[tenantKey]/groups/page.tsx`, open no dialog for `?new=1` in User mode (D-14, GRP-11), and read "1 group" for one (D-20, GRP-03)
- [x] T094 [US11] Open Edit Group on the stored name and description (D-15, GRP-21; data-model.md Group.name: 1–255 characters) in `components/sis/groups/group-dialog.tsx`
- [x] T095 [P] [US11] Move Add Many's matching out of `app/platform/[tenantKey]/groups/[id]/page.tsx` into a new `lib/sis/groups.ts` with `__tests__/groups.test.ts` and its coverage entry (D-17, GRP-20): split on lines, spaces, commas and semicolons; match exactly by username, or by email ignoring case, at any rank; return who joins, who was already in and who wasn't found
- [x] T096 [US11] On `app/platform/[tenantKey]/groups/[id]/page.tsx` with `components/sis/user-picker.tsx`: keep the pick after a failed Add and report someone already in (D-16, GRP-18); save Add All only when someone was found and keep the list when the change fails (D-17, GRP-20); offer no Add or Add All while the members can't be read, and never show the group as empty then (D-18 (inferred), GRP-17; data-model.md Group.members, written whole); warn before deleting a grade level's cohort group (D-19, GRP-23); name the member who has left the platform when the DM refuses a change because of them, the id read by `blockingUserId` in `lib/sis/errors.ts` (D-82, GRP-26); and in `components/sis/user-picker.tsx` show the loading indicator, named "Searching…" for assistive technology, instead of the "Searching…" text — the credentials, roster, Teachers and guardians pickers share it (D-81, GRP-18)

**Checkpoint**: `pnpm test:e2e groups.journey` passes.

---

## Phase 14: User Story 12 - Message the school and read notifications (Priority: P3)

**Goal**: An admin emails a course now or later and announces to the platform, a group or named
people; everyone reads their notifications.

**Independent Test**: As the test admin, email a course to Myself, schedule one, and announce to
the test student; as the test student, read it in the inbox.

### Tests for User Story 12

- [x] T097 [P] [US12] Rewrite `e2e/journeys/messages.journey.spec.ts` in place for MSG-01 to MSG-20, emailing Myself only, with course email and custom announcement text turned off simulated; MSG-20 carries `@phone`
- [x] T098 [US12] Move the first SIS's N* checks from `e2e/journeys/notifications.journey.spec.ts` into `e2e/journeys/messages.journey.spec.ts` as NOTIF-01 to NOTIF-07, then delete `e2e/journeys/notifications.journey.spec.ts`; NOTIF-04's phone step sets the phone width inside the test

### Implementation for User Story 12

- [x] T099 [US12] Course Email in `app/platform/[tenantKey]/messages/page.tsx` and `components/sis/section-picker.tsx`: T018's courses, a course from the address arriving picked (an unknown one showing its id), and an unreadable list saying so (D-22, D-36, MSG-03); a hint while no audience is ticked (D-28, MSG-04; data-model.md Course email.audience, Course email.subject); "course email isn't enabled" instead of a permission error (D-24, MSG-09)
- [x] T100 [US12] Read scheduled emails in the Open edX shape — `course_email.subject` and `task_due` — for the picked course only, clearing the rows on a course change (D-23 (inferred), R11, MSG-08; data-model.md Scheduled email), in `lib/sis/lms-api.ts`, `lib/sis/types.ts` and `app/platform/[tenantKey]/messages/page.tsx`, and let `lib/sis/sample/respond.ts` answer in that shape, with `__tests__/sample.test.ts`; while a newly picked course's list loads, show the loading indicator instead of its `Skeleton` (D-81, MSG-08)
- [x] T101 [US12] Announcement in `app/platform/[tenantKey]/messages/page.tsx`: every group of the platform, read to the last page (D-25, MSG-13); only the channels the platform offers (D-26, MSG-15; data-model.md Announcement.channels); no Send for a preview that reaches nobody (D-27, MSG-18; data-model.md Announcement.preview); custom text the platform doesn't allow named as such (D-24, MSG-16)

- [ ] T129 [P] [US12] In the paired SDK checkout (`sdk/001-port-existing-sis`), start `NotificationDisplay`'s inbox list on the page's content line in its two-pane layout — a member's inbox, an admin's in User mode, and an admin's with notifications in it — where it now paints from the main column's edge, 24 px left of the title (found by SHELL-17 and SHELL-14 on 2026-12-02; research R20); the SIS takes it with T114's release, and the NOTIF journeys' alignment check holds until then

**Checkpoint**: `pnpm test:e2e messages.journey` passes.

---

## Phase 15: User Story 13 - Issue credentials and certificates (Priority: P3)

**Goal**: An admin issues the platform's credentials for a course, to a student or a group, and
starts certificates.

**Independent Test**: As the test admin, issue a credential to the test student for the seeded
course, then revoke it.

### Tests for User Story 13

- [x] T102 [P] [US13] Rewrite `e2e/journeys/credentials.journey.spec.ts` in place for CRD-01 to CRD-08, skipping by name where the platform defines no credential; what CRD-05 issues stays on the throwaway platform (FR-052); CRD-08 carries `@phone`

### Implementation for User Story 13

- [x] T103 [US13] In `app/platform/[tenantKey]/credentials/page.tsx`: the pager never claims none under an error (D-20, CRD-03); the Issue dialog offers every group, read to the last page, and says when a group or its members can't be read (D-25, D-29 (inferred), CRD-04); issuing skips and counts those who already hold the credential, names every failure in the SIS's own words, closes only when nothing failed, and issues to the group on screen (D-29 (inferred), CRD-05; data-model.md Issued credential)

**Checkpoint**: `pnpm test:e2e credentials.journey` passes.

---

## Phase 16: User Story 14 - Run reports (Priority: P3)

**Goal**: An admin runs the platform's reports for a period, downloads them, and requests a
course's roster.

**Independent Test**: As the test admin, run a report, wait for it to complete, download it, and
request the seeded course's roster.

### Tests for User Story 14

- [x] T104 [P] [US14] Rewrite `e2e/journeys/reports.journey.spec.ts` in place for RPT-01 to RPT-10, skipping by name where no report has completed; RPT-10 carries `@phone`

### Implementation for User Story 14

- [x] T105 [US14] Follow a running report by its own status until it ends, driving its pill and Run from that status and stopping when the page closes (D-31 (inferred), R12, RPT-03; data-model.md Report.state), in `app/platform/[tenantKey]/reports/page.tsx`
- [x] T106 [US14] In `app/platform/[tenantKey]/reports/page.tsx`: say why a download failed and offer none for an expired report (D-32, RPT-04; data-model.md Report.download); label From and To visibly and refuse From after To (D-33; RPT-01, RPT-03); name course tasks in words, and bring in new downloads and task states on Refresh (D-34; RPT-07, RPT-08; data-model.md Course report); show the loading indicator in place of the downloads' and tasks' `Skeleton`s while a picked course loads (D-81, RPT-07)

**Checkpoint**: `pnpm test:e2e reports.journey` passes.

---

## Phase 17: User Story 15 - Try the SIS, start a school, visit another (Priority: P3)

**Goal**: A community-only person tries the sample school, a new admin walks the first setup, a
member answers onboarding, and a visitor sees another platform's preview.

**Independent Test**: As a community-only account, browse the sample school and try a write; as
the admin of a fresh platform, walk the setup flow; as a member, walk the member form; open a
platform neither test account holds.

### Tests for User Story 15

- [x] T107 [P] [US15] Rewrite `e2e/journeys/house.journey.spec.ts` in place for HOUSE-01 to HOUSE-12 as the community-only account on `/platform/main` (R5), writing nothing there; HOUSE-03 tries an invitation (Invite Student and `?invite=1`) and the invitations banner, and expects the upgrade dialog, nothing sent; HOUSE-09 simulates the return from the $0 checkout instead of completing one, so no platform is made per run; HOUSE-10 and HOUSE-11 use the preview membership; HOUSE-12 carries `@phone`
- [x] T108 [US15] Add ONB-01 to ONB-10 to `e2e/journeys/house.journey.spec.ts`, with the admin onboarding record, the member form and agent-only onboarding simulated; ONB-10 checks the link T038 copies

### Implementation for User Story 15

- [x] T109 [US15] On the community platform (D-21; HOUSE-03 to HOUSE-05; data-model.md Sample school): a write opens only the upgrade dialog — no "Something went wrong", nothing sent, changes kept on screen; a sample record that doesn't exist shows its not-found state; footer Notifications opens the visitor's inbox — in `lib/sis/sample/respond.ts` with `__tests__/sample.test.ts`, `lib/sis/base-query.ts` and `components/sis/app-sidebar.tsx`; and `?invite=1` on Students and Staff, where Invite, Invite Staff and the palette's Invite Student and Invite Staff lead, opens the upgrade dialog instead of the SDK's `InviteUserDialog`, on the trial flag `onFooterAction` uses, in `app/platform/[tenantKey]/students/page.tsx` and `app/platform/[tenantKey]/staff/page.tsx`; the pending-invitations banner opens the upgrade dialog too, since the SDK's `InvitedUsersDialog` would read the real `main`
- [x] T110 [US15] Open one plan choice from every entry — the notice, the footer, a write, the credit badge — through `components/house/upgrade-modal.tsx` (D-21, HOUSE-06); until T114 lands, the credit badge's Upgrade keeps the SDK's plan list (R10)
- [x] T111 [P] [US15] Name a previewed platform by its public name (D-51, HOUSE-10): `components/house/organization-preview.tsx` reads `useGetTenantMetadataQuery([{ org: key }])`, shows the key until the name arrives, and never holds the preview back for it (R10)
- [x] T112 [P] [US15] Never send a member back after agent-only onboarding (D-71 (inferred), ONB-07; data-model.md Member onboarding form, Admin onboarding record.completed): `onboardingFlow` and `firstRunTarget` in `lib/iblai/house-journeys.ts` with `__tests__/house-journeys.test.ts`, and `components/house/first-run-gate.tsx`
- [ ] T113 [P] [US15] In the paired SDK checkout named for this feature (`sdk/001-port-existing-sis` in the workspace), add an optional `checkoutUrl` to `CreditBalance`, forwarded for a trial's Upgrade only, and to the navbar's credit-badge settings (R10 cites `web-containers/src/components/credit-balance.tsx`), with the SDK's own tests and coverage gate
- [ ] T114 [US15] Once an `@iblai/iblai-js` release carries T113, take it as a change of its own (constitution VI, R2): pin it exactly in `package.json` and `pnpm-lock.yaml`, pass the upgrade's `checkoutUrl` from `components/house/credit-badge.tsx` so HOUSE-06's badge step opens the same plan choice, and re-run every journey

**Checkpoint**: `pnpm test:e2e house.journey` passes, HOUSE-06's credit-badge step once T114 lands.

---

## Phase 18: User Story 16 - Install the SIS from the browser (Priority: P4)

**Goal**: The SIS installs from the browser as a web app that opens on the person's platform.

**Independent Test**: Install the SIS from the browser and open it.

### Implementation for User Story 16

- [X] T121 [US16] Add NAT-16 to `e2e/journeys/devices.journey.spec.ts`: the web app's manifest from `app/manifest.ts` names "SIS", starts at `/` and opens standalone, and `/` lands on the person's platform

T115–T120, T122 and T168 left with the native apps on 2026-12-05 (T195): the SIS is web only.

**Checkpoint**: NAT-16 passes.

---

## Phase 19: Polish & Cross-Cutting Concerns

**Purpose**: Hold every future change to the gate, bring the docs in line, and prove the whole
port.

- [X] T123 Add the assertion that this repository passes its own gate to `__tests__/journey-gate.test.ts`, so `pnpm test` holds every change to one test per journey from now on (R3); `pnpm e2e:gate` reports nothing missing and no first-SIS journey file is left in `e2e/journeys/`
- [x] T124 [P] Update `README.md` (keeping its "Working from the spec" section), `docs/development.md` and `CONTRIBUTING.md`: gaps live under Waiting on the Platform in `specs/001-port-existing-sis/spec.md` (no `TODOS.md`), agent guidance in the constitution (no `AGENTS.md`), the journey gate and `pnpm e2e:gate` instead of the coverage ledger, English only, the accounts (the second admin; the community-only account made once through sign-up), `e2e/hand-checks.md`, and journeys run on a developer's machine, never in CI
- [x] T125 Check SC-011 against Waiting on the Platform in `specs/001-port-existing-sis/spec.md`: nothing it lists as removed, off or never built appears in the app, and each workaround it keeps has a passing journey
- [x] T126 Run the full suite against the build that would ship on the throwaway platform (quickstart §4–§5: `pnpm e2e:accounts`, the seed project of `e2e/playwright.config.ts`, `pnpm build && pnpm start`, `pnpm test:e2e`) and name the run — build, browser, passed, skipped with reasons, failed, the page-load summary — in the hand-over, with AUTH-22 and AUTH-23's hand checks from `e2e/hand-checks.md` before a release (FR-057, R6)
- [X] T127 Run the journeys without a `D-nn` tag against the first SIS's build of `42a9317` plus the snapshot and against this build, on the same throwaway platform, with T013's accessibility and alignment checks off for the first SIS's build, and compare the results (`specs/001-port-existing-sis/quickstart.md` §7; SC-004, SC-012); any difference the Deliberate Differences table doesn't hold is a defect, fixed in the story it belongs to
- [x] T128 Delete `components/ui/skeleton.tsx` once nothing imports it (D-81, constitution I), so `pnpm typecheck` fails on any new skeleton

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: T001 → T002 → T003 → T004, in order.
- **Foundational (Phase 2)**: after T004; blocks every story. Inside it: T009 → T010; T011 → T012;
  T013 → T014 (one file); T013, T015 and T016 → T017; T005, T006, T007, T008 and T018 stand alone.
- **User stories (Phases 3–18)**: after Phase 2, in priority order or in parallel. Each story writes
  its journey file before its implementation tasks.
- **Polish (Phase 19)**: after every story; T123 needs every journey's test, and T128 every D-81 task (T054, T065, T081, T082, T088, T090, T100, T106).

### User Story Dependencies

- **US1 (P1)**: none. Its sign-in function (T027) and loud failures (T030) serve every later story.
- **US2 (P1)**: none. ONB-10 (US15) checks the link T038 copies.
- **US3 (P1)**: none.
- **US4 (P1)**: none. Its pager fix (T047) serves CRS-27, GRP-05 and CRD-03; T055's
  `credentialStatus` serves US7.
- **US5 (P2)**: none beyond T018.
- **US6 (P2)**: none. T078 also edits home's `app/platform/[tenantKey]/page.tsx` (US3, US7).
- **US7 (P2)**: T082 needs T055 (US4).
- **US8 (P2)**: X-01 and LANG-08 walk every route, so they find the most after the other stories land.
- **US9 (P3)**: none beyond T018.
- **US10 (P3)**: none beyond T014 and T018.
- **US11 (P3)**: GRP-05 relies on T047 (US4).
- **US12 (P3)**: none beyond T018.
- **US13 (P3)**: CRD-03 relies on T047 (US4).
- **US14 (P3)**: none beyond T018.
- **US15 (P3)**: T109 edits `components/sis/app-sidebar.tsx` after US2's T034 and T035, and the Students and
  Staff pages after T046 and T087; T114 waits on an SDK release carrying T113.
- **US16 (P4)**: T121 edits US8's journey file.
- **Inferred rows**: every task carrying `(inferred)` waits on T005.

### Within Each User Story

- The journey file first: journeys without a `D-nn` tag pass on the imported code, D-tagged ones fail.
- Then the D-row tasks, pure modules (with their unit tests) before the components that use them.
- The story is done when its journey file passes against the build that would ship and the six static
  gates pass.

### Parallel Opportunities

- Phase 2: T005, T006, T007, T008, T011, T015, T016 and T018 at once.
- After Phase 2, every story's first test task (T019, T031, T040, T042, T058, T070, T080, T084, T086,
  T089, T091, T097, T102, T104, T107) at once: each writes its own journey file.
- Inside stories, the [P] tasks touch no file another task of that story touches; most D-row tasks
  add copy to `messages/en.json`, so they run in order.
- T113 runs in the SDK repository, beside anything here.

---

## Parallel Example: Phase 2

```bash
Task: "T005 Confirm the 17 inferred rows on a scratch build; record under R8 in research.md"
Task: "T006 Pin the locale to English in i18n/request.ts, i18n/config.ts, …"
Task: "T008 Raise --muted-foreground in app/iblai-styles.css to 4.5:1"
Task: "T011 Create e2e/run-report.ts"
Task: "T018 Build the FR-027 course list in lib/sis/sections.ts and hooks/use-sections.ts"
```

## Parallel Example: User Story 4

```bash
# The journey file first, beside the tasks that share no file:
Task: "T042 Rewrite e2e/journeys/students.journey.spec.ts for STU-01 to STU-19"
Task: "T047 Never claim none under a load error in components/sis/pagination-bar.tsx"
Task: "T052 Show a new enrollment at once in components/sis/students/enroll-dialog.tsx"
Task: "T055 Add credentialStatus to lib/sis/format.ts"
```

## Parallel Example: User Story 15

```bash
Task: "T107 Rewrite e2e/journeys/house.journey.spec.ts for HOUSE-01 to HOUSE-12"
Task: "T111 Name a previewed platform in components/house/organization-preview.tsx"
Task: "T112 Agent-only onboarding in lib/iblai/house-journeys.ts"
Task: "T113 checkoutUrl on CreditBalance in the paired SDK checkout"
```

The other stories have one [P] task, their journey file; their D-row tasks share a page or
`messages/en.json` and run in order.

---

## Implementation Strategy

### MVP First (User Story 1)

1. Phase 1: the import, passing the six static gates unchanged.
2. Phase 2: English only, the harness, the gate, the accounts and seed, the course list, R8.
3. Phase 3: User Story 1.
4. **Stop and validate**: `pnpm test:e2e auth.journey` passes against the build that would ship on
   the throwaway platform. Everything else already runs as the first SIS did.

### Incremental Delivery

1. US1 to US4 (P1): sign-in, the shell, home and the student record. This is the first increment
   worth handing over.
2. US5 to US8 (P2): courses, Setup, the student's view, phones and assistive technology.
3. US9 to US15 (P3): staff, grades, groups, messages, credentials, reports, the sample school and
   onboarding.
4. US16 (P4): the installable web app.
5. Phase 19: the gate joins `pnpm test`, then the named full run and the side-by-side walk.

Each story adds its fixes without breaking the ones before it; every journey file written so far is
re-run when a story lands.

### Parallel Team Strategy

After Phase 2, the P1 stories split cleanly: US1 (auth, providers, error pages), US2 (shell
components), US3 (home), US4 (student pages and tabs). Stories that edit the same file — home's
page (US3, US6, US7), the sidebar (US2, US15), the house components (US15, US16) — take turns on it.

---

## Notes

- [P] tasks touch different files, `messages/en.json` counted, and depend on no unfinished task.
- The [Story] label maps each task to its user story; every `D-nn` row and every journey ID appears
  in at least one task.
- `/speckit-implement` checks the feature's checklists first; the reviewer ticks them.
  `checklists/shell-home-and-students.md` (US2–US4) was settled in spec.md on 2026-12-02. These
  tasks take a position on the `consistency-and-tests.md` items that shape them: CHK011 (T005), CHK013
  (HOUSE-09 simulated, T107), CHK015 (restores in `afterEach`), CHK017 (terms simulated, T014),
  CHK019 (one home per NAT ID, T120 and T121), CHK006 (D-21's badge step waits on T114).
- Leave each task with the tree green; the maintainer commits.

## Phase 20: Convergence

- [x] T130 [US1] CRITICAL: word every platform refusal in the SIS's own words in `lib/sis/errors.ts` (`detailFromBody` returns the raw `detail`, `details` and `message`): a field key becomes its label ("Name: up to 255 characters."), the platform's reason shows only as a sentence meant for people, anything else reads "Something went wrong" beside the control, which stays available; extend `__tests__/errors.test.ts` and add ERR-07 to `e2e/journeys/auth.journey.spec.ts`, each refusal shape simulated, per ERR-07, FR-028, D-88, Constitution III (contradicts)
- [x] T131 [US8] CRITICAL: make `scripts/validate-i18n.mjs` fail on "Skills AI" and on a count without a plural form, then reword the eight `messages/en.json` tips that name Skills AI ("on the platform") and give "{count} seats" and "{credits} credits counted" plural forms, per LANG-08, D-107, D-101, Constitution V (contradicts)
- [x] T132 [US4] CRITICAL: show every code the platform returns as words from one list, "Other" for a code it lacks — enrollment modes (STU-40, CRS-18), certificate statuses (MEM-05), report and course-task states (RPT-02, RPT-07) — through message keys and a helper in `lib/sis/format.ts` with `__tests__/format.test.ts`, per FR-066, D-100, Constitution V (missing)
- [x] T133 [US8] CRITICAL: title every page "{page} · ibl.ai/sis" from its heading as shown — a record's, course's or group's name, a not-found heading, the platform's name on the preview, the onboarding step, the section's name while a name loads, "Error {code}" on an error page — and add A11Y-05's test, per A11Y-05, D-89, FR-029, Constitution I (missing)
- [x] T134 [US8] CRITICAL: make the SIS's own initials whole characters (`initials` in `lib/sis/format.ts` cuts UTF-16 units) with `__tests__/format.test.ts` and A11Y-06's test, per A11Y-06, D-90, Constitution I (missing)
- [x] T135 [US1] CRITICAL: add AUTH-24 to `e2e/journeys/auth.journey.spec.ts`: send each admin write the SIS makes (contracts/platform-endpoints.md) with the test student's token, each sending what the platform already holds or naming what the run made as the admin, and expect a refusal, naming the student's own record as the write Waiting on the Platform lists, per AUTH-24, FR-014, FR-052, Constitution IV (missing)
- [x] T136 [US1] Give up on a read unanswered after 30 seconds — "The platform didn’t answer in time." with Try Again where its content would be, ERR-03's waits not counted, a write never cut short — in `lib/sis/base-query.ts` and `lib/sis/errors.ts`, with ERR-08's test simulating a read that never answers, per ERR-08, D-118, FR-021 (missing)
- [x] T137 [US2] Ask before leaving a page with unsaved changes (a Record, a course's Settings, a Setup list, a Messages form, text typed in an open dialog): the browser's prompt on a reload or a closed tab, "Leave without saving?" with Stay and Leave on the sidebar, breadcrumbs, links, the palette, the User/Admin switch (Stay keeps Admin mode), Log Out, Organizations and a list's Reload; add SHELL-38 to `e2e/journeys/shell.journey.spec.ts`, per SHELL-38, D-85, FR-062, Constitution VII (missing)
- [x] T138 [US1] With unsaved changes, show the quiet bar atop the page before the SIS itself leaves — "Your session ended. Unsaved changes on this page will be lost." with Sign In Again (AUTH-16), "You switched to {platform} in another tab. Unsaved changes on this page will be lost." with "Go to {platform}" (AUTH-18) — the page read-only meanwhile; give 401 its own error page ("Error 401", "Still not signed in", "The platform didn’t accept the sign-in.") for a second "not signed in" straight after the trip, per AUTH-16, AUTH-18, AUTH-19, D-85, Constitution VII (missing)
- [x] T139 [US3] Show home once the school data, the courses and the members count have answered (`app/platform/[tenantKey]/page.tsx` gates on every analytics read): each analytics card, chart and list holds the loading indicator in its own place at its final size, a list as tall as its full list, and a period change on a place still on its first read keeps its own indicator, per HOME-01, HOME-06, D-84, FR-020 (contradicts)
- [x] T140 [US3] Read "{n} joined this period" beside Active Learners, and Average Grade as the 0–100 percent the platform answers, "—" for its 0, per HOME-04, D-103 (partial)
- [x] T141 [US4] Say "No students on this page" (and "No staff on this page") when other members fill a page, "No students yet" only when the platform has none, per STU-03, STF-03, D-104 (missing)
- [x] T142 [US4] Keep only the refused rows in Import once it ran, so Import resends just those and stays unavailable when none is left, and take the same file again, in `components/sis/students/import-dialog.tsx`, per STU-17, D-96, FR-063 (missing)
- [x] T143 [US4] Give each bad import line its reason ("4: not-an-email — not an email address") in `lib/sis/csv.ts` and the import preview, per STU-16, D-111 (missing)
- [x] T144 [US4] Read the student record again just before each Save and write only this admin's changes, so another admin's change to an untouched field stays, in `components/sis/students/record-form.tsx`, per STU-32, D-119 (partial)
- [x] T145 [US4] Move a student between cohort groups by their own membership through `user_groups/link/` (POST with the group's `id`, DELETE with the link's `id`), probing both on the throwaway platform first, per STU-37, D-109, contracts/platform-endpoints.md (missing)
- [x] T146 [US4] Name each course the Term GPA leaves out and why (no credits, no grade yet, no letter on its cutoffs, a letter the GPA scale doesn't list), match letters ignoring case, and read "{credits} credits counted" in the singular for one, in `components/sis/students/grades-tab.tsx` and `lib/sis/grades.ts` with its tests, per STU-44, D-102, D-101, FR-065 (partial)
- [x] T147 [US4] Say on Enrollment and Grades that this student's courses can't be read when the platform gives no id (the page asks nothing then but says nothing), and add STU-54's test with the id withheld, per STU-54, D-92, FR-012 (partial)
- [x] T148 [US5] On Courses, show dates as "start – end" or "Self-paced" (D-113) and "1 seat" in the singular (D-101) in CRS-03, and in the gradebook the username once when there is no name and each score named with its learner, assignment and score (D-99, D-110), per CRS-03, CRS-26 (missing)
- [x] T149 [US5] Write a roster CSV cell starting with =, +, -, @, a tab or a return with a leading ' (D-117, CRS-20); refuse credits between halves and seats that aren't whole with a reason (CRS-41); name Meeting Days as a group (D-110, CRS-40), per CRS-20, CRS-40, CRS-41 (missing)
- [x] T150 [US6] In Setup, trim every cell and refuse a name used twice in its list ignoring case (a term's across every year) or longer than 100 characters (D-93, SET-24), and list grade levels by Order in every choice (D-94, SET-21), per SET-21, SET-24, FR-060 (missing)
- [x] T151 [US6] Drop accents from a field's key and refuse a taken key or name before sending (D-95; SET-31, SET-32); head each Setup column once and span an empty list's row across the table (D-112; SET-07, SET-18) (missing)
- [x] T152 [US11] Refuse a group name another group has, ignoring case, before sending in New and Edit Group (D-114; GRP-08, GRP-21), and replace `/groups?new=1` with the new group's page (D-97, GRP-10) (missing)
- [x] T153 [US11] Read a group's members again before each Add, Add All and ✕ and change only that member (D-119; GRP-18 to GRP-20), keep only the names not found in Add Many (D-98, GRP-20), and name the pickers and Add Many by purpose (D-110) (missing)
- [x] T154 [US14] List only the twelve school reports, kept by `report_name` (data-model.md Report), per RPT-01, D-87 (missing)
- [x] T155 [US13] Issue a group's credential to its students only — its members without the admin or staff flag — and count them so, per CRD-04, CRD-05, D-106 (missing)
- [x] T156 [US10] Name each course the term report's GPA leaves out and why, matching letters to the GPA scale ignoring case, per GRD-08, D-102 (missing)
- [x] T157 [US9] Say Invite Staff's invitee joins as a member, made an admin from their staff page, per STF-07, D-105 (missing)
- [x] T158 [US2] Clear the palette on every close (Escape, a click outside, ⌘K), not only after a pick, in `components/sis/command-palette.tsx`, per SHELL-26, D-86 (partial)
- [x] T159 [US2] Open Support at the documentation's final address, not one that redirects (`lib/iblai/config.ts` defaults to `https://ibl.ai/docs`), per SHELL-05, D-108 (missing)
- [x] T160 [US1] Add "It may have been sent: check before sending again." to a send whose connection drops, per ERR-04, D-53 (partial)
- [x] T161 [US3] Give each home chart bar's date and count to the keyboard and screen readers, in `components/sis/dashboard/over-time-chart.tsx`, per HOME-05, D-115 (missing)
- [x] T162 [US8] Centre the page's loading indicator in the visible part of what loads, below the top bar, at every width (`components/sis/page-gate.tsx` covers the page area with `absolute inset-0`), with X-03's test, per X-03, D-91, FR-020 (partial)
- [x] T163 [US8] Send focus to the page's heading when a dialog's action removed its opener or left the page, per A11Y-03, D-116 (missing)
- [ ] T164 [US2] In the paired SDK checkout (`sdk/001-port-existing-sis`), name the avatar menu's button "Account" (D-120), the account window's info buttons, Management's cells and its controls for what they are (D-121), and the phone sheet "Navigation" (D-122), for the SIS to take with T114, per SHELL-05, SHELL-07, SHELL-29 (missing)
- [ ] T165 [US12] In the paired SDK checkout, show the inbox's loading indicator alone and a failed inbox or bell read with Try Again (D-123), and cut the SDK's initials in whole characters (D-90), for the SIS to take with T114, per NOTIF-01, NOTIF-03, A11Y-06 (missing)
- [x] T166 Make `e2e/gate.mjs` check each query parameter the Route Inventory names against the journeys that name it (it checks paths only), per FR-050 (partial)
- [x] T167 Put the second admin's admin flag back in the seed before each run, as `e2e/auth.setup.ts` already reactivates the student, per FR-051, FR-052 (partial)
- [x] T169 [US4] CRITICAL: narrow a user's enrollments to this platform where they are read — `userEnrollments` in `lib/sis/lms-api.ts`, the sample school mapped to its own org — so the record's Overview count, Enrollment and Grades list only this platform's courses, as T081 does for a member's home, per D-46, STU-29, STU-40, STU-44, Constitution II (missing; found while building)

## Phase 21: Convergence

- [x] T170 [US5] Save the Course card's placement per course in `components/sis/courses/settings-tab.tsx` and `hooks/use-sis-metadata.ts`: re-read the school data, refuse only when this course's row changed since the card opened ("Someone else changed this course meanwhile — reload and try again.", the changes kept on screen and Reload showing the other change), and otherwise write this course's row into the re-read `sections`, so another course's placement saved meanwhile stays, per CRS-41, D-124, D-63, data-model.md School data (partial)
- [x] T171 [US6] Take GPA points to two decimals in `app/platform/[tenantKey]/setup/page.tsx` and `lib/sis/metadata.ts` — the Points input in hundredths, "GPA points take at most two decimals." for a row with more, each GPA-scale problem beside its row — with the cases in `__tests__/metadata.test.ts`, per SET-10, SET-11, D-125 (missing)
- [x] T172 [US5] Show every broken Grading Policy rule beside the row it concerns, not only the first: `gradingPolicyError` in `lib/sis/grades.ts` returns each problem with its row, with the cases in `__tests__/grades.test.ts`, and `components/sis/courses/settings-tab.tsx` places them, per CRS-47, D-66, FR-060 (partial)
- [x] T173 [US5] Refuse an empty course Start before sending ("A course needs a start date.") on Term and Dates in `components/sis/courses/settings-tab.tsx`, beside T066's end-before-start rules, per CRS-39, D-42, FR-060 (missing)
- [x] T174 [US6] Refuse a cohort-group name another group has, ignoring case, before Create Cohort Group sends it, in `app/platform/[tenantKey]/setup/page.tsx` with T152's name check, per SET-19, D-114 (missing)
- [x] T175 [US5] Seed the gradebook's precondition in `e2e/auth.setup.ts`: enroll the test student in a course with graded work when the platform has one, record it in `seed.json`, and skip CRS-26 to CRS-36 naming "a course with graded work" otherwise, per FR-054, FR-051 (missing)
- [x] T176 [US6] Make Student Fields' Required and Active toggles wait while their write is in flight and, on a refusal, stay as they were with the reason, in `components/sis/setup/fields-tab.tsx`, per SET-29, FR-063, FR-021 (partial)
- [x] T177 [US6] Compute the term GPA on the default scale (A 4, B 3, C 2, D 1, F 0 from `lib/sis/metadata.ts`) while the platform holds no school data, instead of an empty scale, in `app/platform/[tenantKey]/grades/page.tsx` and `components/sis/students/grades-tab.tsx`, per SET-07, STU-44, GRD-08 (partial)

## Phase 22: Convergence

- [x] T178 [US1] Show "Still waiting for the platform — this can take a while." beside every write control still waiting after 30 seconds, never cutting the write short, through one shared helper the write buttons use, per ERR-08, D-126 (missing)
- [x] T179 [US1] Put the bar before a forced leave above any open dialog, keep the dialog open, and make the page and the dialog take no input while it shows — fields read-only but selectable, selects, checkboxes, rows' controls and buttons inert — except the bar's own button, in `components/sis/unsaved-changes.tsx`, per AUTH-16, AUTH-18, D-85 (partial)
- [x] T180 [US2] Ask before the bell's notifications and View All leave a page with unsaved changes: route `onViewNotifications` in `components/sis/top-bar.tsx` through `useLeaveGuard`, per SHELL-38, D-85 (missing)
- [x] T181 [US4] Say "Unreadable while this student is deactivated: reactivate them to read it." where a deactivated student's Overview and Record now show the permission message, in `components/sis/students/overview-tab.tsx` and `components/sis/students/record-form.tsx`, per STU-28, D-128 (contradicts)
- [x] T182 [US4] Keep the grade level a record holds among the Grade Level choices when Setup no longer lists it — in the select's options and in the choices the save writes — so the record's other changes save, in `components/sis/students/record-form.tsx`, per STU-36, SET-20, D-127, data-model.md People (missing)
- [x] T183 [US4] Read the watched groups again to the end before Add Guardian makes a group, and add to one found then, in `components/sis/students/guardians-tab.tsx` and `hooks/use-guardians.ts`, per STU-52, D-60 (missing)
- [x] T184 [US4] Keep the List order workaround: drop a row an earlier page already gave in `readAll` (`lib/sis/paging.ts`) and in the Students and Staff pager, and ask the course search, user groups and watched groups for `alphabetical=true`, with the cases in `__tests__/paging.test.ts`, per STU-05, SC-011, Waiting on the Platform › List order (missing)
- [x] T185 [US1] Make AUTH-12 and AUTH-13 run instead of skipping: the community-only account and a second platform the admin holds aren't FR-054's operator preconditions, so the seed (`e2e/auth.setup.ts`) or the throwaway platform's test accounts must supply them, per FR-054, FR-051, AUTH-12, AUTH-13, Constitution VI (contradicts)
- [x] T186 [US1] Add "It may have been sent: check before sending again." to every write whose effect the page doesn't show yet when its connection drops — an email, an announcement, Issue, Import, a new group or cohort group, Run, Request Roster CSV, Generate Certificates — beyond T160's sends, per ERR-04, D-53 (partial)
- [ ] T187 [US2] In the paired SDK checkout, name the avatar menu's button "Account menu" (not T164's "Account"), give D-121's controls their words — "About {the setting beside it}", Management's cells left to their content and column, "Select role for" and "Toggle user status for" with the name, else the username — and drop the phone sheet's description, per SHELL-29, D-120, D-121, D-122 (partial)
- [x] T188 [US8] Send focus to the page's heading as soon as it shows when a dialog's action left the page, and from a control that removed its own row without a dialog to the same control on the next row, else the previous one, else the list's heading, beyond T163, per A11Y-03, D-116 (partial)
- [x] T189 Leave pages held by ERR-03's waits out of SC-009's page-load report in `e2e/run-report.ts`, per SC-009 (partial)
- [ ] T190 [US12] In the paired SDK checkout, give `NotificationDisplay`'s description its typographic apostrophe ("if you’re an administrator"), for the SIS to take with T114; LANG-08 exempts that sentence alone and says so until then, per LANG-08, FR-002 (found by LANG-08 on 2026-12-04)
- [ ] T191 [US9] In the paired SDK checkout, let the invitations table's sideways-scrolling frame in `InviteUserDialog` (`profile/invite/users-tab.js`) take keyboard focus with a name, or fit the table at phone width, for the SIS to take with T114; X-01 leaves that frame out of its accessibility check and says so until then, per X-01, A11Y-01, FR-024 (found by X-01 on 2026-12-05)
- [ ] T192 [US8] In the paired SDK checkout, keep `UserProfileDropdown`'s avatar the same after a profile save: it shows the initials on load, but after a save it shows the Gravatar identicon with the initials still rendered and clipped beside it, for the SIS to take with T114, per LANG-08 (found by LANG-08 on 2026-12-05)
- [X] T193 Record what T127's side-by-side walk of 2026-12-05 found: tag the 36 untagged journeys the first SIS failed with the row each relies on (D-02, D-08, D-20, D-45, D-73, D-100, D-110) or a new one (D-130 to D-135: Not Found as the page's heading, row-named Remove and field switches, the teacher note in Admin mode only, "—" for an email-less teacher, "All …" on unset course filters, the phone course picker's width); make NOTIF-02 find the bell in the top bar's `header` and RPT-10 take the two user reports in either order, so both stay shared; have `tabTo` fail when its target never appears and `deleteField` drop a test's held routes first. The 131 journeys left untagged pass on both builds
- [ ] T194 In the paired SDK checkout, have `@iblai/web-utils` load `@tauri-apps/plugin-os` only inside a Tauri app: it declares the package an optional peer yet imports it at the top of `dist/index.esm.js`, so a web-only app can't build without it; the SIS keeps it as a dependency until the release that carries the fix (found removing the native shell on 2026-12-05)
- [X] T195 Make the SIS web only (rei, 2026-12-05): delete `src-tauri/`, the seven `tauri-*` workflows, the shell test and mobile-init scripts, the `tauri:*` and `shell:*` scripts and the Tauri packages (but T194's), `isTauri`, `isTauriMobile` and the native options of the sign-in redirect, `NEXT_PUBLIC_TAURI_CUSTOM_SCHEME` and the gate's NAT scan; keep NAT-16 as US16; take NAT-01 to NAT-15, NAT-17, D-74 to D-79, FR-040, FR-058 and SC-010 out of the spec, contracts/native-shell.md out of the design and the native passages out of the README, the developer guide, plan, research and quickstart
- [X] T196 Take `@iblai/iblai-js` 4.0.2, the latest release, without changing the SDK (rei, 2026-12-07): pin it exactly, recheck R10 and every Follow-up's SDK claim at web-containers 3.0.2, web-utils 3.2.0 and data-layer 2.4.0 (none is fixed, so T113, T129, T164, T165, T187, T190 to T192 and T194 stay open and T114 waits for T113), and re-run every journey, per constitution VI, R2, FR-002
- [X] T197 Have `passwordSignIn` in `e2e/helpers.ts` return only once the app has left `/sso-login-complete`: `SsoLogin` navigates on its own just after storing the token, which aborted AUTH-17's next page on the deployed host (3 of 3 before, 3 of 3 passing after, on 2026-12-07)

## Phase 23: Convergence

The QA pass of 2026-12-08 (`qa/Q2-2026-12-08.md`) on `@iblai/iblai-js` 4.0.2, folded into the spec the same day: each task adds to its journey's test the assertion it names, so the test fails on today's build and passes after (the gate counts journey IDs only). The SDK stays frozen (rei, 2026-12-07); new UI stays muted, in the surrounding style.

### For the 4.0.2 release (rei, 2026-12-08)

- [x] T198 [US4] CRITICAL: Save the student record's text trimmed at both ends and count a text holding only spaces as empty, in `components/sis/students/record-form.tsx`, the trim and the required check as pure helpers in `lib/sis/demographics.ts` with their cases in `__tests__/demographics.test.ts`; STU-32's test saves "   Aunt   " in a text field and reads "Aunt" after a reload, STU-33's saves a required text of three spaces and expects "{field} is required." with nothing sent, per STU-32, STU-33, D-93, data-model.md Student field values, Constitution VII, Q2/PEOPLE-1 (partial)
- [x] T199 [US6] CRITICAL: Report Student Fields' Import as the platform answered it, in `components/sis/setup/fields-tab.tsx` and `lib/sis/api.ts`: read `{created, updated, errors: [{index, slug, error}]}` (207 when rows were refused), and on refused rows say how many fields were added and updated and name each refused row — the file's rows counted from 1, its header not counted — with its reason in the SIS's words ("Row 2: “colour” isn’t a field type."), muted beside Import until the next import, "Fields imported" only when nothing was refused; SET-35's test imports a file with a row of an unknown type and expects that row named and no "Fields imported", per SET-35, D-145, Constitution III, Q2/SCHOOL-1 (contradicts)
- [x] T200 [US14] Say so when Run gets back the platform's completed, still-valid run (200, `state: "completed"`) instead of a new one: "“{name}” from {time} is still current." on the card above its Download, muted, in `app/platform/[tenantKey]/reports/page.tsx`, and "The course grade report from {time} is still current — find it under Reports" from Grades' Course Grade Report in `app/platform/[tenantKey]/grades/page.tsx`, never sending `force`; RPT-03's and GRD-06's tests run twice with the same dates and expect the still-current line and no "is running", per RPT-03, GRD-06, D-145, Q2/SCHOOL-2 (contradicts)
- [x] T201 [US5] Read Courses' Dates as the days Term and Dates shows, in any time zone: `formatDay` (UTC) instead of the browser-local `formatDate` in `app/platform/[tenantKey]/courses/page.tsx`; CRS-03's test opens Courses with `timezoneId` Asia/Singapore and America/New_York and expects each row's dates to match its Term and Dates, per CRS-03, D-139, Q2/COURSE-1 (contradicts)
- [x] T202 [US1] Open the 401 page only for a "not signed in" straight after the sign-in app handed back a session: the landing (`app/sso-login-complete/page.tsx`) marks its return and `signIn` in `lib/iblai/sign-in.ts` checks that mark instead of when the trip started, so a second link, Back from the sign-in app or the SIS opened again after Log Out starts a new trip; AUTH-16's test leaves for sign-in signed out, comes back within the minute and expects the sign-in app again, not "Error 401", per AUTH-16, D-49, Q2/ENTRY-1 (contradicts)
- [x] T203 [US15] Answer the sample school's platform average from 0 to 100, as the platform does (D-103), in `lib/sis/sample/respond.ts` (`platformAverage()` behind both `average-grade` answers) with its case in the sample's tests; HOUSE-02's test expects home's Average Grade between the lowest and the highest course average Grades shows under All Terms, per HOUSE-02, Q2/START-2 (contradicts)
- [x] T204 [US15] Open footer Notifications on the sample school as the visitor's inbox alone, in Admin mode too — `NotificationDisplay` without `isAdmin` and with no RBAC permissions there — in `app/platform/[tenantKey]/notifications/[[...id]]/page.tsx`; HOUSE-05's test opens it in Admin mode and expects no Alerts, no New Notification and no "Error loading templates", per HOUSE-05, Q2/START-3 (contradicts)
- [x] T205 [US8] CRITICAL: Keep each page's tab title through the SIS's own moves — a member sent home, Details opening a staff page, a dialog's address flag added or dropped, a notification opened from the bell — by re-applying it in `usePageTitle` (`components/sis/page-header.tsx`) whenever the title is set from elsewhere; A11Y-05's test makes each move and expects "{page} · ibl.ai/sis", not "ibl.ai/sis", per A11Y-05, D-89, Constitution I (WCAG 2.4.2), Q2/ENTRY-10 (partial)

### After the release

- [ ] T206 [US1] CRITICAL: Fail a throttle, once its waits are spent, with "The platform is busy right now — try again in a moment.", never the platform's "Request was throttled…", in `lib/sis/errors.ts`; ERR-03's test answers 429 with the platform's words and expects the SIS's, per ERR-03, D-88, FR-028, Constitution III, Q2/ENTRY-9 (contradicts)
- [ ] T207 [US1] CRITICAL: Read a course whose key names another organization, and a group whose read the platform refuses an admin of this platform, as not found — "Course Not Found", "Group Not Found", no tools — never its id over "You don’t have permission to do that", in `app/platform/[tenantKey]/courses/[courseId]/page.tsx` and `app/platform/[tenantKey]/groups/[id]/page.tsx`; ERR-05's, CRS-15's and GRP-15's tests open such addresses, per ERR-05, ERR-02, CRS-15, GRP-15, D-137, Constitution III, Q2/ENTRY-15 (contradicts)
- [ ] T208 [US1] CRITICAL: Keep a refusal where the person acted until they act again — inside the score editor (CRS-34) and Remove Teacher's dialog (CRS-45), beside the control elsewhere — never only in a passing message; ERR-07's test refuses a score save and expects its reason still inside the open editor after 10 seconds, per ERR-07, FR-021, Constitution III, Q2/COURSE-22 (partial)
- [ ] T209 [US1] Read a sign-in landing whose session is an object without the session's tokens, an empty one included, as malformed — the 400 page, the saved page kept — in `parseSsoData` (`lib/iblai/sso-redirect.ts`) with its cases in `__tests__/sso-redirect.test.ts`; AUTH-06's test lands with `data={}` and expects the 400 page and the saved page still stored, per AUTH-06, D-154, Q2/ENTRY-17 (partial)
- [ ] T210 [US1] Say memberships can't be checked as soon as the check fails, retrying a throttle only, never a server error, in `providers/iblai-providers.tsx`; AUTH-15's test answers the check 500 and expects Try Again within 5 seconds, per AUTH-15, D-50, Q2/ENTRY-6 (partial)
- [ ] T211 [US1] Wrap the 403 page's buttons inside its card at 320 px (`components/notice-card.tsx`); AUTH-14's test at 320 px expects each button's painted box inside the card's, per AUTH-14, D-151, Q2/ENTRY-16 (partial)
- [ ] T212 [US1] Keep the page when a link to another SIS page is followed offline — a sidebar row, a crumb, a card's link — and say "No connection to the server.", never the browser's offline page; ERR-04's test goes offline, follows a sidebar row and a crumb and expects the same page and the message, per ERR-04, D-53, Q2/ENTRY-7 (missing)
- [ ] T213 [US1] Count a read sent as a POST — a course's roster and teachers (`lib/sis/lms-api.ts`, `lib/sis/base-query.ts`) — in ERR-08's waits; ERR-08's test holds the roster read past 30 seconds and expects "Still waiting for the platform", per ERR-08, D-126, Q2/COURSE-6 (partial)
- [ ] T214 [US2] CRITICAL: Name the logo link "{platform} home" (`components/sis/app-sidebar.tsx`) and keep the palette's title and description inside it, so no page holds a "Search" heading while it is closed (`components/ui/command.tsx`); SHELL-04's test reads the link's accessible name, SHELL-21's counts headings named "Search" with the palette closed, per SHELL-04, SHELL-21, D-138, Constitution I (WCAG 2.5.3), Q2/ENTRY-22, Q2/ENTRY-11 (partial)
- [ ] T215 [US2] CRITICAL: Show the palette's "No results" only when nothing is loading and nothing failed, and word a failed search in the SIS's words, in `components/sis/command-palette.tsx`; SHELL-23's test fails the search (500, then offline) and expects the reason ("No connection to the server." offline) and no "No results", per SHELL-23, D-22, D-88, Constitution III, Q2/ENTRY-8 (partial)
- [ ] T216 [US2] Put every where-tip and help tip beside its heading — a page's, a section's or a card's — never inside it; SHELL-36's test reads each heading's accessible name and expects no "Where does this come from?" in it, per SHELL-36, D-08, Q2/ENTRY-4 (partial)
- [ ] T217 [US2] First confirm that `PlatformSidebar` as shipped in web-containers 3.0.2 takes a Credits row in its phone sheet: if it does, add one wherever a desktop shows the credit badge (SHELL-13), opening `CreditBalance` with `sheet`, and SHELL-12's test at 412 px opens the sheet, chooses Credits and expects the credits and plan; if it doesn't, ask rei to move SHELL-12's Credits clause and D-143 under Follow-ups › Credit badge, per SHELL-12, D-143, Q2/START-16 (missing)
- [ ] T218 [US2] Make the current platform a plain label that opens nothing, for an admin in User mode as for a member (`components/sis/user-menu.tsx`); SHELL-19's and SHELL-30's tests click it and expect no menu or dialog, per SHELL-19, SHELL-30, Q2/ENTRY-3 (partial)
- [ ] T219 [US2] Open Help's fallback, ibl.ai's support page, at its final address (`lib/iblai/config.ts`); SHELL-34's test requests Help's and Support's addresses and expects an answer without a redirect, per SHELL-34, D-108, Q2/ENTRY-18 (partial)
- [ ] T220 [US2] Keep a help tip open when it is clicked after the pointer opened it (`components/sis/info-tip.tsx`); SHELL-35's test hovers a tip, clicks it and expects its sentence still shown, per SHELL-35, D-155, Q2/ENTRY-20 (contradicts)
- [ ] T221 [US2] Ask before leaving unsaved changes through the sidebar footer's Notifications (`components/sis/app-sidebar.tsx`, `components/sis/unsaved-changes.tsx`), and count School and the Add Field form as unsaved changes, School's Reload and a list's included (`app/platform/[tenantKey]/setup/page.tsx`, `components/sis/setup/fields-tab.tsx`); SHELL-38's test changes School, then the Add Field form, chooses footer Notifications and then Reload, and expects the question each time, per SHELL-38, D-85, Q2/ENTRY-2, Q2/SCHOOL-4, Q2/SCHOOL-15 (partial)
- [ ] T222 [US3] Greet a person without a name with no name, never their username (`hooks/use-session.ts`); keep a home chart bar's date and count until the pointer or the focus leaves the chart (`components/sis/dashboard/over-time-chart.tsx`); show "—", never "0 terms", on the Courses card when the placements can't be read (`app/platform/[tenantKey]/page.tsx`); HOME-01's, HOME-05's and HOME-07's tests check each, per HOME-01, HOME-05, HOME-07, D-12, D-115, D-10, Q2/START-17, Q2/START-11, Q2/SCHOOL-21 (partial)
- [ ] T223 [US4] CRITICAL: Name each required field left empty, and each value the platform refuses, beside its input — tied to it, that input alone marked invalid, announced when it appears — instead of the first one in a toast (`components/sis/students/record-form.tsx`); STU-33's test empties two required fields and expects each message beside its field and nothing sent, per STU-33, A11Y-02, D-66, Constitution III, Q2/PEOPLE-2 (partial)
- [ ] T224 [US4] CRITICAL: Keep Save unavailable after a save until something changes again — the record, Term and Dates, the Course card and the Grading Policy (`components/sis/students/record-form.tsx`, `components/sis/courses/settings-tab.tsx`); STU-32's, CRS-39's, CRS-41's and CRS-48's tests save and expect Save disabled, then enabled after a change, per STU-32, CRS-39, CRS-41, CRS-48, FR-063, D-144, Constitution VII, Q2/PEOPLE-3 (partial)
- [ ] T225 [US4] CRITICAL: Number each bad CSV line as the box shows it — blank lines and a quoted line break counted — and refuse an address holding ";" or ",", in `lib/sis/csv.ts` with its cases in `__tests__/csv.test.ts`; STU-16's test puts a blank line and a quoted break before a bad line and expects its box number, and "a;b@example.com" refused, per STU-16, D-111, D-148, Constitution VII, Q2/PEOPLE-15, Q2/PEOPLE-16 (partial)
- [ ] T226 [US4] CRITICAL: Name a student's credential without its id (`components/sis/students/credentials-tab.tsx`); STU-47's test expects the credential's name and no id, per STU-47, D-141, Constitution III, Q2/START-13 (contradicts)
- [ ] T227 [US4] Show the loading indicator beside Students' search while it runs (`app/platform/[tenantKey]/students/page.tsx`) and beside the gradebook's Filter (`components/sis/courses/gradebook-tab.tsx`); STU-02's and CRS-27's tests slow the search and expect the indicator beside it, per STU-02, CRS-27, FR-020, D-81, Q2/PEOPLE-11 (missing)
- [ ] T228 [US4] Read a count of one in the singular in every pager ("1–1 of 1 student", "1–1 of 1 credential") (`components/sis/pagination-bar.tsx`, `messages/en.json`); STU-05's and MEM-03's tests narrow to one and expect the singular, per STU-05, MEM-03, D-101, Q2/START-9 (partial)
- [ ] T229 [US4] Ask nothing of the platform for an unknown username, the record's values included (`app/platform/[tenantKey]/students/[username]/page.tsx`); STU-22's test counts demographics requests once "Student Not Found" shows and expects none, per STU-22, Q2/PEOPLE-13 (partial)
- [ ] T230 [US4] Make Enroll unavailable, saying why, while the student's enrollments can't be read (`components/sis/students/enroll-dialog.tsx`); STU-42's test fails the enrollments read and expects Enroll disabled with the reason, per STU-42, D-150, Q2/PEOPLE-12 (missing)
- [ ] T231 [US5] CRITICAL: Refuse an enrollment end after the course's end before sending ("Enrollment can’t end after the course ends."), and show saved dates in Courses at once (`components/sis/courses/settings-tab.tsx`, `lib/sis/studio-api.ts`); CRS-39's test sets an enrollment end past the course's end and expects the reason and no request, then saves good dates and expects Courses to show them without a reload, per CRS-39, FR-064, D-140, D-147, data-model.md Course details, Constitution VII, Q2/COURSE-7, Q2/COURSE-4 (missing)
- [ ] T232 [US5] CRITICAL: Refuse a cutoff without a letter ("Each cutoff needs a letter.") and a letter twice in any case ("Each letter appears once among the cutoffs."), in `lib/sis/grades.ts` with the cases in `__tests__/grades.test.ts` and `components/sis/courses/settings-tab.tsx`; CRS-47's test adds a letterless cutoff, then "a" beside "A", and expects each reason beside its row and Save unavailable, per CRS-47, D-148, data-model.md Cutoffs, Constitution VII, Q2/COURSE-5, Q2/COURSE-21 (partial)
- [ ] T233 [US5] CRITICAL: Show no count in Courses' heading when the courses or the school data can't be read (`app/platform/[tenantKey]/courses/page.tsx`); CRS-07's test fails each read and expects no count, per CRS-07, D-20, Constitution III, Q2/COURSE-12 (partial)
- [ ] T234 [US5] CRITICAL: Name the score editor for and head it with the learner and the assignment, and say whether History is open (`aria-expanded`); name each Remove Teacher for its teacher ("Remove Jo Rivera"); report a role change the learning platform refuses inside a successful answer — an inactive or unknown user, removing oneself — with its reason, never "Teacher removed" or a teacher added (`components/sis/courses/gradebook-tab.tsx`, `components/sis/courses/settings-tab.tsx`); CRS-31's test reads the editor's name and History's state, CRS-45's each Remove's name, CRS-44's adds an inactive user and expects the refusal, per CRS-31, CRS-34, CRS-44, CRS-45, D-138, D-145, Constitution I, Q2/COURSE-3, Q2/COURSE-23 (partial)
- [ ] T235 [US5] Keep what was typed on a Settings card through a failed re-read of the course or the school data, the failure shown above the card (`components/sis/courses/settings-tab.tsx`); CRS-37's test types on Term and Dates, fails the re-read, chooses Try Again and expects the typed values, per CRS-37, FR-062, D-146, Q2/COURSE-2 (contradicts)
- [ ] T236 [US5] Leave a roster CSV's last login empty for a learner who never signed in, never "None" (`components/sis/courses/roster-tab.tsx`); CRS-20's test reads the downloaded file, per CRS-20, D-117, Q2/COURSE-28 (partial)
- [ ] T237 [US5] Hide the gradebook's hint when the gradebook can't be read (`components/sis/courses/gradebook-tab.tsx`); CRS-30's test fails the gradebook read and expects no "Click a score to override it", per CRS-30, D-40, Q2/COURSE-20 (partial)
- [ ] T238 [US6] CRITICAL: Store School's Address, Phone and Time Zone trimmed at both ends (`app/platform/[tenantKey]/setup/page.tsx`); SET-09's test saves them padded with spaces and reads them trimmed after a reload, per SET-09, D-93, data-model.md School, Constitution VII, Q2/SCHOOL-11 (partial)
- [ ] T239 [US6] CRITICAL: Refuse a GPA letter over 100 characters ("A letter on the GPA scale takes at most 100 characters.") and an Order that isn't blank or a whole number of at least 0 ("Order is a whole number of at least 0."), in `lib/sis/metadata.ts` with the cases in `__tests__/metadata.test.ts`, and save grade levels out of order without "changed meanwhile", before a reload and after (`components/sis/setup/list-editor.tsx`, `hooks/use-sis-metadata.ts`); SET-11's and SET-21's tests save each and expect the reason and no request, and SET-21's saves levels out of order twice, per SET-11, SET-21, D-63, D-148, data-model.md School data `gpaScale` and `gradeLevels.order`, Constitution VII, Q2/SCHOOL-13, Q2/SCHOOL-12, Q2/SCHOOL-3 (partial)
- [ ] T240 [US6] CRITICAL: Hold Student Fields' Seed Defaults, Import, Export and Add Field until the fields are read; read Choices in words (Enrollment Status's "Active, Withdrawn, Graduated, Transferred") wrapping whole; name the Key field "Key" in a refusal; refuse a Choice List without choices ("A choice list needs at least one choice.") (`components/sis/setup/fields-tab.tsx`, `lib/sis/errors.ts`); SET-28's test fails the fields read and expects the four tools unavailable and reads Enrollment Status's choices, SET-31's adds a Choice List without choices and expects the reason, per SET-28, SET-31, D-100, D-148, D-150, data-model.md Student field (`select`), Constitution III, Constitution VII, Q2/SCHOOL-14, Q2/SCHOOL-20, Q2/SCHOOL-5 (partial)
- [ ] T241 [US6] Head the cohort group's column and put Remove under "Actions" in Setup's lists (`components/sis/setup/list-editor.tsx`); SET-18's test reads the column headers, per SET-18, Q2/SCHOOL-17 (partial)
- [ ] T242 [US6] Start each row of Setup's wrapped tabs on the page's content line at phone width; SET-36's test at 320 and 412 px measures each tab row's left against the heading's, per SET-36, SC-014, D-151, Q2/SCHOOL-18 (partial)
- [ ] T243 [US7] Show My Standing's Certificate and Ends as "—" when the platform gives none (`app/platform/[tenantKey]/courses/[courseId]/page.tsx`); MEM-05's test opens a course without them and expects "—" for each, per MEM-05, D-149, Q2/START-21 (missing)
- [ ] T244 [US7] List a student's own stored values in Setup's order (`components/sis/students/record-form.tsx`); MEM-07's test expects the record's fields in Setup's order, per MEM-07, Q2/PEOPLE-17 (partial)
- [ ] T245 [US8] CRITICAL: Let a frame that scrolls sideways at phone width take keyboard focus with a name (`components/ui/table.tsx`), the SDK's invitation and setup-flow frames excepted until their follow-ups ship; A11Y-01's test runs axe's `scrollable-region-focusable` at 320 px on each page with a table, per A11Y-01, D-138, Constitution I, Q2/START-6 (partial)
- [ ] T246 [US8] CRITICAL: Name every control for the text it shows and by its row or card ("Run User Report", "Save School Years"), name each picker's search box and keep an empty picker's line outside its list box (`components/sis/group-picker.tsx`, `components/sis/section-picker.tsx`, `components/sis/user-picker.tsx`, `components/sis/setup/list-editor.tsx`, `app/platform/[tenantKey]/setup/page.tsx`, `components/sis/setup/fields-tab.tsx`), and tie each Setup problem to its input — `aria-describedby`, that input alone `aria-invalid`, announced when it appears; A11Y-02's test reads the names of Run, Add Row, Save and the pickers' boxes and each problem's input, the avatar menu's button excepted (Follow-ups: Avatar menu), per A11Y-02, GRP-18, D-138, Constitution I, Q2/PEOPLE-7, Q2/SCHOOL-6, Q2/SCHOOL-16 (partial)
- [ ] T247 [US8] CRITICAL: Send focus to the list's heading when a control turns unavailable once it has acted, such as Add Guardian (`components/sis/students/guardians-tab.tsx`); A11Y-03's test adds a guardian by keyboard and expects the focus on the list's heading, per A11Y-03, D-116, Constitution I, Q2/PEOPLE-8 (partial)
- [ ] T248 [US8] CRITICAL: Show the focus on Import's file picker, whose `sr-only` input sits inside its label (`components/sis/setup/fields-tab.tsx`); A11Y-04's test tabs to Import and expects a visible focus outline, per A11Y-04, D-138, Constitution I, Q2/SCHOOL-7 (partial)
- [ ] T249 [US8] Wrap a page's whole description at phone width, never cut to one line (`components/sis/page-header.tsx`), keep the header's icon its size beside a long name, and fit Groups' table within 320 and 412 px with Description hidden (`app/platform/[tenantKey]/groups/page.tsx`); X-01's and GRP-06's tests check the description's full text is shown, the icon's size and the table's width, per X-01, GRP-06, D-151, Q2/START-18, Q2/COMMS-14, Q2/COMMS-15 (partial)
- [ ] T250 [US9] CRITICAL: Count Staff's pager as Students' does — members across pages, the staff shown when every member fits on one page (`app/platform/[tenantKey]/staff/page.tsx`); STF-03's test expects "of N staff members" equal to the staff listed when they fit on one page, per STF-03, D-20, Constitution III, Q2/PEOPLE-4 (contradicts)
- [ ] T251 [US10] Name, by its name, each course the student takes that the term report leaves out, and leave out none the student doesn't take (`app/platform/[tenantKey]/grades/page.tsx`); show the school data's failure in Grades' hint's place; GRD-08's test reads a cell's left-out courses, GRD-09's fails the school data and expects its failure, per GRD-08, GRD-09, D-102, D-150, Q2/COURSE-8, Q2/COURSE-25 (partial)
- [ ] T252 [US11] CRITICAL: Show no count — in the heading or the pager — and no "No groups" when the groups or a group's members can't be read (`app/platform/[tenantKey]/groups/page.tsx`, `app/platform/[tenantKey]/groups/[id]/page.tsx`); GRP-05's and GRP-17's tests fail each read and expect no count, per GRP-05, GRP-17, D-20, Constitution III, Q2/COMMS-13, Q2/COMMS-2 (partial)
- [ ] T253 [US11] CRITICAL: Count a group's name and an email's subject in characters, as the platform does (`components/sis/groups/group-dialog.tsx`, `app/platform/[tenantKey]/messages/page.tsx`); GRP-08's and MSG-05's tests type 255 and 128 emoji and expect every one kept, per GRP-08, MSG-05, FR-029, D-152, Constitution I, Q2/COMMS-9 (contradicts)
- [ ] T254 [US11] CRITICAL: Read a deleted group as "Group Not Found" on Back (`lib/sis/api.ts`'s tags); hold the pick in "Pick a member" once made and name its search box; name each ✕ "Remove {name}" (`app/platform/[tenantKey]/groups/[id]/page.tsx`); GRP-23's test deletes a group and goes Back, GRP-18's picks a member, GRP-19's reads each ✕'s name, per GRP-18, GRP-19, GRP-23, FR-064, D-138, D-147, Constitution VII, Q2/PEOPLE-7, Q2/COMMS-4, Q2/COMMS-3 (partial)
- [ ] T255 [US11] Say "It may have been sent" offline only once New Group's create was sent, not when only the name check failed (`components/sis/groups/group-dialog.tsx`); GRP-10's test fails the name check offline and expects no "may have been sent", per GRP-10, ERR-04, D-145, Q2/COMMS-11 (contradicts)
- [ ] T256 [US12] CRITICAL: Name a course Messages' address holds that its list lacks by the learning platform's name for it (CRS-11), and when the learning platform doesn't know it, pick nothing and say "The course in this link isn’t on this platform."; for a group the platform doesn't list, pick nothing and say "The group in this link isn’t on this platform." (`app/platform/[tenantKey]/messages/page.tsx`, `components/sis/group-picker.tsx`); MSG-03's and MSG-12's tests open such addresses and expect the name or the sentence, never an id, per MSG-03, MSG-12, D-153, Constitution III, Q2/COMMS-8 (contradicts)
- [ ] T257 [US12] CRITICAL: Send an email's subject and message, and an announcement's title and message, trimmed at both ends as previewed (`app/platform/[tenantKey]/messages/page.tsx`); MSG-06's and MSG-18's tests send padded text and read the request's body, per MSG-06, MSG-18, D-93, Constitution VII, Q2/COMMS-10 (partial)
- [ ] T258 [US13] CRITICAL: Show a credential's type in words when it has no description, the loading indicator alone while another page of credentials loads, and clear Issue's last result when the recipients or the course change (`app/platform/[tenantKey]/credentials/page.tsx`); CRD-01's test reads a card without a description and turns a page, CRD-05's changes the recipients after an issue, per CRD-01, CRD-05, D-30, D-81, D-100, Constitution III, Q2/COURSE-9, Q2/COURSE-18, Q2/COURSE-24 (partial)
- [ ] T259 [US15] Show a previewed platform's logo alone, the building icon only when the logo can't load (`components/house/organization-preview.tsx`), and the 404 page, offering no Join, for a key no platform holds — its metadata read answers 404 (`lib/iblai/tenant.ts`); HOUSE-10's test reads the preview's images and opens an unknown key expecting "Error 404", per HOUSE-10, AUTH-05, AUTH-10, D-136, D-142, Q2/ENTRY-5, Q2/START-20 (contradicts)
- [ ] T260 [US15] Put the sample notice's icon on the page's content line (`components/house/sample-notice.tsx`); HOUSE-01's test measures it against the heading, per HOUSE-01, SC-014, D-151, Q2/START-19 (partial)
- [ ] T261 [US15] Show no error on the sample school's Issue, its result included (`app/platform/[tenantKey]/credentials/page.tsx`); HOUSE-03's test issues on the sample school and expects no failure in the result, per HOUSE-03, D-21, Q2/COURSE-13 (partial)
- [ ] T262 [US16] Name the installed app "SIS" in the manifest's `name` as in its `short_name` (`app/manifest.ts`); NAT-16's test reads the manifest, per NAT-16, D-156, Q2/ENTRY-19 (partial)

## Phase 24: Convergence

rei's answer to Q2/START-1 on 2026-12-08: every entry on the sample school opens the plan list.

- [ ] T263 [US15] Open every plan the platform offers from every entry on the sample school: drop the direct join's `checkoutUrl` from `components/house/upgrade-modal.tsx`, so a write, the notice and the footer open the list the credit badge's Upgrade opens and Choose Free goes through the platform's $0 checkout; T113 and T114's badge step are no longer needed. HOUSE-06's test reads the list from all four entries, expects more than one plan and the same list each time, and catches Choose Free's checkout with the visitor's email, per HOUSE-06, D-21, Q2/START-1 (contradicts)

## Phase 25: Convergence

rei, 2026-12-08: clear the repository's Dependabot alerts and keep them cleared, as part of this specification (FR-080, FR-081, SC-015, R22).

- [x] T264 Floor in `pnpm-workspace.yaml` `overrides:` each package an advisory names — basic-ftp, body-parser, cross-spawn, dompurify, fast-uri, follow-redirects, hono, `@hono/node-server`, ip-address, katex, markdown-it, minimatch, prismjs, qs, systeminformation, `@tiptap/core`, undici and zod 4 — at the highest patched release among its advisories, its comment naming what asks for the old release; ignore GHSA-mrhx-c7xc-m3w5 (zod 3) in `auditConfig.ignoreGhsas` with its reason; `pnpm install`, after which `pnpm audit` exits 0 with that one ignored and the lockfile moves only those packages and what their new releases need, per FR-080, FR-081, R22 (missing)
- [x] T265 Fail `.github/workflows/security.yml`'s dependency audit at every severity (`pnpm audit`), in place of the critical gate and the high step that continued on error, per FR-081 (partial)
- [x] T266 Re-run every journey against the build that carries T264's lockfile, on the throwaway platform, and name the run, per R2, FR-057, Constitution VI — 2026-12-08, the uncommitted tree on f01c468 (`pnpm build`, `pnpm start` on :3300), Chromium (chromium and mobile), one worker: 352 passed, 4 skipped (MSG-06, MSG-07 and MSG-10: the seeded course's email is off; MSG-19: the platform refuses custom announcement text), 12 failed, in 1.4 h; 96% of 661 page loads within 10 s, none over 30 s. The 12 were the platform's, not the floors': requests it throttled or failed (SET-06, SET-17, SET-22, STF-10, STU-50), and SET-31's unfinished cleanup, whose required test field then stopped every later record save (SET-31, SET-33, STU-32, STU-33, STU-35, STU-36, STU-37). With that field deleted, the 12 alone passed on 2026-12-09 (chromium, the same build, 2.9 min)
- [ ] T267 Once T264 and T265 are on `main`, check that Dependabot closed the 41 alerts that have a fix; the zod alert (#78) was dismissed on 2026-12-08 as a tolerable risk naming Follow-ups › Dependencies, per FR-080, FR-081, SC-015 (missing)
- [ ] T268 In a later SDK change, move data-layer, web-containers and web-utils to zod 4.6.6 or later and off their exact dompurify, katex and `@tiptap/core` pins; then drop the SIS's floors for them, and the zod ignore once the shadcn CLI asks for zod 4 too, per FR-080, FR-081, Follow-ups › Dependencies (missing)
