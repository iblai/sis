---
description: "Task list for porting the first SIS"
---

# Tasks: Port the First SIS

**Input**: Design documents from `specs/001-port-existing-sis/`

**Prerequisites**: plan.md, spec.md, research.md (R1–R20), data-model.md, contracts/ (routes,
platform-endpoints, journey-tests, native-shell), quickstart.md; constitution 6.0.0

**Tests**: Required. FR-050 asks for exactly one automated end-to-end test per journey ID (372),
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

## Phase 18: User Story 16 - Use the SIS as a native app (Priority: P4)

**Goal**: The Tauri apps load the live SIS, sign in inside the app, and hand outside links,
downloads and checkout to the system.

**Independent Test**: Install each app on its system, sign in with a password and with Google,
follow an outside link, export a CSV, sign out; run the shell smoke check on Linux, macOS and
Windows.

### Implementation for User Story 16

- [ ] T115 [US16] In `src-tauri/src/lib.rs`: open new-window requests in the system browser (D-74 (inferred), NAT-11); send sites the desktop window refuses to the system browser and never load a host-less address (D-76, NAT-10); land the `/mobile-sso-login` return, like every return the shell accepts on either scheme, on `/sso-login-complete` with its payload (D-78, NAT-07); extend the `cargo test` cases at the end of the file (contracts/native-shell.md Navigation and Sign-in)
- [ ] T116 [US16] Save downloads in every app — the user's downloads folder on desktop, the system save or share sheet on iOS and Android — in `src-tauri/src/lib.rs`, and in `lib/sis/download.ts` if blob exports need it (D-75 (inferred), NAT-12)
- [ ] T117 [US16] Bundle an offline page with Retry, shown when the live host can't be reached at launch (D-77, NAT-05), embedded in the shell under `src-tauri/` because `build.frontendDist` is the live host
- [ ] T118 [US16] Open checkout and "Create Your Own Platform" the same way on every app, in the system browser (D-78, NAT-13), from `components/house/upgrade-modal.tsx` and `components/house/organization-preview.tsx`
- [ ] T119 [P] [US16] Ship releases without the inspector by dropping the `devtools` feature from `src-tauri/Cargo.toml` (D-79, NAT-15), and give the MSIX package its wide-tile logo in `src-tauri/AppxManifest.xml` and `src-tauri/build-msix.ps1` (D-79, NAT-02)
- [ ] T120 [P] [US16] Name every native check `"NAT-xx · …"` in `scripts/shell-test.sh`, `scripts/shell-test.ps1`, `scripts/shell-test-ios.sh` and `scripts/shell-test-android.sh`, so each of NAT-01 to NAT-15 and NAT-17 has exactly one: `shell:smoke` asserts unattended what it can (launch on the live host, the navigation table, both sign-in returns, deep links, downloads, the offline page — R19), and the touch scripts print the steps of NAT-01, NAT-02, NAT-04 and NAT-08 as a numbered checklist carrying their IDs (FR-050); a step needing a person that FR-050's list doesn't name goes back to the spec, not into the checklist
- [ ] T121 [US16] Add NAT-16 to `e2e/journeys/devices.journey.spec.ts`: the web app's manifest from `app/manifest.ts` names "SIS", starts at `/` and opens standalone, and `/` lands on the person's platform
- [ ] T122 [US16] On macOS, regenerate `src-tauri/gen/apple` with `scripts/mobile-init.sh`; run `pnpm shell:smoke` on Linux, macOS and Windows and the touch scripts per platform; prove the desktop app in a macOS VM (constitution VI); record the checklist's results in the native release's hand-over (FR-058)

**Checkpoint**: `pnpm shell:smoke` passes on Linux, macOS and Windows; `cargo test` passes in
`src-tauri/`.

---

## Phase 19: Polish & Cross-Cutting Concerns

**Purpose**: Hold every future change to the gate, bring the docs in line, and prove the whole
port.

- [ ] T123 Add the assertion that this repository passes its own gate to `__tests__/journey-gate.test.ts`, so `pnpm test` holds every change to one test per journey from now on (R3); `pnpm e2e:gate` reports nothing missing and no first-SIS journey file is left in `e2e/journeys/`
- [x] T124 [P] Update `README.md` (keeping its "Working from the spec" section), `docs/development.md` and `CONTRIBUTING.md`: gaps live under Waiting on the Platform in `specs/001-port-existing-sis/spec.md` (no `TODOS.md`), agent guidance in the constitution (no `AGENTS.md`), the journey gate and `pnpm e2e:gate` instead of the coverage ledger, English only, the accounts (the second admin; the community-only account made once through sign-up), `e2e/hand-checks.md`, and journeys run on a developer's machine, never in CI
- [x] T125 Check SC-011 against Waiting on the Platform in `specs/001-port-existing-sis/spec.md`: nothing it lists as removed, off or never built appears in the app, and each workaround it keeps has a passing journey
- [x] T126 Run the full suite against the build that would ship on the throwaway platform (quickstart §4–§5: `pnpm e2e:accounts`, the seed project of `e2e/playwright.config.ts`, `pnpm build && pnpm start`, `pnpm test:e2e`) and name the run — build, browser, passed, skipped with reasons, failed, the page-load summary — in the hand-over, with AUTH-22 and AUTH-23's hand checks from `e2e/hand-checks.md` before a release (FR-057, R6)
- [ ] T127 Run the journeys without a `D-nn` tag against the first SIS's build of `42a9317` plus the snapshot and against this build, on the same throwaway platform, with T013's accessibility and alignment checks off for the first SIS's build, and compare the results (`specs/001-port-existing-sis/quickstart.md` §7; SC-004, SC-012); any difference the Deliberate Differences table doesn't hold is a defect, fixed in the story it belongs to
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
- **US16 (P4)**: T118 edits files T110 and T111 touch (US15); T121 edits US8's journey file.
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

## Parallel Example: User Story 16

```bash
Task: "T119 Drop devtools from src-tauri/Cargo.toml; MSIX wide-tile logo"
Task: "T120 Name the NAT checks in scripts/shell-test*.sh and scripts/shell-test*.ps1"
# T115 → T116 → T117 share src-tauri/src/lib.rs and run in order.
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
4. US16 (P4): the native apps.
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
- [ ] T168 [US16] Ask "Leave without saving?" before the native window closes or quits with unsaved changes, per NAT-15, D-85 (missing)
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
