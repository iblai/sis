# Feature Specification: Port the First SIS

**Feature Branch**: `001-port-existing-sis`

**Created**: 2026-12-01

**Status**: Draft

**Input**: User description: "to bootstrap the new SIS, just refactor every single thing from the
existing SIS (its `main` checkout in the workspace). still, do not specify any machine specific
paths. if you need a file, copy it over. make sure the user's every single route / journey is
specified and tested etc etc" — then, for the same feature: "come up with every journey for the spec
by yourself. the existing journeys are not complete"; "take the 19 files of uncommitted work from
today of SIS into consideration"; "do not include CI e2e"; "remove i18n for now pls"; and, with the
first SIS's QA pass of 2026-11-25: "could you incoporate similar ideas in the consitution and the
spec" and "could you incoporate QA tests into the spec driven structure?"

**The first SIS** is the student information system in the `iblai/sis` repository at commit
`42a9317`, plus the uncommitted work on its `main` on 2026-11-30 (copied into this feature as
`reference/first-sis-uncommitted.diff`). This feature rebuilds it in this repository: the same
routes, the same journeys and the same platform data, under this repository's constitution. The
journeys below are derived from what the first SIS does, read from its code area by area, not from
its test suite, which skips behaviour and leaves gaps it names itself.

QA passes of the SIS are kept beside this specification under `qa/` (FR-070). `qa/Q1-2026-11-25.md`
is the first SIS's pass of 2026-11-25; every finding in it is answered here and tagged `Q1/<ID>`.

## Clarifications

### Session 2026-12-01

- Q: Should the port fix the first SIS's defects listed in the Deliberate Differences table (D-01 to D-79), or copy the first SIS exactly and fix them later? → A: Fix all 79 in the port; none is deferred to a later spec.
- Q: Should the course list (Courses, Grades and every course picker) show the catalog's current courses plus every course the school has placed in a term, so that past terms stay reachable? → A: Yes — the catalog's current courses plus every course the school placed in a term (D-36; Q1/SIS-15).
- Q: How should the journeys that run through an email, such as an invited person signing up and a password reset, be tested? → A: Add both journeys and automate them up to the email; check the steps in the email and the sign-in app by hand, from written steps, before each release; automate them fully once the DM's AgentMail API is available.
- Q: Can the few native-app steps that need a person at the device be checked by hand before each native release, instead of by an automated test? → A: Yes — the shell scripts automate what they can and print those steps (NAT-01, NAT-02, NAT-04, NAT-08) as a checklist tagged with each journey ID, whose result is recorded in each native release's hand-over.
- Q: Should anything that loads show the first SIS's skeleton, or a caption such as "Searching…" or "Completing sign-in…"? → A: No — the loading indicator alone, as constitution I asks (D-81). HOME-06's dimmed cards with a spinner beside the select stay: no caption, nothing half-built.
- Q: At which phone widths must every page work? → A: 320 and 412 px; WCAG 2.1 AA measures reflow at 320 (FR-023, X-01).

### Session 2026-12-02

- Q: Should the port answer the first SIS's QA pass of 2026-11-25, and how does a QA pass enter this specification? → A: Every finding is answered here and tagged `Q1/<ID>`; each pass is kept under `qa/`, the next one run by `/speckit-qa`, and `pnpm e2e:gate` fails on a finding without an answer (FR-070, FR-071; constitution 7.0.0).
- Q: Home waits about 22 seconds for two analytics reads (active learners about 18.5 s at any date range, learners about 12 s) while everything else it shows answers in under one; what should it show meanwhile? → A: The page shows once the school data, the courses and the members count have answered, and each analytics card, chart and list holds the loading indicator in its own place until its read answers (HOME-01, D-84; constitution I, amended in 7.0.0). (Q1/SIS-63)
- Q: Should leaving or reloading a page with unsaved changes ask first? → A: Yes — the browser's own prompt on a reload or a closed tab, and "Leave without saving?" on the SIS's own navigation (SHELL-38, D-85). (Q1/SIS-5)
- Q: Should the ⌘K palette keep its text after it closes? → A: No — every close clears it (SHELL-26, D-86). (Q1/SHARED-3)
- Q: Should Reports list every report the platform offers? → A: No — only the school's reports: learners, groups, enrollments, courses and grades (RPT-01, D-87). (Q1/SIS-46)
- Q: How should the port settle the pass's smaller product questions? → A: As the plan approved on 2026-12-02 proposed: Invite Staff says the person joins as a member (D-105); a group's credential goes to its students (D-106); Setup's names are trimmed, unique ignoring case and at most 100 characters (D-93); each page is titled "{page} · ibl.ai/sis" (D-89); Support opens the documentation's final address (D-108); home reads "{n} joined this period" beside Active Learners, and Average Grade reads "—" when nothing is graded (D-103).
- Q: Should the SIS give up on a read the platform never answers? → A: Yes — after 30 seconds it says "The platform didn’t answer in time." with Try Again (ERR-08, D-118).
- Q: When two admins change the same student record or group at once, should one save undo the other? → A: No — each save reads it again first and writes only that admin's change (D-119).
- Q: Who fixes the shared-component defects the QA pass found? → A: This feature's paired SDK checkout, taken with T114's release (D-90, D-120 to D-123).
- Q: How does the SIS warn before it must itself leave a page with unsaved changes? → A: A quiet bar atop the page that waits for the person, the page read-only so what was typed can be copied (AUTH-16, AUTH-18).

### Session 2026-12-03

- Q: When two admins save the Course cards of two different courses at once, should the second save be refused? → A: No — the save reads the school data again and writes only that course's placement; it is refused only when that course's placement changed meanwhile (CRS-41, D-124).
- Q: How do the Courses journeys enroll, when the SIS can't drop an enrollment? → A: They simulate it, as STU-42's does: Enroll, the roster's Import and Add Teacher send nothing to the platform (FR-052).
- Q: What precision do GPA points take? → A: Two decimals (A− 3.67, B+ 3.33), as the term GPA has (SET-10, D-125).
- Q: How are the other questions of the Courses and Setup review settled? → A: From what the first SIS does (FR-002) and the rules already written — FR-060's every problem named, D-63's changes kept on screen; `checklists/courses-and-setup.md` notes each answer.
- Q: What does a person see while a write the platform hasn't answered keeps waiting? → A: After 30 seconds, "Still waiting for the platform — this can take a while." beside the waiting control; the write is never cut short, so it can still land (ERR-08, D-126).
- Q: Does the port wait for the paired SDK release that carries D-90 and D-120 to D-123? → A: No — the port may ship first; until that release is installed, those journeys assert the SDK's present behaviour and say so, as A11Y-06 does (FR-002).
- Q: When Setup renames or removes a grade level students hold, must each such record pick a new level before it saves anything? → A: No — a record keeps the level it holds among the field's choices, so its other changes save, and the level changes only when the admin picks one (STU-36, SET-20, D-127).

## User Scenarios & Testing _(mandatory)_

Every acceptance scenario is a **journey** with an ID (`AUTH-01`, `STU-12`, …). A journey names
who acts, where they start, what they do and what they see. "Admin" is an admin of the platform
in the URL; "Admin mode" and "User mode" are the switch only an admin has; "member" is anyone else
on the platform, usually a student. `[was X]` names the first SIS's e2e checkpoint that covered
the journey, if any.

A journey tagged `D-nn` behaves differently from the first SIS on purpose; the table "Deliberate
Differences from the First SIS" under Requirements says how and why. A journey tagged `Q<n>/<ID>`
answers that finding of a QA pass kept under `qa/` (FR-070). An ID is never reused: HOME-08 and
LANG-01 to LANG-07 left with the other languages on 2026-12-01.

### User Story 1 - Sign in and land in the right school (Priority: P1)

A person signs in once with ibl.ai and lands on their school's platform; a link to any SIS page
brings them to that page after sign-in; when something goes wrong, the page says what and offers a
way on.

**Why this priority**: nothing else works without it.

**Independent Test**: from a fresh browser profile, open the SIS and a deep link, sign in as the test
admin and as the test student, sign out, and make the session and the platform's answers fail.

**Acceptance Scenarios**:

1. **AUTH-01** — Given a signed-out visitor, when they open the SIS, then only the loading indicator shows until the sign-in app opens, asking for no particular platform; after sign-in, the sign-in landing shows the loading indicator alone (named "Completing sign-in…" for assistive technology), then they land on their own platform's home, never the community platform when they hold another. _[was A1, A1b; D-81]_
2. **AUTH-02** — Given a signed-out visitor following a link to a page on a platform, when they sign in, then they land on that page of that platform; a saved page or return path that isn't a path on the SIS itself is ignored, and they land as AUTH-03 says. _[was A7; D-48]_
3. **AUTH-03** — Given a signed-in person, when they open `/`, then they land on the platform they last used, else the first platform they hold that isn't the community one, else the community platform, with no extra history entry. _[was A1b, H1]_
4. **AUTH-04** — Given a link without a platform (`/students?invite=1#row`), when a signed-in person opens it, then that page opens on their platform with its query and fragment; a signed-out visitor signs in first and then lands there. _[was A3; D-48]_
5. **AUTH-05** — Given a platform address no page matches (`/platform/<key>/nope`), or a path whose encoding is broken, then the 404 page shows: "Error 404", "Not found", "We could not find what you were looking for." _[was A6, A10; Q1/OK-3]_
6. **AUTH-06** — Given the sign-in landing with no session, or a malformed one, then the 400 page shows ("Error 400", "Bad request", "Something in that link was not right.") and nothing is stored. _[was A9]_
7. **AUTH-07** — Given a completed sign-in, then the session holds across reloads and new tabs until sign-out or expiry, and the platform in the address is the session's. _[was A2]_
8. **AUTH-08** — Given a fresh password sign-in, then the person stays signed in, and the course list, a roster and a gradebook all load. _[was A11]_
9. **AUTH-09** — Given the hop to the sign-in app, when it is asked to go anywhere other than the sign-in app's sign-in, sign-out and join pages, then it refuses with a readable error page. _[was A8; D-55]_
10. **AUTH-10** — Given a signed-in person opening a platform they don't hold, then the platform's preview shows (User Story 15), and nothing joins them to it. _[was A5; D-50]_
11. **AUTH-11** — Given a person holding the community platform and one other, signed into the community platform, when they open the SIS, then one hop moves them to their other platform. _[was H15]_
12. **AUTH-12** — Given `/platform/main`, then a person holding other platforms lands on their own, and a community-only person sees the sample school (User Story 15). _[was A4]_
13. **AUTH-13** — Given a person signed into one of several platforms they hold, when they open a link on another of them, then the session switches to it and the page they asked for opens. _[D-48]_
14. **AUTH-14** — Given a platform that refuses a person's sign-in, then the 403 page shows "No access to this platform" naming the platform, with Organizations to switch, Go Home and Sign In Again. _[D-52]_
15. **AUTH-15** — Given an outage while the SIS checks which platforms a person holds, then a load error says the platform can't be reached, with Try Again; the person is neither signed out nor told they have no access. _[D-50]_
16. **AUTH-16** — Given an expired session, or any read or write answered "not signed in", then exactly one trip through sign-in follows and the person returns to the page they were on; with unsaved changes on the page, a bar atop the page first says "Your session ended. Unsaved changes on this page will be lost." and waits with Sign In Again, the page read-only so what was typed can be copied (SHELL-38): the bar sits above any open dialog, which stays open; it is announced as it appears and takes focus on its button; meanwhile the page and the dialog take no input but text can still be selected — fields read-only, selects, checkboxes, rows' controls and buttons inert — except the bar's own button; a second "not signed in" within a minute of that trip, before any read or write has succeeded since, opens the 401 page ("Error 401", "Still not signed in", "The platform didn’t accept the sign-in.") with Go Home and Sign In Again, never another trip; a later one starts a new trip (FR-026). _[D-48, D-49, D-85]_
17. **AUTH-17** — Given a signed-in person, when they choose Log Out (or Sign In Again on an error page), then the session clears and the sign-in app's sign-out opens with the platform and a way back; the next visit asks to sign in to that platform. _[was S24]_
18. **AUTH-18** — Given a tab still on platform A after the person switched to platform B in another tab, when that tab next talks to the platform, then it moves to B's home before sending anything, first saying, in the same bar as AUTH-16, "You switched to {platform} in another tab. Unsaved changes on this page will be lost." and waiting with "Go to {platform}". _[D-85]_
19. **AUTH-19** — Given any `/error/<code>` page, then it opens without sign-in as a card with the ibl.ai logo, "Error {code}", a title, one line, "Go Home" and "Sign In Again"; a code other than 400, 401, 403 and 404 (AUTH-06, AUTH-16, AUTH-14, AUTH-05) reads "Something went wrong" and "Please try again." _[D-55]_
20. **AUTH-20** — Given a page that crashes, then the SIS's own error card shows with Go Home and Sign In Again. _[D-54]_
21. **AUTH-21** — Given any page under a platform, then the loading indicator alone (named "Loading…" for assistive technology) holds the screen until the session and the platform are settled; then the shell appears. _[was S23]_
22. **ERR-01** — Given a read answered with a server error, then "Couldn’t load this" shows with the reason in the SIS's words (FR-028; "Something went wrong" when there is none) and Try Again, never an empty state. _[was E1; D-53]_
23. **ERR-02** — Given a read refused, then "You don’t have permission to do that" shows in place of the content; a refused write says the same where the person acted.
24. **ERR-03** — Given a throttled read or write, then it is retried twice, after the wait the platform names and then twice that, a named wait counting as at most 10 seconds (about 30 seconds in all) and one it doesn't name as 1 second, while what is loading keeps its loading indicator and a write's control keeps waiting (FR-063), and only then fails, saying why in the SIS's words (FR-028). _[was E2]_
25. **ERR-04** — Given no network, then a read shows "No connection to the server." with Try Again, a write says the same where the person acted, adding "It may have been sent: check before sending again." for any write whose effect the page doesn't show yet (an email, an announcement, Issue, Import, a new group or cohort group, Run, Request Roster CSV, Generate Certificates), checked where that effect lists, and reads refresh by themselves when the connection returns. _[D-53]_
26. **ERR-05** — Given a link to a student, staff member, group or course the platform doesn't know, then "<X> Not Found", "Nothing on this platform matches this link. It may have been removed." and "Back to <list>" show, without the page's tools. _[was E4]_
27. **ERR-06** — Given a failed courses or members read on home, then that card shows "Couldn’t load this" with "—". _[was E3]_
28. **AUTH-22** — Given an admin invites someone new to the platform, when that person opens the invitation email, signs up in the sign-in app and signs in, then they land on the platform's home as a member. _[was C2, up to the invitation]_
29. **AUTH-23** — Given a person who forgot their password, when they reset it from the sign-in app's email and sign in, then they land on their platform's home.
30. **AUTH-24** — Given the test student's own token, when it sends each write the SIS's admin pages make — every write the SIS's own calls make in `contracts/platform-endpoints.md`, through the DM and its edX proxy alike, from another student's record, a group, a guardian, a credential and a course invitation to a course email, a grade override, the Grading Policy, the school data and an admin role — then the platform refuses every one, each write sending what the platform already holds or naming what the run made as the admin, so one it allows changes nothing the admin can't put back (FR-052); a write it allows is one Waiting on the Platform lists (today the student's own record), and the run names it; a write with nothing to resend that can't be undone — a course email, an announcement's Send, a grade override, Issue, Run, Request Roster CSV, Generate Certificates — is sent at what the run made (its group, the seeded course), so one allowed lands on the throwaway platform only (FR-052). _[Q1/SHARED-1]_
31. **ERR-07** — Given a refusal the platform words for a programmer — a field key ("name: Ensure this field has no more than 255 characters."), "non_field_errors", an exception ("UserPlatformLinkView: Invalid user. {…}") or an object — then the SIS says it in its own words, naming a field by its label ("Name: up to 255 characters.", "A group named “{name}” already exists."), and never shows the raw text; a refusal it can't word reads "Something went wrong" beside the control the person used, which stays available to try again. _[D-88; Q1/SHARED-2]_
32. **ERR-08** — Given a read the platform hasn't answered after 30 seconds — each request on its own, a list read page by page failing when any page does — then the request is cancelled, so a late answer never shows, and it fails where its content would be with "The platform didn’t answer in time." and Try Again, a single value keeping its own words (FR-021); a write is never cut short: after 30 seconds "Still waiting for the platform — this can take a while." shows beside its waiting control until the platform answers; the waits ERR-03 makes for a throttled call don't count toward either. _[D-118, D-126]_

---

### User Story 2 - Find your way around (Priority: P1)

Everyone moves through the SIS from the sidebar, the top bar, the breadcrumbs and the ⌘K palette;
an admin flips between Admin mode and User mode to see what a member sees.

**Why this priority**: every other journey starts in the shell.

**Independent Test**: sign in as the test admin and as the test student, then walk every sidebar
row, footer action, palette action, profile-menu item and help tip at desktop and phone width.

**Acceptance Scenarios**:

1. **SHELL-01** — Given an admin in Admin mode on a desktop, when any page loads, then the sidebar shows the platform's logo linking home (its name when the logo can't load, as SHELL-14 names it; for a platform with no logo, the logo the platform answers, ibl.ai's today (Waiting on the Platform)), Search, the rows Home, Students, Staff, Courses, Groups, Grades, Credentials, Reports and Messages, a divider and Setup, and the footer Notifications, Invites, Management, API, Secrets, Monetization (only on a platform with monetization on), Advanced and Support. _[was S1, S7, S19; D-01]_
2. **SHELL-02** — Given an admin in User mode, or a member, when any page loads, then the sidebar rows are Home, Courses and Details (their own record) and the footer holds Notifications and Support. _[was S14, M1, M2, S27]_
3. **SHELL-03** — Given anyone signed in, when they choose a sidebar row, then that page opens and its row is marked as the current page (Details on their own record); a row can also open in a new tab. _[was S1; D-02]_
4. **SHELL-04** — Given any page, when the person selects the logo, then the platform's home opens. _[was S9]_
5. **SHELL-05** — Given an admin in Admin mode, when they choose a footer action, then Notifications opens the inbox, Invites opens the invitation dialog, Support opens the documentation at its final address in a new tab, and Management, API, Secrets, Monetization and Advanced open the account window on that tab, where Management finds a member and opens their profile, and every info button, cell and control there is named for what it is. _[was S7, S19, S21; D-108, D-121; Q1/SIS-49]_
6. **SHELL-06** — Given a desktop, when the person presses ⌘B (Ctrl+B) or a sidebar toggle, then the sidebar collapses to an icon rail whose icons show their labels on hover, stays collapsed through reloads for a week, and ⌘B expands it again. _[was S8]_
7. **SHELL-07** — Given a phone, when the person taps the menu button or presses ⌘B, then the sidebar opens as a sheet that closes on a tap outside, Escape, its own toggle, a row or the logo; Search closes the sheet and opens the palette; the sheet's state is not remembered, and assistive technology names the sheet "Navigation". _[was S27; D-122]_
8. **SHELL-08** — Given a phone where a sheet row has just navigated, when the person taps the menu button once, then the sheet opens.
9. **SHELL-09** — Given an admin on a phone, when they open the sheet, then the User/Admin switch sits below the rows, and never in the top bar. _[was S25]_
10. **SHELL-10** — Given an admin on a desktop, then the 64 px top bar holds, from the left, the sidebar toggle (tooltip "Collapse or expand the sidebar (⌘B)") and the breadcrumbs, and on the right the User/Admin switch, the credit badge when shown, the notification bell and the avatar; it never overflows the window and holds no language select. _[was S11]_
11. **SHELL-11** — Given a member on a desktop, then the top bar holds the toggle, the breadcrumbs, the credit badge (only for a community-only person on the community platform, FR-030), the bell and the avatar, and no switch. _[was M1]_
12. **SHELL-12** — Given a phone, then the top bar stays put while the page scrolls and holds the menu button, the bell and the avatar; the switch and the credit badge are hidden and nothing scrolls sideways. _[was S25, S6]_
13. **SHELL-13** — Given a platform with its paywall on, when an admin in Admin mode looks at the top bar, or the community platform, when a community-only person does, then the credit badge shows their credits and plan with Change Plan and Add Credits (Manage Usage once a payment method is on file; "Free" and Upgrade for the community-only person), and a checkout returns to the SIS through sign-in. _[was H16]_
14. **SHELL-14** — Given any page, then the breadcrumbs start at the platform's name, link it unless it is the current page, end on the current page (not a link) and shorten long names with an ellipsis; Notifications reads "<platform> › Notifications" and the first-run page shows the platform alone. A platform's name is its own, else its key when the key reads as a word; a platform with neither (a generated key) reads "Platform", and one not among the person's platforms reads as its key, cut to the first 8 characters when generated; a key is generated when it is 20 or more hexadecimal characters or a UUID, and otherwise reads as a word. _[was S3, S10]_
15. **SHELL-15** — Given a screen narrower than 640 px, then only the current crumb shows; from 640 to 767 px the whole trail shows beside the menu button.
16. **SHELL-16** — Given an admin on a desktop, then the switch reads "User", a switch named "Admin Mode", then "Admin", with the active side highlighted and the tooltip "Admin Mode shows Setup, Management and every write; User Mode is what a member sees"; it starts on Admin. _[was S11, S14]_
17. **SHELL-17** — Given an admin, when they switch to User mode, then the sidebar, footer, palette and home become a member's; where-tips and every write disappear; the inbox loses Alerts and New Notification; the credit badge hides, except a community-only person's on the community platform; Setup and Messages send them home; other admin pages stay open, read-only; switching back restores everything. _[was S4, S14, N4]_
18. **SHELL-18** — Given an admin who chose User mode, when they reload or open a new tab on the same platform, then User mode holds there, and only there, until they sign out. _[was S14]_
19. **SHELL-19** — Given an admin in User mode, then the profile menu has no Account item and the palette finds only the admin's own courses, as a member's would: those they are actively enrolled in on this platform, not the courses they teach. _[D-04; Q1/SHARED-9]_
20. **SHELL-20** — Given a member, then no switch shows anywhere. _[was M1]_
21. **SHELL-21** — Given any page, when the person presses ⌘K (Ctrl+K), even inside a text field, or chooses Search, then the palette opens with its input focused and the placeholder "Search students, staff and courses…" (a member's, and an admin's in User mode, reads "Search your courses and pages…"), near the top on a phone and a third of the way down on wider screens, with "↑↓ to navigate · ↵ to open · esc to close" on wider screens. _[was S2, S12; D-06]_
22. **SHELL-22** — Given an admin in Admin mode and an empty palette, then Create lists Invite Student, Invite Staff, Import Students, New Group and New Email, and Go To lists Home, Students, Staff, Courses, Groups, Grades, Credentials, Reports, Messages and Setup. _[was S2, S13]_
23. **SHELL-23** — Given an admin in Admin mode, when they type, then Create and Go To narrow at once to labels containing the text; after a short pause up to 8 members matching by username or email appear under Students and Staff (avatar, name, email) and open their record or staff page; up to 6 of the platform's courses matching by name or id appear under Courses; "No results." shows only once nothing is still loading; a failed search shows its reason in red. _[was S13, S31]_
24. **SHELL-24** — Given the palette open, when the person uses ↑/↓ and Enter, or clicks, then the chosen item opens, the palette closes and its text clears. _[was S31, S12]_
25. **SHELL-25** — Given an admin in Admin mode, when they type a page's name or its start, ignoring case ("Staff", "stu"), and press Enter, then that page opens, not a Create action: a page whose name starts with the typed text comes before members, courses and Create. _[D-05]_
26. **SHELL-26** — Given the palette open, when the person presses Escape, clicks outside or presses ⌘K, then it closes and focus returns to what had it (Search when opened from Search; on a phone, where Search closed the sheet, the menu button); its text clears, so it opens empty the next time. _[was S12, S33; D-83, D-86; Q1/SHARED-3]_
27. **SHELL-27** — Given a member, or an admin in User mode, when they open the palette, then only Go To (Home, Courses, Details) shows, and typing finds their own courses on this platform (SHELL-19). _[was M7; D-04]_
28. **SHELL-28** — Given a phone, then the palette's list takes at most half the screen.
29. **SHELL-29** — Given an admin, when they open the avatar menu, then it lists Profile, Account, the current platform (only with more than one platform; it opens Account › Organization, and is a plain label on the community platform), Organizations, Help (unless the platform has turned help off) and Log Out; a platform with no name (SHELL-14) reads "Platform <its key's first 8 characters>" here, where several must stay apart; the button that opens the menu is named "Account menu" for assistive technology, apart from the Account item inside it. _[was S15, S3, S20; D-120]_
30. **SHELL-30** — Given a member, then the menu lists Profile, the current platform as a label (with more than one platform), Organizations, Help (unless the platform has turned help off) and Log Out; a community-only person gets Profile, Organizations, Help and Log Out. _[was M7]_
31. **SHELL-31** — Given anyone, when they choose Profile, then the User Profile dialog opens on Basic with their identity filled in and the sections Basic, Overview and Social; Education, Experience and Resume (and Purchases on a platform with monetization on); History and Usage; Privacy (when the platform lets people control chat privacy) and Security; no Gradebook and no Memory; its Language field lists English, Spanish and French, and whatever is saved there, the SIS and its shared menus and dialogs stay in English; a profile with no social links opens too. _[was S16, S17, S22, S29, S30; D-80]_
32. **SHELL-32** — Given an admin, when they choose Account, then the account window opens on Organization, and its Onboarding tab copies the same per-agent links the footer's account window copies (ONB-10: the SIS's address, then `/platform/<key>/onboarding/<agent>`). _[was S20; D-07]_
33. **SHELL-33** — Given anyone, when they choose Organizations, then the sign-in app's platform chooser opens in its own window while this tab stays put; closing it changes nothing; picking a platform brings the person to it; where a second window can't open, the chooser opens in place. _[was S32]_
34. **SHELL-34** — Given anyone, when they choose Help, then the platform's support page opens in a new tab (else its help center, else ibl.ai's support page). _[was S18]_
35. **SHELL-35** — Given a "?" help tip, when the person clicks, taps, hovers or focuses it, then its sentence shows and stays while the pointer moves onto it, the same sentence describes the button to assistive technology, a tap elsewhere or Escape closes it, and its target is 24 px. _[was S36]_
36. **SHELL-36** — Given a page with several help tips, then each is named "About <the title it sits beside>" ("About Members", "About Most Active Courses"; "About This Metric" where there is no title), every where-tip is named "Where does this come from?" with its sentence as its description, and a page's where-tip sits beside its heading, not inside it. _[D-08]_
37. **SHELL-37** — Given an admin in Admin mode, then every SIS page but Notifications, onboarding and the error and not-found states shows its "Where does this come from?" tip; in User mode and for members none shows.
38. **SHELL-38** — Given unsaved changes on a page — a student's Record, a course's Settings, a Setup list, a Messages form, text typed in an open dialog (closing the dialog itself asks nothing) — when the person reloads, closes the tab, goes back, or leaves through the sidebar, the breadcrumbs, a link, the palette, the User/Admin switch, the bell's notifications and View All, Log Out, Organizations or a list's Reload, then the SIS asks first: the browser's own prompt for a reload, a closed tab or the credit badge's checkout, which leaves the page by a full navigation, otherwise "Leave without saving?" with Stay and Leave; Stay keeps the changes (on the User/Admin switch, Admin mode with them) and Leave drops them; when the SIS itself must leave, a bar atop the page says first that they will be lost and waits, the page read-only (AUTH-16, AUTH-18); switching tabs on the page keeps them without asking and adds no history entry, so Back leaves the page (D-38). _[D-85; Q1/SIS-5]_

---

### User Story 3 - See the school at a glance (Priority: P1)

An admin opens the platform's home and sees its members, courses, activity and grades for a
period, with the courses and learners that matter most.

**Why this priority**: the first screen after sign-in; it proves every backend answers.

**Independent Test**: as the test admin, open home on the seeded platform, change the period, and
make each read fail in turn.

**Acceptance Scenarios**:

1. **HOME-01** — Given an admin in Admin mode, when home opens, then only the loading indicator fills the page area (sidebar and top bar stay usable) until the school data, the courses and the members count have answered; then "Home", "Welcome back, {name}. Here is how your school is doing." (without the name when there is none) and every card and panel appear at their final size, each analytics card, chart and list — Active Learners with its count of who joined, Average Grade, both charts, Most Active Courses and Learners — holding the loading indicator in its own place until its read answers, a list's place as tall as its full list (6 courses, 8 learners) whatever comes back; nothing else moves when one fills, and the page's loading indicator never comes back. _[was S23, AX1; D-84; Q1/SIS-63]_
2. **HOME-02** — Given an admin in Admin mode on a platform whose school data was read and found absent, then a "Set Up Your School" card leads the page with "Set Up the School" (opens Setup), "Invite a Student" (opens the invitation) and the steps "Set Up the School", "Bring In Students" and "Create Courses", which says courses are created in Studio and placed in terms here, never that they are made in the SIS. _[D-35]_
3. **HOME-03** — Given home, then the toolbar holds "Overview", a Period select (Last 7, 30 or 90 Days; 30 to start) and "Invite Student", which opens the invitation. _[was S5]_
4. **HOME-04** — Given home, then four cards show Members (every active member of the platform, staff included), Courses (the course list of FR-027, the same rows Courses shows, with "{n} terms" from Setup), Active Learners (in the period, with "{n} joined this period") and Average Grade ("Across every course run"; read as the percent from 0 to 100 the platform answers, so 1% reads 1%, and "—" for its 0, which is how it answers when nothing is graded), "—" where there is no value, each with its own help tip. _[was S36, E3; D-103; Q1/SIS-31, Q1/SIS-50]_
5. **HOME-05** — Given home, then Active Learners and Enrollments chart each day of the period ("Analytics refresh within an hour"; a bar's tooltip gives its date and count, by pointer or, once the chart has focus, by the arrow keys, and a screen reader reads it: the chart takes Tab focus under its title, the first bar shows as it does, ← and → step one day, and the tooltip, a status, reads "Dec 3, 2026" over "Active Learners: 5"); Most Active Courses lists the top 6 by time spent, each linking to its course, with "View All" to Courses; Learners lists the 8 most recently seen, each linking to their record, with "View All" to Students; an empty chart or list reads "Nothing in this period yet." _[was S34; D-115]_
6. **HOME-06** — Given home, when the admin picks another period, then Active Learners with who joined, Enrollments and Most Active Courses reload for the last N days including today, a spinner shows beside the select and the cards and panels already showing numbers dim with them until the new ones arrive, while one still on its first read keeps its own loading indicator and shows only the new period's answer; Members, Courses, Average Grade and Learners stay; a reload returns to 30 days. _[was S5, S35]_
7. **HOME-07** — Given one read fails, then only its card shows "—" with "Couldn’t load this", or only its panel shows the error — "You don’t have permission to do that" for a refusal, "No connection to the server." offline, else the reason in the SIS's words (FR-028) or "Something went wrong"; a failed count of who joined reads "Couldn’t load who joined" instead of "0 joined this period"; a failed school-data read keeps the rest of the dashboard: where the setup card would be, "Couldn’t load the school data" with the reason and Try Again, no offer to set the school up, and the Courses card, which needs the placements, shows "—". _[was E1, E2, E3; D-09, D-10]_
8. **HOME-09** — Given the Learners panel with nobody to show, then it reads "No learners yet.", naming no period. _[D-12]_
9. **HOME-10** — Given a phone, then cards and panels stack, the toolbar wraps, Learners hides emails, and nothing scrolls sideways. _[was S6, S34]_

---

### User Story 4 - Keep student records (Priority: P1)

An admin finds the platform's students, invites or imports them, keeps each student's record —
personal details, school record, enrollment, grades, credentials and guardians — and deactivates a
membership when it must end.

**Why this priority**: the student record is what a student information system exists for.

**Independent Test**: as the test admin, find the test student, walk every tab of their record,
change and restore a field, add and remove a guardian, and deactivate and reactivate the membership.

**Acceptance Scenarios**:

1. **STU-01** — Given an admin in Admin mode, when they open Students (sidebar, palette, home's Learners "View All", a record's breadcrumb or "Back to Students"), then the loading indicator shows until the directory and the invitations have answered; then "Students", a where-tip, "Every member of the platform the directory lists as a student", Import CSV, Invite Student and a search show. _[was S1, S12, AX2]_
2. **STU-02** — Given the list, when the admin types in "Search by username or email…", then after a short pause the matching students show from page 1 (usernames and emails, not names: Waiting on the Platform), and "No student matches" when none do, also when only staff match. _[was ST1, ST17; Q1/SIS-30]_
3. **STU-03** — Given no students on the platform (every member fits on one page and none is a student), then "No students yet" invites the admin to invite a student, or to import existing members into a course; a page that other members fill reads "No students on this page" above the pager. _[D-57, D-104; Q1/SIS-21]_
4. **STU-04** — Given the list, then each row shows the name (avatar, linking to the record), email, and the joined date ("—" when unknown). _[was ST1]_
5. **STU-05** — Given a directory of more than 25 members, then the list pages by the directory's 25 members and shows the students among them (Waiting on the Platform: the directory can't filter students), with "{from}–{to} of {count} members", "Page p of n", Previous and Next; when every member fits on one page, the pager counts the students shown ("{count} students"). _[was ST13; D-20]_
6. **STU-06** — Given the directory can't be read, then "Couldn’t load this" shows with the reason, and the pager doesn't claim "No students". _[D-20]_
7. **STU-07** — Given an admin in User mode, then the list and its search work, without Import, Invite, the invitations banner or where-tips, and `?invite=1` or `?import=1` opens nothing; the flag stays in the address, so its dialog opens once the admin switches back to Admin mode. _[D-14]_
8. **STU-08** — Given a member, when they open any students address other than their own record, then they land on home. _[was M3, M8]_
9. **STU-09** — Given a phone, then only names show, the actions wrap, and the table scrolls inside its frame. _[was S6, S25]_
10. **STU-10** — Given a search or a later page, when the admin reloads, then the list returns to page 1 with no search; `?invite=1` and `?import=1` reopen their dialog.
11. **STU-11** — Given an admin in Admin mode, when they choose Invite Student (button, palette Create, home's Invite Student, or `?invite=1`), then the invitation dialog opens over the list; an invitation sent by email is listed there; closing returns to `/students`. _[was ST2, C2, AX5]_
12. **STU-12** — Given pending platform invitations, then an amber "{n} pending invitations" banner shows the first three addresses and opens the read-only list (no revoke: Waiting on the Platform); a new invitation counts at once, and more than the first 50 read as "50+". _[was C2; D-56; Q1/SIS-38]_
13. **STU-13** — Given the invitations can't be read, then the banner reads "Couldn’t load the pending invitations." instead of disappearing. _[D-22]_
14. **STU-14** — Given an admin in Admin mode, when they choose the footer's Invites, then the same invitation dialog opens. _[was S19]_
15. **STU-15** — Given an admin in Admin mode, when they choose Import CSV (button, palette Import Students, or `?import=1`), then "Import Students" opens with "One line per student: email, username, name, country. Everyone in the file needs an account on the platform already: invite new students first.", "Into Course" (the platform's courses; a list that can't be read reads "Couldn’t load the courses." and leaves Import unavailable), CSV Rows, and "Or Pick a CSV File". _[was ST3; D-22]_
16. **STU-16** — Given CSV text, then a header row naming "email" may come in any column order, otherwise columns are email, username, name, country; quotes, doubled quotes, commas and line breaks inside quotes work, blank lines are skipped, a blank username comes from the email's local part, a blank name becomes the username, and the preview reads "{n} rows ready, {m} with errors" with the first five bad lines, each with its reason ("4: not-an-email — not an email address"). _[was ST3; D-111; Q1/SIS-53]_
17. **STU-17** — Given a course and readable rows, when the admin chooses "Import {n} Students", then "What the Learning Platform Said" lists general errors, each refused row and warnings (or "Every row was accepted."), "{n} students imported, {m} refused" counts only rows actually imported, and the box keeps only the refused rows, so Import resends just those and stays unavailable once none is left, and the same file can be picked again. _[was ST4; D-57, D-96; Q1/SIS-25]_
18. **STU-18** — Given someone in the file isn't a member of the platform yet, then the import says that the whole file was refused for that reason and to invite them first; a refusal because automated sign-ups or course-staff rights are off names that reason; nothing was imported, so Import stays available for the same rows. _[D-24, D-57; Q1/SIS-61]_
19. **STU-19** — Given the import dialog, when the admin cancels or presses Escape, then its text, result and course clear and the address returns to `/students`. _[was ST3]_
20. **STU-20** — Given a student, when the admin opens them (list, palette, home's Learners, a group, the gradebook, the term report, or a link), then the name (else username), email, a where-tip and Deactivate head the record under "<platform> › Students › <name>", over the tabs Overview, Record, Enrollment, Grades, Credentials and Guardians; `?tab=` opens a tab, choosing one updates the address without a reload, a reload keeps it, and unsaved Record changes survive switching tabs; leaving the record or reloading asks first (SHELL-38), and User mode shows the stored values. _[was ST5, S10; D-38, D-85]_
21. **STU-21** — Given an admin in Admin mode and the username of a staff member or an admin, then their staff page opens instead; in User mode an admin's Details opens their own record (SHELL-02). _[was ST15]_
22. **STU-22** — Given an unknown username, then "Student Not Found" shows with "Back to Students", no tabs, and nothing else is asked of the platform. _[was ST14, E4; Q1/SIS-28]_
23. **STU-23** — Given the record can't be read for another reason, then the username shows with "Couldn’t load this" and the reason.
24. **STU-24** — Given an admin in User mode, when they open another student's record, then it is read-only with five tabs (no Guardians), no Deactivate, and the breadcrumbs "<platform> › Students › <name>", whose Students crumb opens the read-only Students page (SHELL-17). _[D-62]_
25. **STU-25** — Given a phone, then the record's actions and tabs wrap and nothing scrolls sideways. _[was S26, S27]_
26. **STU-26** — Given an admin in Admin mode, when they choose Deactivate, then "Deactivate this membership?" explains that a deactivated member can't sign in and their record stays unreadable until reactivated, and that a student who leaves keeps the membership with the enrollment status Withdrawn; Cancel sends nothing; confirming shows "Membership deactivated", the button becomes Reactivate and the status Inactive. _[was ST12]_
27. **STU-27** — Given a deactivated membership, when the admin chooses Reactivate, then "Membership reactivated" shows; a refusal of either change says why. _[was ST12]_
28. **STU-28** — Given a deactivated member, then they no longer appear in the directory or anything drawn from it — Students, Staff, the member pickers and the palette — and their record still opens from a link, showing Inactive and Reactivate; while the membership is inactive the platform refuses the record's values, so Overview and Record show that read's failure (FR-021) until Reactivate, in words that say why: "Unreadable while this student is deactivated: reactivate them to read it.", never the permission message. _[D-128]_
29. **STU-29** — Given Overview, then "Summary" shows Status (Active or Inactive), Student ID, Grade Level, Enrollment Status (in words), Homeroom, Date of Birth, Joined and Last Access (with "From the platform analytics; refreshes within an hour"), and "Courses and Contacts" shows the number of this platform's courses, the guardians, Guardian Name and Phone, and Emergency Contact Name and Phone; the school-record values are the record's own under the default fields' keys (SET-34, data-model.md Student record), shown whether or not the field is still defined or active; "—" for blanks. _[was ST6; D-46]_
30. **STU-30** — Given a read behind Overview fails, then the card names the part instead of showing "—" or "0": "Couldn’t load the record", "Couldn’t load the courses", "Couldn’t load the guardians" or "Couldn’t load the last access". _[D-22]_
31. **STU-31** — Given the Record tab, then "The student can read this record too — nothing here is hidden from them.", a where-tip, Personal (Date of Birth, Sex, Primary Language, Nationality, Country of Residence, with country and language names in English) and School Record (one control per active Student Field from Setup, in order, required ones marked, a required choice offering no "None", Grade Level from Setup's grade levels, Enrollment Status in words) show above Save. _[was AX3, C9, ST7, ST18]_
32. **STU-32** — Given changes, when the admin saves, then "Record saved" shows, a reload shows the saved values, a cleared one empty, and fields this save didn't touch keep their values, another admin's change to them since the page opened included; once saved, the form shows the record as the platform now holds it, that change included (FR-061). _[was ST7, C9; D-119]_
33. **STU-33** — Given a required field left empty, or a value the platform refuses, then the SIS names the field by its name and the reason ("Enrollment Status is required.") and nothing else is saved. _[was ST18; D-66; Q1/SIS-34]_
34. **STU-34** — Given no Student Fields, then "No school record fields yet — add them under Setup → Student Fields." links to Setup; definitions that can't be read say so and leave Save unavailable. _[D-59, D-69]_
35. **STU-35** — Given a first save carrying a Country of Residence on a platform without that field, then the field is created first and the record saved.
36. **STU-36** — Given a grade level that isn't among the Grade Level field's choices, then the choices follow Setup's grade levels before the record is saved, keeping the level the record holds when Setup no longer lists it, so its other changes save. _[D-127]_
37. **STU-37** — Given a changed grade level, then the student moves from the old level's cohort group to the new one, changing only their own membership, so another admin's change to either group stays; when the move fails, the message names both cohort groups, so it can be finished under Groups, Save stays available, and the next Save retries the move without resending the record. _[D-59, D-109; Q1/SIS-34]_
38. **STU-38** — Given an admin in User mode, then the record shows as read-only controls, without the note or Save.
39. **STU-39** — Given the record itself can't be read, then "Couldn’t load this" shows in the tab.
40. **STU-40** — Given Enrollment, then a hint and where-tip, Enroll, and a table of this platform's enrollments: Course (linking to it, with the enrollment mode in words), Term, Since, Status (Enrolled or Dropped), Grade (letter, percent, Passing), Progress and, on enrolled rows, "Drop ↗", which opens the learning platform's membership page in a new tab ("Dropping a student needs the instructor dashboard on the learning platform"). _[was ST8; D-46, D-58, D-100; Q1/SIS-8]_
41. **STU-41** — Given pending course invitations for the student, then "{n} invitations pending:" lists the courses.
42. **STU-42** — Given Enroll, then "Enroll in a Course" offers the platform's courses the student isn't active in; Enroll shows "Enrolled" and the table shows the course without a reload; a refusal keeps the dialog open with its reason. _[D-37; Q1/SIS-14]_
43. **STU-43** — Given no enrollments, then "No courses yet." shows; a part that can't be read says so ("Couldn’t load the pending course invitations."). _[D-22]_
44. **STU-44** — Given Grades, then a hint and where-tip, a Term select (with terms in Setup; it starts on the current term — the first term in Setup's order whose dates hold today, else the latest term already begun, else All Terms) with All Terms, and a "Term GPA" card (two decimals or "—"; "{credits} credits counted" in the singular for one; each course left out, named with why — no credits, no grade yet, no letter for its grade on the course's cutoffs, or a letter the GPA scale doesn't list (letters match ignoring case); and how it is computed) show above one row per active enrollment in the term: Course, Credits, Grade %, Letter, Passing or Not Passing, and Details, which lists each graded assignment with its score. Under All Terms the rows are every active enrollment on this platform and the card counts them all. _[was ST9; D-46, D-101, D-102; Q1/SIS-11, Q1/SIS-48]_
45. **STU-45** — Given courses the school placed in a past term, then they keep that term and their credits here, for the admin and the student alike; courses placed in no term show only under All Terms; with no Setup there is no Term select and the GPA reads "—". _[D-36]_
46. **STU-46** — Given the rows, then the loading indicator holds until every row's progress has answered, after a term change too, and no row shows a placeholder; a row whose progress the learning platform refuses reads "Not Available"; a reload or tab switch returns to the current term. _[D-81]_
47. **STU-47** — Given Credentials, then a hint, a where-tip, Issue Credential and every credential the student holds show — name and id, course, issued, expires, and Valid, Revoked or Expired (once its expiry time has passed; a revoked one stays Revoked) — with Revoke on valid ones; "No credentials issued yet." when none. _[was CR3; D-13, D-25]_
48. **STU-48** — Given Issue Credential, then "Issue a Credential" opens clean with every credential of the platform (none defined says so), a course and a note; Issue shows "Credential issued" and the list refreshes; a credential the student already holds valid is reported as already issued and nothing is sent, while a revoked or expired one may be issued again. _[was ST11; D-25, D-30; Q1/SIS-52]_
49. **STU-49** — Given Revoke, then "Revoke “<name>”?" says the credential stays on record as revoked with the reason, offers Reason (blank sends "Revoked by the school"), and on confirming shows "Credential Revoked" and marks the row Revoked; a failure keeps the dialog open; a cancelled reason doesn't return next time. _[was CR3; D-30; Q1/SIS-39]_
50. **STU-50** — Given Guardians (admin in Admin mode only), then the hint "A guardian is a platform user who receives copies of the student’s notifications. Invite them to the platform first.", "Pick the guardian’s account" (any member but the student), Add Guardian, and each guardian's avatar, name, email and what they receive, in the platform's words for its events ("Receives nothing" for a guardian added without any), show; Add Guardian subscribes the guardian to every event the platform offers its watchers and shows "Guardian added", and picking someone who receives nothing subscribes them. _[was ST10; D-60]_
51. **STU-51** — Given a guardian, when the admin chooses Remove Guardian, then the SIS asks first, then shows "Guardian removed". _[was ST10; D-60]_
52. **STU-52** — Given guardians that can't be read, then "Couldn’t load this" shows with no picker or Add Guardian; adding never makes a second guardian group for the same student: before it makes one, the SIS reads the watched groups again to the end and adds to one found then. _[was ST16; D-60; Q1/SIS-18]_
53. **STU-53** — Given an admin in User mode, or the student, then there is no Guardians tab, and `?tab=guardians` opens Overview; guardians have no view of their own (Waiting on the Platform). _[was M6]_
54. **STU-54** — Given a student whose id the platform doesn't give (their membership and directory rows come without it; with no membership row they are Student Not Found, STU-22), when an admin opens their Enrollment or Grades tab, then the tab says this student's courses can't be read, and never shows the admin's own courses or grades. _[D-92; Q1/SIS-7]_

---

### User Story 5 - Run the school's courses (Priority: P2)

An admin finds the platform's courses, places each in the school's term, subject, room and
period, manages its roster and teachers, and corrects grades in its gradebook. A course is one
course run on the learning platform.

**Why this priority**: courses carry enrollment and grades; most of the school's work happens here.

**Independent Test**: as the test admin, open the seeded course and walk Roster, Gradebook and
Settings, undoing every change; Enroll, Import and Add Teacher are simulated, since the SIS can't
drop an enrollment (FR-052).

**Acceptance Scenarios**:

1. **CRS-01** — Given an admin in Admin mode, when they open Courses (sidebar, palette, or "View All" on home), then the loading indicator shows until the courses and the school data have answered; then "Courses" shows with the number of courses (the whole list, whatever the search and filters), "Each course is one run on the learning platform, with its term, subject, room and period set here", and the where-tip "Courses are created in Studio for this platform’s organization and placed in terms here, with their subject, room and period." _[was C3; D-35]_
2. **CRS-02** — Given the platform's catalog and the school's own placements, then the list holds every course the platform's catalog search lists for this platform, never another organization's, with no date rule of the SIS's own, plus every course the school has placed in a term — so past terms, courses whose enrollment has closed and hidden courses the school placed stay listed — all on one page, each once though the search repeats one across its pages (Waiting on the Platform: List order), newest term first by its start, then by name in the browser's alphabetical order, with courses outside any term last; the line "A course shows here once the catalog lists it or it is placed in a term." says why one may be missing. _[was C3; D-36; Q1/SIS-43]_
3. **CRS-03** — Given the list, then each row shows Course (its name, linking to it, over "NUMBER · run"), Term, Subject, Grade Level, Schedule ("Period · Room · Mon Wed Fri"), Credits ("3 · 30 seats", "1 seat" for one) and Dates ("start – end", or "Self-paced"), with "—" for anything unset: Schedule joins only the parts that are set ("Room 101 · Mon Wed"), Credits keeps the seats beside an unset credit ("— · 30 seats"), Dates puts "—" for a missing day ("Feb 1, 2099 – —"), and "Self-paced" replaces the dates whenever the course run is self-paced. _[was CO7; D-36, D-101, D-113; Q1/SIS-9, Q1/SIS-48]_
4. **CRS-04** — Given the list, when the admin types in "Search courses…", then it narrows at once by name, course id or number, ignoring case, and "No course matches" shows when nothing does. _[was CO1]_
5. **CRS-05** — Given a school with terms, subjects or grade levels, when the admin picks one in its filter ("All Terms", "All Subjects", "All Grade Levels"), then only courses placed in it remain; each filter shows only when the school has such values, and a value just saved in Setup shows in its filter without a reload (FR-064). _[was CO2]_
6. **CRS-06** — Given no current course, then "No courses yet" says courses are created in Studio and appear here once the platform lists them; a search or filter with no match reads "No course matches". _[was CO1; D-35]_
7. **CRS-07** — Given the courses or the school data can't be read, then "Couldn’t load this" shows with the reason.
8. **CRS-08** — Given the Courses page, then it offers no way to create a course, because the rerun waits on the platform (Waiting on the Platform); `/courses?new=1` shows the list. _[was CO10, CO11, CO19; D-35]_
9. **CRS-09** — Given a search or filters, when the admin reloads, then they reset.
10. **CRS-10** — Given a phone, then the list shows Course and Term only, the filters sit two to a row, and nothing scrolls sideways. _[was S6]_
11. **CRS-11** — Given an admin, when they open a course (from the list, the palette, home, a staff member's Courses Taught, or a student's Enrollment or Grades tab), then the header shows its name, "NUMBER · run · Term" and the where-tip "Content and graded assignments are authored in Studio; the roster and the scores come from the learning platform; the course’s term, subject and room are set here."; an ended course no longer in the list still opens with its name from the learning platform. _[was C4]_
12. **CRS-12** — Given any course page, when anyone chooses "Open in the Learning Platform", then the course opens in a new tab through the sign-in app, which signs them in to the learning platform on this platform — asking only when it holds no session for them — and lands on the course. _[was CO3, M5; D-02]_
13. **CRS-13** — Given an admin in Admin mode, then "Instructor Dashboard" opens the learning platform's instructor dashboard for the course in a new tab; nobody else sees it. _[was CO3, M5]_
14. **CRS-14** — Given an admin in Admin mode, then the course shows the tabs Roster, Gradebook and Settings; choosing one updates the address without a reload, a reload keeps it, an unknown tab shows Roster, and unsaved Settings changes survive a tab switch. _[was C4; D-38]_
15. **CRS-15** — Given a course the learning platform doesn't know — no row in the list, and its course metadata answering 404 (or 400 for an id that isn't one) — then "Course Not Found" shows with "Nothing on this platform matches this link. It may have been removed." and "Back to Courses", and no tools. _[was E4; Q1/SIS-27]_
16. **CRS-16** — Given the course can't be read for another reason, then its id shows with "Couldn’t load this" and the reason.
17. **CRS-17** — Given a course page, then the breadcrumbs read "Courses › <name>".
18. **CRS-18** — Given the Roster tab, then each learner shows avatar and name (linking to their record), email, enrollment mode in words (Audit, Verified, …) and last login, the learning platform's last sign-in as "3 days ago" ("—" when none), all on one page under "{n} learners enrolled" ("1 learner enrolled" for one), which counts the whole roster whatever the search. _[was CO4, C4; D-100, D-101; Q1/SIS-47]_
19. **CRS-19** — Given the roster, when the admin types in "Search the roster…", then it narrows by username, name or email ("No learner matches"); an empty roster reads "No learners enrolled yet." _[was CO4; Q1/OK-13]_
20. **CRS-20** — Given a roster with learners, when the admin chooses Export CSV, then the whole roster downloads with the columns username, name, email, mode and last_login, the mode as the platform's code and the last login as the learning platform's own date and time, whatever the search; a cell that starts with =, +, -, @, a tab or a return gets a leading ', so a spreadsheet reads it as text. _[was CO4; D-117]_
21. **CRS-21** — Given the roster, when the admin chooses "Email the Roster", then Messages opens with this course picked; the page is in the build before US12 tests the rest of it. _[was CO4; D-02]_
22. **CRS-22** — Given the roster, when the admin picks a member in "Pick a member to enroll" — any active member whose username or email matches what they type — and chooses Enroll, then a course invitation enrolls them in the course's default mode, "{username} enrolled" shows, the picker clears and the learner appears in the roster without a reload; a refusal says why. _[D-37; Q1/SIS-14]_
23. **CRS-23** — Given the roster can't be read, then "Couldn’t load this" shows.
24. **CRS-24** — Given the roster, when the admin chooses Import CSV, then "Import Students" opens for this course, says everyone needs an account already, and turns pasted or chosen CSV lines (email, username, name, country; header optional) into "{n} rows ready, {e} with errors" with the first five bad lines, each with its reason, as STU-16 does. _[D-111]_
25. **CRS-25** — Given rows ready, when the admin chooses "Import {n} Students", then "What the Learning Platform Said" lists general errors, each refused row and any warnings (or "Every row was accepted."), "{n} students imported, {r} refused" shows, the roster refreshes and the dialog stays open, keeping only the refused rows as STU-17 does; one unknown email refuses the whole file, as the dialog warns beforehand. _[D-96]_
26. **CRS-26** — Given the Gradebook tab, then a grid shows 50 learners at a time: the learner (fixed while scrolling sideways; name linking to the record, username below, and the username once when there is no name), the total (percent and letter), and one column per graded assignment (short label, full name on hover) holding "earned/possible" with its percent, or "—" when not attempted; each score is a button in the tab order, opened with Enter and named "{learner} · {assignment} · {score}"; an assignment's full name is in each of its scores' names, in the editor's heading and on hover over its column. _[was CO5; D-99, D-110; Q1/SIS-24, Q1/SIS-55]_
27. **CRS-27** — Given the grid, when the admin types in "Find a learner…", then the grid reloads from its first page with matching learners ("No learner matches"; "No learners in the gradebook yet." when empty) above "{matched} of {total} learners" — those matching the search, of the course's learners, not a page's range as STU-05's — with Previous and Next moving 50 at a time. _[was CO5; D-20]_
28. **CRS-28** — Given a platform without the gradebook, then "Gradebook API not enabled" and "This platform does not expose the gradebook API, so grades can’t be shown or changed here." show, with no other gradebook to fall back on; a refusal for any other reason names that reason; any other failure reads "Couldn’t load this". _[was CO5; D-24]_
29. **CRS-29** — Given frozen grades, then a "Grades Frozen" label shows with "The learning platform has frozen this course’s grades, so they can’t change here.", and no score opens for editing. _[D-40]_
30. **CRS-30** — Given a gradebook that can change, then "Click a score to override it with a reason; totals and letters are the learning platform’s." shows; it hides when grades can't change. _[D-40]_
31. **CRS-31** — Given the grid, when the admin selects a score, then an editor opens with the learner and the assignment, Earned and Possible (filled from the cell), Reason ("Why this grade changes"), History, Cancel and Save; an unattempted score, which the learning platform reports as 0 of 0, opens with Earned and Possible empty and shows CRS-32's rule only once something is typed; both take decimals. _[was C5; D-40]_
32. **CRS-32** — Given the editor, when Earned or Possible is empty, Possible is not above 0, or Earned falls outside 0 to Possible, then "Earned runs from 0 to Possible, and Possible is above 0." shows and Save stays unavailable; nothing is sent. _[was CO14; Q1/SIS-33]_
33. **CRS-33** — Given valid values, when the admin saves, then the override goes to the learning platform with the reason (or "Changed in ibl.ai/sis"), a message says it was sent and shows once the learning platform applies it, the editor closes, and the grid and History reload with what the learning platform holds; the SIS doesn't wait for the override to apply. _[was C5; D-41]_
34. **CRS-34** — Given the learning platform refuses the override, then its reason (or "The learning platform refused this grade.") shows, no success shows, and the editor stays open; any other failure names its reason. _[was CO15]_
35. **CRS-35** — Given the editor, when the admin opens History, then each override shows "earned/possible", its own date and time, who made it and its reason; "No overrides yet." when there are none; while it loads, the loading indicator shows alone. _[was C5, CO16; D-81]_
36. **CRS-36** — Given the editor, when the admin cancels or clicks outside, then it closes and drops what was typed.
37. **CRS-37** — Given the Settings tab, then four cards show — Term and Dates, Course, Teachers, Grading Policy — each saving on its own and keeping the others' unsaved changes, over "Dates and the grading policy live on the course run in Studio; teachers are course roles on the learning platform; the rest is the school’s own data." _[was C4]_
38. **CRS-38** — Given Term and Dates, then Start, End, Enrollment Start and Enrollment End show the stored days, with Self-Paced (saved with the dates, which stay as they are: a self-paced run keeps its days in Studio) and Save; "Use a term’s dates…" fills Start and End from a term without saving, and a reload, once the person chooses Leave (SHELL-38), discards it. _[was CO6]_
39. **CRS-39** — Given Term and Dates, when the admin saves, then unchanged days go back exactly as stored, a changed start means the start of that day and a changed end the end of that day, an emptied date is cleared, and "Saved" shows, all held after a reload; an empty Start ("A course needs a start date."), or an end before its start (or an enrollment end before the enrollment start), keeps Save unavailable and says why; Studio's other rules, such as an enrollment ending after the course, come back as its refusal with the reason (ERR-07). _[was CO17; D-42; Q1/SIS-51, Q1/OK-12]_
40. **CRS-40** — Given the Course card, then Term, Subject, Grade Level, Period and Room (each offering "None"), Credits (in halves), Seats (the school's own number, shown in the list: nothing is checked against it, nor against the room's Capacity) and Meeting Days Mon–Sun (a group named "Meeting Days") show the stored values, after a reload too, and for a course no longer in the list too. _[was CO7, CO12; D-43, D-110; Q1/SIS-3, Q1/SIS-55]_
41. **CRS-41** — Given the Course card, when the admin saves, then the school data is read again and only this course's placement is written into it, so another admin's change to another course stays; if another admin changed this course's placement meanwhile, "Someone else changed this course meanwhile — reload and try again." shows, nothing is saved, the admin's changes stay on screen, and Reload shows the other change, as SET-25 does; otherwise "Saved" shows, the list reflects it at once, and a reload keeps it, a None or an unticked day included; 0 credits or seats are kept, and a negative number, credits between halves or seats that aren't whole are refused with a reason. _[was CO7; D-43, D-63, D-124; Q1/OK-11]_
42. **CRS-42** — Given the school data can't be read, or is a newer version than this SIS knows, then the Course card says so and offers no Save; with no school data at all it reads "Set up the school first to place this course in a term." with a link to Setup, and shows no fields and no Save. _[D-43]_
43. **CRS-43** — Given the Teachers card, then "Course Staff" and "Course Instructors" list each person's name and email ("—" when none) under "Course staff on the learning platform. Adding a teacher also enrolls them."; each list fails on its own with "Couldn’t load this". _[was C4]_
44. **CRS-44** — Given the Teachers card, when the admin picks a member in "Pick a member" and chooses Add Teacher, then they get the course staff role (Course Instructors are made on the learning platform), "Teacher added" shows, the picker clears, and both lists and the roster refresh; a refusal reads "The learning platform refused the role change". _[was CO8; D-44]_
45. **CRS-45** — Given a teacher, when the admin chooses Remove Teacher, then "Remove {name} from this course?" asks, with "They lose their course role here; their account and their other courses stay."; confirming removes the role of the list they sit in, leaving them enrolled and on the roster (Waiting on the Platform: Drop), and shows "Teacher removed"; Cancel sends nothing; a failure keeps the dialog open with its reason; a teacher without an email can be removed too. _[was CO8, CO13; D-44]_
46. **CRS-46** — Given the Grading Policy card, then each assignment type shows its name, Count, Drop, Weight % and Remove; "Weights total {n}%" (quiet at 100, red otherwise); Add Type; Letter Cutoffs with Add Letter and a Remove per cutoff; and Save; every input is named for assistive technology. _[was CO9, AX11; D-45; Q1/SIS-35, Q1/SIS-55]_
47. **CRS-47** — Given the policy breaks a rule, then Save stays unavailable and each broken rule shows beside the row it concerns (FR-060): "Every assignment type needs a name.", "Count is a whole number of at least 1.", "Drop is a whole number below Count.", "Each weight runs from 0 to 100.", "Each letter appears once among the cutoffs.", "Each cutoff runs from 0 to 100.", "Each cutoff is lower than the one before it.", or the red total when the weights don't make 100 (a weight may carry decimals, and a total that makes 100 when rounded to two decimals passes, as 33.3, 33.3 and 33.4 do). _[was CO18; D-45, D-66; Q1/SIS-35]_
48. **CRS-48** — Given the policy, when the admin adds or removes a type or a cutoff and reloads without saving, choosing Leave when asked (SHELL-38), then nothing changed; Save stores it with "Saved", and a reload keeps it, a removed type or cutoff gone. _[was CO9; D-45]_
49. **CRS-49** — Given a phone, then the tabs wrap, the roster hides emails, the gradebook scrolls sideways inside its card with the learner fixed, and the Settings cards stack. _[was S26]_
50. **CRS-50** — Given a course neither the catalog lists nor the school has placed (one just made in Studio, say), when the admin opens it from a link, then its name comes from the learning platform and its Course card opens empty, ready to place it in a term; once placed it joins the list. _[D-36, D-43]_

---

### User Story 6 - Set up the school (Priority: P2)

An admin types in the school's own data — address and GPA scale, school years and terms, grade
levels with their cohort groups, periods, rooms, subjects and the fields of the student record —
that courses, records and grades build on.

**Why this priority**: terms, levels and fields shape every course and record.

**Independent Test**: as the test admin, add, save, reload and remove a row on every Setup tab, and
add, toggle and delete a Student Field.

**Acceptance Scenarios**:

1. **SET-01** — Given an admin in Admin mode, when they open Setup (its sidebar row under a divider, palette Go To, or home's "Set Up the School"), then the School tab opens under "<platform> › Setup". _[was S6]_
2. **SET-02** — Given `?tab=school|terms|levels|periods|rooms|subjects|fields` — School (the School and GPA Scale cards under one Save), Year & Terms (School Years above Terms), Grade Levels, Periods, Rooms, Subjects and Student Fields — then that tab opens (an unknown value opens School); choosing a tab updates the address without a reload, also offline; a reload keeps it; the tab list never widens the page. _[was SU1, SU18]_
3. **SET-03** — Given unsaved changes, then they survive switching tabs and saving the other list on the same tab. _[D-38; Q1/SIS-4, Q1/SIS-5]_
4. **SET-04** — Given an admin in User mode, or a member, when they open Setup, or switch to User mode on it, then they land on home; Setup isn't in their sidebar or palette. _[was S4, M3]_
5. **SET-05** — Given Setup, then the loading indicator shows until the school data has answered; then "Setup", the where-tip "Everything here is typed in: years and terms, grade levels, periods, rooms, subjects and the record fields. Nothing comes from another app." and the description show.
6. **SET-06** — Given the school data can't be read, then "Couldn’t load this" shows with the reason and Try Again; school data in a newer format reads "The school data on this platform is in a newer format than this app understands.", on Setup and on home alike; Setup then shows only that message with Try Again and no tabs, so nothing is written. _[D-53, D-68; Q1/SIS-26]_
7. **SET-07** — Given a new platform, then every list reads "Nothing here yet — add a row." across its whole width, the School fields are empty, and the GPA scale shows A 4, B 3, C 2, D 1 and F 0 until saved: the first School save stores it, and the term GPA uses it until then (STU-44, GRD-08). _[D-112; Q1/SIS-54]_
8. **SET-08** — Given School, then "School" holds Address, Phone and Time Zone, each free text, under "The school’s address, phone and time zone, kept with the school data.", which promises no more than it does. _[was SU2; D-70]_
9. **SET-09** — Given School or GPA Scale changed, then Save becomes available; saving shows "Saved", a reload keeps the values, and a cleared value stays cleared; when another admin saved School or the GPA scale meanwhile, "Someone else changed the school details meanwhile — reload and try again." shows, nothing is saved, and the changes stay on screen, as SET-25 does. _[was SU2, SU14; D-63; Q1/SIS-2]_
10. **SET-10** — Given GPA Scale ("Points per letter grade, used for the term GPA."), then each letter has Letter, Points (to two decimals, from 0 to 100 so a 100-point scale fits too) and Remove, with Add Letter. _[was SU14; D-125]_
11. **SET-11** — Given an invalid scale, then Save stays unavailable and each problem is named beside its row: "Keep at least one letter on the GPA scale.", "Every row on the GPA scale needs a letter.", "Each letter can appear only once on the GPA scale.", "GPA points run from 0 to 100." or "GPA points take at most two decimals." _[was SU17; D-66, D-125; Q1/SIS-2]_
12. **SET-12** — Given a valid scale saved, then its letters are kept trimmed and in capitals, and removed letters stay gone after a reload. _[was SU14; Q1/SIS-2]_
13. **SET-13** — Given School Years ("A school year holds its terms."), when the admin adds a year with its Start and End, saves, reloads and removes it, then each step holds; years, terms, periods, rooms and subjects keep the order they were added in, in Setup and in every select drawn from them. _[was C1]_
14. **SET-14** — Given a year that terms belong to, saved or not, when the admin removes it, then "Terms still belong to “{name}”: move them to another year or remove them first." shows and the row stays. _[was SU16]_
15. **SET-15** — Given Terms ("Terms belong to a year; a course is one run for one term."), then each term has Term, Year (saved years only, no "None"), Start and End; a new term starts on the first year listed; a term may fall outside its year's dates, and terms, like periods, may overlap; a term saves, survives a reload and is removed again. _[was SU3; D-66]_
16. **SET-16** — Given a year, term or period that ends before it starts, then "“{name}” ends before it starts." shows and Save stays unavailable; the same day, or for a period the same time, is allowed. _[was SU17; Q1/SIS-32]_
17. **SET-17** — Given a term, period, room or subject that courses use, when the admin removes it, then a line under the list names those courses before the change is saved ("Algebra I, Biology and 3 more courses use “Fall”."), with no further step; once it is, they stay listed and read "—" for it. _[D-64]_
18. **SET-18** — Given Grade Levels ("Each level can have a cohort group; a student’s record moves them between groups."), then each level has Level, Order, and its cohort group linking to that group, or Create Cohort Group, under one header per column. _[was SU4; D-69, D-112; Q1/SIS-54]_
19. **SET-19** — Given a level and no other unsaved change in the list, when the admin chooses Create Cohort Group, then "<level> cohort" is created and linked in one step, and the message says so; a name another group has is refused before anything is sent, as New Group refuses it (D-114), and linking an existing group to a level is out of scope; with other unsaved changes the SIS asks to save them first; a failed link removes the new group again; when that fails too, the message says "<level> cohort" is left under Groups, unlinked. _[was SU4; D-65, D-114]_
20. **SET-20** — Given a level with a cohort group, when the admin removes it, then "The cohort group of “{name}” stays on the platform: delete it under Groups if nobody needs it." shows; removing or renaming a level that students hold says their records keep the old value, which stays theirs until the admin picks another, their other changes still saving (STU-36). _[was SU16; D-64, D-127]_
21. **SET-21** — Given levels saved out of order, then they list by order and keep saving after a reload; a blank order sorts first, and equal orders keep the order they were added in; every other grade-level choice — a record's, the course filters, the Course card, the Grade Level field's choices — lists them in the same order. _[was SU13; D-94; Q1/SIS-1, Q1/SIS-12]_
22. **SET-22** — Given Periods ("The bell schedule: a course meets in one period."), Rooms ("Where courses meet.") and Subjects ("Subjects a course is filed under."), then each saves, survives a reload and is removed again; a room's Capacity takes "a whole number from 1 to 100,000". _[was SU5, SU6, SU7, SU17; Q1/SIS-32]_
23. **SET-23** — Given a list, then Save is available only when it changed, every required cell holds text and no problem shows; adding and removing a blank row leaves it unchanged; Remove changes nothing until Save. _[was SU11]_
24. **SET-24** — Given several problems, then each is named, blank required cells included; every cell is trimmed, and a name already in the list (ignoring case; a term's in any year) or longer than 100 characters is a problem too; a list the first SIS stored with such names shows each problem as it opens, and its Save stays unavailable until they are fixed (SET-23). _[D-66, D-93; Q1/SIS-32]_
25. **SET-25** — Given a list another admin changed since it was opened, when the admin saves, then "Someone else changed this list meanwhile — reload and try again." shows, nothing is saved, their changes stay on screen, and Reload shows the other change. _[was SU12; D-63]_
26. **SET-26** — Given two admins saving different lists, then both saves stand.
27. **SET-27** — Given no network, when the admin saves, then "No connection to the server." shows and the changes stay for another try. _[D-53]_
28. **SET-28** — Given Student Fields, then "The fields of the student record. Seed the defaults, or add your own." heads a table of Name, Key, Type (Text, Number, Date, Choice List, Checkbox), Choices, Required, Active and Delete, in display order; "No fields yet." when none; "Couldn’t load this" on failure. _[was SU9, SU15; Q1/SIS-47]_
29. **SET-29** — Given a field, when the admin toggles Required or Active, then it saves at once, waiting while in flight (FR-063), and a refusal leaves it as it was with the reason; Required marks and enforces the field on the student record, so a record without a value names it on its next Save (STU-33); Active off takes it off the record form; both hold after a reload.
30. **SET-30** — Given a field, when the admin chooses Delete, then "Delete “{name}”?" (the name as listed) says "Every student’s value for this field is deleted with it, and adding the field again doesn’t bring them back.", which is what the platform does (its stored values are deleted with the field); confirming shows "Field deleted"; a failure keeps the dialog open; a default field may be deleted too: without Grade Level a record's save moves no cohort, and Country of Residence comes back with the next record save that carries one (STU-35). _[was SU9; Q1/OK-6; D-129]_
31. **SET-31** — Given the Add form, when the admin enters a Name, then the Key fills in lowercase with underscores and without accents ("Préférence" → "preference"), and a Key the admin types follows the same rule, every run of other characters, underscores among them, becoming one "_" and none at either end ("__my__key" → "my_key"), Type and Required are set, Choices ("Comma-separated choices") appear for a Choice List, and Add Field shows "Field “{name}” added". _[was SU9, SU15; D-95; Q1/SIS-37]_
32. **SET-32** — Given a Name that yields no key (in Chinese, say) and no Key typed, then the SIS asks for a key; a key or a name already taken is refused before anything is sent ("A field with the key “{key}” already exists."). _[D-67, D-95; Q1/SIS-37]_
33. **SET-33** — Given a field, then only Required and Active change from Setup after it is created: its name, key, type and choices stay, and a field to change is deleted and added again, its stored values lost with it (SET-30); Grade Level's choices alone also change, when a record's save sets them to Setup's grade levels (STU-36).
34. **SET-34** — Given Seed Defaults, then the missing defaults are added, in this order — Student ID (text), Grade Level (a choice list of Setup's grade levels, empty until one exists) and Enrollment Status (a choice list: Active, Withdrawn, Graduated, Transferred), the three required; then, optional and text, Homeroom, Guardian Name, Guardian Relationship, Guardian Phone, Guardian Email, Emergency Contact Name, Emergency Contact Phone, Medical Notes and Country of Residence — with "{n} fields added", or "Every default field already exists". _[was SU8]_
35. **SET-35** — Given Export, then "student-fields.csv" downloads; given Import, a CSV or JSON file adds its fields ("Fields imported"), and the same file can be imported again; the file's format, and what an import does with a key that exists, a bad row or an unknown type, are the platform's (contracts/platform-endpoints.md), and a refusal shows with its reason. _[was SU10; D-67; Q1/SIS-25, Q1/OK-14]_
36. **SET-36** — Given a phone, then the tabs wrap, lists scroll inside their frames, and the Add form stacks. _[was S6, S25]_

---

### User Story 7 - A student uses the SIS (Priority: P2)

A student — or any member who isn't an admin — sees their own courses, standing, credentials,
record and notifications, and nothing of anyone else's. An admin in User mode sees the same.

**Why this priority**: the second audience of every school; the pages are few but every student uses
them.

**Independent Test**: as the test student, walk home, Courses, the seeded course, Details and the
inbox, and try every admin address.

**Acceptance Scenarios**:

1. **MEM-01** — Given a student, when home opens, then the loading indicator holds until their courses, progress and credentials have answered; then a welcome fitting a student, "My Courses" — this platform's active courses only, each with Course (linking to it), Term (hidden on phones), Grade (letter, percent, Passing) and Progress — and "My Credentials" show. _[was M1, M4; D-12, D-46; Q1/SIS-8]_
2. **MEM-02** — Given a course's progress failing, then its row says it couldn't be read, and no row shows a placeholder while progress loads; enrollments that can't be read show "Couldn’t load this"; no enrollments read "No courses yet." _[D-22, D-81]_
3. **MEM-03** — Given My Credentials, then five a page show Credential, Course (hidden on phones), Issued and Valid, Revoked or Expired, with "1–5 of N credentials", Previous and Next, and "Open My Credentials" to their record's Credentials tab; "No credentials issued yet." when none. _[was M1, M2; D-13]_
4. **MEM-04** — Given Courses, then "The courses you are enrolled in" shows the same table, with no search, filters or count. _[was M4]_
5. **MEM-05** — Given one of their courses, when they open it, then "My Standing" shows Grade, Letter, Status (Passing or Not Passing), Completion, Certificate (its status in words, linking to it when one exists) and Ends, over "Graded Work" with each assignment's score ("No graded work yet." when none), and "Open in the Learning Platform"; there are no tabs; progress that answers with nothing reads "Couldn’t load this". _[was M5; D-22, D-100; Q1/SIS-47]_
6. **MEM-06** — Given a course they aren't enrolled in, when they open its link, then the page says they aren't enrolled in it. _[D-22]_
7. **MEM-07** — Given Details, then their own record opens read-only with five tabs (no Guardians): Overview without Last Access or guardians; Record showing each stored value under its field's name (enrollment status in words, or a message when nothing is stored); Enrollment, Grades and Credentials without any action. _[was M2, M6; D-59]_
8. **MEM-08** — Given any admin address, or another member's record, then they land on home. _[was M3, M8]_
9. **MEM-09** — Given the palette, then it offers Home, Courses and Details and finds their own courses; the profile menu has no Account. _[was M7]_
10. **MEM-10** — Given notifications, then the bell and the inbox show their own, with no Alerts and no New Notification. _[was M9, M10]_
11. **MEM-11** — Given a platform that asks members onboarding questions they haven't answered, then the member form comes first (User Story 15).
12. **MEM-12** — Given a phone, then home stacks and every page fits without sideways scrolling. _[was S27]_

---

### User Story 8 - Use the SIS on a phone and with assistive technology (Priority: P2)

Everyone gets the same SIS on a phone as on a desktop, and with a screen reader or a keyboard
alone. For now the SIS is in English only.

**Why this priority**: it decides whether the rest is usable at all for many people.

**Independent Test**: open every page at phone width, with the browser and the test student's
profile set to another language; run the accessibility check on every page and dialog.

**Acceptance Scenarios**:

1. **X-01** — Given a phone 320 or 412 px wide, when any page opens, then nothing scrolls sideways; wide tables scroll inside their own frame. _[was S6, S28; Q1/OK-2]_
2. **X-02** — Given a phone, then the sidebar is a sheet, the User/Admin switch lives in it, and no language select shows anywhere. _[was S25]_
3. **LANG-08** — Given any language in the person's browser or profile, then every page is in English; no page says "tenant", "pupil", "section", "class period" or "Skills AI"; labels use Title Case and every apostrophe is typographic. _[D-80, D-107]_
4. **A11Y-01** — Given every page, every tab of a page, every dialog and the palette, then an automated check finds no WCAG 2.1 AA violation, muted text included. _[was AX1–AX11; D-73; Q1/SIS-55]_
5. **A11Y-02** — Given any control, then it has a name for assistive technology; help tips are named for what they explain; inputs in repeated rows are named by row. _[D-08, D-45]_
6. **A11Y-03** — Given an open dialog, then the page behind it is hidden from assistive technology, and focus returns to where it was when the dialog closes, or to the page's heading when its action removed that or left the page, as soon as the heading shows; a control that removes its own row without a dialog sends focus to the same control on the next row, else the previous one, else the list's heading. _[D-116]_
7. **A11Y-04** — Given a keyboard alone, then every action can be reached and done; its test walks each story's Independent Test by keyboard alone, the main tasks SC-005 names.
8. **X-03** — Given any width — 320 px, 412 px or a desktop — when any page or tab loads, then the loading indicator sits within 1 px of the middle of the visible part of what is loading — inside the viewport, below the top bar — so the page's never sits below the fold, and a home analytics place wholly below the fold centres its own in the place. _[D-91]_
9. **A11Y-05** — Given any page, then the browser tab reads "{page} · ibl.ai/sis", {page} being the page's heading as shown — a record's, a course's or a group's name ("Jo Rivera · ibl.ai/sis"; the username or course id when that heads it), a not-found heading ("Student Not Found"), the platform's name on the preview, the step's title in onboarding — the same on every tab and with a notification open, the section's name ("Students") while a name loads, and "Error 404 · ibl.ai/sis" on an error page. _[D-89; Q1/SHARED-10]_
10. **A11Y-06** — Given a name that starts with an emoji or a combined letter ("🎓 Club", "Ñandú"), then the SIS's own avatars' initials are whole characters, never half of one; the avatar menu's and the Profile dialog's too, once the SIS takes the SDK release that fixes them (T114; Follow-ups Outside This Feature: Avatar menu). _[D-90; Q1/SHARED-12]_

---

### User Story 9 - Manage staff (Priority: P3)

An admin sees the platform's admins and teachers, invites staff, makes a member an admin or
removes the role, and sees which courses a person teaches.

**Why this priority**: staff change rarely; most of it is reading.

**Independent Test**: as the test admin, open Staff, promote the second test admin's account and
demote it again, and check the courses a teacher holds.

**Acceptance Scenarios**:

1. **STF-01** — Given an admin in Admin mode, when they open Staff (sidebar, palette, a staff page's breadcrumb or "Back to Staff"), then "Staff", the where-tip "Staff are members of the platform with the admin flag. Invite them here, then make them an admin from their staff page.", "Teachers and administrators of the platform", Invite Staff and a search show. _[was S1, SF1; D-107; Q1/SIS-45]_
2. **STF-02** — Given the search, then matches by username or email list only admins and staff; "No staff member matches" when none do. _[was SF1, ST17]_
3. **STF-03** — Given the list, then each row shows Name (linking to their staff page), Email, Role ("Admin" or "Teacher") and Joined; "No staff yet", shown only when no member is staff, says "Invite a staff member to the platform; teachers are platform admins in this version."; a page that other members fill reads "No staff on this page" above the pager. _[was SF1; D-104; Q1/SIS-21]_
4. **STF-04** — Given the staff can't be read, then "Couldn’t load this" shows with the reason.
5. **STF-05** — Given an admin in User mode, then there is no Invite Staff and `?invite=1` opens nothing; a member lands on home. _[was M8; D-14]_
6. **STF-06** — Given a phone, then only Name and Role show. _[was S6]_
7. **STF-07** — Given Invite Staff (button, palette Create, or `?invite=1`), then the invitation dialog opens and says the person joins as a member, to be made an admin from their staff page once they've joined; closing returns to `/staff`. _[was SF2; D-105; Q1/SIS-10]_
8. **STF-08** — Given a staff member, when the admin opens them, then their name, email, a where-tip saying the teacher role can't be changed here, breadcrumbs "<platform> › Staff › <name>" and Make Admin or Remove Admin (not on their own page) show above "Roles" — Platform Admin, Teacher, Active and Joined — with "In this version teachers are platform admins; the Teacher role prepares the next one." and "The teacher role can’t be changed here yet." _[was SF3, SF4; D-61; Q1/SIS-22]_
9. **STF-09** — Given another member's staff page, when the admin chooses Make Admin, then "Make <name> a platform admin?" asks ("Admins manage the whole school and teach every course"); confirming shows "Made a platform admin"; Cancel sends nothing; a refusal says why. _[was SF4]_
10. **STF-10** — Given an admin, when the admin chooses Remove Admin, then "Remove <name> as a platform admin?" asks ("They keep their account; only the role goes."); confirming shows "No longer a platform admin", and someone without the teacher role then lists under Students. _[was SF4]_
11. **STF-11** — Given "Courses Taught", when the admin chooses Check Courses, then the loading indicator shows alone, then each course where the person holds a course role, linking to it and marked Instructor or Staff, across current courses and those placed in past terms; "Teaches no course" when none; a failure says so. _[was SF3; D-36, D-61, D-81; Q1/SIS-22]_
12. **STF-12** — Given the address of a student's staff page, then their roles show (Admin No, Teacher No) with Make Admin.
13. **STF-13** — Given an unknown username, then "Staff Member Not Found" shows with "Back to Staff". _[was E4]_
14. **STF-14** — Given an admin in User mode, then there are no role buttons or teacher notes; Check Courses works.
15. **STF-15** — Given a deactivated staff member, then their page opens from a link and shows Active No.
16. **STF-16** — Given a phone, then the two cards stack.

---

### User Story 10 - Report grades (Priority: P3)

An admin reads class averages per course for a term, and a term report of letters and GPA for
every student of a grade level.

**Why this priority**: reporting on top of grades the courses already hold.

**Independent Test**: as the test admin, open Grades on the seeded term and grade level.

**Acceptance Scenarios**:

1. **GRD-01** — Given an admin, when they open Grades (sidebar or palette in Admin mode; the address in User mode), then the loading indicator shows until the courses, the school data and every course average have answered; then "Grades", "Class averages per course, and a term report per grade level" and a where-tip show. _[was S1, S31, GR4]_
2. **GRD-02** — Given terms in Setup, then the Term select starts on the term containing today, else the latest that has started, else All Terms; picking a term keeps the courses placed in it. _[was GR1]_
3. **GRD-03** — Given the Courses table, then each course links to its Gradebook and shows its term (hidden on phones) and its average grade, under a column headed for when averages refresh ("refreshes within an hour"). _[was GR1; D-47]_
4. **GRD-04** — Given each average, then it reads as a percent, "—" when there is none, or "Couldn’t load this" in red; after a term change the loading indicator holds until every average has answered, with no placeholder in a row. _[was GR5; D-81]_
5. **GRD-05** — Given a past term, then the courses the school placed in it show with their averages and in its term report; given no courses, the table reads "No courses in this term." for a term and "No courses." for All Terms; a failed read reads "Couldn’t load this". _[D-36, D-47]_
6. **GRD-06** — Given an admin in Admin mode, when they choose "Course Grade Report", then "The course grade report is running — find it under Reports" shows with a link to Reports; a refusal says why; in User mode there is no button and no where-tip. _[was GR3; D-47; Q1/OK-10]_
7. **GRD-07** — Given a term and a grade level with a cohort group in "Term report for…", then "Term Report · <group> (<n> Students)" shows each student's name (linking to their record's Grades tab), one column per course in the term (number, with the name on hover) and a GPA; until the group and every cell have answered, the loading indicator shows alone. _[was GR2; D-47, D-81; Q1/SIS-24]_
8. **GRD-08** — Given the term report, then each cell shows the letter and percent ("A 92%"), or "—" when the student doesn't take the course or it can't be read; the GPA is the credit-weighted average on the school's GPA scale over courses with credits and a letter the scale lists (ignoring case), to two decimals, or "—", naming each course it leaves out and why, as the Term GPA does (STU-44). _[was GR2; D-102]_
9. **GRD-09** — Given no grade level, All Terms, or a level without a cohort group, then a hint names what is missing: "Pick a term and a grade level with a cohort group to see every student’s letters and GPA.", or, for a level without one, to create it under Setup › Grade Levels. _[D-47]_
10. **GRD-10** — Given the cohort group is empty, deleted or unreadable, then "The cohort group has no members.", a line saying the group no longer exists, or "Couldn’t load this" shows. _[D-19]_
11. **GRD-11** — Given a reload, then the term returns to the current one and the grade level clears.
12. **GRD-12** — Given a member, when they open `/grades`, then they land on home. _[was M3, M8]_
13. **GRD-13** — Given a phone, then the table drops Term and the term report scrolls inside its card with the student fixed. _[was S6]_

---

### User Story 11 - Organize groups (Priority: P3)

An admin keeps homerooms, cohorts and clubs as groups of the platform's members, and announces to
a group.

**Why this priority**: groups feed announcements, credentials and the term report.

**Independent Test**: as the test admin, create a group, fill it, announce to it and delete it.

**Acceptance Scenarios**:

1. **GRP-01** — Given an admin in Admin mode, when they open Groups (sidebar, palette, a group's breadcrumb or "Back to Groups"), then "Groups" shows with its count, "Homerooms, cohorts and any other set of students", the where-tip "Groups are created and filled here, from the platform’s members." and New Group, over a table of Name (avatar, linking to the group) and Description ("—" when empty). _[was S1, S2]_
2. **GRP-02** — Given the list, when the admin types in "Search groups…", then after a short pause the platform returns the matching groups from page 1 and the count follows them; "No group matches" when none; a reload clears the search. _[was G1]_
3. **GRP-03** — Given more than 25 groups, then the list pages by 25 with "1–25 of N groups", "Page x of y", Previous and Next, and reads "1 group" for one. _[D-20]_
4. **GRP-04** — Given no groups, then "No groups yet" and "Create a homeroom or a cohort, then add its students." show.
5. **GRP-05** — Given the list can't be read, then "Couldn’t load this" shows with the reason, and the pager doesn't claim "No groups". _[D-20]_
6. **GRP-06** — Given long names (up to 255 characters), then names end in an ellipsis and the table never widens. _[was G11]_
7. **GRP-07** — Given grade levels with cohort groups, then each cohort group lists like any other, named "{level} cohort". _[was G1]_
8. **GRP-08** — Given an admin in Admin mode, when they choose New Group (button, palette Create, or `/groups?new=1`), then "New Group" opens with "A group of platform users — a homeroom, a cohort, a club.", a focused Name (required, up to 255 characters, typing stops there) and Description; Create stays unavailable while Name is blank or only spaces, and a name another group has, ignoring case, is refused before sending ("A group named “{name}” already exists."). _[was G7, G10, S13; D-114; Q1/OK-7]_
9. **GRP-09** — Given the dialog, when the admin cancels, presses Escape or clicks outside, then it closes, the address returns to `/groups`, and the text is there the next time it opens. _[was G7; Q1/OK-5]_
10. **GRP-10** — Given a name, when the admin chooses Create, then "Group “{name}” created" shows and the new group's page replaces `/groups?new=1` on "No members yet.", so Back returns to the list without the dialog; a second click while it creates makes nothing more; a refusal says why in the SIS's words (ERR-07) and the dialog stays open. _[was C6; D-97; Q1/SIS-29, Q1/OK-4]_
11. **GRP-11** — Given an admin in User mode, then the list is read-only, and `/groups?new=1` opens no dialog. _[D-14]_
12. **GRP-12** — Given a member, when they open any groups address, then they land on home. _[was M8]_
13. **GRP-13** — Given a group, when the admin opens it, then its name, member count, description (else "Members of this group"), a where-tip and Announce, Edit and Delete head the page under "Groups › {name}", over its members (avatar, name linking to their record or staff page, email hidden on phones, ✕). _[was G3]_
14. **GRP-14** — Given no members, then "No members yet." shows.
15. **GRP-15** — Given an address that names no group, or one the platform doesn't know, then "Group Not Found" with "Nothing on this platform matches this link. It may have been removed." and "Back to Groups" shows, with no tools. _[was E4; Q1/SIS-28]_
16. **GRP-16** — Given the group can't be read for another reason, then "Couldn’t load this" shows with its reason, with no Announce, Edit, Delete, adding or removing. _[was G8]_
17. **GRP-17** — Given the members can't be read, then the page never shows the group as empty and offers no Add or Add All. _[D-18]_
18. **GRP-18** — Given "Pick a member" (its name for assistive technology, before and after a pick), when the admin types, then it reads "Type to search the directory", shows the loading indicator while it searches (named "Searching…" for assistive technology), then up to 10 people (name, email), "No one matches." or the error, with Clear; choosing Add shows "{name} added"; the pick stays after a failure, and someone already in the group is reported as already a member. _[was G3; D-16, D-81, D-110, D-119; Q1/SIS-55]_
19. **GRP-19** — Given a member, when the admin chooses ✕, then they leave the group at once ("Member removed"); every Add, Add All and ✕ waits while a change is in flight, and each reads the members again first, so someone another admin added or removed meanwhile stays as they left them. _[was G3; D-119]_
20. **GRP-20** — Given Add Many (a box named "Add Many" with the hint "Usernames or emails, one per line."), when the admin enters names separated by lines, spaces, commas or semicolons and chooses Add All, then each name is matched exactly by username or by email (emails ignoring case), everyone found joins in one change, and the result names how many joined, who was already in, and "Not found: …", after which the box keeps only the names not found; nothing is saved when nobody was found, and the list stays when the change fails. _[was G4; D-17, D-98, D-110, D-119; Q1/SIS-23, Q1/SIS-55]_
21. **GRP-21** — Given Edit, when the admin opens it, then "Edit Group" shows the stored name and description, under the same rules; Save shows "Group updated", renames the header and breadcrumb, and a reload keeps both, a cleared description included. _[was G2; D-15]_
22. **GRP-22** — Given a group, when the admin chooses Announce, then Messages opens on A Group with this group picked. _[was G5, MS4]_
23. **GRP-23** — Given a group, when the admin chooses Delete, then "Delete “{name}”?" asks with "Members keep their accounts; only the group goes."; Delete removes it ("Group deleted") and returns to the list, where it is gone; a failure keeps the dialog open with its reason; a grade level's cohort group warns that the level loses its cohort group; a 255-character name keeps the dialog's buttons on screen. _[was G6, G9; D-19; Q1/OK-6]_
24. **GRP-24** — Given an admin in User mode, then a group's page shows its members, read-only.
25. **GRP-25** — Given a phone, then the members come first, then Add a Member and Add Many, with emails hidden and only the last crumb shown.
26. **GRP-26** — Given a group holding someone who has left the platform, when the admin adds a member, then "{name} is no longer on this platform. Remove them from the group, then try again." names them, and the members stay as they were. _[D-82]_

---

### User Story 12 - Message the school and read notifications (Priority: P3)

An admin emails a course through the learning platform, now or later, and announces to the
platform, a group or named people; everyone reads their notifications in the SIS.

**Why this priority**: communication rides on courses and groups, which come first.

**Independent Test**: as the test admin, email a course to Myself, schedule one, and announce to the
test student; as the test student, read it in the inbox.

**Acceptance Scenarios**:

1. **MSG-01** — Given an admin in Admin mode, when they open Messages (sidebar, palette Go To or New Email, a roster's "Email the Roster", or a group's Announce), then "Messages", "Email a course through the learning platform, or announce to the platform" and a where-tip show over Course Email and Announcement (side by side on wide screens), after the courses, groups, channels and, for a picked course, its scheduled emails have answered. _[was MS1, MS4]_
2. **MSG-02** — Given an admin in User mode or a member, when they open Messages, or switch to User mode on it, then they land on home. _[was MS6, M8; Q1/SIS-42]_
3. **MSG-03** — Given Course Email, when the admin opens "Pick a course", then it lists the platform's courses, searchable by name, id or number ("No course matches"); a course in the address arrives picked (an unknown one shows its id); a list that can't be read says so. _[was MS1; D-22, D-36]_
4. **MSG-04** — Given Course Email, then Learners (ticked), Staff and Myself choose the audience, and with none ticked a hint says to pick one while Send stays unavailable. _[was MS1, C8; D-28]_
5. **MSG-05** — Given Course Email, then Subject stops at 128 characters, Message has no limit, and both must hold text for Send. _[was MS8]_
6. **MSG-06** — Given a complete email, when the admin chooses Send, then "Email sent" shows and Subject, Message and Schedule clear while the course and audience stay. _[was C8]_
7. **MSG-07** — Given Schedule For (a local date and time), then the button reads "Schedule"; choosing it shows "Email scheduled" and the Scheduled list gains it; a time the learning platform refuses shows its reason. _[was MS2]_
8. **MSG-08** — Given a picked course, then its Scheduled list shows each email's subject and send time ("—" when none, "Couldn’t load this" on failure), only for that course, with no edit or cancel; while a newly picked course's list loads, the loading indicator shows in its place. _[was MS2; D-23, D-81; Q1/SIS-59]_
9. **MSG-09** — Given the learning platform refuses an email, then its reason shows; when course email isn't enabled for the course, the message says so, instead of a permission error. _[was C8; D-24; Q1/SIS-59]_
10. **MSG-10** — Given an email sent, then each chosen recipient receives it from the learning platform, as typed, line breaks included.
11. **MSG-11** — Given Announcement, when its channels can't be read, then "Couldn’t load this" shows atop the card, the form stays editable, and Preview stays unavailable. _[was MS7]_
12. **MSG-12** — Given Announcement, then Audience offers "Everyone on the Platform" (the default), "A Group" and "Named Users"; a group in the address starts it on that group. _[was MS4]_
13. **MSG-13** — Given A Group, then "Pick a group" offers every group of the platform, searchable; no groups, or groups that can't be read, say so. _[was MS7; D-25]_
14. **MSG-14** — Given Named Users, then a box takes usernames separated by lines, spaces, commas or semicolons. _[was MS3]_
15. **MSG-15** — Given Announcement, then Channels offers Email and In-App, both ticked, and only the channels the platform offers; with none ticked Preview stays unavailable. _[was MS3; D-26]_
16. **MSG-16** — Given an audience, a title, a message and a channel, when the admin chooses Preview, then "N recipients" shows (with the platform's warning, if any) and only then Send is available; a refused preview shows its reason, and when the platform doesn't allow custom announcement text the message says so. _[was MS3, MS4, MS5; D-24; Q1/SIS-58]_
17. **MSG-17** — Given a preview, when the admin changes anything in it, then the count disappears and Send waits for a new preview. _[was MS5; Q1/SIS-6]_
18. **MSG-18** — Given a preview, when the admin chooses Send, then "N notifications sent" shows and the title, message and preview clear while the audience and channels stay; a preview that reaches nobody can't be sent. _[was MS3; D-27]_
19. **MSG-19** — Given an In-App announcement sent to a member, when they look at the bell, then its count rises and the inbox shows the title and message; the Email channel also sends an email; both channels give two unread items. _[was MS3, N1, N2, M9, M10]_
20. **MSG-20** — Given a phone, then Course Email and Announcement stack, Course Email first.
21. **NOTIF-01** — Given anyone, then the bell (named "{n} notifications") shows a red count of unread items up to "99+", read on load and after marking read; it opens a list headed "Notifications" with "View all", each item's title and age, "No new notifications." when empty, and "Mark all as read" while any is unread; a failed read says so with Try Again, never "No new notifications.". _[was N1; D-123]_
22. **NOTIF-02** — Given the bell's list, when the person chooses an item, then its page opens, the list closes and the item is marked read; "View all" opens the inbox. _[was N1]_
23. **NOTIF-03** — Given the inbox (bell, or footer Notifications), then "Notifications" and "School events and platform alerts for you" head an Inbox listing each notification's title, a two-line preview, its age ("Just now", "n hours ago", "Yesterday", or the date) and unread marking; the loading indicator alone while it loads, the read's failure with Try Again (FR-021), or "No notifications found". _[was N2, M9, S19; D-123]_
24. **NOTIF-04** — Given the inbox on a desktop, then the first notification shows in a detail pane without being marked read ("Select a notification to view details" when none), with its title, date and time ("MMMM d, yyyy at h:mm a") and body; choosing one shows it and marks it read; on a phone a chosen notification opens over the list. _[was N2, M9]_
25. **NOTIF-05** — Given an admin in Admin mode allowed to send, then Alerts and New Notification also show, an empty inbox opens on Alerts once, and New Notification opens "Send New Notification", which Escape closes unsent. _[was N2, N3]_
26. **NOTIF-06** — Given an admin in User mode, or a member, then only the Inbox shows; switching mode on the page refreshes it. _[was N4, M10]_
27. **NOTIF-07** — Given `/notifications/<id>`, then that notification is chosen, shown and marked read; an unknown id chooses none; anything after the id is ignored.

---

### User Story 13 - Issue credentials and certificates (Priority: P3)

An admin issues the platform's credentials to students for a course, revokes them, and starts the
learning platform's certificates.

**Why this priority**: an outcome of courses and grades.

**Independent Test**: as the test admin, issue a credential to the test student for the seeded
course, then revoke it.

**Acceptance Scenarios**:

1. **CRD-01** — Given an admin in Admin mode, when they open Credentials, then its count, description and the where-tip "Credentials are defined on the platform and issued here; certificates are generated by the learning platform." show above "Pick a course", "Generate Certificates" and "Certificates are generated by the learning platform for everyone who passed.", then a card per credential (image or award icon, name, description or type, Issue), 24 a page with "x–y of N credentials", after the credentials and the courses have answered. _[was CR1; D-107; Q1/SIS-45]_
2. **CRD-02** — Given no credentials, then "No credentials defined" says they are defined on the platform and issued here once there are some, and the certificate controls stay. _[was CR1; Q1/SIS-52]_
3. **CRD-03** — Given the credentials can't be read, then "Couldn’t load this" shows and the pager doesn't claim none. _[D-20]_
4. **CRD-04** — Given a card, when the admin chooses Issue, then "Issue “{name}”" opens with "The credential is issued to each recipient for the course; already-issued ones are skipped.", For Course (the platform's courses), and To: One Student ("Pick a student") or Every Student of a Group ("Pick a group" offering every group, then "N students": its members without the admin or staff flag, as Students lists them); Issue becomes available once a course and a student, or a group with students, are picked; a group or member list that can't be read says so. _[was CR2; D-25, D-29, D-106; Q1/SIS-19]_
5. **CRD-05** — Given recipients, when the admin chooses Issue, then everyone who doesn't hold it yet receives it for the course; the result counts those issued and those who already had it, and names every failure with the app's usual wording; the dialog closes only when nothing failed; a group issue goes to the students of the group on screen. _[was CR2; D-29, D-106; Q1/SIS-19]_
6. **CRD-06** — Given a course picked, when the admin chooses Generate Certificates, then "Generate certificates for {course}?" asks with the hint; confirming shows "Certificate generation started" (or the reason it failed), Cancel sends nothing, and the run shows under Reports › Course Reports. _[was CR5, CR6]_
7. **CRD-07** — Given an admin in User mode, then only the cards show; a member lands on home. _[was M8]_
8. **CRD-08** — Given a phone, then the toolbar wraps and the cards take one column. _[was S6]_

---

### User Story 14 - Run reports (Priority: P3)

An admin runs the platform's reports for a period and downloads them, and requests a course's
roster from the learning platform.

**Why this priority**: an export of data the rest of the SIS already shows.

**Independent Test**: as the test admin, run a report, wait for it to complete, download it, and
request the seeded course's roster.

**Acceptance Scenarios**:

1. **RPT-01** — Given an admin in Admin mode, when they open Reports (sidebar, palette, or the link after "Course Grade Report"), then its description and where-tip head a card per school report — the User, User Metadata, Learner Metrics, User Group Member List, User Group Metrics, Course, Course Summary, Course Engagement, Course Assignment, Course Enrollment, Monthly Course Access and Course Grade reports, kept by their platform identifiers and named as the platform names them (one the platform drops is gone, and one it adds stays out until this list names it), and none about agents, chats, pathways, programs, skills, recommendations or videos; the sample school's three reports are among the twelve — each with name, description, status (pill, start time, "· expires {when}"), From and To with visible labels when the report takes dates, Run, and Download CSV — above Course Reports. _[was R1, GR3; D-33, D-87; Q1/SIS-46]_
2. **RPT-02** — Given a report, then its pill reads Completed (green), Failed (red, the platform's error state), Pending, Running (accumulating, processing and storing too), Cancelled or Expired (grey), or "Other" (grey) for a state not listed; a report never run shows no status. _[was R1; D-100; Q1/SIS-47]_
3. **RPT-03** — Given a report, when the admin chooses Run (with dates, if wanted), then "“{name}” is running" shows and the card follows the run until it ends, with Run unavailable meanwhile; a From after its To is refused with a reason; a refusal shows its reason. _[was R2; D-31, D-33; Q1/OK-1]_
4. **RPT-04** — Given a completed report, when the admin (in either mode) chooses Download CSV, then "<report>.csv" downloads; a failed download says why; an expired report offers no download. _[was C7; D-32]_
5. **RPT-05** — Given a failed run, then the card shows Failed and Run is available again.
6. **RPT-06** — Given no reports, then "No reports available." shows; reports that can't be read show "Couldn’t load this"; Course Reports shows either way. _[was R1]_
7. **RPT-07** — Given Course Reports, then a where-tip, "Pick a course" (the platform's courses), "Request Roster CSV" (available once a course is picked), Downloads (links opening in a new tab; "—" when none) and up to 8 Recent Tasks show, each task named and its state given in words; while a picked course's downloads and tasks load, the loading indicator shows in their place. _[was R3; D-34, D-81; Q1/SIS-60]_
8. **RPT-08** — Given a course picked, when the admin chooses Request Roster CSV, then "The roster CSV is being generated" shows, and Refresh brings in new downloads and task states without leaving the page. _[was R3; D-34]_
9. **RPT-09** — Given an admin in User mode, then pills and Download CSV show without dates, Run, requests or where-tips; a member lands on home. _[was M8]_
10. **RPT-10** — Given a phone, then cards take one column, fields and buttons wrap, and the course picker spans the width. _[was S6]_

---

### User Story 15 - Try the SIS, start a school, visit another (Priority: P3)

Someone with no school of their own tries the SIS on a sample school; a new platform's admin is
walked through a first setup; a member answers the platform's onboarding; anyone opening a platform
they don't belong to sees a preview with a way to join.

**Why this priority**: the way in for new schools and new members.

**Independent Test**: as a community-only account, browse the sample school and try a write; as the
admin of a fresh platform, walk the setup flow; as a member, walk the member form; open a platform
neither test account holds.

**Acceptance Scenarios**:

1. **HOUSE-01** — Given a person whose only platform is the community one, when they open the SIS, then `/platform/main` opens in the full shell as the sample school's admin (admin rows, Setup, the switch on Admin) under "You’re looking at Northbridge Academy, a sample school. Your own platform starts empty and is yours to run." with "Create Your Platform", which opens the upgrade dialog. _[was H1, H12, H14]_
2. **HOUSE-02** — Given the sample school, then every page reads from it: 6 staff (a principal who is admin and 5 teachers), 24 students in grades 9 to 12, 8 current courses with dates, 4 groups, 2 pending invitations, guardians for 3 students, 3 completed reports, 2 credentials, a scheduled email, and a complete Setup; Grades opens on the current term with averages and term reports for grades 9 and 10. _[was H12; Q1/SIS-16]_
3. **HOUSE-03** — Given the sample school, when the visitor saves, sends, issues, runs or exports anything, or invites someone or opens the pending invitations (Invite Student, Invite Staff, `?invite=1`, the invitations banner), then only the upgrade dialog opens: no invitation dialog, nothing is sent, no error shows, and their changes stay on screen. _[was H13; D-21; Q1/SIS-17]_
4. **HOUSE-04** — Given a link to a sample record that doesn't exist, then its not-found state shows; a read the sample school doesn't answer fails as a read (FR-021) and never opens the upgrade dialog. _[D-21]_
5. **HOUSE-05** — Given the sidebar footer, then Notifications opens the visitor's inbox, Support opens the documentation, and Invites, Management, API, Secrets, Monetization and Advanced open the upgrade dialog. _[was H2; D-21]_
6. **HOUSE-06** — Given the upgrade dialog, from any entry point (the notice, the footer, a write, the credit badge), then the same plan choice shows; choosing the free plan opens the $0 checkout with the visitor's email, and Escape closes the dialog. _[was H2, H13, H14, H16; D-21]_
7. **HOUSE-07** — Given User mode on the sample school, then the member's view of a sample student shows.
8. **HOUSE-08** — Given Seed Defaults on the sample school, then "Every default field already exists" shows, with no dialog.
9. **HOUSE-09** — Given a visitor back from the $0 checkout, then they land on their new platform in one hop; one who cancels is back on the sample school. _[was H15]_
10. **HOUSE-10** — Given a signed-in person opening a platform they don't hold, then a full-screen preview without the shell shows the platform's logo (hidden when it can't load), its public name (else its key), "You’re not a member of {name} yet. Join it, or create a platform of your own.", "Join {name}", "Create Your Own Platform" and "Back to My Platform". _[was A5, H3, AX8; D-51]_
11. **HOUSE-11** — Given the preview, when the person chooses Join, then the sign-in app's join opens for that platform and returns to the same address; Create Your Own Platform opens the $0 checkout; Back to My Platform opens their own home. _[was H3, H4, H9]_
12. **HOUSE-12** — Given a phone, then the preview, the sample notice and the setup flow fit without sideways scrolling. _[was S28]_
13. **ONB-01** — Given the admin of a platform not yet set up, when they open any page for the first time in a tab, then the setup flow opens at `/onboarding?flow=admin`, once per tab, until it is completed; never on the community platform. _[was H5]_
14. **ONB-02** — Given the setup flow, then it asks only what is missing — the organization's name (only when the platform's key and name are both random — 32 letters and digits, the shared setup flow's own rule), the sector (eight choices), the team (an invitation, with "Skip for now" or "Continue") — then "You’re All Set" with "{name} is ready. Head in.", Complete and Back, under "Step n of N". _[was H5, H11]_
15. **ONB-03** — Given the team step done, then the platform's sector and name (when missing) and the admin's completion are saved; a failure reads "Could not save your setup. Please try again." and the step stays. _[was H5]_
16. **ONB-04** — Given Complete, then home opens with the platform's new name and the setup flow never returns; a reload mid-flow restarts at the first open step. _[was H5, H6; Q1/OK-9]_
17. **ONB-05** — Given an admin who completed it, when they open `/onboarding?flow=admin`, then they can walk it again without overwriting the sector or name.
18. **ONB-06** — Given a member whose platform asks questions they haven't answered, when they open any page, then the member form opens: a step per section with Continue and Back, the answers saved at the end ("Could not save your answers. Please try again." on failure), then "You’re All Set" or "Meet {agent}" and Continue to home. _[was H7]_
19. **ONB-07** — Given a platform whose onboarding has agents but no questions, then a member sees the agent step once, lands on home, and is never sent back. _[D-71]_
20. **ONB-08** — Given nothing configured, then "Nothing to set up yet" says nothing is required, and Continue opens home. _[was H8]_
21. **ONB-09** — Given a member opening `?flow=admin`, then the member flow runs; an admin following a member link walks the member flow without storing answers.
22. **ONB-10** — Given an admin in Admin mode, when they open Management › Onboarding from the footer, then "User Onboarding Agents" lists each agent with its Heading and Sub-Heading, Move Up, Move Down, the Default mark and Copy Link (`/platform/<key>/onboarding/<agent>`), and Save shows "Onboarding agents saved"; "No onboarding agent yet" when none. _[was H10; D-07]_

---

### User Story 16 - Use the SIS as a native app (Priority: P4)

The SIS also runs as an app on macOS, Windows, Linux, iOS and Android, and installs from the browser
as a web app; each loads the live SIS, signs in inside the app and opens outside links in the
system browser.

**Why this priority**: the web app carries every journey first; the native apps wrap it.

**Independent Test**: install each app on its system, sign in with a password and with Google,
follow an outside link, export a CSV, sign out; run the shell smoke check on Linux, macOS and Windows.

**Acceptance Scenarios**:

1. **NAT-01** — Given a macOS user, when they install the release's signed, notarized universal app, then "SIS" opens one window on the live SIS without a security prompt; a signed-out user sees the sign-in in the same window.
2. **NAT-02** — Given a Windows user, when they run the release installer (x64 or Arm64), then "SIS" installs for them alone, fetching the web view if missing; the MSIX package builds and installs too. _[D-79]_
3. **NAT-03** — Given a Linux user, when they run the AppImage, then "SIS" opens on the live SIS.
4. **NAT-04** — Given an iPhone, iPad or Android device, when the app built by the shell scripts is installed, then "SIS" opens on the live SIS (iOS 15 or later, Android 7 or later).
5. **NAT-05** — Given no network at launch, then the app says the SIS can't be reached and offers Retry. _[D-77]_
6. **NAT-06** — Given a relaunch, then the person is still signed in until the session expires; the app keeps its own session, apart from the browser's.
7. **NAT-07** — Given a password sign-in inside an app, then it completes in the app and lands on the saved page; every sign-in return the app accepts reaches the SIS's sign-in landing. _[D-78]_
8. **NAT-08** — Given Google or Apple sign-in, then macOS and iOS use the system's sign-in sheet, Windows and Linux a "Sign In" window, and Android the default browser handing back to the app; cancelling leaves the sign-in page open.
9. **NAT-09** — Given Log Out, or an expired session, then the sign-in opens in the app and returns there.
10. **NAT-10** — Given the desktop apps, then the SIS, the sign-in app, the platform and the payment pages load in the window; any other site opens in the system browser; addresses without a host never load in the window. _[D-76]_
11. **NAT-11** — Given a link meant for a new tab — Open in the Learning Platform, Instructor Dashboard, Drop, a certificate, a report download, Help, Organizations, Support — then the system browser opens it on every app. _[D-74]_
12. **NAT-12** — Given an export (a report, a roster, the student fields), then the file is saved on every app. _[D-75]_
13. **NAT-13** — Given a checkout or "Create Your Own Platform", then every app opens it the same way, in the system browser. _[D-78]_
14. **NAT-14** — Given a phone app, then content respects the notch and home indicator, the page doesn't bounce past its ends, and Android's back key steps back.
15. **NAT-15** — Given a desktop window, then it is titled "SIS", resizes down to phone width, and offers no developer inspector in a release build, and asks "Leave without saving?" before closing or quitting with unsaved changes, the shell asking the page before it lets the window go (contracts/native-shell.md). _[D-79, D-85]_
16. **NAT-16** — Given the installable web app, then its manifest names "SIS", starts at `/` and opens standalone, and `/` lands on the person's platform.
17. **NAT-17** — Given Linux, macOS and Windows, then the shell smoke check passes: the app's own pages load, a foreign site is refused, and both sign-in returns reach the sign-in landing.

### Edge Cases

- A session that expires mid-task gives one sign-in round trip back to the same page; whatever was typed and not saved is not kept, and the SIS says so before it goes (AUTH-16).
- A tab left on another platform moves to the current one before it sends anything (AUTH-18).
- Two admins editing the same Setup list, or the courses' school data, at once: the second save is refused and the change made meanwhile is shown (SET-25, CRS-41).
- Two admins changing the same student record or group at once: each save reads it again first and writes only that admin's change; a field both changed keeps the later save (STU-32, GRP-18 to GRP-20); a save landing in the moment between the re-read and the write still wins, as for the school data (data-model.md). Edit Group, Term and Dates and the Grading Policy write what their form shows, the later save winning, as in the first SIS.
- An admin switching to User mode on an admin-only page lands on home (SHELL-17).
- Throttling, server errors and lost connections each have their own message and recovery (ERR-01 to ERR-04).
- A read the platform never answers fails after 30 seconds, saying so with Try Again (ERR-08).
- Links to people, groups or courses the platform doesn't know show a not-found state (ERR-05).
- Names and emails at their longest (255 characters) end in an ellipsis and never widen a table or push a dialog's buttons off screen (GRP-06, GRP-23).
- An operator setting that is off — the gradebook, course email, announcement text, automated sign-ups — is named when it blocks an action (CRS-28, MSG-09, MSG-16, STU-18); `pnpm probe:lms` proves the gradebook on the target platform, one write by hand proves each of the other three, and their journeys simulate the refusal (FR-053).
- A cohort group deleted while a grade level links it (GRP-23, GRD-10).
- A past term, a term with no courses, and a course neither listed nor placed (GRD-05, CRS-50).
- A platform with no school data yet (HOME-02, SET-07, CRS-42).
- A person removed from a platform while signed in sees its preview on their next page and is never joined back (AUTH-10, D-50).
- A deactivated member's links still open their record (STU-28).
- A group holding someone who has left the platform takes no new member until they are removed: the DM refuses the change naming only their user id (confirmed live 2026-12-01, research R8), and the SIS names who blocks the change (GRP-26).
- Phones 320 and 412 px wide (X-01), and the breadcrumbs from 640 to 767 px (SHELL-15).
- A refusal worded for programmers — a field key, an exception, an object — reads in the SIS's own words (ERR-07).
- Unsaved changes ask first before a reload, a closed tab or a navigation drops them (SHELL-38).
- A name with an emoji or a combined letter keeps whole initials (A11Y-06).
- A student the platform holds no membership link for never shows the admin's own courses (STU-54).
- Analytics the platform answers slowly fill their own place on home after the page shows (HOME-01).

## Requirements _(mandatory)_

### Route Inventory

Every route of the first SIS, kept at the same URL shape. `<key>` is the platform.

| Route                                    | What it is                                                                           | Who may open it                          | Anyone else                 |
| ---------------------------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------- | --------------------------- |
| `/`                                      | Entry: sends the user to their platform                                              | anyone                                   | signed out: sign-in         |
| any path without a platform              | A link from before platforms: prefixed with the user's platform, query and hash kept | anyone                                   | signed out: sign-in         |
| `/sso-login-complete`                    | The landing after sign-in                                                            | anyone returning from sign-in            | a bad landing: the 400 page |
| `/error/<code>`                          | The error pages                                                                      | anyone                                   | —                           |
| `/api/auth-redirect`                     | The hop to the sign-in app, and nowhere else                                         | anyone                                   | other targets refused       |
| `/platform/<key>`                        | Home                                                                                 | every member                             | non-member: the preview     |
| `/platform/<key>/students`               | Student directory                                                                    | admin, either mode                       | member: home                |
| `/platform/<key>/students/<username>`    | A student's record                                                                   | admin, either mode; the student themself | others: home                |
| `/platform/<key>/staff`                  | Staff list                                                                           | admin, either mode                       | member: home                |
| `/platform/<key>/staff/<username>`       | A staff member                                                                       | admin, either mode                       | member: home                |
| `/platform/<key>/courses`                | Courses                                                                              | every member                             | —                           |
| `/platform/<key>/courses/<courseId>`     | A course                                                                             | every member                             | —                           |
| `/platform/<key>/grades`                 | Grades                                                                               | admin, either mode                       | member: home                |
| `/platform/<key>/groups`                 | Groups                                                                               | admin, either mode                       | member: home                |
| `/platform/<key>/groups/<id>`            | A group                                                                              | admin, either mode                       | member: home                |
| `/platform/<key>/messages`               | Messages                                                                             | admin in Admin mode                      | others: home                |
| `/platform/<key>/notifications[/<id>]`   | Notifications                                                                        | every member                             | —                           |
| `/platform/<key>/credentials`            | Credentials                                                                          | admin, either mode                       | member: home                |
| `/platform/<key>/reports`                | Reports                                                                              | admin, either mode                       | member: home                |
| `/platform/<key>/setup`                  | Setup                                                                                | admin in Admin mode                      | others: home                |
| `/platform/<key>/onboarding[/<agentId>]` | First run and the member form                                                        | every member                             | —                           |

On the community platform's sample school (`/platform/main`), a community-only person counts as its admin (HOUSE-01): the admin rows, Setup and the switch show, and every change opens the upgrade dialog (FR-030).

Query parameters are part of the routes: `?tab=` on a student, a course and Setup; `?invite=1` on
Students and Staff; `?import=1` on Students; `?new=1` on Groups; `?course=` and `?group=` on
Messages; `?flow=admin|user` and `/<agentId>` on onboarding. `/courses?new=1` opens nothing any more
(D-35). The installable web app is named "SIS" and opens at `/`.

### Functional Requirements

**Scope and source**

- **FR-001**: The SIS MUST serve every route of the Route Inventory at the same URL shape, and MUST behave as each journey in this specification says.
- **FR-002**: Where a journey carries a `D-nn` tag, the SIS MUST behave as the journey says; everything else MUST behave as the first SIS does. Every row of the Deliberate Differences table ships with this port; none is deferred to a later spec, except D-90 and D-120 to D-123, which come with the paired SDK's release (Follow-ups Outside This Feature): until it is installed, their journeys assert the SDK's present behaviour and say so, as A11Y-06 does.
- **FR-003**: The SIS MUST keep every workaround Waiting on the Platform lists as kept and MUST NOT offer anything it lists as removed, off or never built; a gap found while building is added to that list.
- **FR-004**: Everything the SIS shows or changes MUST live on the ibl.ai platform; the SIS keeps no records of its own, copies no student record into browser storage, logs, analytics, error reports or another service, and keeps typed text in the page's memory only.
- **FR-005**: Whatever the port needs from the first SIS MUST be copied into this repository; nothing here may point at a path on a particular machine.

**Access**

- **FR-010**: Each route MUST open only for those the Route Inventory names; anyone else lands on their platform's home. On the community platform's sample school, a community-only person counts as its admin (HOUSE-01).
- **FR-011**: Every change MUST be offered only to an admin in Admin mode, including when reached through an address (`?new=1`, `?invite=1`, `?import=1`). On the sample school every change opens the upgrade dialog instead (FR-030).
- **FR-012**: Every page and every request MUST belong to the platform in the address; nothing defaults to the community platform for someone who holds another, and nothing joins anyone to a platform from a link. A list read from a source that spans platforms (enrollments, the catalog) MUST be narrowed to this platform, and a read about a person MUST name that person, never falling back to the signed-in user (STU-54).
- **FR-013**: A student's record MUST be shown only to the platform's admins and to the student.
- **FR-014**: The journeys MUST show that the platform refuses each admin write the SIS makes when a member's token sends it (AUTH-24); a write it allows is listed under Waiting on the Platform.

**Everywhere**

- **FR-020**: A page MUST show only the loading indicator until everything its first view shows has arrived, except home's analytics cards, charts and lists, which hold the loading indicator in their own place at their final size until their reads answer (HOME-01); afterwards its content changes only through the person's own action, a status they started, such a place filling, or a refresh once the connection returns (ERR-04). The loading indicator sits in the middle of the visible part of what is loading, at every width (X-03); a refresh's sits beside the control that started it (HOME-06).
- **FR-021**: A failed read MUST say so where its content would be, never as an empty state: a list, panel, tab or page with the reason and Try Again; a single value — a card's number, a count, a banner's line, a field, a picker's list — with "Couldn’t load this" or a line naming what couldn't be read. A refused change MUST say why where the person acted; nothing may report a success the platform hasn't confirmed. A read the platform hasn't answered after 30 seconds fails the same way: a list, panel, tab or page saying "The platform didn’t answer in time." with Try Again, a single value keeping its own words (ERR-08).
- **FR-022**: Every page, dialog and message, the shared ibl.ai components included, MUST be in English whatever language the person's browser or profile names; Spanish, French and Chinese are out of scope for now (D-80). Every string the SIS shows, screen-reader text included (a dialog's "Close"), is a message key in `en` (constitution V).
- **FR-023**: Every page MUST work at 320 and 412 px wide without sideways scrolling.
- **FR-024**: Every page and dialog MUST meet WCAG 2.1 AA.
- **FR-025**: The shell, menus, dialogs, profile, notifications and upgrade MUST be the shared ibl.ai components, so the SIS looks and behaves like the ibl.ai OS.
- **FR-026**: Each session expiry MUST lead to exactly one sign-in round trip, and the page asked for MUST survive sign-in.
- **FR-027**: Every list and picker of courses (Courses, Grades, the palette, Messages, Credentials, Reports, Import, Enroll, Courses Taught) MUST hold the courses the platform's catalog search lists plus every course the school has placed in a term; a course neither listed nor placed opens only from a link.
- **FR-028**: An error MUST be in the SIS's own words: the platform's reason only when it is a sentence meant for people (plain words with no field key, code, class or exception name, id, brace or bracket), an API field name replaced by the field's label, and never a field key, a status code, an exception, an id or an object (ERR-07).
- **FR-029**: Every page MUST have its own title ("{page} · ibl.ai/sis", A11Y-05), and initials and truncation MUST keep whole characters; a length limit (a group's 255, Setup's 100, an email subject's 128) counts Unicode code points, as the platform does, and stops before a character that would cross it, never inside one (A11Y-06).

**Community platform and preview**

- **FR-030**: A community-only person MUST see the sample school, Northbridge Academy, on every page; nothing is written there but the person's own inbox read marks (NOTIF-02) and profile (SHELL-31), and every change opens the upgrade dialog alone.
- **FR-031**: A person opening a platform they don't hold MUST see its preview and none of its data.

**Native apps**

- **FR-040**: Apps for macOS (signed and notarized), Windows (signed installer and MSIX), Linux (AppImage), iOS and Android MUST load the live SIS and pass User Story 16; their build and check instructions live in this repository.

**Testing**

- **FR-050**: Every journey ID in this specification MUST have exactly one automated end-to-end test whose title starts with that ID; a check MUST fail when a journey has no test, a test names no journey, or a route of the Route Inventory is visited by no journey (its path; its query parameters by the journeys that name them). The one exception: the native steps that need a person at the device — a system security prompt on install, a Google or Apple sign-in sheet, a phone install (NAT-01, NAT-02, NAT-04, NAT-08), a signed-in session inside the app (NAT-06, NAT-07, NAT-09, NAT-13), and on iOS and Android new-tab links, the save or share sheet, the notch, bounce and back key (NAT-11, NAT-12, NAT-14) — are a checklist the shell scripts print, tagged with each journey ID.
- **FR-051**: The journeys MUST run against the build that would ship on a throwaway platform — never a real school, and the community platform only for the sample school's journeys, which write nothing there — signed in through the real sign-in app as test accounts: an admin, a second admin (an admin when each run starts; the target of Make Admin and Remove Admin) and a student (active when each run starts), created by script, and a community-only account, made once through sign-up because no platform token can create one.
- **FR-052**: Each test MUST undo what it changes, except what the platform can't undo (an invitation, an imported account, a course run, revoked credentials, override history, reports and learning-platform tasks), which happens only on the throwaway platform. An enrollment, which the SIS can't drop (Waiting on the Platform: Drop), is simulated (STU-42, CRS-22, CRS-25, CRS-44). The seed that runs before the journeys puts the test accounts back as FR-051 has them, so a test that failed before its undo breaks no later run.
- **FR-053**: States the platform can't produce on demand — an expiry mid-page, throttling, server errors, lost connections, a read that never answers, refusals in each shape ERR-07 names, an operator setting turned off, a list changed by another admin, an unknown id, a checkout's return, a platform setting the shell follows (paywall, monetization, help, chat privacy), a person on more than one platform, a current and a past term (the seed's only one is in 2099), a logo that can't load, a directory longer than a page or empty, a list FR-052 leaves on the platform shown empty or either side of its cap (CRS-35, STU-47; STU-12's 50), a Student Field missing, pending course invitations, a student whose id the platform doesn't give (STU-54), a grade with no letter on its course's cutoffs (STU-44), a report state outside the listed ones (RPT-02), analytics answering after the rest of home (HOME-01) — MUST be tested by simulating the platform's answer, so every error and edge journey has its test. No journey completes a checkout: a $0 one makes a platform the community-only account would then hold (FR-051), and a paid one charges.
- **FR-054**: A journey whose precondition only the platform's operator can set (a credential defined, the gradebook on, a course with graded work) MUST report a skip naming it when the throwaway platform lacks it, and the seed makes every other precondition (a completed report, the test student enrolled in a course with graded work when the platform has one); a skip never counts as a pass.
- **FR-055**: The journeys MUST run at desktop width in a desktop browser, and every page and dialog also at phone widths (320 and 412 px); every page, tab and dialog they open MUST pass the automated WCAG 2.1 AA check.
- **FR-056**: Journeys that pass through the sign-in app — the real sign-out round trip (AUTH-17), an invited person signing up (AUTH-22), a password reset (AUTH-23) — MUST be tested end to end. Where an email is part of the journey, its test runs automatically up to the email, and the steps in the email and the sign-in app are checked by hand from written steps before each release, until the DM's AgentMail API lets the test read the email; then they are automated in full. AUTH-22's test invites a new address each run, and AUTH-23's asks a reset for the test admin, which changes no password; by hand, the invitation goes to an address the checker reads, and the reset is for that new account, never a stored test account (FR-051).
- **FR-057**: A change is done only when the full journey suite has passed with no failure and no skip FR-054 doesn't allow against the build that would ship on the throwaway platform (the sample school's journeys on the community platform) and that run — build, browser, counts — is named in the hand-over. The journeys are not run by continuous integration.
- **FR-058**: The native shell checks — the smoke check on Linux, macOS and Windows, and the touch checks on each platform — MUST pass before a native release, and the result of the checklist FR-050 names MUST be recorded in that release's hand-over.
- **FR-059**: Test evidence that can carry a session or a person's data (traces, saved sign-ins, screenshots) MUST NOT be published where anyone can read it.

**Saving and showing**

- **FR-060**: Input MUST be checked before it is sent — required values, ranges, an end not before its start, names unique ignoring case (Setup's lists and Student Fields against the lists the SIS holds; a group's against the groups the platform finds by that name), text trimmed at both ends, its inner spaces and line breaks kept (MSG-10), and within its length — and each problem named beside its field; Save never silently does nothing.
- **FR-061**: A save MUST leave the platform holding exactly what the screen shows: a cleared or removed value — an emptied text, a select set to None, a removed row, an unticked box — stays gone after a reload, school data is written whole, and every form opens on the stored values; each save's journey reloads to prove it: STU-32, CRS-39, CRS-41, CRS-48, SET-09, SET-12, SET-13, SET-15, SET-21, SET-22, SET-29, GRP-21.
- **FR-062**: Unsaved changes MUST survive tab switches, a sibling list's or card's save (SET-03, CRS-37) and a failed save or send, and leaving or reloading a page with unsaved changes MUST ask first (SHELL-38).
- **FR-063**: A write MUST happen once per intent: its control waits while it is in flight, a control whose write succeeded stays unavailable until its input changes, a retry resends only what failed, and what is sent is what was last previewed. Starting a run on the platform is a new intent each time: Run is available again once its run ends (RPT-03), and Request Roster CSV, Generate Certificates and Course Grade Report once the platform has answered.
- **FR-064**: After a write, every view of the changed data in that browser tab MUST show it without a reload — on the page and the next one opened: a new or renamed term, subject, level or group in every select and picker, an enrollment on the record and the roster (STU-42, CRS-22) — and a dialog's address flag leaves the history once its work is done (GRP-10).
- **FR-065**: Empty states and counts MUST be true: "none yet" only when the platform has none, every count in the singular for one, and a value the SIS computes names what it left out and why (STU-03, STU-44, GRD-08); a value the platform computes says what it covers, as Average Grade's tip does (HOME-04).
- **FR-066**: A code the platform returns — an enrollment mode, a certificate or report state, a field type — MUST show as words from a list naming each code (data-model.md; a code the list lacks reads "Other"), and no copy written for another ibl.ai app (agents, mentors, "Skills AI") may appear in the SIS's own copy; where a shared component or the sign-in app carries it, it is a follow-up (Follow-ups Outside This Feature).

**QA**

- **FR-070**: Every QA pass of the SIS MUST be kept beside this specification under `qa/` as `Q<n>-<date>.md`, a row per finding with its answer — journeys, Waiting on the Platform, a follow-up, a recorded decision, or something this specification no longer has — and the answer MUST carry the tag `Q<n>/<ID>`; `pnpm e2e:gate` MUST fail on a finding without an answer, a finding nothing tags, an answer naming a journey that doesn't carry the tag, or a tag that names no finding.
- **FR-071**: Before each minor or major release (a fix-only patch needs none), `/speckit-qa` MUST run a QA pass on the build that would ship — every route, as each role the Route Inventory names (an admin in Admin mode and in User mode, a student, a community-only person on the sample school, a non-member on the preview, someone signed out), at 320 px, 412 px and desktop width — and answer it as FR-070 says; a journey it adds follows FR-050.

### Deliberate Differences from the First SIS

Each row changes what the first SIS did; the journeys tagged with its ID say what the SIS does
instead. "(inferred)" marks a first-SIS behaviour read from its code, to be confirmed live before
implementing; a row whose behaviour doesn't happen is dropped, and its journeys keep their text
without the tag, since that is then what the first SIS does. D-11 and D-72 left with the other
languages on 2026-12-01, and D-39 and D-03 when they didn't reproduce (research R8); their numbers
are not reused. D-84 to D-113 answer the QA pass of 2026-11-25 (`qa/Q1-2026-11-25.md`); a row names its
finding as `Q1/<ID>`. D-114 to D-123 come from the checklists' review of 2026-12-02, D-124 onward from
the review of Courses and Setup on 2026-12-03, D-126 onward from the review of the 2026-12-02 additions that day.

| ID   | The SIS now                                                                                                                                                                                 | The first SIS                                                                                                       |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| D-01 | names the platform when its logo can't load                                                                                                                                                 | showed a broken image                                                                                               |
| D-02 | makes everything that navigates on the SIS's own pages a link (sidebar rows, "Open in the Learning Platform", "Email the Roster"); the SDK footer's actions and the palette's options stay as they are | used buttons: no new tab, wrong role for assistive technology                                                       |
| D-04 | makes User mode a member's view: no Account, own courses in the palette                                                                                                                     | kept Account and every course, against its own hint                                                                 |
| D-05 | opens a page when its name, or its start, is typed in ⌘K                                                                                                                                    | opened a Create action ("staff" → Invite Staff) (inferred)                                                          |
| D-06 | tells a member what their palette searches                                                                                                                                                  | promised students and staff                                                                                         |
| D-07 | copies the same per-agent onboarding links from both account windows, on this platform                                                                                                      | copied a link resolving to the opener's platform (inferred)                                                         |
| D-08 | names help tips for their subject and keeps where-tips out of headings                                                                                                                      | eight identical names; "Home Where does this come from?"                                                            |
| D-09 | says when the registration count can't be read                                                                                                                                              | showed "0 registered"                                                                                               |
| D-10 | keeps home's other parts when school data can't be read                                                                                                                                     | replaced the whole dashboard with one error                                                                         |
| D-12 | fixes home copy: Learners' empty text, a student's welcome                                                                                                                                  | named a period it ignores; told students about "your school"                                                        |
| D-13 | shows expired credentials as Expired                                                                                                                                                        | showed Valid                                                                                                        |
| D-14 | offers every change only in Admin mode, address flags included                                                                                                                              | opened write dialogs in User mode from `?new=1`, `?invite=1`, `?import=1`                                           |
| D-15 | opens Edit Group on the stored values                                                                                                                                                       | showed abandoned edits as if saved                                                                                  |
| D-16 | keeps a pick after a failed Add and reports existing members                                                                                                                                | lost the pick; said "added"                                                                                         |
| D-17 | matches Add Many exactly (emails ignoring case) at any rank, counts new members only, names who was already in or not found, saves nothing when nobody was found, keeps the list on failure | cleared the list on failure, miscounted, missed matches past the fifth hit                                          |
| D-18 | blocks Add while members can't be read                                                                                                                                                      | could replace the whole membership (inferred)                                                                       |
| D-19 | warns before deleting a cohort group; Grades and Setup say it is gone                                                                                                                       | the term report failed; Setup showed "Group #id"                                                                    |
| D-20 | counts right ("1 group"; Students' pager counts members across pages) and never claims "none" under an error                                                                                | "1–1 of 1 groups"; "of 140 students" counting every member; "No groups" under a load error                          |
| D-21 | on the community platform: only the upgrade dialog on a write, invitations included, not-found for unknown records, the inbox from footer Notifications, one plan choice from every entry   | an extra "Something went wrong"; the dialog instead of not-found; two upgrade dialogs; invites reached `main`       |
| D-22 | says when a read fails instead of showing it empty (course pickers, Overview, record tabs, the invitations banner, course rows, My Standing)                                                | silent "—", "0" or "No course matches"; a skeleton that never ended                                                 |
| D-23 | lists each scheduled email's subject and time, for the picked course only                                                                                                                   | read the wrong fields (inferred); showed the previous course's rows                                                 |
| D-24 | names a feature that is turned off when it blocks an action                                                                                                                                 | "You don’t have permission to do that"                                                                              |
| D-25 | lets every group and credential be picked                                                                                                                                                   | stopped at the first 100                                                                                            |
| D-26 | shows only the channels the platform offers                                                                                                                                                 | let others be ticked and silently dropped them                                                                      |
| D-27 | refuses an announcement that reaches nobody                                                                                                                                                 | sent it                                                                                                             |
| D-28 | says why Send is unavailable without an audience                                                                                                                                            | disabled it silently                                                                                                |
| D-29 | skips and counts recipients who already hold a credential, names every failure in its own words, says when a group can't be read, issues to the group on screen                             | promised skipping but failed them; three names, raw text (inferred stale group)                                     |
| D-30 | opens Issue and Revoke clean                                                                                                                                                                | brought back old fields and a cancelled reason                                                                      |
| D-31 | follows a running report to its end                                                                                                                                                         | could spin forever (inferred)                                                                                       |
| D-32 | says why a download failed; offers none for an expired report                                                                                                                               | a generic error; a dead link                                                                                        |
| D-33 | labels report dates visibly and refuses From after To                                                                                                                                       | hidden labels; reversed ranges                                                                                      |
| D-34 | names course tasks in words and refreshes downloads on request                                                                                                                              | raw identifiers; files only on a later visit                                                                        |
| D-35 | offers no New Course while the rerun waits on the platform, and no copy promises one                                                                                                        | a permanently disabled button and a dialog that could never create; "rerun … from Courses" on home and its tips; New Course's QA findings (Q1/SIS-13, Q1/SIS-20, Q1/SIS-36, Q1/SIS-56) |
| D-36 | lists the courses the catalog search lists (the uncommitted work) plus every course the school placed in a term                                                                                    | with the uncommitted work alone, past terms vanished from Grades and courses with closed enrollment from every list |
| D-37 | shows an enrollment made in the SIS at once, on the roster and the record                                                                                                                   | after a reload (inferred)                                                                                           |
| D-38 | keeps unsaved changes across tab switches and a sibling list's save                                                                                                                         | dropped them without a word (inferred)                                                                              |
| D-40 | opens an unattempted score cleanly, hides the hint when grades can't change, explains frozen grades                                                                                         | an error on open; a misleading hint; a silent freeze                                                                |
| D-41 | reports an override as sent, applied by the learning platform                                                                                                                               | "Grade saved" before it applied                                                                                     |
| D-42 | refuses term dates that end before they start, and a course without a start date                                                                                                            | sent them                                                                                                           |
| D-43 | opens the Course card on stored values, says when school data can't be read, links to Setup, keeps 0 and refuses negatives                                                                  | opened empty for unlisted courses and overwrote the stored row on Save                                              |
| D-44 | picks teachers from all members by name, keeps a failed removal's dialog, removes teachers without email                                                                                    | "Pick a staff member" listed students; closed on failure; email-less teachers stuck                                 |
| D-45 | lets cutoffs be removed, accepts weights making 100 after rounding, names every input by row                                                                                                | blanking only; 33.3/33.3/33.4 refused; shared names                                                                 |
| D-46 | shows only this platform's courses: on a member's home and Courses, and on a student's record (Overview's count, Enrollment, Grades) | every platform's enrollments (Q1/SIS-8) |
| D-47 | shows students' names in the term report, explains a level without a cohort group, heads the refresh column, says "No courses." under All Terms, links to Reports                           | username twice; generic hint; headless column; text only                                                            |
| D-48 | brings the person to the page they asked for after any sign-in                                                                                                                              | home every time (inferred)                                                                                          |
| D-49 | turns each expiry into exactly one sign-in round trip                                                                                                                                       | could ignore a 401 or spin forever (inferred)                                                                       |
| D-50 | says when memberships can't be checked and never joins from a link                                                                                                                          | "No access to this platform"; could join from a link (inferred)                                                     |
| D-51 | names a previewed platform by its public name                                                                                                                                               | the raw key                                                                                                         |
| D-52 | offers Organizations on the 403 page and names the platform                                                                                                                                 | told the person to switch with no way to                                                                            |
| D-53 | says "No connection to the server." on writes, and that a send may have gone out, offers Try Again, refreshes on reconnect                                                                                                     | "Something went wrong"; no retry                                                                                    |
| D-54 | shows its own error page on a crash                                                                                                                                                         | the framework's default page                                                                                        |
| D-55 | opens every error page signed out; the sign-in hop goes only to sign-in, sign-out and join, refusing with a readable page                                                                   | some codes asked for sign-in; raw JSON; any path on the sign-in host                                                |
| D-56 | updates the invitations banner at once and reads "50+" past 50                                                                                                                              | stale after an invite; silently capped                                                                              |
| D-57 | describes import as it works and counts only imported rows                                                                                                                                  | promised adding new students; miscounted                                                                            |
| D-58 | offers Drop only on enrolled rows                                                                                                                                                           | on dropped rows too                                                                                                 |
| D-59 | shows a student their own record with names and values; stops Save when definitions can't be read; retries a failed cohort move                                                             | raw keys; Save over an error; no retry                                                                              |
| D-60 | asks before removing a guardian, subscribes them to every event and says in words what they receive, refuses the student as their own guardian, never duplicates the guardian group          | silent removal; no events, so guardians received nothing; raw codes; self-guardian; duplicates past 100 groups (inferred) |
| D-61 | says the teacher role is read-only, and gives Courses Taught loading, empty and error states                                                                                                | a tip saying it was set here; nothing while loading or empty                                                        |
| D-62 | heads another student's record "<platform> › Students › <name>" in User mode                                                                                                                | "<platform> › Details"                                                                                              |
| D-63 | keeps changes on screen after a refused stale save, and gives School the lists' changed-only Save and stale-save refusal                                                                    | dropped them; School always wrote, last writer winning                                                              |
| D-64 | names the courses and students a Setup removal or rename affects                                                                                                                            | they silently lost the value                                                                                        |
| D-65 | creates a cohort group only with no other unsaved change, and says it is linked                                                                                                             | silently saved everything, then told the admin to save                                                              |
| D-66 | names every problem, blank required cells and required record fields included, in its own words; Terms' Year has no "None"                                                                  | first problem only; silent blanks; browser bubbles                                                                  |
| D-67 | asks for a key when a name yields none, re-imports the same file                                                                                                                            | did nothing; ignored the file                                                                                       |
| D-68 | reads newer-format school data the same way on home and Setup                                                                                                                               | home offered "Set Up Your School"                                                                                   |
| D-69 | links pointers to Setup and to cohort groups                                                                                                                                                | plain text                                                                                                          |
| D-70 | describes School's fields without promising they are shown                                                                                                                                  | "shown to staff", shown nowhere                                                                                     |
| D-71 | never sends a member back after agent-only onboarding                                                                                                                                       | an endless loop (inferred)                                                                                          |
| D-73 | gives muted text, white initials on every avatar colour and the destructive red as text 4.5:1 contrast                                                                                                                                                             | left muted text out of the accessibility check; four avatar colours gave white initials 2.48 to 3.77:1, and its red text 3.76:1                                                                              |
| D-74 | opens new-window links in the system browser from every native app                                                                                                                          | Help, Organizations and Support did nothing on desktop and iOS (inferred)                                           |
| D-75 | saves exports in every native app                                                                                                                                                           | blocked on Linux, dropped on macOS (inferred)                                                                       |
| D-76 | sends sites the desktop window won't load to the system browser, localhost too outside a dev run                                                                                                                             | did nothing                                                                                                         |
| D-77 | says a native app launched offline can't reach the SIS, with Retry                                                                                                                          | a blank or engine error page                                                                                        |
| D-78 | lands every accepted native sign-in return on the sign-in landing, and opens checkout and Create the same way                                                                               | one return path had no page; one link opened in the window, the other outside                                       |
| D-79 | ships native releases without the inspector, and builds the MSIX package                                                                                                                    | "Inspect" in releases; a missing logo stopped the MSIX                                                              |
| D-80 | stays in English whatever language the person's browser or profile names                                                                                                                    | switched to the profile's language; the QA pass's Spanish findings (Q1/SHARED-6, Q1/OK-8) |
| D-81 | replaces each skeleton and loading caption with the loading indicator alone, wherever something loads                                                                                       | a skeleton in its place, or a caption ("Searching…", "Completing sign-in…")                                         |
| D-82 | names the member who has left the platform when a group change is refused because of them                                                                                                   | the platform's refusal, naming only a user id                                                                       |
| D-83 | returns focus to the menu button when the palette, opened from the phone sheet's Search, closes                                                                                             | dropped focus on the page (inferred)                                                                                |
| D-84 | shows home once the school data, the courses and the members count have answered, each analytics card, chart and list holding the loading indicator in its own place until its read answers | held the whole page for the slowest analytics read, up to about 24 s (Q1/SIS-63) |
| D-85 | asks before a reload, a closed tab or a navigation drops unsaved changes, and says so before a forced sign-in or a platform switch drops them | dropped them without a word (Q1/SIS-5) |
| D-86 | clears the palette on every close | kept the last query and its results (Q1/SHARED-3) |
| D-87 | lists the school's reports only: learners, groups, enrollments, courses and grades | the platform's whole catalog, agent, chat, pathway, program and video reports among them (Q1/SIS-46) |
| D-88 | words every refusal itself, naming a field by its label | the platform's text as it came: field keys, `non_field_errors`, exceptions (Q1/SHARED-2, Q1/SIS-28) |
| D-89 | titles every page "{page} · ibl.ai/sis" | "ibl.ai/sis" on every page, errors included (Q1/SHARED-10) |
| D-90 | makes initials of whole characters | half an emoji (Q1/SHARED-12) |
| D-91 | keeps the loading indicator in the middle of the visible part of the page at every width | centred it in the whole page it hides, at or below the fold on a phone (inferred) |
| D-92 | reads a student's courses and grades by their own id, and says when it can't | without a link row, the admin's own courses and grades (inferred) (Q1/SIS-7) |
| D-93 | trims every text it sends at both ends, Setup's cells included, and refuses a Setup name used twice or longer than 100 characters | stored the spaces, "Mathematics" twice and a 400-character subject (Q1/SIS-32) |
| D-94 | lists grade levels by Order in every choice | sorted them in Setup only (Q1/SIS-12) |
| D-95 | drops accents from a field's key and refuses a taken key or name before sending | "pr_f_rence"; a 500 and "Something went wrong" (Q1/SIS-37) |
| D-96 | keeps only the refused rows once Import ran, so Import never resends an imported row, and takes the same file again | a second click imported again; the same file did nothing (Q1/SIS-25) |
| D-97 | leaves no `?new=1` behind once a group is created | Back reopened an empty New Group (Q1/SIS-29) |
| D-98 | keeps only the names not found in Add Many | emptied the box (Q1/SIS-23) |
| D-99 | shows a username once when there is no name | the username twice in the gradebook (Q1/SIS-24) |
| D-100 | shows the platform's codes in words: enrollment modes, certificate and report states | "audit", "audit_passing", raw states (Q1/SIS-47) |
| D-101 | reads a count of one in the singular | "1 seats", "1 courses left out" (Q1/SIS-48) |
| D-102 | names each course the term GPA leaves out, and why, on the record and in the term report | a count alone; a grade with no letter left out unexplained (Q1/SIS-11) |
| D-103 | reads Average Grade in the platform's unit, "—" when nothing is graded, and "{n} joined this period" beside Active Learners | guessed the unit, so 1% read 100% (inferred); "0%" with nothing graded; "{n} registered" (Q1/SIS-31, Q1/SIS-50) |
| D-104 | says "No students on this page" (or staff) when other members fill a page, and "No students yet" only when there are none | "No students yet" while later pages held students (inferred) (Q1/SIS-21) |
| D-105 | says Invite Staff's invitee joins as a member, made an admin from their staff page | promised staff and sent a member's invitation (Q1/SIS-10) |
| D-106 | issues a group's credential to its students only | its staff too (inferred) (Q1/SIS-19) |
| D-107 | says "on the platform" where the first SIS named a retired product | "Skills AI" in nine tips (Q1/SIS-45) |
| D-108 | opens Support at the documentation's final address | an address that redirects (Q1/SIS-49) |
| D-109 | moves a student between cohort groups by their own membership only | rewrote each group's whole member list, so two saves could undo each other (inferred) (Q1/SIS-34) |
| D-110 | names Meeting Days as a group, the member pickers and the Add Many box by purpose, and each gradebook score with its score | bare day buttons; names taken from placeholders; cells without the score (Q1/SIS-55) |
| D-111 | gives each bad import line its reason | the line and value alone (Q1/SIS-53) |
| D-112 | heads each Setup column once and spans an empty list's row across the table | two "Actions" headers; a row one column too wide (Q1/SIS-54) |
| D-113 | shows each course's dates, or "Self-paced" | "— – —" on every row (Q1/SIS-9) |
| D-114 | refuses a group name another group has, ignoring case, before sending, in New Group, Edit Group and Create Cohort Group; a group's own name, in any case, is never another's | sent it; the platform refused only an exact match |
| D-115 | gives each chart bar's date and count to the keyboard and screen readers | on pointer hover only |
| D-116 | sends focus to the page's heading when a dialog's action removed its opener or left the page | left it on another control or nowhere |
| D-117 | writes a roster cell a spreadsheet would run as a formula as text | wrote it as typed (inferred) |
| D-118 | gives up on a read the platform hasn't answered after 30 seconds, saying so with Try Again | kept its loading indicator until the browser gave up |
| D-119 | reads a student record or group again just before each save and writes only this admin's change | wrote what the page had read, so a second admin's save undid the first's |
| D-120 | names the avatar menu's button "Account menu", apart from the Account item inside it | "More options" (Q1/SHARED-13) |
| D-121 | names the account window's info buttons "About {the setting beside it}", leaves Management's cells to their content and column, and finishes "Select role for" and "Toggle user status for" with the user's name, else their username | the wrong info-button name, a code key per cell, "Select role for" with no name (Q1/SHARED-5, Q1/SHARED-14) |
| D-122 | names the phone sheet "Navigation" for assistive technology, with no description | "Sidebar", described "Displays the mobile sidebar." (Q1/SHARED-11) |
| D-123 | shows the inbox's loading indicator alone, and a failed inbox or bell read with Try Again | "Loading notifications...", "Error loading notifications", and "No new notifications." for a failed bell read |
| D-124 | saves a course's placement by reading the school data again and writing only that course's row, refused only when that row changed meanwhile | refused the save when any course's placement had changed meanwhile (inferred) |
| D-125 | takes GPA points to two decimals (A− 3.67, B+ 3.33) | tenths only: A− could be 3.7, not 3.67 |
| D-126 | says "Still waiting for the platform — this can take a while." beside a write unanswered after 30 seconds, never cutting it short | waited without a word |
| D-127 | keeps a record's grade level among the field's choices when Setup no longer lists it, so the record's other changes save | took it out of the choices, so the record refused every save until a current level was picked (inferred) |
| D-128 | says a deactivated student's record is unreadable until they are reactivated | "You don’t have permission to do that" to the admin who can reactivate them |
| D-129 | says deleting a Student Field deletes every student's value for it, as the platform does (its values cascade with the field) | "Values already stored on students stay in their records." while the platform deleted them |

### Follow-ups Outside This Feature

These belong to the shared ibl.ai components, the sign-in app or the platform, not to this port
(constitution I: an SDK gap is fixed in the SDK, in a paired checkout, and stays listed here until the
release that carries the fix ships). The port ships with them meanwhile; the SDK upgrade that takes such a release removes the entry and gives its `Q<n>/<ID>`, in `qa/` too, to the journey it adds or amends, which fails before the upgrade and passes after (NOTIF-03 among them). This feature's paired SDK checkout (`sdk/001-port-existing-sis`) fixes what an entry marks "this feature", in one SDK release that carries them all — D-90, D-120 to D-123, the credit badge's checkout link and the inbox's start on the content line — which T114 takes (FR-002); the rest waits on its owner. The entries:

- **Notifications**: a failed bell read reads "No new notifications."; "View all" may leave the list open; a deep link on a phone opens no detail; a member's inbox asks for recipients it may not read; an empty admin inbox switches to Alerts without checking the right. An admin lands on Alerts, template management, from the footer's Notifications and the bell's View all, and `NotificationDisplay` takes no starting tab (web-containers 2.1.0); Alerts lists other apps' templates and internal names (Q1/SHARED-4). The inbox shows the captions "Loading notifications..." and "Error loading notifications" where constitution I asks for the spinner alone (NOTIF-03). This feature: the inbox's captions and the failed bell read (D-123), and the inbox list starting on the page's content line (T129); the rest waits on a later SDK change.
- **Sidebar**: ⌘B is taken even inside text fields. A desktop has two toggles, one in the sidebar's header and one in the top bar, and the phone sheet is a dialog titled "Sidebar" and described "Displays the mobile sidebar." for assistive technology (Q1/SHARED-11). This feature: the sheet's name (D-122); ⌘B and the two toggles wait on a later SDK change.
- **Invitations**: Invite Staff can't make the invitee staff, and a malformed address does nothing and says nothing (Q1/SIS-38).
- **Sign-out and sign-in**: sign-out removes the signal sibling apps watch and resets the sidebar choice; the sign-in landing accepts any session it is handed, so a crafted link can sign a visitor in as someone else; identity is written to cookies shared across a parent domain; the session arrives in the landing's address (`?data=`), which the host's request logs can keep, and `SsoLogin` leaves that address in the browser's history. The sign-in app picks its headline from `app=`, and the SIS signs in as `mentor`, so it reads "Create Your Own Agent" until the sign-in app has an SIS entry (Q1/SIS-44).
- **Onboarding**: saving agents in Management wipes the questions, which nothing can author; "Meet {agent}" never opens the agent; its invite step speaks of agents ("Teammates can collaborate on agents and your workspace") (Q1/SHARED-7).
- **Account window**: the Advanced tab names the info buttons beside "Recommendation System Prompts" and "User Agent Creation" "More info about public registration"; Management › Users names its cells "user-management-email-column" and leaves "Select role for" and "Toggle user status for" unfinished for a user with no name (Q1/SHARED-5, Q1/SHARED-14). This feature: every name here (D-121).
- **Shared components' reads**: the bell, the inbox and the account window wait for an answer as long as the browser does; ERR-08's 30 seconds binds the SIS's own reads. A later SDK change.
- **Credit badge**: its Upgrade opens the SDK's own plan list, not the upgrade dialog's plan choice, because `CreditBalance` takes no checkout link (web-containers 2.1.0); until the SIS takes the release that adds one (T114), HOUSE-06 fails at the badge (D-21).
- **Avatar menu**: the button that opens it is named "More options", not "Account" or the person's name (Q1/SHARED-13); its initials and the Profile dialog's cut UTF-16 units (web-utils 3.0.2 `getInitials`), so "Club 🎓" reads "C�" (Q1/SHARED-12). This feature: the button's name and the initials (D-120, D-90).

### Waiting on the Platform

This list carries the first SIS's `TODOS.md`, which this repository doesn't keep as a file; a gap
found while building is added here. The SIS writes no endpoint of its own and ships on the
backends as they are (`iblai-dm-pro` 6.1.0 at `8dad5760b` or later, the first release with the edX proxy, and `iblai-edx-pro@ae705e8`). Everything below needs a
change in the Data Manager (DM) or in Open edX (the learning platform and Studio) before it can
exist or stop being a workaround. Two open pull requests carry part of it,
[iblai-dm-pro#3104](https://github.com/iblai/iblai-dm-pro/pull/3104) and
[iblai-edx-pro#214](https://github.com/iblai/iblai-edx-pro/pull/214); neither is in production.
Each entry: what the SIS does today · what it needs · where that change sits. The change that brings a shipped fix into the SIS removes its entry and gives its `Q<n>/<ID>` to the journeys it adds. The endpoints named
here are the platform changes each gap waits for, not choices for the SIS.

**Removed from the first SIS on 2026-10-09**

- **Attendance** — a day view across courses, a monthly grid per student and a weekly grid per course, with "present" derived from time spent in the course that day (the analytics per-learner `engagement/…/courses/{id}/time/users/{username}/over-time` route, one call per learner). Removed: it stood in for a record nobody keeps. Needs a DM attendance model — one row per course run, learner and day with a status (present, absent, tardy, excused), a note and who recorded it; `GET`/`POST /api/attendance/course/` (a course's sheet for a day or a range, bulk upsert) and `GET /api/attendance/user/` (a learner's records on a platform between two dates); writes for admin and staff links of the platform, reads for the learner, their watchers and admins. Built and withdrawn from #3104 (new routes). `engagement/…/time/users` honouring its dates (in #3104) gives a batched read. To bring the old grids back, start from the first SIS's scaffold commit `520cd30` (`lib/sis/attendance.ts`) and read per-day time from the per-learner `over-time` route, the only one that honours its dates.
- **Search by name** — the directory and the member picker search `GET /api/core/platform/users/?query=`, which matches username and email; the picker no longer promises a name search. #3104 adds it.

**Kept, working through a workaround**

- **Students and Staff** — both pages read the same directory page and keep the rows with the right flags in the browser, so the pager counts every member, a page can show few rows, and a guardian with a membership lists as a student and receives a group's credential (CRD-04). Needs `is_admin`/`is_staff` parsed as booleans, a `group_id` filter and name search on `GET /api/core/platform/users/` (#3104); then the filters move server-side and Groups can filter the directory.
- **Drop** — the Enrollment tab links to the instructor dashboard's membership view. Needs `POST /api/ibl/enrollment/unenroll/` and `unenroll/bulk/` to admit course staff (#214; today global staff only, 404 for a platform admin); then Drop is a button.
- **Guardians** — a guardian is a platform user made a watcher of the student (DM watched groups) and receives copies of the student's notifications; there is no guardian view. Needs the watcher permission on demographics GET and the assertions list, and a watcher branch in the analytics admin-or-self permission (#3104); then a guardian signs in and sees the record, the grades and the credentials.
- **School data** — years, terms, grade levels, periods, rooms, subjects and every course's meeting pattern live in the platform metadata under `sis`, whose GET is anonymous. Needs the `SIS_SCHOOL` platform configuration (members read, admins write) on `/api/core/platform/configurations/` (#3104); then the data moves there and stops being public. The QA pass of 2026-11-25 read it signed out (Q1/SIS-40). The DM merges each save into the metadata without a lock, and the shared components' onboarding saves send the whole metadata, `sis` included, as they last read it, so two saves at one moment can lose one.
- **The student record** — the DM lets a student read and PUT their own demographics, and its DELETE wipes the record on every platform; the SIS lets a student read only and calls no DELETE. Needs a per-field `self_access` (hidden, read, write) and an admin-only, platform-scoped DELETE (#3104); then the record form hides and locks fields per the definition. A student can so change any value of their own school record — Student ID, Grade Level, Enrollment Status, guardian and emergency contacts among them — which admins read as the school's and act on; the SIS shows what the platform holds, and the cohort group moves only when an admin saves a new grade level (STU-37). AUTH-24 names this write in every run (Q1/SIS-41).
- **Country of residence** — the DM record has `country_of_birth` and no residence column, so the SIS keeps it as the platform custom field `country_of_residence` (an ISO 3166-1 alpha-3 code), created on the first save that carries a value; a student on two platforms has one record and two residence fields. Needs a `country_of_residence` base column beside `country_of_birth`; then it moves into the shared record and the seed row goes.
- **Pending invitations** — listed, never revoked: `DELETE /api/catalog/invitations/platform/` and `…/course/` answer 200 and delete nothing. Needs the DELETE to revoke a pending invitation (#3104: 204, 404, 409 for a redeemed one); then the list gets a Revoke action.
- **CSV import** — works; the learning platform relays `course_enrollment.updated` inside the transaction, one try, so an import can lose a student from the DM directory. #214 relays after commit. Nothing changes in the SIS.
- **Membership links** — `GET /api/core/users/platforms/` lists another platform's members for a member who names it, `IsPlatformAdminOfUser` is not bound to the token's platform, and the POST creates stub users for unknown ids. #3104 fixes all three; the SIS sends only ids it already has. Nothing changes in the SIS.
- **Group links** — `POST /api/core/user_groups/link/`, the per-member write cohort moves use (D-109), doesn't check that the user belongs to the group's platform (a `TODO` in the DM) and answers 500 for an unknown user or group; the SIS sends only ids it read from this platform. Needs the check and a refusal in the DM. Nothing changes in the SIS.
- **List order** — the course search, user groups and watched groups page a list with no fixed order, so a row changed between two page reads can repeat or go missing; the SIS drops a repeated row and asks the search for `alphabetical=true`. Needs a fixed order on all three in the DM.

**Off since the edX JWT left the browser (2026-11-29)**

The sign-in app stopped handing apps the edX JWT (iblai-web-frontend `67bd4d2d1`), so the learning
platform and Studio are called through the DM's edX proxy (`<dmUrl>/v1/lms`, `<dmUrl>/v1/studio`,
the DM token). The proxy blocks the `api/ibl/*` routes (the learning-platform probe answers 403),
and four features have no route:

- **Make or Remove Teacher** (the platform-wide learning-platform `org-staff` role, `POST /api/ibl/users/manage/roles/`) — the Staff page shows the role and says it can't change it. Needs the proxy to admit that route for platform admins, or an `is_staff` write on the DM's `POST /api/core/users/platforms/` (it takes `is_admin` only).
- **New Course** (a Studio rerun, `POST /api/ibl/manage/course/`) — course runs are made in Studio, and the SIS offers no way to create one (D-35). Needs the proxy to admit the rerun route, or a DM rerun endpoint. The rerun lets an org admin rerun any org's course into their own; #214 checks write access on the source course. The first SIS's ledger still listed the rerun as working, an entry written before the proxy.
- **Import new students** — `register_and_enroll_students` through the proxy enrolls existing members only; one unknown email refuses the whole file. The dialog says so. Needs the DM's tenancy check to let the import create accounts for the token's platform.
- **The embedded gradebook** (the Open edX gradebook MFE, which took the JWT by `postMessage`) — removed; a platform without the gradebook API shows that state and no fallback. Needs a way to sign the MFE in without a browser-held JWT. The QA pass found it blank (Q1/SIS-62).

**Never built — needs an endpoint that does not exist**

- **Add a student without an email round trip** — today an invitation by email or the CSV import. Needs a create-only `POST /api/core/platform/users/create/` (username, email, optional name; created on edX, mirrored into the DM, linked to the platform; 409 when taken; no token minted). Built and withdrawn from #3104.
- **Report cards** — a letter, percent, credits and comment per student and course, kept by the school. Needs a `ReportCardEntry` model with `GET`/`POST /api/attendance/report-card/course/` and `GET …/report-card/user/`. Built and withdrawn from #3104. The term report in Grades is computed from learning-platform progress and the GPA scale meanwhile.
- **Terms and course placements as a model** — today platform-metadata arrays written whole (two admins editing Setup at once overwrite each other; compare-on-save refuses a stale list).
- **Messaging threads** — today the one-way notification builder and course email.
- **Report generators** — `attendance-report` and `report-card` generators and an `xlsx` handler on the existing reports route (they depend on the two models above).
- **Drop through the DM** — `DELETE /api/catalog/enrollment/courses/` over the existing `unenroll_user()` helper, the fallback if Drop must not go through the edX enrollment API.
- **Smaller DM items** — course metadata `/api/catalog/metadata/course/` admitting a platform admin of the course's platform (per-run course data); `performance/…/grading/per-learner` declaring `page`, `length` and `search` (today ten rows); the catalog enrollment search admitting a platform admin without a named user (a roster fallback); demographics PATCH.
- **A course-run list per platform for every member** — the standard learning-platform route is blocked at the edge for every browser; Studio's `home/courses` lists only what the caller can author, and for edX global staff every course on the instance, past the DM proxy's 20 s timeout; the DM course search the admin list draws from leaves out ended runs, runs outside their enrollment window, hidden runs and runs not in the DM catalog. Students list their own enrollments. A gateway ticket or an ibl route, the learning-platform team's call. Meanwhile D-36 keeps every course the school placed in a term listed.

**Found while specifying (2026-12-01)**

- **Course report downloads** — the learning platform's course report files open as plain links to its media URLs, which anyone holding the link can read (confirmed live 2026-12-01: a request with no cookie or token got the CSV; research R8). Needs downloads that check the requester's rights. The SIS keeps offering them to admins (RPT-07), and the native apps open them in the system browser (NAT-11).

**Found by the QA pass of 2026-11-25**

- **Platform logo** — the DM's platform logo route answers ibl.ai's logo, with the platform's name as its alternative text, when the platform has none, so the sidebar shows ibl.ai's logo and D-01's name never shows. Needs an answer the SIS can tell apart, from the DM's logo route (Q1/SHARED-8).
- **A service account's enrollments** — the learning platform's `GET /api/enrollment/v1/enrollment?user=` answered 500 for a service account five times in a row, so its Enrollment and Grades tabs say they couldn't be read (FR-021). Needs the learning platform's enrollment API to answer for every account (Q1/SIS-57).
- **Student fields** — a field whose name is already taken makes the DM answer 500 instead of refusing it; the SIS refuses it before sending (SET-32). Needs a refusal naming the field, from the DM's field definitions route (Q1/SIS-37).
- **Analytics** — `overview/…/active-users` answers in about 18.5 s at every date range, from one day to none, and `overview/…/learners` in about 12 s; the same request repeated within two minutes is no faster, so the DM's hour cache doesn't answer them (measured 2026-12-02); the platform's other analytics answer in under a second. Home shows without them (D-84). Needs both DM routes to answer within a second (Q1/SIS-63). `average-grade` answers 0 alike for nothing graded and a zero average, so both read "—" (HOME-04); it needs to answer none when nothing is graded.

### Out of Scope

- Everything Waiting on the Platform says waits on a platform change: attendance, report cards, search by name, a guardian's own view, revoking invitations, adding a student without an email round trip, making or removing teachers, creating courses, importing new students, the embedded gradebook.
- Any feature the first SIS doesn't have — cancelling or editing a scheduled email, showing a credential's revocation reason, and enforcing a course's seats among them.
- Moving production: the web address, store listings, retiring the first SIS; signing certificates and store submissions.
- Running the journeys in continuous integration.
- Spanish, French and Chinese, for now (removed 2026-12-01): the four languages return in a later feature, which also meets two shared-component gaps — the Profile dialog can't choose Chinese, and onboarding's sector names are English in every language.

### Key Entities

- **Platform**: a school; its key is in every address; it has a name, a logo, a sector, a plan and its school data.
- **Member**: a person on a platform — a student, or staff (an admin; a teacher is an admin in this version) — active or deactivated, with the day they joined.
- **Student record**: a member's personal details and school record; in the SIS admins write it and the student reads it, though the platform lets the student write it too (Waiting on the Platform).
- **Student field**: one field of the school record — name, key, type, choices, required, active, order.
- **Guardian**: a member who receives copies of a student's notifications.
- **School data**: address, phone, time zone, GPA scale, school years, terms, grade levels with their cohort groups, periods, rooms, subjects, and each course's placement (term, subject, grade level, period, room, days, credits, seats).
- **Course**: one course run on the learning platform — name, number, run, dates — with its roster, teachers, gradebook and grading policy.
- **Enrollment**: a member in a course — mode, since when, active or dropped — with grade, letter and progress.
- **Invitation**: to the platform or to a course, pending until used.
- **Grade override**: a changed score on a graded assignment, with who changed it, when and why.
- **Group**: a set of members — homeroom, cohort, club; a grade level's cohort group.
- **Course email**: to a course's learners, staff or the sender, sent now or scheduled.
- **Announcement and notification**: to everyone, a group or named people, by email and in the app; read in the inbox.
- **Credential**: defined on the platform; issued to a member for a course, valid, revoked with a reason, or expired; certificates come from the learning platform.
- **Report**: a platform report run for a period (status, expiry, CSV), or a course's roster file.
- **Sample school**: Northbridge Academy, the community platform's read-only stand-in.
- **QA pass**: a run of QA over the SIS, kept under `qa/`, its findings each answered in this specification.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: 100% of the Route Inventory's routes answer at the same URL shape as in the first SIS.
- **SC-002**: 100% of journey IDs have exactly one automated test (the native steps FR-050 excepts have their recorded checklist instead), and every test passes, or reports a skip naming a missing precondition, in one named run against the build that would ship on the throwaway platform (the sample school's journeys on the community platform); zero tests name no journey.
- **SC-003**: Every route is visited by at least one journey at desktop width, and by X-01 at 320 and 412 px.
- **SC-004**: Run against the first SIS's build and the new SIS's on the same throwaway platform (quickstart §7), every journey without a `D-nn` tag gives the same result in both, or fails on the first SIS only where a Deliberate Differences row says why; the hand-over names that run.
- **SC-005**: The automated check finds zero WCAG 2.1 AA violations on every page, tab and dialog the journeys open; A11Y-04 does the main tasks of each story by keyboard alone, and each release's QA pass (FR-071) checks what no automated check sees.
- **SC-006**: Zero pages scroll sideways at 320 or 412 px.
- **SC-007**: With the browser and the profile set to Spanish, French or Chinese, 100% of pages stay in English, and zero pages show a banned word.
- **SC-008**: In 100% of journey runs, no page's content changes after its first complete view without the person's action, except home's analytics places filling, which move nothing else, and a refresh once the connection returns (ERR-04).
- **SC-009**: In the journey runs, 95% of pages show their complete first view within 10 seconds, and none takes longer than 30. Each named run reports it, from navigation to the moment the page's loading indicator gives way, leaving out pages a journey slows on purpose (FR-053) and ERR-03's waits, a first view that ends in ERR-08's failure counting as complete when the failure shows; it is reported, not a condition of done (research R16, FR-057). Home shows before its analytics answer (FR-020).
- **SC-010**: Each native app installs, signs in with a password, opens an outside link and saves an export, and the shell smoke check passes on Linux, macOS and Windows.
- **SC-011**: Zero features Waiting on the Platform lists as removed, off or never built appear, and 100% of the workarounds it lists as kept still work, each in a journey that passes: Students and Staff in STU-05 and STF-02, Drop in STU-40, Guardians in STU-50, School data in SET-09 and SET-25, the student record in MEM-07, Country of residence in STU-35, Pending invitations in STU-12, CSV import in STU-17, Membership links in STU-26, STU-27, STF-09 and STF-10, which send only ids the SIS already holds, Group links in STU-37, and List order in CRS-02.
- **SC-012**: Every behaviour that differs from the first SIS is in the Deliberate Differences table, and nothing outside it differs in SC-004's run.
- **SC-013**: 100% of the findings of every QA pass under `qa/` are answered and tagged, and `pnpm e2e:gate` reports no QA error.
- **SC-014**: On every page the journeys open, at desktop and phone width, everything that starts a row in a column starts within 1 px of one vertical line and the top bar's right cluster ends where the content does, measured on what is painted (research R20); on a desktop only the main area scrolls, its scrollbar at its right edge; a shared component the SIS hosts (the inbox, the setup flow) sits full width with no card or border.

## Assumptions

- **Source**: `iblai/sis` at commit `42a9317`, plus the uncommitted work on its `main` as of 2026-11-30 23:29 (+08:00), copied here as `reference/first-sis-uncommitted.diff` (sha256 `60b17fad920723ac…`, 19 files). Anything committed there later is ported as its own change.
- **Gaps**: Waiting on the Platform carries the first SIS's `TODOS.md`, with the uncommitted work's update; this repository keeps no `TODOS.md`.
- **Platform**: the same ibl.ai platform, endpoints and shared ibl.ai components as the first SIS, at the SDK release it runs.
- **Roles**: a teacher is a platform admin in this version, so every teacher reads and changes every student's record, guardians and emergency contacts included (FR-013); the learning platform's teacher role is shown, not changed.
- **Changeover**: until the first SIS retires (Out of Scope), both apps run on the same platforms and write the same school data, so its format stays version 1; meanwhile the first SIS still saves School with the last writer winning and overwrites an unlisted course's placement, which D-63 and D-43 fix only here.
- **Test infrastructure**: a throwaway platform with a token that can create accounts; the journeys that pass through email are checked by hand past the email until the DM's AgentMail API is available.
- **Days and times**: as in the first SIS, "today", home's last N days and a course date's start or end of day are UTC days, and Schedule For is the browser's local time; so is every time the SIS shows — a send time (MSG-08), an override (CRS-35), a notification (NOTIF-04), a report's start and expiry (RPT-01), a credential's issue and expiry (STU-47) — written by the browser's own formatting; the school's Time Zone (SET-08) is stored and read by nothing.
- **Native apps**: they load the live SIS host, with the signing identities and store accounts the first SIS uses.
- **The first SIS's tests**: its e2e journeys and checkpoint ledger are a cross-reference only; the journeys here replace them.
- **Inferred behaviour**: first-SIS behaviours marked "(inferred)" in the differences table are confirmed live before implementing.
- **Constitution**: version 7.0.1 (2026-12-03) matches this specification, including home's analytics places (Principle I), the QA pass and its tags (Principle VI), exact saves (Principle VII), where platform gaps are recorded (Waiting on the Platform), English for now (Principle V), the community sample on `main` (Principles II, III and IV), the first run inside the app shell (Principle I) and read-only admin pages in User mode (Principle IV).
