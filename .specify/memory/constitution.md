<!--
Sync Impact Report
Version change: 6.0.0 → 7.0.0 (MAJOR: Principle I's loading rule is redefined: an analytics card,
chart or list may now load in its own place after the page shows)
Modified principles:
  I. Looks and Behaves Like the OS: the spinner sits in the visible part of what loads; the
     analytics exception; page titles, control names, axe on tabs and dialogs, whole characters
  II. Existing Endpoints Only: cross-platform lists narrowed; a read about a person names them
  III. Fail Loudly, Never Fake: errors in the SIS's words; true empty states, counts and values
  IV. Student Records Stay Private: the journeys prove the platform refuses a member's admin writes
  V. English for Now, One Vocabulary: screen-reader text, platform codes, other apps' copy,
     "Skills AI", plurals
  VI. Done Means Proven End to End: the QA pass, its findings answered and traced
Added sections: VII. Saves Are Exact
Removed sections: none
Development Workflow: `/speckit-qa` after `/speckit-implement`
Corrected after /speckit-analyze (2026-12-02, same version, before commit): I lists a shared
  component that breaks a rule as a follow-up until the SDK release; I keeps a refresh's spinner
  beside its control (HOME-06, ruled 2026-12-01); III offers the way on that exists; VII says the
  changes will be lost before the SIS itself leaves
Deferred placeholders: none
Follow-up: spec 001 and its plan are re-checked against 7.0.0 in the same change
-->

# SIS Constitution

SIS is a full-featured student information system built on the ibl.ai SDK. It runs on the
ibl.ai platform and writes no backend of its own.

## Core Principles

### I. Looks and Behaves Like the OS

- The shell MUST be the SDK's `SidebarProvider` → `PlatformSidebar` + `SidebarInset`. SDK
  components MUST be used as shipped, never copied, forked or rebuilt. An SDK gap, a shared
  component that breaks a rule of this constitution included, is fixed in the SDK, in a paired
  SDK checkout, and is listed under the feature's "Follow-ups Outside This Feature" until the
  release that carries the fix ships.
- SDK components MUST sit in a full-width `flex-1 min-h-0` wrapper with no card or border;
  analytics run full-bleed on `#f5f7fb`; the main content area owns the scrollbar at its right
  edge.
- Loading MUST be the SDK `Spinner` alone, with no caption (the text stays its accessible name):
  in place of what is loading, centred in its visible part at every width; while a complete
  view refreshes, beside the control that started the refresh, over the dimmed view. A page
  MUST NOT show half-built or rearrange as data arrives: it waits for its own data, except an
  analytics card, chart or list, which MAY hold the spinner in its own place at its final size,
  so nothing else moves when it fills.
- The UI MUST recede: neutral before accent, and nothing new that competes for attention
  without the maintainer's approval. Everything that starts a row in a column MUST start on one
  vertical line, checked with `getBoundingClientRect`, not by eye.
- The admin's first-run setup MUST be the SDK `OnboardingShell` screen inside the app shell, as
  in the first SIS, never a tab of another page.
- Pages MUST meet WCAG 2.1 AA: every page has its own title; every control has an accessible
  name that says what it does (never a placeholder, a message key or a generic "More options")
  and is reachable by keyboard; and the e2e journeys run axe on every page, tab and dialog they
  open.
- Text MUST be handled in whole characters: initials, truncation and length limits never split
  an emoji or an accented letter.

Rationale: the workspace's standing requirement for apps on the SDK
(`smooth notes workspace apps-built-on-the-sdk`, corrected by `smooth show b75be6bf`). The
first-run placement departs on purpose from that note, which puts setup outside the shell: the
first SIS and recruit run it inside (maintainer's decision, 2026-10-31). The analytics exception
dates from 2026-12-02: home waited about 22 seconds on two analytics reads the platform answers
slowly, when everything else it shows had answered in under one.

### II. Existing Endpoints Only

- Every record MUST live on the ibl.ai platform (the DM, the LMS, Studio) and MUST be read and
  written through endpoints that are in production. The SIS MUST NOT add a database, an
  endpoint of its own, or a new DM or LMS route.
- Changing an existing route's behaviour, permissions, filters, columns or settings is allowed,
  in a paired checkout of the repo that owns it; a compat column or a new configuration key
  counts as a change. A new route is never written: it is proposed as a bullet under "Waiting
  on the Platform" in the feature's spec.
- A feature that waits on a platform change MUST stay out of the app. The feature's spec lists
  it under "Waiting on the Platform" with what the SIS does today, what it needs, and the pull
  request when one carries it.
- Every page and request MUST be scoped to the platform in the URL (`/platform/[tenantKey]`);
  nothing defaults to, lands on or signs in to `main`. The one exception is the community
  platform (`main`) for a person who holds no other platform: they land on the sample school
  there, and every SIS write opens the upgrade dialog instead.
- A list read from a source that spans platforms (enrollments, the catalog, Studio) MUST be
  narrowed to the platform in the URL before it shows, and a read about a person MUST name that
  person; nothing falls back to the signed-in user's own data.

Rationale: kept from the first SIS (rule of 2026-10-09, confirmed 2026-11-30): a new endpoint
is the platform's decision, so the SIS proposes it and never writes it.

### III. Fail Loudly, Never Fake

- A failed or blocked operation MUST show its error where the user acted. The UI MUST NOT
  report a success the platform has not confirmed.
- An error MUST say, in the SIS's words, what failed, and offer the way on that exists (Try
  Again, or what to change). The platform's reason is shown only as a sentence meant for
  people, an API field name becomes the field's label, and status codes, field keys, exception
  text, ids and object dumps never reach the screen; a refusal that names a feature turned off
  says so instead of "no permission".
- Empty states, counts and computed values MUST be true: "none" only when the platform has
  none, a count reads in the singular for one, and a value that leaves something out names what
  and why.
- A stand-in MUST NOT imitate a missing backend; the activity-derived attendance removed on
  2026-10-09 is the precedent. The community platform's sample school (Principle II) is the one
  stand-in allowed: it answers the SIS's reads there and never reaches the platform.
- A capability that depends on platform settings (the writable gradebook flag, automated
  signups, JWT lifetime) MUST be proven on the target platform by a probe before a feature
  relies on it; when it is off, the UI says so plainly.
- When a loud failure has a known trigger, the trigger is removed; the failure is never
  softened.

Rationale: an SIS that fakes a save loses a grade or an enrollment without anyone knowing.

### IV. Student Records Stay Private

- Access MUST follow the signed-in user's role on the platform in the URL. Admin means
  `is_admin` there; every write and every admin-only tool (Setup, Messages, the footer's admin
  actions) needs admin AND Admin mode, while an admin in User mode keeps read-only access to the
  other admin pages. The UI gate mirrors the platform's permission check and never replaces it.
  The one exception is the community platform's sample school (Principle II): a community-only
  person acts as its admin there (admin rows, Setup and the mode switch), every write opens the
  upgrade dialog, and nothing they do reaches the platform's admin checks.
- The journeys MUST prove that the platform refuses each admin write the SIS makes when a
  member's token sends it; a write the platform allows is listed under "Waiting on the Platform"
  in the feature's spec, with what it exposes.
- Sign-in, sessions and tokens MUST come from the SDK and the Auth SPA. The SIS MUST NOT mint,
  refresh or store a credential of its own; a credential the platform does not hand over is a
  gap under "Waiting on the Platform" in the feature's spec.
- The SIS MUST NOT copy student records into browser storage, logs, analytics, error reports or
  any third-party service.
- Code, fixtures, tests, screenshots and memory entries MUST NOT hold a real student's data, a
  real platform key, username or email, or any secret. Fixtures are synthetic and
  deterministic.

Rationale: an SIS holds education records; the platform's permissions are the boundary, and
the app keeps no second copy to leak. The UI gate only hides; the platform is what refuses, so
the journeys check the platform. The sample school holds no real records, so acting as its admin
crosses no boundary.

### V. English for Now, One Vocabulary

- For now every user-visible string MUST be in English, the shared ibl.ai components included,
  whatever language the browser or the profile names; Spanish, French and Chinese return in a
  later feature.
- Every user-visible string, screen-reader text included, MUST still be a message key in `en`,
  so the languages come back without a rewrite. Copy is short and plain, with typographic `’`
  and `…`.
- The house vocabulary is students, staff, courses (a course is one course run on the learning
  platform), groups and terms. Users never see "tenant" (it is "platform"), "pupil", "section",
  "class period" or "Skills AI"; SDK identifiers such as `tenantKey` keep their names.
- A code the platform returns (a mode, a state, a type) MUST show as words. Copy written for
  another ibl.ai app (agents, mentors, legacy product names) MUST NOT reach an SIS screen; where
  a shared component or the sign-in app carries it, that is a follow-up for them.
- `pnpm typecheck` MUST fail on a missing `en` key (the messages are typed from `en.json`), and
  `pnpm i18n:check` MUST fail on a banned word, an empty value, an ASCII apostrophe, a label not
  in Title Case, or a count without a plural form.

Rationale: the maintainer deferred the other three languages on 2026-12-01; until they return,
this principle departs on purpose from the workspace rule "i18n is not optional" that it used to
restate. One vocabulary keeps every screen consistent with the OS.

### VI. Done Means Proven End to End

- Before anything is called working, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`,
  `pnpm i18n:check`, `pnpm test:coverage` and `pnpm build` MUST pass, and every pure module a
  change touches (the files in `vitest.config.ts` `coverage.include`) MUST have ≥ 95 % line
  coverage.
- Pages and components are proven by their journeys instead: every change in behaviour MUST come
  with a journey that fails before it and passes after, and the journey gate MUST hold line reach
  (the share of the app's lines in files the journeys' pages import) at ≥ 95 %.
- A feature is done only when its Playwright journeys pass on a throwaway platform against the
  build that would ship, and the announcement names that run (build, browser, counts); no e2e
  run is required on the PR. A whole-app touch test is driven live with
  `npx @playwright/cli@latest`, headless Chrome, one command at a time, never a crawler script.
- Before a release, `/speckit-qa` MUST run a QA pass, or file one it is given, under the
  feature's `qa/`. Every finding is answered in the feature's spec — a journey, a "Waiting on the
  Platform" or follow-up entry, a recorded decision, or a removed feature — traced by its
  `Q<n>/<ID>` tag, and `pnpm e2e:gate` MUST fail on an unanswered finding or a tag that points
  nowhere.
- A native shell, when there is one, MUST pass `pnpm shell:smoke`; the desktop app is proven
  in a macOS VM.
- Hooks MUST NOT be bypassed with `--no-verify`; a failing gate is fixed at its root cause.
- An SDK upgrade is a change of its own and MUST re-run every journey.

Rationale: a green build proves the code compiles, not that a registrar can enroll a student;
only a journey on a real platform proves that. Pages and components meet the real SDK and
platform only in a journey, so journeys hold them, whereas the SDK and the OS measure every
changed file by line. A QA pass sees what no journey asks yet; tagging each answer keeps it
asked.

### VII. Saves Are Exact

- Input MUST be checked before it is sent: required values, ranges, an end after its start,
  names unique ignoring case, text trimmed and within its length. Each problem is named beside
  its field; a Save never silently does nothing.
- A save MUST leave the platform holding exactly what the screen shows: a cleared or removed
  value stays gone after a reload, an endpoint that merges gets the whole value, and every form
  opens on the stored values. A journey proves each save by reloading.
- Unsaved changes MUST survive tab switches and a sibling list's save; leaving or reloading
  with unsaved changes MUST ask first, and when the SIS itself must leave (an expired session,
  another tab's switch of platform) it MUST say the changes will be lost before it goes.
- A write MUST happen once per intent: its control waits while it is in flight, a control whose
  write succeeded stays unavailable until the input changes, a retry resends only what failed,
  and what is sent is what the person last previewed.
- After a write, every view of that data MUST show it without a reload, and a finished dialog's
  address flag leaves the history.

Rationale: the 2026-11-25 QA pass of the first SIS found saves that didn't store what the screen
showed, drafts lost without a word, invalid input accepted and double writes; each leaves a
record someone trusts that the platform doesn't hold.

## Platform & Stack Constraints

- Next.js App Router and TypeScript on `@iblai/iblai-js` pinned to an exact version, with
  next-intl, Vitest, Playwright and pnpm. A dependency is added only when the SDK, the platform
  and the browser do not already cover the need.
- The LMS and Studio are reached only through the DM's edX proxy (`<dmUrl>/v1/lms`,
  `<dmUrl>/v1/studio`) with the DM token and no cookies, for the SIS's own calls and the SDK's;
  never the gateway (`<apiBase>/lms`, `<apiBase>/studio`), an edX JWT, or the direct `learn.` or
  `studio.learn.` hosts. Every call names its platform or course.
- A native shell (Tauri), when there is one, points `build.devUrl` and `build.frontendDist` at
  the deployed app's host with no `beforeDevCommand`, and holds no app logic.
- Development and e2e run on a throwaway platform, never `main`, with test accounts created by
  script. The one exception is the sample school's journeys: they visit `main` with a
  community-only account made once through sign-up, which no platform token can create, and no
  SIS write reaches `main`.

## Development Workflow

- Every feature goes through Spec Kit: `/speckit-specify`, `/speckit-clarify`, `/speckit-plan`,
  `/speckit-tasks`, `/speckit-implement`, then `/speckit-qa` before a release, whose findings come
  back through the spec and `/speckit-converge`. Each plan names the existing endpoints it uses; a
  gap found while planning is added under "Waiting on the Platform" in the feature's spec, not
  into the design.
- A change touches only what its task names, reuses the SDK and existing code before adding
  any, and adds no abstraction its spec does not need.
- Work that spans repos uses paired checkouts in the workspace, named for the same feature in
  each repo (the SDK, the DM); the SIS ships only on what those repos have in production.

## Governance

- This constitution governs the SIS and supersedes any conflicting practice in this repo. Where
  it restates a workspace rule (the workspace's `CLAUDE.md`, smooth standing notes), that rule
  is the source, and a change there is carried here by amendment.
- Amendments go through `/speckit-constitution` with the maintainer's approval. Versions follow
  semver: MAJOR removes or redefines a principle, MINOR adds or materially expands a principle
  or section, PATCH clarifies wording.
- Every `/speckit-plan` MUST pass the Constitution Check before Phase 0 research and again after
  Phase 1 design. A violation stands only with a Complexity Tracking entry naming the simpler
  alternative and why it was rejected.
- Every review checks compliance with this constitution and ends with a verdict: Approved or
  Changes requested.
- Runtime guidance: the workspace `CLAUDE.md` files and the knowledge base
  (`smooth find -p sis <term>`), which holds the first SIS's lessons.

**Version**: 7.0.0 | **Ratified**: 2026-11-30 | **Last Amended**: 2026-12-02
