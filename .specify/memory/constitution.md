<!--
Sync Impact Report
Version change: 4.0.0 → 5.0.0 (MAJOR: Principle VI's coverage rule redefined)
Modified principles:
  V. English for Now, One Vocabulary: `pnpm typecheck` fails on a missing `en` key; `pnpm
     i18n:check` fails on a banned word, an empty value, an ASCII apostrophe or a label not in
     Title Case
  VI. Done Means Proven End to End: ≥ 95 % line coverage on every pure module a change touches;
      pages and components are proven by journeys that fail before a change and pass after, and
      by the journey gate's line reach of ≥ 95 %
Added sections: none
Removed sections: none
Follow-up: specs/001-port-existing-sis still reads 4.0.0 in plan.md's Constitution Check and
  Testing line, quickstart §3, research R14, and tasks.md's Unit tests and Copy conventions and T007
Deferred placeholders: none
-->

# SIS Constitution

SIS is a full-featured student information system built on the ibl.ai SDK. It runs on the
ibl.ai platform and writes no backend of its own.

## Core Principles

### I. Looks and Behaves Like the OS

- The shell MUST be the SDK's `SidebarProvider` → `PlatformSidebar` + `SidebarInset`. SDK
  components MUST be used as shipped, never copied, forked or rebuilt; an SDK gap is fixed in
  the SDK, in a paired SDK checkout.
- SDK components MUST sit in a full-width `flex-1 min-h-0` wrapper with no card or border;
  analytics run full-bleed on `#f5f7fb`; the main content area owns the scrollbar at its right
  edge.
- Loading MUST be the SDK `Spinner` alone: no caption (the text stays its accessible name), and
  never a half-built screen that rearranges as data arrives.
- The UI MUST recede: neutral before accent, and nothing new that competes for attention
  without the maintainer's approval. Everything that starts a row in a column MUST start on one
  vertical line, checked with `getBoundingClientRect`, not by eye.
- The admin's first-run setup MUST be the SDK `OnboardingShell` screen inside the app shell, as
  in the first SIS, never a tab of another page.
- Pages MUST meet WCAG 2.1 AA: every control has an accessible name and is reachable by
  keyboard, and the e2e journeys run axe on every page they visit.

Rationale: the workspace's standing requirement for apps on the SDK
(`smooth notes workspace apps-built-on-the-sdk`, corrected by `smooth show b75be6bf`). The
first-run placement departs on purpose from that note, which puts setup outside the shell: the
first SIS and recruit run it inside (maintainer's decision, 2026-10-31).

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

Rationale: kept from the first SIS (rule of 2026-10-09, confirmed 2026-11-30): a new endpoint
is the platform's decision, so the SIS proposes it and never writes it.

### III. Fail Loudly, Never Fake

- A failed or blocked operation MUST show its error where the user acted. The UI MUST NOT
  report a success the platform has not confirmed.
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
- Sign-in, sessions and tokens MUST come from the SDK and the Auth SPA. The SIS MUST NOT mint,
  refresh or store a credential of its own; a credential the platform does not hand over is a
  gap under "Waiting on the Platform" in the feature's spec.
- The SIS MUST NOT copy student records into browser storage, logs, analytics, error reports or
  any third-party service.
- Code, fixtures, tests, screenshots and memory entries MUST NOT hold a real student's data, a
  real platform key, username or email, or any secret. Fixtures are synthetic and
  deterministic.

Rationale: an SIS holds education records; the platform's permissions are the boundary, and
the app keeps no second copy to leak.

### V. English for Now, One Vocabulary

- For now every user-visible string MUST be in English, the shared ibl.ai components included,
  whatever language the browser or the profile names; Spanish, French and Chinese return in a
  later feature.
- Every user-visible string MUST still be a message key in `en`, so the languages come back
  without a rewrite. Copy is short and plain, with typographic `’` and `…`.
- The house vocabulary is students, staff, courses (a course is one course run on the learning
  platform), groups and terms. Users never see "tenant" (it is "platform"), "pupil", "section"
  or "class period"; SDK identifiers such as `tenantKey` keep their names.
- `pnpm typecheck` MUST fail on a missing `en` key (the messages are typed from `en.json`), and
  `pnpm i18n:check` MUST fail on a banned word, an empty value, an ASCII apostrophe or a label
  not in Title Case.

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
- A native shell, when there is one, MUST pass `pnpm shell:smoke`; the desktop app is proven
  in a macOS VM.
- Hooks MUST NOT be bypassed with `--no-verify`; a failing gate is fixed at its root cause.
- An SDK upgrade is a change of its own and MUST re-run every journey.

Rationale: a green build proves the code compiles, not that a registrar can enroll a student;
only a journey on a real platform proves that. Pages and components meet the real SDK and
platform only in a journey, so journeys hold them, whereas the SDK and the OS measure every
changed file by line.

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
  `/speckit-tasks`, `/speckit-implement`. Each plan names the existing endpoints it uses; a gap
  found while planning is added under "Waiting on the Platform" in the feature's spec, not into
  the design.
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

**Version**: 5.0.0 | **Ratified**: 2026-11-30 | **Last Amended**: 2026-12-01
