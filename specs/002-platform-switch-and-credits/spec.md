# Feature Specification: Platform Switch and Credits

**Feature Branch**: `002-platform-switch-and-credits`

**Created**: 2026-12-09

**Status**: Draft

**Input**: User description: "update the recruit revamp, sis revamp, crm revamp and base spa plan
using spec kit to use latest new tenant switcher and credit exhaustion popup" — for the SIS, as a
new feature of its own rather than an amendment of `001-port-existing-sis`.

**What "the latest" means here.** The platform switcher is the avatar menu's **Organizations**: it
opens the sign-in app's platform chooser in its own window, and the chooser hands the tab that
opened it a session on the chosen platform. Nothing in the shared components moves the SIS to
that platform; the SIS follows it. The credits popup is the shared components' one next step
after a "credits exhausted" refusal (402): the four-card "Choose Your Plan" picker for a
free-trial person, a "contact your administrator" notice for a member, and — the decision this
feature follows for every ibl.ai app on 2026-12-09 — the plan dialog in its change mode, on the
page, for an administrator, instead of a trip to Billing. The CRM revamp is the reference for the
switch, vibe-starter's credit exhaustion handler for the popup.

**What the SIS already has** (spec 001): Organizations in the avatar menu (SHELL-29, SHELL-30,
SHELL-33), the sign-in landing that lands on the session's platform (AUTH-04), a stale tab moved to
the current platform the next time it talks to the platform (AUTH-18), the 403 page's
Organizations (AUTH-14), and one plan dialog for the community platform's sample school
(HOUSE-06). It has no handling of a credits refusal at all: today a 402 shows as any failed read
or save. This feature adds that, makes other tabs follow a switch at once (AUTH-18 changes), and
closes three gaps between spec 001 and the code (see "Corrections to spec 001").

## Clarifications

### Session 2026-12-09

- Q: What does an administrator in User mode get when the platform runs out of credits? → A: The
  same change-mode plan dialog as in Admin mode; "Add One-Time Credits" turns Admin mode on, then
  opens Account › Billing. Reading of constitution IV, for the maintainer to confirm (the
  constitution is not amended): the dialog is a shared component's prompt, not an SIS admin
  surface, and Admin mode is entered only on that explicit click.
- Q: Who sees Organizations in the avatar menu? → A: Everyone, the shared menu's default.
- Q: When do other open SIS tabs follow a switch? → A: As soon as the switch's sign-in finishes,
  to the new platform's home. A tab with unsaved changes or a request still running stays and
  shows "You switched to {platform} in another tab." with a button to go there, following by
  itself once it is idle; a write it tries on the old platform fails loudly.
- Q: What does a free-trial person on the community platform, or anyone whose refusal carries a
  pricing table, get? → A: The shared four-card "Choose Your Plan" picker. The sample school's own
  entries share the same store flag, so the SIS records why the flag opened and each path renders
  its own dialog.
- Q: Does this feature move the SIS to `@iblai/iblai-js` 4.2.1? → A: Open (FR-020).
- Q: Which refusals count as "credits exhausted"? → A: A 402 from any read or write, the SIS's own
  or a shared component's, except an item paywall's (it names `has_access`, `item_type` or
  `pricing`) and an application fee's (`fee_required`): those fail where the person acted like any
  other refusal. (Default taken without the maintainer.)
- Q: Does the failed action still show its own error? → A: Yes (constitution III): the control
  that failed says the platform has run out of credits, beside the toast and the dialog the shared
  components show; unsaved changes stay on screen. (Default taken without the maintainer.)
- Q: Is the embedded-agent hand-off (`<agent-ai handlecreditexhaustion>`) in scope? → A: No: the
  SIS embeds no agent. (Default taken without the maintainer.)

## Corrections to spec 001

Read in the code at `4cf1239`, these differ from what spec 001 says; this feature makes the code
match the spec:

- **Organizations doesn't ask first** (SHELL-38, D-85, T137 marked done): the avatar menu passes no
  handler of its own, so Organizations opens the chooser with unsaved changes on the page without
  "Leave without saving?", and SHELL-38's journey never chooses Organizations.
- **A member's platform row opens Account › Organization** (SHELL-30, D-04): without
  `enableRbac`, the shared menu's row opens the organization's settings for anyone outside the
  community platform, not only an administrator.
- **The journey gate knows one spec**: `e2e/gate.mjs` reads journeys from spec 001 alone, so a
  test named for a journey of this feature fails the gate as "not a journey".

AUTH-18 changes on purpose: a tab no longer waits until it next talks to the platform (FR-005).

## User Scenarios & Testing _(mandatory)_

Journeys use the format of spec 001 and the same gate: one test per journey, named `<ID> · …`.

### User Story 1 - Switch to another platform (Priority: P1)

Someone who belongs to several platforms picks another one from the avatar menu and the SIS goes
there — in the tab they used and in every other SIS tab they have open — without losing unsaved
work silently and without a tab sending a write to the wrong platform.

**Why this priority**: the switch already exists in part; a tab that stays on the old platform, or
drops a typed record without a word, is the failure people meet first.

**Independent Test**: with two platforms on one account, open the SIS in two tabs, switch from
the avatar menu in one, and watch both land on the chosen platform's home.

**Acceptance Scenarios**:

1. **SWITCH-01** — Given anyone, member and community-only person included, when they open the avatar menu, then it offers Organizations; choosing it opens the chooser (SHELL-33), and closing the chooser without picking moves no tab. _[SHELL-30, SHELL-33]_
2. **SWITCH-02** — Given unsaved changes on the page, when the person chooses Organizations, then "Leave without saving?" asks first: Stay keeps the changes and opens nothing, Leave opens the chooser. _[SHELL-38, D-85]_
3. **SWITCH-03** — Given the chooser, when the person picks another platform, then the tab that opened it lands on that platform's home, signed in there, its name in the top bar. _[AUTH-04]_
4. **SWITCH-04** — Given a second, idle SIS tab on the old platform, when the switch's sign-in finishes, then within 2 seconds that tab is on the new platform's home without being touched; picking the platform already in use moves no tab. _[AUTH-18, FR-005]_
5. **SWITCH-05** — Given a second tab with unsaved changes, or with a read or write still running, when the switch's sign-in finishes, then it stays and the bar atop the page says "You switched to {platform} in another tab." — with "Unsaved changes on this page will be lost." when there are some — and "Go to {platform}"; the page takes no new input but text can be selected; once the running request ends and no unsaved changes remain, the tab goes by itself; Go goes at once. _[AUTH-18, FR-005, FR-007]_
6. **SWITCH-06** — Given a tab still on the old platform, when anything in it tries a write there, then nothing is sent and the write fails where the person acted, saying they switched to {platform} in another tab and it wasn't saved. _[FR-008, Constitution III]_
7. **SWITCH-07** — Given a switch that has only started (the chooser opened, nothing picked), then no tab moves and no bar shows. _[FR-006]_
8. **SWITCH-08** — Given a member with more than one platform, then the avatar menu's platform row is a label that opens nothing; an administrator in Admin mode gets the row that opens Account › Organization; on the community platform it is a label for everyone. _[SHELL-29, SHELL-30, D-04]_

---

### User Story 2 - An administrator's platform runs out of credits (Priority: P1)

An administrator whose platform has spent its credits is offered the plans on the page they were
on, with their own plan marked, and can add credits from there.

**Why this priority**: the administrator is the only person who can fix it; sending them away to
Billing loses the page and the work on it.

**Independent Test**: as an administrator, make one SIS read or write answer "credits exhausted"
and choose from what opens.

**Acceptance Scenarios**:

1. **CREDIT-01** — Given an administrator in Admin mode whose platform is on a plan, when any read or write answers that the credits are exhausted, then one toast says so and the plan dialog opens on the page in its change mode: their plan reads "Current Plan", the others offer an upgrade or a downgrade, and "Add One-Time Credits" sits under the plans; the page behind keeps what was typed. _[FR-010, FR-011]_
2. **CREDIT-02** — Given that dialog, when the administrator changes plan, then the credit badge shows the new plan without a reload; when they choose Add One-Time Credits, the dialog closes and Account opens on Billing. _[FR-011, Constitution VII]_
3. **CREDIT-03** — Given an administrator whose platform has no plan the platform can name, or whose billing information fails to load, then the same dialog opens in its first-plan mode, with no plan marked current. _[FR-011]_
4. **CREDIT-04** — Given the failed action, then its control says the platform has run out of credits where the person acted, in the SIS's words; a failed read offers no Try Again, and a failed write leaves its Save as it was. _[FR-014, Constitution III]_
5. **CREDIT-05** — Given an administrator in User mode, when the credits run out, then the same change-mode dialog opens and User mode stays; Add One-Time Credits turns Admin mode on, then opens Account › Billing. _[FR-012]_

---

### User Story 3 - A member's platform runs out of credits (Priority: P2)

A staff member or student who cannot buy credits is told plainly that the platform has run out
and how to reach whoever can fix it.

**Why this priority**: members are most of the people a refusal reaches, but they cannot act on
it beyond telling an administrator.

**Independent Test**: as a member, make one read answer "credits exhausted".

**Acceptance Scenarios**:

1. **CREDIT-06** — Given a member, when a read or write answers that the credits are exhausted, then one toast says the organization has run out of credits and a dialog titled "Your organization has run out of credits" offers Contact Now, which opens a mail draft to the platform's support address; Escape closes it and the page is as it was. _[FR-013]_
2. **CREDIT-07** — Given a member of a platform that advertises its plans, or a refusal that carries a pricing table, then the four-card "Choose Your Plan" picker opens instead of the contact notice. _[FR-013]_

---

### User Story 4 - A free-trial person runs out (Priority: P2)

Someone whose only platform is the community one — the sample school's visitor — gets the shared
plan picker when a refusal reaches them, and the sample school's own entries keep their own
dialog.

**Why this priority**: the sample school sends nothing to the platform, so a refusal reaches them
only from a shared component; when it does, it must open the picker meant for it, never the
sample school's dialog or two at once.

**Independent Test**: as the community-only account, trigger a refusal from a shared component and
then a sample-school write.

**Acceptance Scenarios**:

1. **CREDIT-08** — Given a community-only person, when a refusal arrives, then the toast says their free-trial credits ran out and the four-card "Choose Your Plan" picker opens, the dialog for a refusal, and exactly one dialog is on screen. _[FR-013, FR-016]_
2. **CREDIT-09** — Given the sample school, when the visitor saves, chooses an admin footer action or the notice's upgrade, then the sample school's own upgrade dialog opens, as before this feature, and never the refusal's. _[HOUSE-03, HOUSE-05, HOUSE-06, FR-016]_

---

### User Story 5 - One refusal, one answer (Priority: P3)

However many calls are refused at once, the person sees one toast and one dialog, and a refusal
that isn't about credits is never mistaken for one.

**Why this priority**: a page loads several reads together; five dialogs for one empty balance is
noise, and a paywall's 402 routed to the credits dialog would be a false message.

**Independent Test**: refuse every read of a page at once; then refuse one with an item paywall's
body.

**Acceptance Scenarios**:

1. **CREDIT-10** — Given several refusals within one second, then one toast and one dialog show; a refusal while the dialog is open opens no second one. _[FR-017]_
2. **CREDIT-11** — Given a 402 that names an item paywall or an application fee, then no credits toast or dialog shows, and the action fails where the person acted like any other refusal. _[FR-015]_
3. **CREDIT-12** — Given a refusal while AUTH-16's or SWITCH-05's bar is on screen, then the bar stays on top and its button still works. _[FR-018]_
4. **CREDIT-13** — Given a phone at 320 px, then each dialog fits without sideways scrolling, closes with Escape and its close button, and passes axe. _[Constitution I]_

---

### Edge Cases

- The chooser's window is blocked or the SIS runs where a second window can't open: the chooser
  opens in place (SHELL-33); with unsaved changes "Leave without saving?" has asked first.
- The person picks the platform they are already on: no tab moves (SWITCH-04).
- The switch's sign-in fails in the chooser: no tab moves; the chooser shows the sign-in app's own
  error.
- A tab on the sample school (community platform) when the person switches to a platform of their
  own: it follows like any other tab.
- A request that never ends: the tab's reads give up after 30 seconds (ERR-08), so it becomes idle;
  a write is never cut short, and the bar's Go stays available meanwhile.
- The plans fail to load in the dialog: the shared dialog's own error shows; the SIS adds none.

## Requirements _(mandatory)_

### Functional Requirements

**Platform switch**

- **FR-001**: Organizations MUST show for everyone signed in, as the shared menu does by default,
  and open the sign-in app's platform chooser for the platform in the URL, in its own window where
  one can open and in place otherwise (SWITCH-01).
- **FR-002**: With unsaved changes, Organizations MUST ask "Leave without saving?" before it opens
  the chooser, as Log Out does (SWITCH-02).
- **FR-003**: The tab the chooser hands a session MUST land on the chosen platform's home, never on
  a page of the old platform (SWITCH-03).
- **FR-004**: The platform row of the avatar menu MUST open Account › Organization only for an
  administrator in Admin mode, and be a label for everyone else (SWITCH-08).
- **FR-005**: Every other SIS tab MUST move to the new platform's home as soon as the switch's
  sign-in finishes, when it is idle: no unsaved changes and no SIS read or write in flight
  (SWITCH-04).
- **FR-006**: A switch that has only started MUST NOT move any tab or show any bar (SWITCH-07).
- **FR-007**: A tab that is not idle MUST stay, show the bar of AUTH-16 and AUTH-18 with "You
  switched to {platform} in another tab." (plus the unsaved-changes sentence when it has some) and
  "Go to {platform}", take no new input meanwhile, and go by itself once idle (SWITCH-05).
- **FR-008**: A write from a tab whose URL names another platform than the session MUST NOT be
  sent, and MUST fail where the person acted with words that name the switch (SWITCH-06).

**Credits refusal**

- **FR-010**: A credits refusal from any read or write — the SIS's own, through its three backends,
  or a shared component's — MUST be routed to one handler mounted once in the platform shell.
- **FR-011**: An administrator MUST get the plan dialog on the page: its change mode, with their
  plan current, when the platform is on a plan; its first-plan mode otherwise. A plan change MUST
  refresh what the SIS shows about the plan; Add One-Time Credits MUST close the dialog and open
  Account on Billing (CREDIT-01 to CREDIT-03).
- **FR-012**: An administrator in User mode MUST get FR-011's dialog without leaving User mode;
  only Add One-Time Credits turns Admin mode on, before it opens Billing (CREDIT-05).
- **FR-013**: Everyone else MUST get the shared components' choice: the four-card "Choose Your
  Plan" picker for a free-trial person on the community platform, a member of an advertising
  platform or a refusal carrying a pricing table; the contact-your-administrator notice for the
  rest (CREDIT-06 to CREDIT-08).
- **FR-014**: The failed action MUST show its own error where the person acted, saying the
  platform has run out of credits; unsaved changes MUST stay (CREDIT-04).
- **FR-015**: A 402 for an item paywall or an application fee MUST NOT reach the handler
  (CREDIT-11).
- **FR-016**: The SIS MUST record why the plan dialog opened — a sample-school entry, a refusal,
  or an administrator's refusal — and each reason MUST render its own dialog, never two at once
  (CREDIT-08, CREDIT-09).
- **FR-017**: Refusals within one second MUST count as one; an open dialog MUST NOT open again
  (CREDIT-10).
- **FR-018**: A bar before a forced leave MUST stay above any credits dialog (CREDIT-12).
- **FR-019**: Every dialog this feature opens MUST pass axe, fit at 320 px and close with Escape
  (CREDIT-13).

**Delivery**

- **FR-020**: [NEEDS CLARIFICATION: Does this feature move the SIS from `@iblai/iblai-js` 4.0.2 to
  4.2.1? Everything it needs is already in 4.0.2; 4.2.1 renames the $0 plan "Free" to "Starter"
  (the badge, the plan dialog), which HOUSE-06's and SHELL-13's words and tests follow, and under
  the constitution an upgrade is a change of its own that re-runs every journey.]
- **FR-021**: `pnpm e2e:gate` MUST count this feature's journeys, so each has exactly one test.
- **FR-022**: Journeys MUST cause a refusal by answering a real call with a 402 of the platform's
  shape, never by calling the handler directly, so the routing from each backend is proven.

### For the Maintainer to Confirm

- **Constitution IV and FR-012**: IV makes every write and admin-only tool need admin AND Admin
  mode, and D-04 gives User mode no Account. This feature reads the change-mode dialog in User
  mode as a shared component's prompt, not an SIS admin surface, and enters Admin mode only when
  the administrator chooses Add One-Time Credits. The constitution is not amended; if the
  maintainer reads IV otherwise, FR-012 and CREDIT-05 change.

### Follow-ups Outside This Feature

These belong to the shared components; the SIS ships with them meanwhile (constitution I).

- **Toasts**: the credits toasts keep straight apostrophes ("You've run out of credits…",
  "Couldn't load the plans…") and say "organization" where the SIS says "platform" (constitution V).
- **Contact notice**: its button's name ends in an emoji ("Contact Now 🫶"), and its icon is brand
  blue where the SIS recedes (constitution I).
- **Administrator**: the menu's platform row opens the organization's settings for an
  administrator in User mode too, since the shared rule reads `is_admin` only (D-04).

### Waiting on the Platform

- **A real refusal to test against**: no SIS endpoint is known to refuse for credits — at
  `iblai-dm-pro` v2 `6f83450c0` the credits checks sit in agent chat, workflows, hosting,
  avatar video and sandboxes — so a refusal reaches the SIS only from a shared component, and the
  journeys simulate it (FR-022). A live check needs an ibl.ai operator to empty a throwaway
  platform's balance.

### Out of Scope

- The embedded agent's hand-off (`<agent-ai handlecreditexhaustion>`): the SIS embeds no agent.
- The Apple in-app purchase notice: the SIS is web only, where the shared rule never reaches it.
- Spend limits (a 429, not a 402).

### Key Entities

- **Credits refusal**: a 402 whose body carries `error`, maybe `message`, and for the account owner
  on a trial a `pricing_table`; distinct from an item paywall's (`has_access`, `item_type`,
  `pricing`) and an application fee's (`fee_required`).
- **Billing information**: the platform's plan (`plan_key`), whether it is a free trial
  (`free_trial`) and on which platform (`platform_key`); decides the dialog's mode.
- **Plan dialog reason**: why the plan dialog was asked for — sample school, refusal, or
  administrator — set by the SIS before the store's flag opens; decides which dialog renders.
- **Switch signal**: the session the sign-in hands a tab — a new token and the platform it is for —
  as other tabs of the same browser see it written.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: After a switch, every idle SIS tab shows the chosen platform within 2 seconds of the
  sign-in finishing, and a busy one within 2 seconds of becoming idle; none sends a request to the
  old platform meanwhile.
- **SC-002**: With unsaved changes, 0 switches drop them without the person having been told first.
- **SC-003**: Each role — administrator, member, free-trial person — sees exactly one toast and
  exactly one dialog per refusal, and the right one, in every journey run.
- **SC-004**: An administrator reaches "Current Plan" in one step from a refusal, without leaving
  the page.
- **SC-005**: Every journey of this feature passes on a throwaway platform against the build that
  would ship, with axe clean on each dialog.

## Assumptions

- The pinned shared components already carry everything used here: the chooser in its own window,
  the credits routing (with the advertising branch), the plan dialog's change mode and the contact
  notice (`@iblai/iblai-js` 4.0.2: web-utils 3.2.0, web-containers 3.0.2); web-utils 3.3.0 changes
  none of it.
- The sign-in app's switch on a mismatched `?tenant=` (SDK #2285, released in the sign-in app) is
  live; the SIS needs nothing for it.
- Billing is on for every hosted platform (the credit badge already assumes it), so the "billing
  off" branch, where an administrator is sent to Billing, does not arise.
- The platform's main (community) platform is `main`, the shared components' default, and the
  SIS's `NEXT_PUBLIC_MAIN_TENANT_KEY` names the same one.
- English only (constitution V): every new SIS string is a message key in `en`.
