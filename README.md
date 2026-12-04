<div align="center">

<a href="https://ibl.ai"><img src="https://ibl.ai/images/iblai-logo.png" alt="ibl.ai" width="300"></a>

# ibl.ai/sis

**The open-source student information system for schools on the ibl.ai platform.**

Students, staff, courses, grades, credentials, reports and messages — for every school platform you belong to, with ibl.ai single sign-on built in. One codebase. Your platform, your data, your rules.

[![Join](https://img.shields.io/badge/Join-blue)](https://ibl.ai/join)
[![About](https://img.shields.io/badge/About-ibl.ai-blue)](https://ibl.ai)
[![Docs](https://img.shields.io/badge/Docs-ibl.ai%2Fdocs-green)](https://ibl.ai/docs)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow)](LICENSE)
[![SOC 2 Type II](https://img.shields.io/badge/SOC_2-Type_II-blue)](https://ibl.ai)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)

<br>

### ⬇️ Get ibl.ai/sis

<img src="https://img.shields.io/badge/Web-sis.ibl.ai_(coming_soon)-2563eb?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Web — sis.ibl.ai, coming soon" height="42">
&nbsp;
<img src="https://img.shields.io/badge/macOS-(coming_soon)-000000?style=for-the-badge&logo=apple&logoColor=white" alt="macOS — coming soon" height="42">
&nbsp;
<img src="https://img.shields.io/badge/Windows-(coming_soon)-0078D4?style=for-the-badge&logo=windows&logoColor=white" alt="Windows — coming soon" height="42">

<a href="docs/development.md#native-shell"><img src="https://img.shields.io/badge/iOS-App_Store_(coming_soon)-000000?style=for-the-badge&logo=apple&logoColor=white" alt="iOS — coming soon" height="42"></a>
&nbsp;
<a href="docs/development.md#native-shell"><img src="https://img.shields.io/badge/Android-Google_Play_(coming_soon)-3DDC84?style=for-the-badge&logo=android&logoColor=white" alt="Android — coming soon" height="42"></a>

<sub>Hosted web app and published builds coming soon · today: [run it locally](#quick-start) or [deploy it yourself](#deployment) · [how builds are made](docs/development.md#native-shell)</sub>

<br>

[Working from the spec](#working-from-the-spec) · [Why ibl.ai/sis](#why-iblaisis) · [Every platform](#every-platform-one-codebase) · [Features](#features) · [Case studies](#case-studies) · [Screenshots](#screenshots) · [Quick Start](#quick-start) · [Deployment](#deployment) · [Architecture](#architecture)

</div>

---

<div align="center">

**SOC 2 Type II** &nbsp;·&nbsp; Universities, enterprises, and governments run on ibl.ai — [read the case studies →](https://ibl.ai/case-studies)

</div>

---

## Working from the spec

The spec decides what the SIS does, and the code follows it. Every change starts there.

### Read in this order

|     | Document                              | What it holds                                                                         |
| --- | ------------------------------------- | ------------------------------------------------------------------------------------- |
| 1   | `.specify/memory/constitution.md`     | The rules every change keeps. It wins over everything below.                          |
| 2   | `specs/001-port-existing-sis/spec.md` | The routes, the journeys, the deliberate differences, and what waits on the platform. |
| 3   | `plan.md` · `research.md`             | How: the stack and the decisions behind it.                                           |
| 4   | `data-model.md` · `contracts/`        | What is read, written and tested.                                                     |
| 5   | `tasks.md`                            | The work, in order.                                                                   |
| 6   | `checklists/`                         | Open questions about the spec.                                                        |

### Rules

|                                   |                                                                                                                                                                                                               |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 🧭 **A journey is a requirement** | Its ID (`STU-12`) names its one test, titled `"STU-12 · …"`. A journey tagged `D-nn` is a deliberate change, listed in the spec's Deliberate Differences table; an untagged one keeps the existing behaviour. |
| ✏️ **Spec before code**           | A change in behaviour edits `spec.md` in place — the journey, and a `D-nn` row when it changes existing behaviour — then `tasks.md`, then the code.                                                           |
| 🧱 **Gaps wait on the platform**  | What the platform can't do yet goes under "Waiting on the Platform" in the spec, never into a workaround.                                                                                                     |
| 🆕 **New feature, new spec**      | `/speckit-specify` starts a new numbered feature under `specs/` and makes it the current one; an existing spec is edited in place.                                                                            |
| 🔎 **Analyze, then implement**    | Run `/speckit-analyze` before `/speckit-implement`, and resolve what it finds critical.                                                                                                                       |
| 📜 **The constitution wins**      | A conflict with it changes the spec, plan or tasks — or the constitution itself, through `/speckit-constitution` with the maintainer's approval.                                                              |

### Enforced by

| Check                        | What it holds every change to                                                                                                        |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm e2e:gate`              | One test per journey ID; no test naming no journey; every route visited by a journey; the journeys reaching 95 % of the app's lines. |
| `pnpm test` (from task T123) | Runs the journey gate on every change.                                                                                               |
| `/speckit-implement`         | Stops and asks while a checklist item is open.                                                                                       |
| Review                       | Checks the change against the constitution and ends with a verdict.                                                                  |

---

## Why ibl.ai/sis

|                                 |                                                                                                                                                                                                                    |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 🔓 **Your code, your data**     | MIT-licensed and self-hostable. Everything lives in your ibl.ai platform — the Data Manager, the learning platform and Studio — through their existing APIs. No second database, no vendor lock-in.                |
| 🏫 **One platform per school**  | Sign in once with ibl.ai SSO and switch between every school platform you belong to, exactly like [os.ibl.ai](https://os.ibl.ai). Each platform gets its own students, courses, terms and roles.                   |
| 📚 **A course is a course run** | Every course here is an Open edX course run for a term: the roster, the gradebook, the teachers and the course email are the learning platform's own; the school adds the term, subject, room, period and credits. |
| 🧭 **The openSIS shape**        | Students and staff, school setup (years, terms, grade levels, periods, rooms, subjects), scheduling, grades and GPA, credentials and certificates, reports, messaging, bulk import — on ibl.ai.                    |
| 🌍 **English, for now**         | Every page is in English whatever language the browser or profile names; Spanish, French and Chinese come back in a later spec.                                                                                    |
| 🔐 **Enterprise-ready**         | SSO (OAuth / OIDC / SAML via the platform), platform roles, notifications, invitations that make a learner a platform user.                                                                                        |

---

## Every platform, one codebase

ibl.ai/sis meets your school wherever it is — the same product, native everywhere.

<div align="center">

| Platform    |     | Status                                                                                                                                                     |
| ----------- | --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Web**     | 🌐  | Coming soon at **sis.ibl.ai** — today, [run it locally](#quick-start) or [deploy it yourself](#deployment)                                                 |
| **macOS**   | 🍎  | Native app (universal .dmg, Intel + Apple Silicon) — built by the [release workflow](.github/workflows/tauri-release-macos-dmg.yml); downloads coming soon |
| **Windows** | 🪟  | Native app (x64 + ARM64 installer) — built by the [release workflow](.github/workflows/tauri-release-windows.yml); downloads coming soon                   |
| **Linux**   | 🐧  | Native app (AppImage) — built by the [desktop build workflow](.github/workflows/tauri-build-desktop.yml); downloads coming soon                            |
| **iOS**     | 📱  | Native app — built by the [iOS workflow](.github/workflows/tauri-build-ios.yml); App Store listing coming soon                                             |
| **Android** | 🤖  | Native app — built by the [Android workflow](.github/workflows/tauri-build-android.yml); Google Play listing coming soon                                   |

</div>

The native apps are [Tauri 2](https://tauri.app) WebView shells around the hosted app (`src-tauri/`, the URL in `src-tauri/tauri.conf.json`) — point them at your own deployment the same way ([docs/development.md](docs/development.md#native-shell)). They are built like [iblai/os](https://github.com/iblai/os) and [iblai/recruit](https://github.com/iblai/recruit): signed macOS and Windows releases on an `app-v*` tag, unsigned desktop, iOS and Android builds on demand.

---

## Features

<table>
<tr>
<td width="50%" valign="top">

**👥 Students & staff**

- **Directory** — every student of the platform with email and join date; search by username or email, server-side; invite one, or **import a CSV** straight into a course (new emails get an account when the platform allows it)
- **Student record** — the platform's demographics plus the school's own fields (student id, grade level, enrollment status, homeroom, guardians, emergency contacts…); changing the grade level moves the student between cohort groups
- **Enrollment** — a student's courses from the learning platform with grade and completion; enroll by course invitation
- **Grades** — per course: percent, letter, passing, graded work; a term GPA on the school's scale and credits
- **Credentials** — issue and revoke the platform's credentials; generate the learning platform's certificates
- **Guardians** — platform users who receive copies of the student's notifications
- **Staff** — teachers and admins; make someone a teacher (the LMS `org-staff` role) or a platform admin

</td>
<td width="50%" valign="top">

**📚 Courses & setup**

- **Courses** — the platform's course runs joined with term, subject, grade level, room, period, credits and seats; filters by term, subject and level
- **New course** — rerun an existing course into a term (Studio); the dates follow the term
- **Roster** — the instructor API's roster; enroll an existing member, import, export CSV, email
- **Gradebook** — the grid of learners × graded subsections with overrides and their history
- **Settings** — term and dates, grading policy and letter cutoffs (Studio), teachers (course roles), the course's own data
- **Groups** — homerooms and cohorts as platform user groups; bulk add by username; announce
- **Setup** — school, years and terms, grade levels with cohort groups, periods, rooms, subjects, the student-record fields (seed the defaults, export, import)

**📊 Operate**

- **Dashboard** — the members count, courses, active learners, average grade, enrollments over time, most active courses
- **Reports** — the platform's reports (run, poll, download) and a course's instructor downloads
- **Messages** — course email through the learning platform (with scheduling) and platform announcements (everyone, a group, named users)
- **⌘K** — students, staff and courses from anywhere; create anything

</td>
</tr>
</table>

---

## Case studies

Universities, enterprises, and government agencies build on ibl.ai — deploying agents on their own infrastructure, with their own models, at a fraction of the cost of closed platforms.

**[Read the case studies →](https://ibl.ai/case-studies)**

---

## Screenshots

<div align="center">

<sub>Screenshots of a seeded school are on their way — run <code>pnpm screenshots --org &lt;demo platform key&gt;</code> to regenerate them into <code>docs/images/</code> (see <a href="docs/development.md">docs/development.md</a>).</sub>

</div>

---

## Quick Start

```bash
git clone https://github.com/iblai/sis.git
cd sis
pnpm install --ignore-scripts
pnpm dev
```

**Using [Claude Code](https://claude.ai/claude-code)?** Read the [constitution](.specify/memory/constitution.md) first.

No configuration is required against hosted `iblai.app`: the service URLs default in [`lib/iblai/config.ts`](lib/iblai/config.ts). Copy `.env.example` to `.env.local` only to point at a self-hosted platform.

Open [http://localhost:3000](http://localhost:3000). You are sent to [login.iblai.app](https://login.iblai.app) to sign in and come back to `/platform/<your platform>` — the school your account administers. A user whose only platform is the community one gets its trial-gated shell there; an admin's first visit opens the setup flow. See the full [Development Guide](docs/development.md) for sign-in, the three backends, the LMS probe and the release.

Node.js 22+ and pnpm 12 (`corepack enable` picks the pinned version up from `package.json`).

### Scripts

| Command                                                                                | What it does                                                                                                                                                                  |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`                                                                             | Dev server on port 3000                                                                                                                                                       |
| `pnpm build`                                                                           | Production build (standalone output)                                                                                                                                          |
| `pnpm start`                                                                           | Serve the production build                                                                                                                                                    |
| `pnpm typecheck`                                                                       | TypeScript 7                                                                                                                                                                  |
| `pnpm lint`                                                                            | oxlint, zero warnings                                                                                                                                                         |
| `pnpm format`                                                                          | oxfmt (`pnpm format:check` in CI)                                                                                                                                             |
| `pnpm i18n:check`                                                                      | The English catalog: no “tenant”, “pupil” or “class period”; no ASCII apostrophe; English labels Title Case                                                                   |
| `pnpm test`                                                                            | Vitest unit tests (`pnpm test:coverage` in CI: 95 % lines on `lib/`)                                                                                                          |
| `pnpm test:e2e`                                                                        | Playwright journeys on a throwaway platform, Chromium and the phone project (needs `e2e/.env.development`)                                                                    |
| `pnpm test:e2e:all`                                                                    | The same journeys in every browser (their builds installed with `pnpm exec playwright install`)                                                                               |
| `pnpm e2e:accounts`                                                                    | Creates the three Playwright test accounts (an admin, a second admin and a student) in the throwaway platform `iblai.env` names                                               |
| `pnpm e2e:gate`                                                                        | The journey gate: one test per journey in the spec, every route and query parameter visited, the journeys reaching 95 % of the app's lines                                    |
| `pnpm probe:lms`                                                                       | Which learning-platform capabilities this platform really exposes ([docs](docs/development.md#the-lms-probe))                                                                 |
| `pnpm release`                                                                         | release-it: version from the commits, CHANGELOG, tag, GitHub Release (CI runs it on every push to main)                                                                       |
| `pnpm tauri:dev` / `tauri:build`                                                       | Desktop shell (needs Rust); `pnpm tauri:dev:ios` / `tauri:dev:android` for a simulator or emulator                                                                            |
| `pnpm shell:smoke` / `shell:smoke:windows`                                             | The shell headless against a local page: the navigation guard and both sign-in returns (CI runs the Linux one on every shell change)                                          |
| `pnpm shell:touch` / `shell:touch:windows` / `shell:touch:ios` / `shell:touch:android` | The built shell on this machine (Linux, macOS, Windows), on an iOS simulator or on an Android phone, with the touch-test checklist ([docs](docs/development.md#native-shell)) |
| `pnpm shell:clear` [`android`, `ios`] / `shell:clear:windows`                          | Forgets the shell's cookies, localStorage and caches on this machine, the phone or the simulator, so the next touch test starts signed out                                    |

---

## Deployment

ibl.ai/sis is a front end for the ibl.ai platform. The platform provides sign-in, platforms, roles, notifications, the learning platform and Studio; this repository provides the app.

### Option A: Hosted ibl.ai platform

1. **Build and run with Node**

   ```bash
   pnpm build
   cp -r public .next/standalone/ && cp -r .next/static .next/standalone/.next/
   PORT=3000 node .next/standalone/server.js
   ```

   The build is a [standalone](https://nextjs.org/docs/app/api-reference/config/next-config-js/output) server, so `next start` does not apply; the two copies are what the Dockerfile does. On Vercel nothing of this is needed: the project builds the regular Next.js output (`vercel.json` pins the preset) and only wants `ENABLE_EXPERIMENTAL_COREPACK=1` so pnpm 12 is used.

2. **Or run with Docker**

   ```bash
   docker build -t iblai-sis .
   docker run -p 3000:3000 iblai-sis
   ```

   `NEXT_PUBLIC_*` values are inlined at build time and `.env*` files stay out of the image, so a self-hosted platform passes its URLs as build arguments: `--build-arg NEXT_PUBLIC_API_BASE_URL=https://api.example.com --build-arg NEXT_PUBLIC_AUTH_URL=https://login.example.com --build-arg NEXT_PUBLIC_PLATFORM_BASE_DOMAIN=example.com` (omit them for hosted `iblai.app`).

3. **Register the origin.** Every origin the app runs on (`http://localhost:3000`, `https://sis.example.com`) must be an allowed redirect origin of the platforms that sign in, or the Auth SPA never returns. Ask your ibl.ai operator.

### Option B: Self-hosted platform

Set the service URLs in `.env.local` for `pnpm dev` and `pnpm build`, or as Docker build arguments (above); see [Configuration](#configuration). If you need the full backend, reach out at [ibl.ai/contact](https://ibl.ai/contact) for an enterprise license and deploy it with [iblai/iblai-infra-cli](https://github.com/iblai/iblai-infra-cli).

---

## Configuration

All app config is `NEXT_PUBLIC_*` and optional against hosted `iblai.app`. Defaults live in [`lib/iblai/config.ts`](lib/iblai/config.ts).

| Variable                           | Default                   | Description                                                                           |
| ---------------------------------- | ------------------------- | ------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_API_BASE_URL`         | `https://api.iblai.app`   | Consolidated API; `/dm`, `/lms`, `/studio` and `/axd` are derived from it             |
| `NEXT_PUBLIC_AUTH_URL`             | `https://login.iblai.app` | The hosted Auth SPA                                                                   |
| `NEXT_PUBLIC_PLATFORM_BASE_DOMAIN` | `iblai.app`               | Base domain; with no API base, services resolve to their own subdomains               |
| `NEXT_PUBLIC_LMS_APP_URL`          | `https://lms.ibl.ai`      | The learner app, where "Open in the Learning Platform" lands                          |
| `NEXT_PUBLIC_MAIN_TENANT_KEY`      | `main`                    | The community platform — the trial-gated shell for a user who belongs to nothing else |
| `NEXT_PUBLIC_IBL_PLATFORM`         | `mentor`                  | `app=` sent to the Auth SPA (the OS's value, so every platform signs in)              |
| `NEXT_PUBLIC_ENABLE_RBAC`          | `false`                   | Gate SDK admin surfaces on RBAC policies as well as the admin flag                    |
| `NEXT_PUBLIC_TAURI_CUSTOM_SCHEME`  | `iblai-sis`               | Deep-link scheme the native shells return through after SSO                           |

---

## Architecture

```
sis/
├── app/
│   ├── page.tsx · [...legacy]/              # a path without a platform → /platform/<the user's platform>/…
│   ├── platform/[tenantKey]/                # everything inside one school platform
│   │   ├── layout.tsx                       # sidebar + top bar shell, access gate, the `main` notice
│   │   ├── page.tsx                         # dashboard (admin) · my courses (student)
│   │   ├── students/ · students/[username]/ # directory · record, enrollment, grades, credentials, guardians
│   │   ├── staff/ · staff/[username]/       # staff · roles
│   │   ├── courses/ · courses/[courseId]/   # courses · roster, gradebook, settings
│   │   ├── groups/ · groups/[id]/           # homerooms and cohorts
│   │   ├── grades/                          # averages and the term report
│   │   ├── credentials/ · reports/ · messages/
│   │   ├── setup/                           # school, years & terms, levels, periods, rooms, subjects, student fields
│   │   └── notifications/[[...id]]/         # SDK NotificationDisplay
│   ├── sso-login-complete/                  # SSO landing (outside the providers)
│   └── api/auth-redirect/                   # same-origin hop to the Auth SPA
├── components/sis/                          # shell, ⌘K, widgets, one folder per area
├── components/ui/                           # shadcn/ui (Base UI) primitives
├── hooks/                                   # useSession, useSisMetadata, useSections
├── lib/sis/                                 # the three RTK Query slices · types · metadata · grades · csv
├── lib/iblai/                               # config · platform resolution · auth helpers
├── i18n/ · messages/                        # next-intl config · en/es/fr/zh catalogs
├── providers/iblai-providers.tsx            # Redux > AuthProvider > TenantProvider
├── scripts/                                 # probe-lms.mjs (the learning-platform contract probe) · mobile-init.sh
├── src-tauri/                               # Tauri 2 shell (macOS · Windows · Linux · iOS · Android)
├── e2e/ · __tests__/                        # Playwright journeys · Vitest
└── docs/                                    # development guide
```

### Data flow

```
User → React pages → RTK Query ┬─ lib/sis/api.ts        → https://api.iblai.app/dm/…      Authorization: Token <dm_token>
                               ├─ lib/sis/lms-api.ts    → https://api.iblai.app/dm/v1/lms/…     Authorization: Token <dm_token>
                               └─ lib/sis/studio-api.ts → https://api.iblai.app/dm/v1/studio/…  Authorization: Token <dm_token>
                                            ↓
                                   @iblai/iblai-js SDK
                                   ├── /web-utils        AuthProvider · TenantProvider · platform switch
                                   ├── /web-containers   sidebar shell · profile dropdown · notifications · Account/Management · invitations
                                   └── /data-layer       profile metadata
```

Sign-in is the platform's hosted round trip (`login.<domain>/login?app=mentor&redirect-to=<origin>` → `/sso-login-complete?data=…`), with no platform named unless the URL names one. `TenantProvider` compares the platform in the URL with the one the session is scoped to and re-authenticates when they differ. Details: [`docs/development.md`](docs/development.md).

### The contract

Existing endpoints only, as they are:

- **Data Manager** (ibl-dm-pro 4.416.0+): the platform users list (the directory) and user links, demographics and field definitions, platform metadata (`/api/core/orgs/{key}/metadata/`, where the school's own data lives under `sis`), the course search (`/api/search/global/?content=courses`, the course list: it leaves out ended runs, runs outside their enrollment window, hidden runs and runs not in the DM catalog), user groups, platform and course invitations, watched groups, credentials, reports, the notification builder, and the analytics families (`overview`, `platform`, `audience`, `engagement`, `perlearner`, `performance`).
- **Open edX Sumac with the ibl plugins** (iblai-edx-pro 2.62+), through the DM's edX proxy (`<dmUrl>/v1/lms`) with the `dm_token`: the DRF instructor API (`get_students_features`, `list_course_role_members`, `modify_access`, `register_and_enroll_students`, `send_email`, `start_certificate_generation`, `change_due_date`), `enrollment/v1` (read), `course_home/v1/progress`, `grades/v1/gradebook` (+ `bulk-update`, `grading-info`, `subsection`), `instructor/v1/{tasks,reports}`, `instructor_task/v1/schedules`, `user/v1/accounts`, `course_home/v1/course_metadata`. Not `courses/v1/courses`: the edge in front of the LMS answers 403 to every caller on that path, preflights included.
- **Studio**, through the same proxy (`<dmUrl>/v1/studio`): `contentstore/v1/course_details`, `contentstore/v1/course_grading`. The proxy blocks the `api/ibl/*` routes (the rerun and the platform-wide teacher role): see Waiting on the Platform in the spec.

A platform admin passes the course-staff checks through ibl's implied org-instructor rights. Some capabilities are operator settings per platform — the gradebook API flag, automated sign-ups on import, course email, the JWT lifetime — and `pnpm probe:lms` tells you which ones yours has before the app relies on them.

---

## What the platform would need

ibl.ai/sis writes no endpoint of its own. The features that wait for a change in the Data Manager or the learning platform, and the change each needs, are under Waiting on the Platform in [`spec.md`](specs/001-port-existing-sis/spec.md): what the app does today, what it needs, and the pull request when one carries it, pinned to `iblai-dm-pro@4a53a0663` and `iblai-edx-pro@ae705e8`.

**Settings per platform, not code**

- `grades.writable_gradebook` is never seeded, so the gradebook API is 403 until the waffle flag is set in Django admin.
- `JWT_AUTH['JWT_EXPIRATION']` is unset and ibl readers fall back to one hour; a school day needs more.
- `ALLOW_AUTOMATED_SIGNUPS` is whatever the platform was created with; the probe proves it.
- A `CsrfExemptDomain` row for the SIS origin only matters for embedding the instructor dashboard. The JWT query-param middleware is not a shortcut for Drop: it never exempts CSRF and puts tokens in URLs.

**Wording the DM sends**

- The `SPEND_CAP_ALERT` description, which the Alerts tab shows as is, says "a tenant's" with an ASCII apostrophe; "a platform’s" would match the SIS's wording, and LANG-08 annotates it until then.

---

## Testing

This project is covered by Vitest unit tests in [`__tests__/`](__tests__/) and Playwright end-to-end journeys in [`e2e/`](e2e/). **Run the journeys for any change** so nothing regresses:

| Command                                                                          | What it does                                                                                                                         |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm test`                                                                      | Vitest — metadata parsing, grades and GPA, CSV, course runs, permissions, platform resolution, SSO landing, config, the journey gate |
| `pnpm i18n:check`                                                                | The English catalog keeps the house vocabulary                                                                                       |
| `pnpm test:coverage`                                                             | The unit tests with the coverage gate CI runs                                                                                        |
| `pnpm shell:smoke`                                                               | The Tauri shell headless (`shell:smoke:windows` on Windows): the navigation guard and both sign-in returns on a local page           |
| `pnpm e2e:accounts`                                                              | Once: creates the three test accounts (an admin, a second admin and a student) in the throwaway platform `iblai.env` names           |
| `pnpm test:e2e`                                                                  | Playwright journeys on that platform in Chromium and on a Pixel 7 viewport, signed in as the test accounts                           |
| `pnpm test:e2e --project=chromium --no-deps e2e/journeys/groups.journey.spec.ts` | One journey on the saved session and seed                                                                                            |
| `pnpm test:e2e:all`                                                              | Every browser (their builds installed with `pnpm exec playwright install`)                                                           |
| `pnpm test:e2e:ui`                                                               | Interactive UI mode                                                                                                                  |
| `pnpm test:e2e:headed`                                                           | Run with a visible browser                                                                                                           |
| `pnpm e2e:gate`                                                                  | The journey gate and the approximate reach of the journeys                                                                           |

Every journey in the spec has exactly one test, titled with its ID; a change in behaviour edits its journey in the spec, then its test. The journeys run on a developer's machine against the throwaway platform, never in CI. The steps of AUTH-22 and AUTH-23 that pass through an email are checked by hand before a release, from [`e2e/hand-checks.md`](e2e/hand-checks.md).

The Playwright suite signs in through the real Auth SPA (`e2e/auth.setup.ts`, which finds the login page by its structure, not its copy) as the test accounts that `pnpm e2e:accounts` creates once — an admin, a second admin (the target of Make Admin and Remove Admin) and a student in the throwaway platform `iblai.env` names (`PLATFORM`), made with its Platform API Token (`TOKEN`) once the platform confirms they belong together — and saves in the gitignored `e2e/.env.development`. The community-only account is made once by hand, by password sign-up on the sign-in app (research R5), and saved there as `PLAYWRIGHT_COMMUNITY_*`; `PLAYWRIGHT_SECOND_PLATFORM` names another platform the admin holds. The setup project then walks the admin's first run (the SDK setup flow) once and seeds the school once — a 2099 year and term, a grade level with its cohort group, the default student fields, the student's required record values and one enrollment — and writes the ids to `playwright/.auth/seed.json`. The journeys write to that platform and undo what they can; an invitation, an imported account, a course run and the learning platform's tasks stay behind, so they never run against a real school. The member journeys (MEM-\*) run as the student. `pnpm e2e:gate` refuses a journey without its test, a test naming no journey, a route or query parameter no journey opens, or journeys that reach under 95 % of the app's lines; every page a journey opens is checked with axe-core at WCAG 2.1 AA. `/iblai-vibe-connect` writes `iblai.env`; run it from an empty directory and move the file here — from this root it would make the picked platform the community one (`NEXT_PUBLIC_MAIN_TENANT_KEY`).

---

## Contributing

We welcome contributions! See [CONTRIBUTING.md](CONTRIBUTING.md). If you use AI-assisted tooling, read the [constitution](.specify/memory/constitution.md) first — it holds the SDK-first component rule, the multi-platform model, the three backends and how to verify a change.

---

## Resources

- [Documentation](https://ibl.ai/docs)
- [Development Guide](docs/development.md) — setup, sign-in, the three backends, the LMS probe, release
- [Agentic OS](https://github.com/iblai/os) · [Agentic LMS](https://github.com/iblai/lms) · [CRM](https://github.com/iblai/crm) — the sibling apps this one mirrors
- [Vibe](https://github.com/iblai/vibe) — the skills and SDK toolkit for building on ibl.ai
- [@iblai/iblai-js](https://www.npmjs.com/package/@iblai/iblai-js) — the ibl.ai SDK
- [openSIS Classic](https://github.com/OS4ED/openSIS-Classic) — the student information system whose feature set shaped this one

---

<div align="center">

## License

MIT License. See [LICENSE](LICENSE) for details.

<br>

**[ibl.ai](https://ibl.ai)** · Your school’s AI, under your control.

</div>
