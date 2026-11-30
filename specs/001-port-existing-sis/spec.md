# Feature Specification: Port the First SIS

**Feature Branch**: `001-port-existing-sis`

**Created**: 2026-12-01

**Status**: Draft

**Input**: User description: "to bootstrap the new SIS, just refactor every single thing from the
existing SIS (its `main` checkout in the workspace). still, do not specify any machine specific
paths. if you need a file, copy it over. make sure the user's every single route / journey is
specified and tested etc etc" — then, for the same feature: "come up with every journey for the spec
by yourself. the existing journeys are not complete"; "take the 19 files of uncommitted work from
today of SIS into consideration"; "do not include CI e2e"; and "remove i18n for now pls".

**The first SIS** is the student information system in the `iblai/sis` repository at commit
`42a9317`, plus the uncommitted work on its `main` on 2026-11-30 (copied into this feature as
`reference/first-sis-uncommitted.diff`). This feature rebuilds it in this repository: the same
routes, the same journeys and the same platform data, under this repository's constitution. The
journeys below are derived from what the first SIS does, read from its code area by area, not from
its test suite, which skips behaviour and leaves gaps it names itself.

## Clarifications

### Session 2026-12-01

- Q: Should the port fix the first SIS's defects listed in the Deliberate Differences table (D-01 to D-79), or copy the first SIS exactly and fix them later? → A: Fix all 79 in the port; none is deferred to a later spec.
- Q: Should the course list (Courses, Grades and every course picker) show the catalog's current courses plus every course the school has placed in a term, so that past terms stay reachable? → A: Yes — the catalog's current courses plus every course the school placed in a term (D-36).
- Q: How should the journeys that run through an email, such as an invited person signing up and a password reset, be tested? → A: Add both journeys and automate them up to the email; check the steps in the email and the sign-in app by hand, from written steps, before each release; automate them fully once the DM's AgentMail API is available.
- Q: Can the few native-app steps that need a person at the device be checked by hand before each native release, instead of by an automated test? → A: Yes — the shell scripts automate what they can and print those steps (NAT-01, NAT-02, NAT-04, NAT-08) as a checklist tagged with each journey ID, whose result is recorded in each native release's hand-over.
- Q: Should anything that loads show the first SIS's skeleton, or a caption such as "Searching…" or "Completing sign-in…"? → A: No — the loading indicator alone, as constitution I asks (D-81). HOME-06's dimmed cards with a spinner beside the select stay: no caption, nothing half-built.
- Q: At which phone widths must every page work? → A: 320 and 412 px; WCAG 2.1 AA measures reflow at 320 (FR-023, X-01).

## User Scenarios & Testing _(mandatory)_

Every acceptance scenario is a **journey** with an ID (`AUTH-01`, `STU-12`, …). A journey names
who acts, where they start, what they do and what they see. "Admin" is an admin of the platform
in the URL; "Admin mode" and "User mode" are the switch only an admin has; "member" is anyone else
on the platform, usually a student. `[was X]` names the first SIS's e2e checkpoint that covered
the journey, if any.

A journey tagged `D-nn` behaves differently from the first SIS on purpose; the table "Deliberate
Differences from the First SIS" under Requirements says how and why.

### User Story 1 - Sign in and land in the right school (Priority: P1)

A person signs in once with ibl.ai and lands on their school's platform; a link to any SIS page
brings them to that page after sign-in; when something goes wrong, the page says what and offers a
way on.

**Why this priority**: nothing else works without it.

**Independent Test**: from a fresh browser profile, open the SIS and a deep link, sign in as the test
admin and as the test student, sign out, and make the session and the platform's answers fail.

**Acceptance Scenarios**:

1. **AUTH-01** — Given a signed-out visitor, when they open the SIS, then only the loading indicator shows until the sign-in app opens, asking for no particular platform; after sign-in, the sign-in landing shows the loading indicator alone (named "Completing sign-in…" for assistive technology), then they land on their own platform's home, never the community platform when they hold another. _[was A1, A1b; D-81]_
2. **AUTH-02** — Given a signed-out visitor following a link to a page on a platform, when they sign in, then they land on that page of that platform. _[was A7; D-48]_
3. **AUTH-03** — Given a signed-in person, when they open `/`, then they land on the platform they last used, else the first platform they hold that isn't the community one, else the community platform, with no extra history entry. _[was A1b, H1]_
4. **AUTH-04** — Given a link without a platform (`/students?invite=1#row`), when a signed-in person opens it, then that page opens on their platform with its query and fragment; a signed-out visitor signs in first and then lands there. _[was A3; D-48]_
5. **AUTH-05** — Given a platform address no page matches (`/platform/<key>/nope`), or a path whose encoding is broken, then the 404 page shows: "Error 404", "Not found", "We could not find what you were looking for." _[was A6, A10]_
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
16. **AUTH-16** — Given an expired session, or any read or write answered "not signed in", then exactly one trip through sign-in follows and the person returns to the page they were on. _[D-48, D-49]_
17. **AUTH-17** — Given a signed-in person, when they choose Log Out (or Sign In Again on an error page), then the session clears and the sign-in app's sign-out opens with the platform and a way back; the next visit asks to sign in to that platform. _[was S24]_
18. **AUTH-18** — Given a tab still on platform A after the person switched to platform B in another tab, when that tab next talks to the platform, then it moves to B's home before sending anything.
19. **AUTH-19** — Given any `/error/<code>` page, then it opens without sign-in as a card with the ibl.ai logo, "Error {code}", a title, one line, "Go Home" and "Sign In Again"; an unknown code reads "Something went wrong" and "Please try again." _[D-55]_
20. **AUTH-20** — Given a page that crashes, then the SIS's own error card shows with Go Home and Sign In Again. _[D-54]_
21. **AUTH-21** — Given any page under a platform, then the loading indicator alone (named "Loading…" for assistive technology) holds the screen until the session and the platform are settled; then the shell appears. _[was S23]_
22. **ERR-01** — Given a read answered with a server error, then "Couldn’t load this" shows with the platform's reason (or "Something went wrong") and Try Again, never an empty state. _[was E1; D-53]_
23. **ERR-02** — Given a read refused, then "You don’t have permission to do that" shows in place of the content; a refused write says the same where the person acted.
24. **ERR-03** — Given a throttled read or write, then it is retried after the wait the platform names (up to about 30 seconds) while the page keeps its loading state, and only then fails with the platform's words. _[was E2]_
25. **ERR-04** — Given no network, then a read shows "No connection to the server." with Try Again, a write says the same where the person acted, and reads refresh by themselves when the connection returns. _[D-53]_
26. **ERR-05** — Given a link to a student, staff member, group or course the platform doesn't know, then "<X> Not Found", "Nothing on this platform matches this link. It may have been removed." and "Back to <list>" show, without the page's tools. _[was E4]_
27. **ERR-06** — Given a failed courses or members read on home, then that card shows "Couldn’t load this" with "—". _[was E3]_
28. **AUTH-22** — Given an admin invites someone new to the platform, when that person opens the invitation email, signs up in the sign-in app and signs in, then they land on the platform's home as a member. _[was C2, up to the invitation]_
29. **AUTH-23** — Given a person who forgot their password, when they reset it from the sign-in app's email and sign in, then they land on their platform's home.

---

### User Story 2 - Find your way around (Priority: P1)

Everyone moves through the SIS from the sidebar, the top bar, the breadcrumbs and the ⌘K palette;
an admin flips between Admin mode and User mode to see what a member sees.

**Why this priority**: every other journey starts in the shell.

**Independent Test**: sign in as the test admin and as the test student, then walk every sidebar
row, footer action, palette action, profile-menu item and help tip at desktop and phone width.

**Acceptance Scenarios**:

1. **SHELL-01** — Given an admin in Admin mode on a desktop, when any page loads, then the sidebar shows the platform's logo linking home (its name when the logo can't load), Search, the rows Home, Students, Staff, Courses, Groups, Grades, Credentials, Reports and Messages, a divider and Setup, and the footer Notifications, Invites, Management, API, Secrets, Monetization (only on a platform that charges), Advanced and Support. _[was S1, S7, S19; D-01]_
2. **SHELL-02** — Given an admin in User mode, or a member, when any page loads, then the sidebar rows are Home, Courses and Details (their own record) and the footer holds Notifications and Support. _[was S14, M1, M2, S27]_
3. **SHELL-03** — Given anyone signed in, when they choose a sidebar row, then that page opens and its row is marked as the current page (Details on their own record); a row can also open in a new tab. _[was S1; D-02]_
4. **SHELL-04** — Given any page, when the person selects the logo, then the platform's home opens. _[was S9]_
5. **SHELL-05** — Given an admin in Admin mode, when they choose a footer action, then Notifications opens the inbox, Invites opens the invitation dialog, Support opens the documentation in a new tab, and Management, API, Secrets, Monetization and Advanced open the account window on that tab, where Management finds a member and opens their profile. _[was S7, S19, S21]_
6. **SHELL-06** — Given a desktop, when the person presses ⌘B (Ctrl+B) or a sidebar toggle, then the sidebar collapses to an icon rail whose icons show their labels on hover, stays collapsed through reloads for a week, and ⌘B expands it again. _[was S8]_
7. **SHELL-07** — Given a phone, when the person taps the menu button or presses ⌘B, then the sidebar opens as a sheet that closes on a tap outside, Escape, its own toggle, a row or the logo; Search closes the sheet and opens the palette; the sheet's state is not remembered. _[was S27]_
8. **SHELL-08** — Given a phone where a sheet row has just navigated, when the person taps the menu button once, then the sheet opens. _[D-03]_
9. **SHELL-09** — Given an admin on a phone, when they open the sheet, then the User/Admin switch sits below the rows, and never in the top bar. _[was S25]_
10. **SHELL-10** — Given an admin on a desktop, then the 64 px top bar holds, from the left, the sidebar toggle (tooltip "Collapse or expand the sidebar (⌘B)") and the breadcrumbs, and on the right the User/Admin switch, the credit badge when shown, the notification bell and the avatar; it never overflows the window and holds no language select. _[was S11]_
11. **SHELL-11** — Given a member on a desktop, then the top bar holds the toggle, the breadcrumbs, the credit badge (community trial only), the bell and the avatar, and no switch. _[was M1]_
12. **SHELL-12** — Given a phone, then the top bar stays put while the page scrolls and holds the menu button, the bell and the avatar; the switch and the credit badge are hidden and nothing scrolls sideways. _[was S25, S6]_
13. **SHELL-13** — Given a platform that charges, or the community platform, when an admin in Admin mode or a community trial user looks at the top bar, then the credit badge shows their plan with Upgrade, Add Credits and Manage Billing ("Free" and Upgrade Plan on a trial), and a checkout returns to the SIS through sign-in. _[was H16]_
14. **SHELL-14** — Given any page, then the breadcrumbs start at the platform's name ("Platform" when it has none, a short key when it isn't among the person's platforms), link it unless it is the current page, end on the current page (not a link) and shorten long names; Notifications reads "<platform> › Notifications" and the first-run page shows the platform alone. _[was S3, S10]_
15. **SHELL-15** — Given a screen narrower than 640 px, then only the current crumb shows; from 640 to 767 px the whole trail shows beside the menu button.
16. **SHELL-16** — Given an admin on a desktop, then the switch reads "User", a switch named "Admin Mode", then "Admin", with the active side highlighted and the tooltip "Admin Mode shows Setup, Management and every write; User Mode is what a member sees"; it starts on Admin. _[was S11, S14]_
17. **SHELL-17** — Given an admin, when they switch to User mode, then the sidebar, footer, palette and home become a member's; where-tips and every write disappear; the inbox loses Alerts and New Notification; the credit badge hides unless on a trial; Setup and Messages send them home; other admin pages stay open, read-only; switching back restores everything. _[was S4, S14, N4]_
18. **SHELL-18** — Given an admin who chose User mode, when they reload or open a new tab on the same platform, then User mode holds there, and only there, until they sign out. _[was S14]_
19. **SHELL-19** — Given an admin in User mode, then the profile menu has no Account item and the palette finds only the admin's own courses, as a member's would. _[D-04]_
20. **SHELL-20** — Given a member, then no switch shows anywhere. _[was M1]_
21. **SHELL-21** — Given any page, when the person presses ⌘K (Ctrl+K), even inside a text field, or chooses Search, then the palette opens with its input focused and the placeholder "Search students, staff and courses…" (a member's names what it searches), near the top on a phone and a third of the way down on wider screens, with "↑↓ to navigate · ↵ to open · esc to close" on wider screens. _[was S2, S12; D-06]_
22. **SHELL-22** — Given an admin in Admin mode and an empty palette, then Create lists Invite Student, Invite Staff, Import Students, New Group and New Email, and Go To lists Home, Students, Staff, Courses, Groups, Grades, Credentials, Reports, Messages and Setup. _[was S2, S13]_
23. **SHELL-23** — Given an admin in Admin mode, when they type, then Create and Go To narrow at once to labels containing the text; after a short pause up to 8 members matching by username or email appear under Students and Staff (avatar, name, email) and open their record or staff page; up to 6 of the platform's courses matching by name or id appear under Courses; "No results." shows only once nothing is still loading; a failed search shows its reason in red. _[was S13, S31]_
24. **SHELL-24** — Given the palette open, when the person uses ↑/↓ and Enter, or clicks, then the chosen item opens, the palette closes and its text clears. _[was S31, S12]_
25. **SHELL-25** — Given an admin in Admin mode, when they type a page's name ("Students", "Staff") and press Enter, then that page opens, not a Create action. _[D-05]_
26. **SHELL-26** — Given the palette open, when the person presses Escape, clicks outside or presses ⌘K, then it closes and focus returns to what had it (Search when opened from Search); text typed before closing is there the next time. _[was S12, S33]_
27. **SHELL-27** — Given a member, or an admin in User mode, when they open the palette, then only Go To (Home, Courses, Details) shows, and typing finds their own courses on this platform. _[was M7; D-04]_
28. **SHELL-28** — Given a phone, then the palette's list takes at most half the screen.
29. **SHELL-29** — Given an admin, when they open the avatar menu ("More options"), then it lists Profile, Account, the current platform (only with more than one platform; it opens Account › Organization, and is a plain label on the community platform), Organizations, Help (when the platform offers help) and Log Out; an unnamed platform reads "Platform <its key's first 8 characters>". _[was S15, S3, S20]_
30. **SHELL-30** — Given a member, then the menu lists Profile, the current platform as a label (with more than one platform), Organizations, Help and Log Out; a community trial user gets Profile, Organizations, Help and Log Out. _[was M7]_
31. **SHELL-31** — Given anyone, when they choose Profile, then the User Profile dialog opens on Basic with their identity filled in and the sections Basic, Overview and Social; Education, Experience and Resume (and Purchases on a platform that charges); History and Usage; Privacy (when configured) and Security; no Gradebook and no Memory; its Language field lists English, Spanish and French, and whatever is saved there, the SIS and its shared menus and dialogs stay in English; a profile with no social links opens too. _[was S16, S17, S22, S29, S30; D-80]_
32. **SHELL-32** — Given an admin, when they choose Account, then the account window opens on Organization, and its Onboarding tab copies the same onboarding link the footer's account window copies. _[was S20; D-07]_
33. **SHELL-33** — Given anyone, when they choose Organizations, then the sign-in app's platform chooser opens in its own window while this tab stays put; closing it changes nothing; picking a platform brings the person to it; where a second window can't open, the chooser opens in place. _[was S32]_
34. **SHELL-34** — Given anyone, when they choose Help, then the platform's support page opens in a new tab (else its help center, else ibl.ai's support page). _[was S18]_
35. **SHELL-35** — Given a "?" help tip, when the person clicks, taps or hovers it, then its sentence shows, the same sentence describes the button to assistive technology, a tap elsewhere or Escape closes it, and its target is 24 px. _[was S36]_
36. **SHELL-36** — Given a page with several help tips, then each is named for what it explains ("About Members", "About Most Active Courses"), and a page's "Where does this come from?" tip sits beside its heading, not inside it. _[D-08]_
37. **SHELL-37** — Given an admin in Admin mode, then every page shows its "Where does this come from?" tip; in User mode and for members none shows.

---

### User Story 3 - See the school at a glance (Priority: P1)

An admin opens the platform's home and sees its members, courses, activity and grades for a
period, with the courses and learners that matter most.

**Why this priority**: the first screen after sign-in; it proves every backend answers.

**Independent Test**: as the test admin, open home on the seeded platform, change the period, and
make each read fail in turn.

**Acceptance Scenarios**:

1. **HOME-01** — Given an admin in Admin mode, when home opens, then only the loading indicator fills the page area (sidebar and top bar stay usable) until every first read has answered; then "Home" and "Welcome back, {name}. Here is how your school is doing." (without the name when there is none) appear, and the loading indicator never comes back. _[was S23, AX1]_
2. **HOME-02** — Given a platform with no school data yet, then a "Set Up Your School" card leads the page with "Set Up the School" (opens Setup), "Invite a Student" (opens the invitation) and the steps "Set Up the School", "Bring In Students" and "Create Courses".
3. **HOME-03** — Given home, then the toolbar holds "Overview", a Period select (Last 7, 30 or 90 Days; 30 to start) and "Invite Student", which opens the invitation. _[was S5]_
4. **HOME-04** — Given home, then four cards show Members (everyone on the platform), Courses (the platform's courses, with "{n} terms" from Setup), Active Learners (in the period, with "{n} registered") and Average Grade ("Across every course run"), "—" where there is no value, each with its own help tip. _[was S36, E3]_
5. **HOME-05** — Given home, then Active Learners and Enrollments chart each day of the period ("Analytics refresh within an hour"; a bar's tooltip gives its date and count); Most Active Courses lists the top 6 by time spent, each linking to its course, with "View All" to Courses; Learners lists the 8 most recently seen, each linking to their record, with "View All" to Students; an empty chart or list reads "Nothing in this period yet." _[was S34]_
6. **HOME-06** — Given home, when the admin picks another period, then Active Learners, registrations, Enrollments and Most Active Courses reload for the last N days including today, a spinner shows beside the select, and cards and panels dim with their old numbers until the new ones arrive; Members, Courses, Average Grade and Learners stay; a reload returns to 30 days. _[was S5, S35]_
7. **HOME-07** — Given one read fails, then only its card shows "—" with "Couldn’t load this", or only its panel shows the error — "You don’t have permission to do that" for a refusal, "No connection to the server." offline, else the platform's words or "Something went wrong"; a failed registration count says so instead of "0 registered"; a failed school-data read keeps the rest of the dashboard and says the school data couldn't be read. _[was E1, E2, E3; D-09, D-10]_
8. **HOME-09** — Given the Learners panel with nobody to show, then its empty text doesn't mention a period. _[D-12]_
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
2. **STU-02** — Given the list, when the admin types in "Search by username or email…", then after a short pause the matching students show from page 1 (usernames and emails, not names: Waiting on the Platform), and "No student matches" when none do, also when only staff match. _[was ST1, ST17]_
3. **STU-03** — Given no students, then "No students yet" invites the admin to invite a student, or to import existing members into a course. _[D-57]_
4. **STU-04** — Given the list, then each row shows the name (avatar, linking to the record), email, and the joined date ("—" when unknown). _[was ST1]_
5. **STU-05** — Given more than 25 students, then the list pages by 25 with "{from}–{to} of {count} students", "Page p of n", Previous and Next. _[was ST13]_
6. **STU-06** — Given the directory can't be read, then "Couldn’t load this" shows with the reason, and the pager doesn't claim "No students". _[D-20]_
7. **STU-07** — Given an admin in User mode, then the list and its search work, without Import, Invite, the invitations banner or where-tips, and `?invite=1` or `?import=1` opens nothing. _[D-14]_
8. **STU-08** — Given a member, when they open any students address other than their own record, then they land on home. _[was M3, M8]_
9. **STU-09** — Given a phone, then only names show, the actions wrap, and the table scrolls inside its frame. _[was S6, S25]_
10. **STU-10** — Given a search or a later page, when the admin reloads, then the list returns to page 1 with no search; `?invite=1` and `?import=1` reopen their dialog.
11. **STU-11** — Given an admin in Admin mode, when they choose Invite Student (button, palette Create, home's Invite Student, or `?invite=1`), then the invitation dialog opens over the list; an invitation sent by email is listed there; closing returns to `/students`. _[was ST2, C2, AX5]_
12. **STU-12** — Given pending platform invitations, then an amber "{n} pending invitations" banner shows the first three addresses and opens the read-only list (no revoke: Waiting on the Platform); a new invitation counts at once, and more than the first 50 read as "50+". _[was C2; D-56]_
13. **STU-13** — Given the invitations can't be read, then the banner says so instead of disappearing. _[D-22]_
14. **STU-14** — Given an admin in Admin mode, when they choose the footer's Invites, then the same invitation dialog opens. _[was S19]_
15. **STU-15** — Given an admin in Admin mode, when they choose Import CSV (button, palette Import Students, or `?import=1`), then "Import Students" opens with "One line per student: email, username, name, country. Everyone in the file needs an account on the platform already: invite new students first.", "Into Course" (the platform's courses; a list that can't be read says so), CSV Rows, and "Or Pick a CSV File". _[was ST3; D-22]_
16. **STU-16** — Given CSV text, then a header row naming "email" may come in any column order, otherwise columns are email, username, name, country; quotes, doubled quotes, commas and line breaks inside quotes work, blank lines are skipped, a blank username comes from the email's local part, a blank name becomes the username, and the preview reads "{n} rows ready, {m} with errors" with the first five bad lines. _[was ST3]_
17. **STU-17** — Given a course and readable rows, when the admin chooses "Import {n} Students", then "What the Learning Platform Said" lists general errors, each refused row and warnings (or "Every row was accepted."), "{n} students imported, {m} refused" counts only rows actually imported, and the dialog keeps its text. _[was ST4; D-57]_
18. **STU-18** — Given someone in the file isn't a member of the platform yet, then the import says that the whole file was refused for that reason and to invite them first; a refusal because automated sign-ups or course-staff rights are off names that reason. _[D-24, D-57]_
19. **STU-19** — Given the import dialog, when the admin cancels or presses Escape, then its text, result and course clear and the address returns to `/students`. _[was ST3]_
20. **STU-20** — Given a student, when the admin opens them (list, palette, home's Learners, a group, the gradebook, the term report, or a link), then the name (else username), email, a where-tip and Deactivate head the record under "<platform> › Students › <name>", over the tabs Overview, Record, Enrollment, Grades, Credentials and Guardians; `?tab=` opens a tab, choosing one updates the address without a reload, a reload keeps it, and unsaved Record changes survive switching tabs. _[was ST5, S10; D-38]_
21. **STU-21** — Given the username of a staff member or an admin, then their staff page opens instead. _[was ST15]_
22. **STU-22** — Given an unknown username, then "Student Not Found" shows with "Back to Students", no tabs, and nothing else is asked of the platform. _[was ST14, E4]_
23. **STU-23** — Given the record can't be read for another reason, then the username shows with "Couldn’t load this" and the reason.
24. **STU-24** — Given an admin in User mode, when they open another student's record, then it is read-only with five tabs (no Guardians), no Deactivate, and the breadcrumbs "Students › <name>". _[D-62]_
25. **STU-25** — Given a phone, then the record's actions and tabs wrap and nothing scrolls sideways. _[was S26, S27]_
26. **STU-26** — Given an admin in Admin mode, when they choose Deactivate, then "Deactivate this membership?" explains that a deactivated member can't sign in and their record stays unreadable until reactivated, and that a student who leaves keeps the membership with the enrollment status Withdrawn; Cancel sends nothing; confirming shows "Membership deactivated", the button becomes Reactivate and the status Inactive. _[was ST12]_
27. **STU-27** — Given a deactivated membership, when the admin chooses Reactivate, then "Membership reactivated" shows; a refusal of either change says why. _[was ST12]_
28. **STU-28** — Given a deactivated member, then they no longer appear in lists, pickers or the palette, and their record still opens from a link, showing Inactive and Reactivate.
29. **STU-29** — Given Overview, then "Summary" shows Status (Active or Inactive), Student ID, Grade Level, Enrollment Status (in words), Homeroom, Date of Birth, Joined and Last Access (with "From the platform analytics; refreshes within an hour"), and "Courses and Contacts" shows the number of courses, the guardians, Guardian Name and Phone, and Emergency Contact Name and Phone; "—" for blanks. _[was ST6]_
30. **STU-30** — Given a read behind Overview fails, then the card says which part couldn't be read, instead of "—" or "0". _[D-22]_
31. **STU-31** — Given the Record tab, then "The student can read this record too — nothing here is hidden from them.", a where-tip, Personal (Date of Birth, Sex, Primary Language, Nationality, Country of Residence, with country and language names in English) and School Record (one control per active Student Field from Setup, in order, required ones marked, a required choice offering no "None", Grade Level from Setup's grade levels, Enrollment Status in words) show above Save. _[was AX3, C9, ST7, ST18]_
32. **STU-32** — Given changes, when the admin saves, then "Record saved" shows, a reload shows the saved values, and fields not touched keep their values. _[was ST7, C9]_
33. **STU-33** — Given a required field left empty, or a value the platform refuses, then the SIS names the field and the reason ("Field ’enrollment_status’ is required.") and nothing else is saved. _[was ST18; D-66]_
34. **STU-34** — Given no Student Fields, then "No school record fields yet — add them under Setup → Student Fields." links to Setup; definitions that can't be read say so and leave Save unavailable. _[D-59, D-69]_
35. **STU-35** — Given a first save carrying a Country of Residence on a platform without that field, then the field is created first and the record saved.
36. **STU-36** — Given a grade level that isn't among the Grade Level field's choices, then the choices follow Setup's grade levels before the record is saved.
37. **STU-37** — Given a changed grade level, then the student moves from the old level's cohort group to the new one; when the move fails, the message says so and the next Save retries it. _[D-59]_
38. **STU-38** — Given an admin in User mode, then the record shows as read-only controls, without the note or Save.
39. **STU-39** — Given the record itself can't be read, then "Couldn’t load this" shows in the tab.
40. **STU-40** — Given Enrollment, then a hint and where-tip, Enroll, and a table of Course (linking to it, with the enrollment mode), Term, Since, Status (Enrolled or Dropped), Grade (letter, percent, Passing), Progress and, on enrolled rows, "Drop ↗", which opens the learning platform's membership page in a new tab ("Dropping a student needs the instructor dashboard on the learning platform"). _[was ST8; D-58]_
41. **STU-41** — Given pending course invitations for the student, then "{n} invitations pending:" lists the courses.
42. **STU-42** — Given Enroll, then "Enroll in a Course" offers the platform's courses the student isn't active in; Enroll shows "Enrolled" and the table shows the course without a reload; a refusal keeps the dialog open with its reason. _[D-37]_
43. **STU-43** — Given no enrollments, then "No courses yet." shows; a part that can't be read says so. _[D-22]_
44. **STU-44** — Given Grades, then a hint and where-tip, a Term select (with terms in Setup; it starts on the current term) with All Terms, and a "Term GPA" card (two decimals or "—", "{credits} credits counted, {excluded} courses left out", and how it is computed) show above one row per enrollment in the term: Course, Credits, Grade %, Letter, Passing or Not Passing, and Details, which lists each graded assignment with its score. _[was ST9]_
45. **STU-45** — Given courses the school placed in a past term, then they keep that term and their credits here, for the admin and the student alike; courses placed in no term show under All Terms; with no Setup there is no Term select and the GPA reads "—". _[D-36]_
46. **STU-46** — Given the rows, then the loading indicator holds until every row's progress has answered, after a term change too, and no row shows a placeholder; a row whose progress the learning platform refuses reads "Not Available"; a reload or tab switch returns to the current term. _[D-81]_
47. **STU-47** — Given Credentials, then a hint, a where-tip, Issue Credential and every credential the student holds show — name and id, course, issued, expires, and Valid, Revoked or Expired — with Revoke on valid ones; "No credentials issued yet." when none. _[was CR3; D-13, D-25]_
48. **STU-48** — Given Issue Credential, then "Issue a Credential" opens clean with every credential of the platform (none defined says so), a course and a note; Issue shows "Credential issued" and the list refreshes; a credential the student already holds is reported as already issued. _[was ST11; D-25, D-30]_
49. **STU-49** — Given Revoke, then "Revoke “<name>”?" says the credential stays on record as revoked with the reason, offers Reason (blank sends "Revoked by the school"), and on confirming shows "Credential Revoked" and marks the row Revoked; a failure keeps the dialog open; a cancelled reason doesn't return next time. _[was CR3; D-30]_
50. **STU-50** — Given Guardians (admin in Admin mode only), then the hint "A guardian is a platform user who receives copies of the student’s notifications. Invite them to the platform first.", "Pick the guardian’s account" (any member but the student), Add Guardian, and each guardian's avatar, name, email and what they receive, in words, show; Add Guardian shows "Guardian added". _[was ST10; D-60]_
51. **STU-51** — Given a guardian, when the admin chooses Remove Guardian, then the SIS asks first, then shows "Guardian removed". _[was ST10; D-60]_
52. **STU-52** — Given guardians that can't be read, then "Couldn’t load this" shows with no picker or Add Guardian; adding never makes a second guardian group for the same student. _[was ST16; D-60]_
53. **STU-53** — Given an admin in User mode, or the student, then there is no Guardians tab, and `?tab=guardians` opens Overview; guardians have no view of their own (Waiting on the Platform). _[was M6]_

---

### User Story 5 - Run the school's courses (Priority: P2)

An admin finds the platform's courses, places each in the school's term, subject, room and
period, manages its roster and teachers, and corrects grades in its gradebook. A course is one
course run on the learning platform.

**Why this priority**: courses carry enrollment and grades; most of the school's work happens here.

**Independent Test**: as the test admin, open the seeded course and walk Roster, Gradebook and
Settings, undoing every change.

**Acceptance Scenarios**:

1. **CRS-01** — Given an admin in Admin mode, when they open Courses (sidebar, palette, or "View All" on home), then the loading indicator shows until the courses and the school data have answered; then "Courses" shows with the number of courses, "Each course is one run on the learning platform, with its term, subject, room and period set here", and a where-tip saying courses are created in Studio and placed in terms here. _[was C3; D-35]_
2. **CRS-02** — Given the platform's catalog and the school's own placements, then the list holds every current course the catalog lists plus every course the school has placed in a term — so past terms, courses whose enrollment has closed and hidden courses the school placed stay listed — newest term first, then by name, with courses outside any term last; a line says that a course neither in the catalog nor placed in a term doesn't appear. _[was C3; D-36]_
3. **CRS-03** — Given the list, then each row shows Course (its name, linking to it, over "NUMBER · run"), Term, Subject, Grade Level, Schedule ("Period · Room · Mon Wed Fri"), Credits ("3 · 30 seats") and Dates ("start – end"), with "—" for anything unset. _[was CO7; D-36]_
4. **CRS-04** — Given the list, when the admin types in "Search courses…", then it narrows at once by name, course id or number, ignoring case, and "No course matches" shows when nothing does. _[was CO1]_
5. **CRS-05** — Given a school with terms, subjects or grade levels, when the admin picks one in its filter ("All Terms", "All Subjects", "All Grade Levels"), then only courses placed in it remain; each filter shows only when the school has such values. _[was CO2]_
6. **CRS-06** — Given no current course, then "No courses yet" says courses are created in Studio and appear here once the platform lists them; a search or filter with no match reads "No course matches". _[was CO1; D-35]_
7. **CRS-07** — Given the courses or the school data can't be read, then "Couldn’t load this" shows with the reason.
8. **CRS-08** — Given the Courses page, then it offers no way to create a course, because the rerun waits on the platform (Waiting on the Platform); `/courses?new=1` shows the list. _[was CO10, CO11, CO19; D-35]_
9. **CRS-09** — Given a search or filters, when the admin reloads, then they reset.
10. **CRS-10** — Given a phone, then the list shows Course and Term only, the filters sit two to a row, and nothing scrolls sideways. _[was S6]_
11. **CRS-11** — Given an admin, when they open a course (from the list, the palette, home, a staff member's Courses Taught, or a student's Enrollment or Grades tab), then the header shows its name, "NUMBER · run · Term" and a where-tip; an ended course no longer in the list still opens with its name from the learning platform. _[was C4]_
12. **CRS-12** — Given any course page, when anyone chooses "Open in the Learning Platform", then the course opens in a new tab, signed in, on this platform. _[was CO3, M5; D-02]_
13. **CRS-13** — Given an admin in Admin mode, then "Instructor Dashboard" opens the learning platform's instructor dashboard for the course in a new tab; nobody else sees it. _[was CO3, M5]_
14. **CRS-14** — Given an admin in Admin mode, then the course shows the tabs Roster, Gradebook and Settings; choosing one updates the address without a reload, a reload keeps it, an unknown tab shows Roster, and unsaved Settings changes survive a tab switch. _[was C4; D-38]_
15. **CRS-15** — Given a course the learning platform doesn't know, when every source has answered, then "Course Not Found" shows with "Nothing on this platform matches this link. It may have been removed." and "Back to Courses", and no tools. _[was E4; D-39]_
16. **CRS-16** — Given the course can't be read for another reason, then its id shows with "Couldn’t load this" and the reason.
17. **CRS-17** — Given a course page, then the breadcrumbs read "Courses › <name>".
18. **CRS-18** — Given the Roster tab, then each learner shows avatar and name (linking to their record), email, enrollment mode and last login ("—" when none), under "{n} learners enrolled". _[was CO4, C4]_
19. **CRS-19** — Given the roster, when the admin types in "Search the roster…", then it narrows by username, name or email ("No learner matches"); an empty roster reads "No learners enrolled yet." _[was CO4]_
20. **CRS-20** — Given a roster with learners, when the admin chooses Export CSV, then the whole roster downloads with username, name, email, mode and last login, whatever the search. _[was CO4]_
21. **CRS-21** — Given the roster, when the admin chooses "Email the Roster", then Messages opens with this course picked. _[was CO4; D-02]_
22. **CRS-22** — Given the roster, when the admin picks a member in "Pick a member to enroll" and chooses Enroll, then "{username} enrolled" shows, the picker clears and the learner appears in the roster without a reload; a refusal says why. _[D-37]_
23. **CRS-23** — Given the roster can't be read, then "Couldn’t load this" shows.
24. **CRS-24** — Given the roster, when the admin chooses Import CSV, then "Import Students" opens for this course, says everyone needs an account already, and turns pasted or chosen CSV lines (email, username, name, country; header optional) into "{n} rows ready, {e} with errors" with up to five bad lines shown.
25. **CRS-25** — Given rows ready, when the admin chooses "Import {n} Students", then "What the Learning Platform Said" lists general errors, each refused row and any warnings (or "Every row was accepted."), "{n} students imported, {r} refused" shows, the roster refreshes and the dialog stays open; one unknown email refuses the whole file, as the dialog warns beforehand.
26. **CRS-26** — Given the Gradebook tab, then a grid shows 50 learners at a time: the learner (fixed while scrolling sideways; name linking to the record, username below), the total (percent and letter), and one column per graded assignment (short label, full name on hover) holding "earned/possible" with its percent, or "—" when not attempted. _[was CO5]_
27. **CRS-27** — Given the grid, when the admin types in "Find a learner…", then the grid reloads from its first page with matching learners ("No learner matches"; "No learners in the gradebook yet." when empty) above "{shown} of {total} learners" with Previous and Next. _[was CO5; D-20]_
28. **CRS-28** — Given a platform without the gradebook, then "Gradebook API not enabled" and "This platform does not expose the gradebook API, so grades can’t be shown or changed here." show, with no other gradebook to fall back on; a refusal for any other reason names that reason; any other failure reads "Couldn’t load this". _[was CO5; D-24]_
29. **CRS-29** — Given frozen grades, then a "Grades Frozen" label shows, a line says the learning platform froze them, and no score opens for editing. _[D-40]_
30. **CRS-30** — Given a gradebook that can change, then "Click a score to override it with a reason; totals and letters are the learning platform’s." shows; it hides when grades can't change. _[D-40]_
31. **CRS-31** — Given the grid, when the admin selects a score, then an editor opens with the learner and the assignment, Earned and Possible (filled from the cell), Reason ("Why this grade changes"), History, Cancel and Save; an unattempted score opens without an error showing. _[was C5; D-40]_
32. **CRS-32** — Given the editor, when Earned or Possible is empty, Possible is not above 0, or Earned falls outside 0 to Possible, then "Earned runs from 0 to Possible, and Possible is above 0." shows and Save stays unavailable; nothing is sent. _[was CO14]_
33. **CRS-33** — Given valid values, when the admin saves, then the override goes to the learning platform with the reason (or "Changed in ibl.ai/sis"), a message says it was sent and shows once the learning platform applies it, the editor closes, and the grid and History reload. _[was C5; D-41]_
34. **CRS-34** — Given the learning platform refuses the override, then its reason (or "The learning platform refused this grade.") shows, no success shows, and the editor stays open; any other failure names its reason. _[was CO15]_
35. **CRS-35** — Given the editor, when the admin opens History, then each override shows "earned/possible", its own date and time, who made it and its reason; "No overrides yet." when there are none; while it loads, the loading indicator shows alone. _[was C5, CO16; D-81]_
36. **CRS-36** — Given the editor, when the admin cancels or clicks outside, then it closes and drops what was typed.
37. **CRS-37** — Given the Settings tab, then four cards show — Term and Dates, Course, Teachers, Grading Policy — over "Dates and the grading policy live on the course run in Studio; teachers are course roles on the learning platform; the rest is the school’s own data." _[was C4]_
38. **CRS-38** — Given Term and Dates, then Start, End, Enrollment Start and Enrollment End show the stored days, with Self-Paced and Save; "Use a term’s dates…" fills Start and End from a term without saving, and a reload discards it. _[was CO6]_
39. **CRS-39** — Given Term and Dates, when the admin saves, then unchanged days go back exactly as stored, a changed start means the start of that day and a changed end the end of that day, an emptied date is cleared, and "Saved" shows; an end before its start (or an enrollment end before the enrollment start) keeps Save unavailable and says why. _[was CO17; D-42]_
40. **CRS-40** — Given the Course card, then Term, Subject, Grade Level, Period and Room (each offering "None"), Credits (in halves), Seats and Meeting Days Mon–Sun show the stored values, after a reload too, and for a course no longer in the list too. _[was CO7, CO12; D-43]_
41. **CRS-41** — Given the Course card, when the admin saves, then the school data is read again; if another admin changed the courses meanwhile, "Someone else changed the courses meanwhile — reload and try again." shows and nothing is saved; otherwise "Saved" shows and the list reflects it at once; 0 credits or seats are kept, and a negative number is refused with a reason. _[was CO7; D-43]_
42. **CRS-42** — Given the school data can't be read, or is a newer version than this SIS knows, then the Course card says so and offers no Save; with no school data at all it reads "Set up the school first to place this course in a term." with a link to Setup. _[D-43]_
43. **CRS-43** — Given the Teachers card, then "Course Staff" and "Course Instructors" list each person's name and email ("—" when none) under "Course staff on the learning platform. Adding a teacher also enrolls them."; each list fails on its own with "Couldn’t load this". _[was C4]_
44. **CRS-44** — Given the Teachers card, when the admin picks a member in "Pick a member" and chooses Add Teacher, then "Teacher added" shows, the picker clears, and both lists and the roster refresh; a refusal reads "The learning platform refused the role change". _[was CO8; D-44]_
45. **CRS-45** — Given a teacher, when the admin chooses Remove Teacher, then "Remove {name} from this course?" asks, with "They lose their course role here; their account and their other courses stay."; confirming shows "Teacher removed"; Cancel sends nothing; a failure keeps the dialog open with its reason; a teacher without an email can be removed too. _[was CO8, CO13; D-44]_
46. **CRS-46** — Given the Grading Policy card, then each assignment type shows its name, Count, Drop, Weight % and Remove; "Weights total {n}%" (quiet at 100, red otherwise); Add Type; Letter Cutoffs with Add Letter and a Remove per cutoff; and Save; every input is named for assistive technology. _[was CO9, AX11; D-45]_
47. **CRS-47** — Given the policy breaks a rule, then Save stays unavailable and the first broken rule shows: "Every assignment type needs a name.", "Count is a whole number of at least 1.", "Drop is a whole number below Count.", "Each weight runs from 0 to 100.", "Each letter appears once among the cutoffs.", "Each cutoff runs from 0 to 100.", "Each cutoff is lower than the one before it.", or the red total when the weights don't make 100 (a total that makes 100 after rounding passes). _[was CO18; D-45]_
48. **CRS-48** — Given the policy, when the admin adds or removes a type or a cutoff and reloads without saving, then nothing changed; Save stores it with "Saved". _[was CO9; D-45]_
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
2. **SET-02** — Given `?tab=school|terms|levels|periods|rooms|subjects|fields`, then that tab opens (an unknown value opens School); choosing a tab updates the address without a reload, also offline; a reload keeps it; the tab list never widens the page. _[was SU1, SU18]_
3. **SET-03** — Given unsaved changes, then they survive switching tabs and saving the other list on the same tab. _[D-38]_
4. **SET-04** — Given an admin in User mode, or a member, when they open Setup, or switch to User mode on it, then they land on home; Setup isn't in their sidebar or palette. _[was S4, M3]_
5. **SET-05** — Given Setup, then the loading indicator shows until the school data has answered; then "Setup", the where-tip "Everything here is typed in: years and terms, grade levels, periods, rooms, subjects and the record fields. Nothing comes from another app." and the description show.
6. **SET-06** — Given the school data can't be read, then "Couldn’t load this" shows with the reason and Try Again; school data in a newer format reads "The school data on this platform is in a newer format than this app understands.", on Setup and on home alike. _[D-53, D-68]_
7. **SET-07** — Given a new platform, then every list reads "Nothing here yet — add a row.", the School fields are empty, and the GPA scale shows A 4, B 3, C 2, D 1 and F 0 until saved.
8. **SET-08** — Given School, then "School" holds Address, Phone and Time Zone with a description that promises no more than it does. _[was SU2; D-70]_
9. **SET-09** — Given School or GPA Scale changed, then Save becomes available; saving shows "Saved", a reload keeps the values, and a cleared value stays cleared; when another admin saved meanwhile, the save is refused with the conflict message. _[was SU2, SU14; D-63]_
10. **SET-10** — Given GPA Scale ("Points per letter grade, used for the term GPA."), then each letter has Letter, Points (in tenths) and Remove, with Add Letter. _[was SU14]_
11. **SET-11** — Given an invalid scale, then Save stays unavailable and the problem is named: "Keep at least one letter on the GPA scale.", "Every row on the GPA scale needs a letter.", "Each letter can appear only once on the GPA scale." or "GPA points run from 0 to 100." _[was SU17; D-66]_
12. **SET-12** — Given a valid scale saved, then its letters are kept trimmed and in capitals, and removed letters stay gone after a reload. _[was SU14]_
13. **SET-13** — Given School Years ("A school year holds its terms."), when the admin adds a year with its Start and End, saves, reloads and removes it, then each step holds. _[was C1]_
14. **SET-14** — Given a year that terms belong to, saved or not, when the admin removes it, then "Terms still belong to “{name}”: move them to another year or remove them first." shows and the row stays. _[was SU16]_
15. **SET-15** — Given Terms ("Terms belong to a year; a course is one run for one term."), then each term has Term, Year (saved years only, no "None"), Start and End; a new term starts on the first year. _[was SU3; D-66]_
16. **SET-16** — Given a year, term or period that ends before it starts, then "“{name}” ends before it starts." shows and Save stays unavailable; the same day is allowed. _[was SU17]_
17. **SET-17** — Given a term, period, room or subject that courses use, when the admin removes it, then the SIS names those courses before the change is saved. _[D-64]_
18. **SET-18** — Given Grade Levels ("Each level can have a cohort group; a student’s record moves them between groups."), then each level has Level, Order, and its cohort group linking to that group, or Create Cohort Group. _[was SU4; D-69]_
19. **SET-19** — Given a level and no other unsaved change in the list, when the admin chooses Create Cohort Group, then "<level> cohort" is created and linked in one step, and the message says so; with other unsaved changes the SIS asks to save them first; a failed link removes the new group again. _[was SU4; D-65]_
20. **SET-20** — Given a level with a cohort group, when the admin removes it, then "The cohort group of “{name}” stays on the platform: delete it under Groups if nobody needs it." shows; removing or renaming a level that students hold says their records keep the old value. _[was SU16; D-64]_
21. **SET-21** — Given levels saved out of order, then they list by order and keep saving after a reload; a blank order sorts first. _[was SU13]_
22. **SET-22** — Given Periods ("The bell schedule: a course meets in one period."), Rooms ("Where courses meet.") and Subjects ("Subjects a course is filed under."), then each saves, survives a reload and is removed again; a room's Capacity takes "a whole number from 1 to 100,000". _[was SU5, SU6, SU7, SU17]_
23. **SET-23** — Given a list, then Save is available only when it changed, every required cell holds text and no problem shows; adding and removing a blank row leaves it unchanged; Remove changes nothing until Save. _[was SU11]_
24. **SET-24** — Given several problems, then each is named, blank required cells included. _[D-66]_
25. **SET-25** — Given a list another admin changed since it was opened, when the admin saves, then "Someone else changed this list meanwhile — reload and try again." shows, nothing is saved, their changes stay on screen, and Reload shows the other change. _[was SU12; D-63]_
26. **SET-26** — Given two admins saving different lists, then both saves stand.
27. **SET-27** — Given no network, when the admin saves, then "No connection to the server." shows and the changes stay for another try. _[D-53]_
28. **SET-28** — Given Student Fields, then "The fields of the student record. Seed the defaults, or add your own." heads a table of Name, Key, Type (Text, Number, Date, Choice List, Checkbox), Choices, Required, Active and Delete, in display order; "No fields yet." when none; "Couldn’t load this" on failure. _[was SU9, SU15]_
29. **SET-29** — Given a field, when the admin toggles Required, then the student record marks and enforces it; when they toggle Active off, then it leaves the record form.
30. **SET-30** — Given a field, when the admin chooses Delete, then "Delete “{name}”?" (the name as listed) says "Values already stored on students stay in their records."; confirming shows "Field deleted"; a failure keeps the dialog open. _[was SU9]_
31. **SET-31** — Given the Add form, when the admin enters a Name, then the Key fills in lowercase with underscores (typed underscores kept), Type and Required are set, Choices ("Comma-separated choices") appear for a Choice List, and Add Field shows "Field “{name}” added". _[was SU9, SU15]_
32. **SET-32** — Given a Name that yields no key (in Chinese, say) and no Key typed, then the SIS asks for a key; a key already taken shows the platform's reason. _[D-67]_
33. **SET-33** — Given a field, then only Required and Active change after it is created.
34. **SET-34** — Given Seed Defaults, then the missing defaults are added — Student ID, Grade Level (choices from the grade levels), Enrollment Status, Homeroom, the guardian and emergency-contact fields, Medical Notes and Country of Residence — with "{n} fields added", or "Every default field already exists". _[was SU8]_
35. **SET-35** — Given Export, then "student-fields.csv" downloads; given Import, a CSV or JSON file adds its fields ("Fields imported"), and the same file can be imported again. _[was SU10; D-67]_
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

1. **MEM-01** — Given a student, when home opens, then the loading indicator holds until their courses, progress and credentials have answered; then a welcome fitting a student, "My Courses" — this platform's active courses only, each with Course (linking to it), Term (hidden on phones), Grade (letter, percent, Passing) and Progress — and "My Credentials" show. _[was M1, M4; D-12, D-46]_
2. **MEM-02** — Given a course's progress failing, then its row says it couldn't be read, and no row shows a placeholder while progress loads; enrollments that can't be read show "Couldn’t load this"; no enrollments read "No courses yet." _[D-22, D-81]_
3. **MEM-03** — Given My Credentials, then five a page show Credential, Course (hidden on phones), Issued and Valid, Revoked or Expired, with "1–5 of N credentials", Previous and Next, and "Open My Credentials" to their record's Credentials tab; "No credentials issued yet." when none. _[was M1, M2; D-13]_
4. **MEM-04** — Given Courses, then "The courses you are enrolled in" shows the same table, with no search, filters or count. _[was M4]_
5. **MEM-05** — Given one of their courses, when they open it, then "My Standing" shows Grade, Letter, Status (Passing or Not Passing), Completion, Certificate (linking to it when one exists) and Ends, over "Graded Work" with each assignment's score ("No graded work yet." when none), and "Open in the Learning Platform"; there are no tabs; progress that answers with nothing reads "Couldn’t load this". _[was M5; D-22]_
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

1. **X-01** — Given a phone 320 or 412 px wide, when any page opens, then nothing scrolls sideways; wide tables scroll inside their own frame. _[was S6, S28]_
2. **X-02** — Given a phone, then the sidebar is a sheet, the User/Admin switch lives in it, and no language select shows anywhere. _[was S25]_
3. **LANG-08** — Given any language in the person's browser or profile, then every page is in English; no page says "tenant", "pupil", "section" or "class period"; labels use Title Case and every apostrophe is typographic. _[D-80]_
4. **A11Y-01** — Given every page, dialog and the palette, then an automated check finds no WCAG 2.1 AA violation, muted text included. _[was AX1–AX11; D-73]_
5. **A11Y-02** — Given any control, then it has a name for assistive technology; help tips are named for what they explain; inputs in repeated rows are named by row. _[D-08, D-45]_
6. **A11Y-03** — Given an open dialog, then the page behind it is hidden from assistive technology, and focus returns to where it was when the dialog closes.
7. **A11Y-04** — Given a keyboard alone, then every action can be reached and done.

---

### User Story 9 - Manage staff (Priority: P3)

An admin sees the platform's admins and teachers, invites staff, makes a member an admin or
removes the role, and sees which courses a person teaches.

**Why this priority**: staff change rarely; most of it is reading.

**Independent Test**: as the test admin, open Staff, promote the second test admin's account and
demote it again, and check the courses a teacher holds.

**Acceptance Scenarios**:

1. **STF-01** — Given an admin in Admin mode, when they open Staff (sidebar, palette, a staff page's breadcrumb or "Back to Staff"), then "Staff", the where-tip "Staff are members of the platform with the admin flag. Invite them here, or set the flag in Skills AI.", "Teachers and administrators of the platform", Invite Staff and a search show. _[was S1, SF1]_
2. **STF-02** — Given the search, then matches by username or email list only admins and staff; "No staff member matches" when none do. _[was SF1, ST17]_
3. **STF-03** — Given the list, then each row shows Name (linking to their staff page), Email, Role ("Admin" or "Teacher") and Joined; "No staff yet" says "Invite a staff member to the platform; teachers are platform admins in this version." _[was SF1]_
4. **STF-04** — Given the staff can't be read, then "Couldn’t load this" shows with the reason.
5. **STF-05** — Given an admin in User mode, then there is no Invite Staff and `?invite=1` opens nothing; a member lands on home. _[was M8; D-14]_
6. **STF-06** — Given a phone, then only Name and Role show. _[was S6]_
7. **STF-07** — Given Invite Staff (button, palette Create, or `?invite=1`), then the invitation dialog opens; closing returns to `/staff`. _[was SF2]_
8. **STF-08** — Given a staff member, when the admin opens them, then their name, email, a where-tip saying the teacher role can't be changed here, breadcrumbs "<platform> › Staff › <name>" and Make Admin or Remove Admin (not on their own page) show above "Roles" — Platform Admin, Teacher, Active and Joined — with "In this version teachers are platform admins; the Teacher role prepares the next one." and "The teacher role can’t be changed here yet." _[was SF3, SF4; D-61]_
9. **STF-09** — Given another member's staff page, when the admin chooses Make Admin, then "Make <name> a platform admin?" asks ("Admins manage the whole school and teach every course"); confirming shows "Made a platform admin"; Cancel sends nothing; a refusal says why. _[was SF4]_
10. **STF-10** — Given an admin, when the admin chooses Remove Admin, then "Remove <name> as a platform admin?" asks ("They keep their account; only the role goes."); confirming shows "No longer a platform admin", and someone without the teacher role then lists under Students. _[was SF4]_
11. **STF-11** — Given "Courses Taught", when the admin chooses Check Courses, then the loading indicator shows alone, then each course where the person holds a course role, linking to it and marked Instructor or Staff, across current courses and those placed in past terms; "Teaches no course" when none; a failure says so. _[was SF3; D-36, D-61, D-81]_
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
6. **GRD-06** — Given an admin in Admin mode, when they choose "Course Grade Report", then "The course grade report is running — find it under Reports" shows with a link to Reports; a refusal says why; in User mode there is no button and no where-tip. _[was GR3; D-47]_
7. **GRD-07** — Given a term and a grade level with a cohort group in "Term report for…", then "Term Report · <group> (<n> Students)" shows each student's name (linking to their record's Grades tab), one column per course in the term (number, with the name on hover) and a GPA; until the group and every cell have answered, the loading indicator shows alone. _[was GR2; D-47, D-81]_
8. **GRD-08** — Given the term report, then each cell shows the letter and percent ("A 92%"), or "—" when the student doesn't take the course or it can't be read; the GPA is the credit-weighted average on the school's GPA scale over courses with a letter and credits, to two decimals, or "—". _[was GR2]_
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
8. **GRP-08** — Given an admin in Admin mode, when they choose New Group (button, palette Create, or `/groups?new=1`), then "New Group" opens with "A group of platform users — a homeroom, a cohort, a club.", a focused Name (required, up to 255 characters, typing stops there) and Description; Create stays unavailable while Name is blank. _[was G7, G10, S13]_
9. **GRP-09** — Given the dialog, when the admin cancels, presses Escape or clicks outside, then it closes, the address returns to `/groups`, and the text is there the next time it opens. _[was G7]_
10. **GRP-10** — Given a name, when the admin chooses Create, then "Group “{name}” created" shows and the new group's page opens on "No members yet."; a refusal shows the platform's reason and the dialog stays open. _[was C6]_
11. **GRP-11** — Given an admin in User mode, then the list is read-only, and `/groups?new=1` opens no dialog. _[D-14]_
12. **GRP-12** — Given a member, when they open any groups address, then they land on home. _[was M8]_
13. **GRP-13** — Given a group, when the admin opens it, then its name, member count, description (else "Members of this group"), a where-tip and Announce, Edit and Delete head the page under "Groups › {name}", over its members (avatar, name linking to their record or staff page, email hidden on phones, ✕). _[was G3]_
14. **GRP-14** — Given no members, then "No members yet." shows.
15. **GRP-15** — Given an address that names no group, or one the platform doesn't know, then "Group Not Found" with "Nothing on this platform matches this link. It may have been removed." and "Back to Groups" shows, with no tools. _[was E4]_
16. **GRP-16** — Given the group can't be read for another reason, then "Couldn’t load this" shows with its reason, with no Announce, Edit, Delete, adding or removing. _[was G8]_
17. **GRP-17** — Given the members can't be read, then the page never shows the group as empty and offers no Add or Add All. _[D-18]_
18. **GRP-18** — Given "Pick a member", when the admin types, then it reads "Type to search the directory", shows the loading indicator while it searches (named "Searching…" for assistive technology), then up to 10 people (name, email), "No one matches." or the error, with Clear; choosing Add shows "{name} added"; the pick stays after a failure, and someone already in the group is reported as already a member. _[was G3; D-16, D-81]_
19. **GRP-19** — Given a member, when the admin chooses ✕, then they leave the group at once ("Member removed"); every Add and ✕ waits while a change is in flight. _[was G3]_
20. **GRP-20** — Given Add Many ("Usernames or emails, one per line."), when the admin enters names separated by lines, spaces, commas or semicolons and chooses Add All, then each name is matched exactly by username or by email (emails ignoring case), everyone found joins in one change, and the result names how many joined, who was already in, and "Not found: …"; nothing is saved when nobody was found, and the list stays when the change fails. _[was G4; D-17]_
21. **GRP-21** — Given Edit, when the admin opens it, then "Edit Group" shows the stored name and description, under the same rules; Save shows "Group updated" and renames the header and breadcrumb. _[was G2; D-15]_
22. **GRP-22** — Given a group, when the admin chooses Announce, then Messages opens on A Group with this group picked. _[was G5, MS4]_
23. **GRP-23** — Given a group, when the admin chooses Delete, then "Delete “{name}”?" asks with "Members keep their accounts; only the group goes."; Delete removes it ("Group deleted") and returns to the list, where it is gone; a failure keeps the dialog open with its reason; a grade level's cohort group warns that the level loses its cohort group; a 255-character name keeps the dialog's buttons on screen. _[was G6, G9; D-19]_
24. **GRP-24** — Given an admin in User mode, then a group's page shows its members, read-only.
25. **GRP-25** — Given a phone, then the members come first, then Add a Member and Add Many, with emails hidden and only the last crumb shown.

---

### User Story 12 - Message the school and read notifications (Priority: P3)

An admin emails a course through the learning platform, now or later, and announces to the
platform, a group or named people; everyone reads their notifications in the SIS.

**Why this priority**: communication rides on courses and groups, which come first.

**Independent Test**: as the test admin, email a course to Myself, schedule one, and announce to the
test student; as the test student, read it in the inbox.

**Acceptance Scenarios**:

1. **MSG-01** — Given an admin in Admin mode, when they open Messages (sidebar, palette Go To or New Email, a roster's "Email the Roster", or a group's Announce), then "Messages", "Email a course through the learning platform, or announce to the platform" and a where-tip show over Course Email and Announcement (side by side on wide screens), after the courses, groups, channels and, for a picked course, its scheduled emails have answered. _[was MS1, MS4]_
2. **MSG-02** — Given an admin in User mode or a member, when they open Messages, or switch to User mode on it, then they land on home. _[was MS6, M8]_
3. **MSG-03** — Given Course Email, when the admin opens "Pick a course", then it lists the platform's courses, searchable by name, id or number ("No course matches"); a course in the address arrives picked (an unknown one shows its id); a list that can't be read says so. _[was MS1; D-22, D-36]_
4. **MSG-04** — Given Course Email, then Learners (ticked), Staff and Myself choose the audience, and with none ticked a hint says to pick one while Send stays unavailable. _[was MS1, C8; D-28]_
5. **MSG-05** — Given Course Email, then Subject stops at 128 characters, Message has no limit, and both must hold text for Send. _[was MS8]_
6. **MSG-06** — Given a complete email, when the admin chooses Send, then "Email sent" shows and Subject, Message and Schedule clear while the course and audience stay. _[was C8]_
7. **MSG-07** — Given Schedule For (a local date and time), then the button reads "Schedule"; choosing it shows "Email scheduled" and the Scheduled list gains it; a time the learning platform refuses shows its reason. _[was MS2]_
8. **MSG-08** — Given a picked course, then its Scheduled list shows each email's subject and send time ("—" when none, "Couldn’t load this" on failure), only for that course, with no edit or cancel; while a newly picked course's list loads, the loading indicator shows in its place. _[was MS2; D-23, D-81]_
9. **MSG-09** — Given the learning platform refuses an email, then its reason shows; when course email isn't enabled for the course, the message says so, instead of a permission error. _[was C8; D-24]_
10. **MSG-10** — Given an email sent, then each chosen recipient receives it from the learning platform, as typed, line breaks included.
11. **MSG-11** — Given Announcement, when its channels can't be read, then "Couldn’t load this" shows atop the card, the form stays editable, and Preview stays unavailable. _[was MS7]_
12. **MSG-12** — Given Announcement, then Audience offers "Everyone on the Platform" (the default), "A Group" and "Named Users"; a group in the address starts it on that group. _[was MS4]_
13. **MSG-13** — Given A Group, then "Pick a group" offers every group of the platform, searchable; no groups, or groups that can't be read, say so. _[was MS7; D-25]_
14. **MSG-14** — Given Named Users, then a box takes usernames separated by lines, spaces, commas or semicolons. _[was MS3]_
15. **MSG-15** — Given Announcement, then Channels offers Email and In-App, both ticked, and only the channels the platform offers; with none ticked Preview stays unavailable. _[was MS3; D-26]_
16. **MSG-16** — Given an audience, a title, a message and a channel, when the admin chooses Preview, then "N recipients" shows (with the platform's warning, if any) and only then Send is available; a refused preview shows its reason, and when the platform doesn't allow custom announcement text the message says so. _[was MS3, MS4, MS5; D-24]_
17. **MSG-17** — Given a preview, when the admin changes anything in it, then the count disappears and Send waits for a new preview. _[was MS5]_
18. **MSG-18** — Given a preview, when the admin chooses Send, then "N notifications sent" shows and the title, message and preview clear while the audience and channels stay; a preview that reaches nobody can't be sent. _[was MS3; D-27]_
19. **MSG-19** — Given an In-App announcement sent to a member, when they look at the bell, then its count rises and the inbox shows the title and message; the Email channel also sends an email; both channels give two unread items. _[was MS3, N1, N2, M9, M10]_
20. **MSG-20** — Given a phone, then Course Email and Announcement stack, Course Email first.
21. **NOTIF-01** — Given anyone, then the bell (named "{n} notifications") shows a red count of unread items up to "99+", read on load and after marking read; it opens a list headed "Notifications" with "View all", each item's title and age, "No new notifications." when empty, and "Mark all as read" while any is unread. _[was N1]_
22. **NOTIF-02** — Given the bell's list, when the person chooses an item, then its page opens, the list closes and the item is marked read; "View all" opens the inbox. _[was N1]_
23. **NOTIF-03** — Given the inbox (bell, or footer Notifications), then "Notifications" and "School events and platform alerts for you" head an Inbox listing each notification's title, a two-line preview, its age ("Just now", "n hours ago", "Yesterday", or the date) and unread marking; "Loading notifications...", "Error loading notifications" or "No notifications found" show as fits. _[was N2, M9, S19]_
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

1. **CRD-01** — Given an admin in Admin mode, when they open Credentials, then its count, description and the where-tip "Credentials are defined in Skills AI and issued here; certificates are generated by the learning platform." show above "Pick a course", "Generate Certificates" and "Certificates are generated by the learning platform for everyone who passed.", then a card per credential (image or award icon, name, description or type, Issue), 24 a page with "x–y of N credentials", after the credentials and the courses have answered. _[was CR1]_
2. **CRD-02** — Given no credentials, then "No credentials defined" says they are defined on the platform and issued here once there are some, and the certificate controls stay. _[was CR1]_
3. **CRD-03** — Given the credentials can't be read, then "Couldn’t load this" shows and the pager doesn't claim none. _[D-20]_
4. **CRD-04** — Given a card, when the admin chooses Issue, then "Issue “{name}”" opens with "The credential is issued to each recipient for the course; already-issued ones are skipped.", For Course (the platform's courses), and To: One Student ("Pick a student") or Every Member of a Group ("Pick a group" offering every group, then "N members"); Issue becomes available once a course and a student, or a group with members, are picked; a group or member list that can't be read says so. _[was CR2; D-25, D-29]_
5. **CRD-05** — Given recipients, when the admin chooses Issue, then everyone who doesn't hold it yet receives it for the course; the result counts those issued and those who already had it, and names every failure with the app's usual wording; the dialog closes only when nothing failed; a group issue goes to the group on screen. _[was CR2; D-29]_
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

1. **RPT-01** — Given an admin in Admin mode, when they open Reports (sidebar, palette, or the link after "Course Grade Report"), then its description and where-tip head a card per report — name, description, status (pill, start time, "· expires {when}"), From and To with visible labels when the report takes dates, Run, and Download CSV — above Course Reports. _[was R1, GR3; D-33]_
2. **RPT-02** — Given a report, then its pill reads Completed (green), Failed (red), or Pending, Running or Expired (grey); a report never run shows no status. _[was R1]_
3. **RPT-03** — Given a report, when the admin chooses Run (with dates, if wanted), then "“{name}” is running" shows and the card follows the run until it ends, with Run unavailable meanwhile; a From after its To is refused with a reason; a refusal shows its reason. _[was R2; D-31, D-33]_
4. **RPT-04** — Given a completed report, when the admin (in either mode) chooses Download CSV, then "<report>.csv" downloads; a failed download says why; an expired report offers no download. _[was C7; D-32]_
5. **RPT-05** — Given a failed run, then the card shows Failed and Run is available again.
6. **RPT-06** — Given no reports, then "No reports available." shows; reports that can't be read show "Couldn’t load this"; Course Reports shows either way. _[was R1]_
7. **RPT-07** — Given Course Reports, then a where-tip, "Pick a course" (the platform's courses), "Request Roster CSV" (available once a course is picked), Downloads (links opening in a new tab; "—" when none) and up to 8 Recent Tasks show, each task named and its state given in words; while a picked course's downloads and tasks load, the loading indicator shows in their place. _[was R3; D-34, D-81]_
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
2. **HOUSE-02** — Given the sample school, then every page reads from it: 6 staff (a principal who is admin and 5 teachers), 24 students in grades 9 to 12, 8 current courses with dates, 4 groups, 2 pending invitations, guardians for 3 students, 3 completed reports, 2 credentials, a scheduled email, and a complete Setup; Grades opens on the current term with averages and term reports for grades 9 and 10. _[was H12]_
3. **HOUSE-03** — Given the sample school, when the visitor saves, sends, issues, runs or exports anything, or invites someone or opens the pending invitations (Invite Student, Invite Staff, `?invite=1`, the invitations banner), then only the upgrade dialog opens: no invitation dialog, nothing is sent, no error shows, and their changes stay on screen. _[was H13; D-21]_
4. **HOUSE-04** — Given a link to a sample record that doesn't exist, then its not-found state shows. _[D-21]_
5. **HOUSE-05** — Given the sidebar footer, then Notifications opens the visitor's inbox, Support opens the documentation, and Invites, Management, API, Secrets, Monetization and Advanced open the upgrade dialog. _[was H2; D-21]_
6. **HOUSE-06** — Given the upgrade dialog, from any entry point (the notice, the footer, a write, the credit badge), then the same plan choice shows; choosing the free plan opens the $0 checkout with the visitor's email, and Escape closes the dialog. _[was H2, H13, H14, H16; D-21]_
7. **HOUSE-07** — Given User mode on the sample school, then the member's view of a sample student shows.
8. **HOUSE-08** — Given Seed Defaults on the sample school, then "Every default field already exists" shows, with no dialog.
9. **HOUSE-09** — Given a visitor back from the $0 checkout, then they land on their new platform in one hop; one who cancels is back on the sample school. _[was H15]_
10. **HOUSE-10** — Given a signed-in person opening a platform they don't hold, then a full-screen preview without the shell shows the platform's logo (hidden when it can't load), its public name (else its key), "You’re not a member of {name} yet. Join it, or create a platform of your own.", "Join {name}", "Create Your Own Platform" and "Back to My Platform". _[was A5, H3, AX8; D-51]_
11. **HOUSE-11** — Given the preview, when the person chooses Join, then the sign-in app's join opens for that platform and returns to the same address; Create Your Own Platform opens the $0 checkout; Back to My Platform opens their own home. _[was H3, H4, H9]_
12. **HOUSE-12** — Given a phone, then the preview, the sample notice and the setup flow fit without sideways scrolling. _[was S28]_
13. **ONB-01** — Given the admin of a platform not yet set up, when they open any page for the first time in a tab, then the setup flow opens at `/onboarding?flow=admin`, once per tab, until it is completed. _[was H5]_
14. **ONB-02** — Given the setup flow, then it asks only what is missing — the organization's name (only when the platform's key and name are both random), the sector (eight choices), the team (an invitation, with "Skip for now" or "Continue") — then "You’re All Set" with "{name} is ready. Head in.", Complete and Back, under "Step n of N". _[was H5, H11]_
15. **ONB-03** — Given the team step done, then the platform's sector and name (when missing) and the admin's completion are saved; a failure reads "Could not save your setup. Please try again." and the step stays. _[was H5]_
16. **ONB-04** — Given Complete, then home opens with the platform's new name and the setup flow never returns; a reload mid-flow restarts at the first open step. _[was H5, H6]_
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
15. **NAT-15** — Given a desktop window, then it is titled "SIS", resizes down to phone width, and offers no developer inspector in a release build. _[D-79]_
16. **NAT-16** — Given the installable web app, then its manifest names "SIS", starts at `/` and opens standalone, and `/` lands on the person's platform.
17. **NAT-17** — Given Linux, macOS and Windows, then the shell smoke check passes: the app's own pages load, a foreign site is refused, and both sign-in returns reach the sign-in landing.

### Edge Cases

- A session that expires mid-task gives one sign-in round trip back to the same page; whatever was typed and not saved is not kept (AUTH-16).
- A tab left on another platform moves to the current one before it sends anything (AUTH-18).
- Two admins editing the same Setup list, or the courses' school data, at once: the second save is refused and the change made meanwhile is shown (SET-25, CRS-41).
- An admin switching to User mode on an admin-only page lands on home (SHELL-17).
- Throttling, server errors and lost connections each have their own message and recovery (ERR-01 to ERR-04).
- Links to people, groups or courses the platform doesn't know show a not-found state (ERR-05).
- Names and emails at their longest (255 characters) end in an ellipsis and never widen a table or push a dialog's buttons off screen (GRP-06, GRP-23).
- An operator setting that is off — the gradebook, course email, announcement text, automated sign-ups — is named when it blocks an action (CRS-28, MSG-09, MSG-16, STU-18).
- A cohort group deleted while a grade level links it (GRP-23, GRD-10).
- A past term, a term with no courses, and a course neither listed nor placed (GRD-05, CRS-50).
- A platform with no school data yet (HOME-02, SET-07, CRS-42).
- A person removed from a platform while signed in sees its preview on their next page and is never joined back (AUTH-10, D-50).
- A deactivated member's links still open their record (STU-28).
- A group holding someone who has left the platform can still be changed, or the SIS names who blocks the change (confirmed live before implementing).
- Phones 320 and 412 px wide (X-01), and the breadcrumbs from 640 to 767 px (SHELL-15).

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
- **FR-002**: Where a journey carries a `D-nn` tag, the SIS MUST behave as the journey says; everything else MUST behave as the first SIS does. Every row of the Deliberate Differences table ships with this port; none is deferred to a later spec.
- **FR-003**: The SIS MUST keep every workaround Waiting on the Platform lists as kept and MUST NOT offer anything it lists as removed, off or never built; a gap found while building is added to that list.
- **FR-004**: Everything the SIS shows or changes MUST live on the ibl.ai platform; the SIS keeps no records of its own.
- **FR-005**: Whatever the port needs from the first SIS MUST be copied into this repository; nothing here may point at a path on a particular machine.

**Access**

- **FR-010**: Each route MUST open only for those the Route Inventory names; anyone else lands on their platform's home. On the community platform's sample school, a community-only person counts as its admin (HOUSE-01).
- **FR-011**: Every change MUST be offered only to an admin in Admin mode, including when reached through an address (`?new=1`, `?invite=1`, `?import=1`). On the sample school every change opens the upgrade dialog instead (FR-030).
- **FR-012**: Every page and every request MUST belong to the platform in the address; nothing defaults to the community platform for someone who holds another, and nothing joins anyone to a platform from a link.
- **FR-013**: A student's record MUST be shown only to the platform's admins and to the student.

**Everywhere**

- **FR-020**: A page MUST show only the loading indicator until everything its first view shows has arrived; afterwards its content changes only through the person's own action or a status they started.
- **FR-021**: A failed read MUST say so where its content would be, with the reason and Try Again, never as an empty state; a refused change MUST say why where the person acted; nothing may report a success the platform hasn't confirmed.
- **FR-022**: Every page, dialog and message, the shared ibl.ai components included, MUST be in English whatever language the person's browser or profile names; Spanish, French and Chinese are out of scope for now (D-80).
- **FR-023**: Every page MUST work at 320 and 412 px wide without sideways scrolling.
- **FR-024**: Every page and dialog MUST meet WCAG 2.1 AA.
- **FR-025**: The shell, menus, dialogs, profile, notifications and upgrade MUST be the shared ibl.ai components, so the SIS looks and behaves like the ibl.ai OS.
- **FR-026**: Each session expiry MUST lead to exactly one sign-in round trip, and the page asked for MUST survive sign-in.
- **FR-027**: Every list and picker of courses (Courses, Grades, the palette, Messages, Credentials, Reports, Import, Enroll, Courses Taught) MUST hold the catalog's current courses plus every course the school has placed in a term; a course neither listed nor placed opens only from a link.

**Community platform and preview**

- **FR-030**: A community-only person MUST see the sample school, Northbridge Academy, on every page; nothing is written there, and every change opens the upgrade dialog alone.
- **FR-031**: A person opening a platform they don't hold MUST see its preview and none of its data.

**Native apps**

- **FR-040**: Apps for macOS (signed and notarized), Windows (signed installer and MSIX), Linux (AppImage), iOS and Android MUST load the live SIS and pass User Story 16; their build and check instructions live in this repository.

**Testing**

- **FR-050**: Every journey ID in this specification MUST have exactly one automated end-to-end test whose title starts with that ID; a check MUST fail when a journey has no test, a test names no journey, or a route of the Route Inventory is visited by no journey. The one exception: the native steps that need a person at the device — a system security prompt on install, a Google or Apple sign-in sheet, a phone install (NAT-01, NAT-02, NAT-04, NAT-08) — are a checklist the shell scripts print, tagged with each journey ID.
- **FR-051**: The journeys MUST run against the build that would ship on a throwaway platform — never a real school, and the community platform only for the sample school's journeys, which write nothing there — signed in through the real sign-in app as test accounts: an admin, a second admin (the target of Make Admin and Remove Admin) and a student, created by script, and a community-only account, made once through sign-up because no platform token can create one.
- **FR-052**: Each test MUST undo what it changes, except what the platform can't undo (an invitation, an imported account, a course run, revoked credentials, override history, reports and learning-platform tasks), which happens only on the throwaway platform.
- **FR-053**: States the platform can't produce on demand — an expiry mid-page, throttling, server errors, lost connections, refusals, an operator setting turned off, a list changed by another admin, an unknown id — MUST be tested by simulating the platform's answer, so every error and edge journey has its test.
- **FR-054**: A journey whose precondition the throwaway platform lacks (no credential defined, no completed report, the gradebook off) MUST report a skip naming the precondition; a skip never counts as a pass.
- **FR-055**: The journeys MUST run at desktop width in a desktop browser, and every page and dialog also at phone widths (320 and 412 px); every page and dialog they open MUST pass the automated WCAG 2.1 AA check.
- **FR-056**: Journeys that pass through the sign-in app — the real sign-out round trip (AUTH-17), an invited person signing up (AUTH-22), a password reset (AUTH-23) — MUST be tested end to end. Where an email is part of the journey, its test runs automatically up to the email, and the steps in the email and the sign-in app are checked by hand from written steps before each release, until the DM's AgentMail API lets the test read the email; then they are automated in full.
- **FR-057**: A change is done only when the full journey suite has passed against the build that would ship on the throwaway platform (the sample school's journeys on the community platform) and that run — build, browser, counts — is named in the hand-over. The journeys are not run by continuous integration.
- **FR-058**: The native shell checks — the smoke check on Linux, macOS and Windows, and the touch checks on each platform — MUST pass before a native release, and the result of the checklist FR-050 names MUST be recorded in that release's hand-over.
- **FR-059**: Test evidence that can carry a session or a person's data (traces, saved sign-ins, screenshots) MUST NOT be published where anyone can read it.

### Deliberate Differences from the First SIS

Each row changes what the first SIS did; the journeys tagged with its ID say what the SIS does
instead. "(inferred)" marks a first-SIS behaviour read from its code, to be confirmed live before
implementing; a row whose behaviour doesn't happen is dropped, and its journeys keep their text
without the tag, since that is then what the first SIS does. D-11 and D-72 left with the other
languages on 2026-12-01; their numbers are not reused.

| ID   | The SIS now                                                                                                                                                                                 | The first SIS                                                                                                       |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| D-01 | names the platform when its logo can't load                                                                                                                                                 | showed a broken image                                                                                               |
| D-02 | makes everything that navigates a link (sidebar rows, "Open in the Learning Platform", "Email the Roster")                                                                                  | used buttons: no new tab, wrong role for assistive technology                                                       |
| D-03 | opens the phone sheet on the first tap after a sheet navigation                                                                                                                             | swallowed that tap                                                                                                  |
| D-04 | makes User mode a member's view: no Account, own courses in the palette                                                                                                                     | kept Account and every course, against its own hint                                                                 |
| D-05 | opens a page when its name is typed in ⌘K                                                                                                                                                   | opened a Create action ("staff" → Invite Staff) (inferred)                                                          |
| D-06 | tells a member what their palette searches                                                                                                                                                  | promised students and staff                                                                                         |
| D-07 | copies one onboarding link everywhere, on this platform                                                                                                                                     | copied a link resolving to the opener's platform (inferred)                                                         |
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
| D-20 | counts right ("1 group") and never claims "none" under an error                                                                                                                             | "1–1 of 1 groups"; "No groups" under a load error                                                                   |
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
| D-35 | offers no New Course while the rerun waits on the platform                                                                                                                                  | a permanently disabled button and a dialog that could never create                                                  |
| D-36 | lists the catalog's current courses (the uncommitted work) plus every course the school placed in a term                                                                                    | with the uncommitted work alone, past terms vanished from Grades and courses with closed enrollment from every list |
| D-37 | shows an enrollment made in the SIS at once, on the roster and the record                                                                                                                   | after a reload (inferred)                                                                                           |
| D-38 | keeps unsaved changes across tab switches and a sibling list's save                                                                                                                         | dropped them without a word (inferred)                                                                              |
| D-39 | shows "Course Not Found" only after every source answered                                                                                                                                   | could flash it for a real course (inferred)                                                                         |
| D-40 | opens an unattempted score cleanly, hides the hint when grades can't change, explains frozen grades                                                                                         | an error on open; a misleading hint; a silent freeze                                                                |
| D-41 | reports an override as sent, applied by the learning platform                                                                                                                               | "Grade saved" before it applied                                                                                     |
| D-42 | refuses term dates that end before they start                                                                                                                                               | sent them                                                                                                           |
| D-43 | opens the Course card on stored values, says when school data can't be read, links to Setup, keeps 0 and refuses negatives                                                                  | opened empty for unlisted courses and overwrote the stored row on Save                                              |
| D-44 | picks teachers from all members by name, keeps a failed removal's dialog, removes teachers without email                                                                                    | "Pick a staff member" listed students; closed on failure; email-less teachers stuck                                 |
| D-45 | lets cutoffs be removed, accepts weights making 100 after rounding, names every input by row                                                                                                | blanking only; 33.3/33.3/33.4 refused; shared names                                                                 |
| D-46 | shows a member only this platform's courses                                                                                                                                                 | every platform's enrollments (inferred)                                                                             |
| D-47 | shows students' names in the term report, explains a level without a cohort group, heads the refresh column, says "No courses." under All Terms, links to Reports                           | username twice; generic hint; headless column; text only                                                            |
| D-48 | brings the person to the page they asked for after any sign-in                                                                                                                              | home every time (inferred)                                                                                          |
| D-49 | turns each expiry into exactly one sign-in round trip                                                                                                                                       | could ignore a 401 or spin forever (inferred)                                                                       |
| D-50 | says when memberships can't be checked and never joins from a link                                                                                                                          | "No access to this platform"; could join from a link (inferred)                                                     |
| D-51 | names a previewed platform by its public name                                                                                                                                               | the raw key                                                                                                         |
| D-52 | offers Organizations on the 403 page and names the platform                                                                                                                                 | told the person to switch with no way to                                                                            |
| D-53 | says "No connection to the server." on writes, offers Try Again, refreshes on reconnect                                                                                                     | "Something went wrong"; no retry                                                                                    |
| D-54 | shows its own error page on a crash                                                                                                                                                         | the framework's default page                                                                                        |
| D-55 | opens every error page signed out; the sign-in hop goes only to sign-in, sign-out and join, refusing with a readable page                                                                   | some codes asked for sign-in; raw JSON; any path on the sign-in host                                                |
| D-56 | updates the invitations banner at once and reads "50+" past 50                                                                                                                              | stale after an invite; silently capped                                                                              |
| D-57 | describes import as it works and counts only imported rows                                                                                                                                  | promised adding new students; miscounted                                                                            |
| D-58 | offers Drop only on enrolled rows                                                                                                                                                           | on dropped rows too                                                                                                 |
| D-59 | shows a student their own record with names and values; stops Save when definitions can't be read; retries a failed cohort move                                                             | raw keys; Save over an error; no retry                                                                              |
| D-60 | asks before removing a guardian, says in words what they receive, refuses the student as their own guardian, never duplicates the guardian group                                            | silent removal; raw codes; self-guardian; duplicates past 100 groups (inferred)                                     |
| D-61 | says the teacher role is read-only, and gives Courses Taught loading, empty and error states                                                                                                | a tip saying it was set here; nothing while loading or empty                                                        |
| D-62 | heads another student's record "Students › <name>" in User mode                                                                                                                             | "Details"                                                                                                           |
| D-63 | keeps changes on screen after a refused stale save, and gives School the lists' changed-only Save and stale-save refusal                                                                    | dropped them; School always wrote, last writer winning                                                              |
| D-64 | names the courses and students a Setup removal or rename affects                                                                                                                            | they silently lost the value                                                                                        |
| D-65 | creates a cohort group only with no other unsaved change, and says it is linked                                                                                                             | silently saved everything, then told the admin to save                                                              |
| D-66 | names every problem, blank required cells and required record fields included, in its own words; Terms' Year has no "None"                                                                  | first problem only; silent blanks; browser bubbles                                                                  |
| D-67 | asks for a key when a name yields none, re-imports the same file                                                                                                                            | did nothing; ignored the file                                                                                       |
| D-68 | reads newer-format school data the same way on home and Setup                                                                                                                               | home offered "Set Up Your School"                                                                                   |
| D-69 | links pointers to Setup and to cohort groups                                                                                                                                                | plain text                                                                                                          |
| D-70 | describes School's fields without promising they are shown                                                                                                                                  | "shown to staff", shown nowhere                                                                                     |
| D-71 | never sends a member back after agent-only onboarding                                                                                                                                       | an endless loop (inferred)                                                                                          |
| D-73 | gives muted text 4.5:1 contrast                                                                                                                                                             | left it out of the accessibility check                                                                              |
| D-74 | opens new-window links in the system browser from every native app                                                                                                                          | Help, Organizations and Support did nothing on desktop and iOS (inferred)                                           |
| D-75 | saves exports in every native app                                                                                                                                                           | blocked on Linux, dropped on macOS (inferred)                                                                       |
| D-76 | sends sites the desktop window won't load to the system browser                                                                                                                             | did nothing                                                                                                         |
| D-77 | says a native app launched offline can't reach the SIS, with Retry                                                                                                                          | a blank or engine error page                                                                                        |
| D-78 | lands every accepted native sign-in return on the sign-in landing, and opens checkout and Create the same way                                                                               | one return path had no page; one link opened in the window, the other outside                                       |
| D-79 | ships native releases without the inspector, and builds the MSIX package                                                                                                                    | "Inspect" in releases; a missing logo stopped the MSIX                                                              |
| D-80 | stays in English whatever language the person's browser or profile names                                                                                                                    | switched to the profile's language                                                                                  |
| D-81 | replaces each skeleton and loading caption with the loading indicator alone, wherever something loads                                                                                       | a skeleton in its place, or a caption ("Searching…", "Completing sign-in…")                                         |

### Follow-ups Outside This Feature

These belong to the shared ibl.ai components, the sign-in app or the platform, not to this port
(constitution I: an SDK gap is fixed in the SDK):

- **Notifications**: a failed bell read reads "No new notifications."; "View all" may leave the list open; a deep link on a phone opens no detail; a member's inbox asks for recipients it may not read; an empty admin inbox switches to Alerts without checking the right.
- **Sidebar**: ⌘B is taken even inside text fields.
- **Invitations**: Invite Staff can't make the invitee staff.
- **Sign-out and sign-in**: sign-out removes the signal sibling apps watch and resets the sidebar choice; the sign-in landing accepts any session it is handed, so a crafted link can sign a visitor in as someone else; identity is written to cookies shared across a parent domain.
- **Onboarding**: saving agents in Management wipes the questions, which nothing can author; "Meet {agent}" never opens the agent.

### Waiting on the Platform

This list carries the first SIS's `TODOS.md`, which this repository doesn't keep as a file; a gap
found while building is added here. The SIS writes no endpoint of its own and ships on the
backends as they are (`iblai-dm-pro@4a53a0663`, `iblai-edx-pro@ae705e8`). Everything below needs a
change in the Data Manager (DM) or in Open edX (the learning platform and Studio) before it can
exist or stop being a workaround. Two open pull requests carry part of it,
[iblai-dm-pro#3104](https://github.com/iblai/iblai-dm-pro/pull/3104) and
[iblai-edx-pro#214](https://github.com/iblai/iblai-edx-pro/pull/214); neither is in production.
Each entry: what the SIS does today · what it needs · where that change sits. The endpoints named
here are the platform changes each gap waits for, not choices for the SIS.

**Removed from the first SIS on 2026-10-09**

- **Attendance** — a day view across courses, a monthly grid per student and a weekly grid per course, with "present" derived from time spent in the course that day (the analytics per-learner `engagement/…/courses/{id}/time/users/{username}/over-time` route, one call per learner). Removed: it stood in for a record nobody keeps. Needs a DM attendance model — one row per course run, learner and day with a status (present, absent, tardy, excused), a note and who recorded it; `GET`/`POST /api/attendance/course/` (a course's sheet for a day or a range, bulk upsert) and `GET /api/attendance/user/` (a learner's records on a platform between two dates); writes for admin and staff links of the platform, reads for the learner, their watchers and admins. Built and withdrawn from #3104 (new routes). `engagement/…/time/users` honouring its dates (in #3104) gives a batched read. To bring the old grids back, start from the first SIS's scaffold commit `520cd30` (`lib/sis/attendance.ts`) and read per-day time from the per-learner `over-time` route, the only one that honours its dates.
- **Search by name** — the directory and the member picker search `GET /api/core/platform/users/?query=`, which matches username and email; the picker no longer promises a name search. #3104 adds it.

**Kept, working through a workaround**

- **Students and Staff** — both pages read the same directory page and keep the rows with the right flags in the browser, so the pager counts every member, a page can show few rows, and a guardian with a membership lists as a student. Needs `is_admin`/`is_staff` parsed as booleans, a `group_id` filter and name search on `GET /api/core/platform/users/` (#3104); then the filters move server-side and Groups can filter the directory.
- **Drop** — the Enrollment tab links to the instructor dashboard's membership view. Needs `POST /api/ibl/enrollment/unenroll/` and `unenroll/bulk/` to admit course staff (#214; today global staff only, 404 for a platform admin); then Drop is a button.
- **Guardians** — a guardian is a platform user made a watcher of the student (DM watched groups) and receives copies of the student's notifications; there is no guardian view. Needs the watcher permission on demographics GET and the assertions list, and a watcher branch in the analytics admin-or-self permission (#3104); then a guardian signs in and sees the record, the grades and the credentials.
- **School data** — years, terms, grade levels, periods, rooms, subjects and every course's meeting pattern live in the platform metadata under `sis`, whose GET is anonymous. Needs the `SIS_SCHOOL` platform configuration (members read, admins write) on `/api/core/platform/configurations/` (#3104); then the data moves there and stops being public.
- **The student record** — the DM lets a student read and PUT their own demographics, and its DELETE wipes the record on every platform; the SIS lets a student read only and calls no DELETE. Needs a per-field `self_access` (hidden, read, write) and an admin-only, platform-scoped DELETE (#3104); then the record form hides and locks fields per the definition.
- **Country of residence** — the DM record has `country_of_birth` and no residence column, so the SIS keeps it as the platform custom field `country_of_residence` (an ISO 3166-1 alpha-3 code), created on the first save that carries a value; a student on two platforms has one record and two residence fields. Needs a `country_of_residence` base column beside `country_of_birth`; then it moves into the shared record and the seed row goes.
- **Pending invitations** — listed, never revoked: `DELETE /api/catalog/invitations/platform/` and `…/course/` answer 200 and delete nothing. Needs the DELETE to revoke a pending invitation (#3104: 204, 404, 409 for a redeemed one); then the list gets a Revoke action.
- **CSV import** — works; the learning platform relays `course_enrollment.updated` inside the transaction, one try, so an import can lose a student from the DM directory. #214 relays after commit. Nothing changes in the SIS.
- **Membership links** — `GET /api/core/users/platforms/` lists another platform's members for a member who names it, `IsPlatformAdminOfUser` is not bound to the token's platform, and the POST creates stub users for unknown ids. #3104 fixes all three; the SIS sends only ids it already has. Nothing changes in the SIS.

**Off since the edX JWT left the browser (2026-11-29)**

The sign-in app stopped handing apps the edX JWT (iblai-web-frontend `67bd4d2d1`), so the learning
platform and Studio are called through the DM's edX proxy (`<dmUrl>/v1/lms`, `<dmUrl>/v1/studio`,
the DM token). The proxy blocks the `api/ibl/*` routes (the learning-platform probe answers 403),
and four features have no route:

- **Make or Remove Teacher** (the platform-wide learning-platform `org-staff` role, `POST /api/ibl/users/manage/roles/`) — the Staff page shows the role and says it can't change it. Needs the proxy to admit that route for platform admins, or an `is_staff` write on the DM's `POST /api/core/users/platforms/` (it takes `is_admin` only).
- **New Course** (a Studio rerun, `POST /api/ibl/manage/course/`) — course runs are made in Studio, and the SIS offers no way to create one (D-35). Needs the proxy to admit the rerun route, or a DM rerun endpoint. The rerun lets an org admin rerun any org's course into their own; #214 checks write access on the source course. The first SIS's ledger still listed the rerun as working, an entry written before the proxy.
- **Import new students** — `register_and_enroll_students` through the proxy enrolls existing members only; one unknown email refuses the whole file. The dialog says so. Needs the DM's tenancy check to let the import create accounts for the token's platform.
- **The embedded gradebook** (the Open edX gradebook MFE, which took the JWT by `postMessage`) — removed; a platform without the gradebook API shows that state and no fallback. Needs a way to sign the MFE in without a browser-held JWT.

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

- **Course report downloads** — the learning platform's course report files open as plain links to its media URLs, which look readable by anyone holding the link (inferred from the links; confirmed live before implementing). Needs downloads that check the requester's rights.

### Out of Scope

- Everything Waiting on the Platform says waits on a platform change: attendance, report cards, search by name, a guardian's own view, revoking invitations, adding a student without an email round trip, making or removing teachers, creating courses, importing new students, the embedded gradebook.
- Any feature the first SIS doesn't have — cancelling or editing a scheduled email, showing a credential's revocation reason, and enforcing a course's seats among them.
- Moving production: the web address, store listings, retiring the first SIS; signing certificates and store submissions.
- Running the journeys in continuous integration.
- Spanish, French and Chinese, for now (removed 2026-12-01): the four languages return in a later feature, which also meets two shared-component gaps — the Profile dialog can't choose Chinese, and onboarding's sector names are English in every language.

### Key Entities

- **Platform**: a school; its key is in every address; it has a name, a logo, a sector, a plan and its school data.
- **Member**: a person on a platform — a student, or staff (an admin; a teacher is an admin in this version) — active or deactivated, with the day they joined.
- **Student record**: a member's personal details and school record; admins write it, the student reads it.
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

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: 100% of the Route Inventory's routes answer at the same URL shape as in the first SIS.
- **SC-002**: 100% of journey IDs have exactly one automated test (the four native steps FR-050 excepts have their recorded checklist instead), and every test passes, or reports a skip naming a missing precondition, in one named run against the build that would ship on the throwaway platform (the sample school's journeys on the community platform); zero tests name no journey.
- **SC-003**: Every route is visited by at least one journey at desktop width and at phone width.
- **SC-004**: Walked side by side on the first SIS and the new SIS, every journey without a `D-nn` tag ends the same way.
- **SC-005**: The automated check finds zero WCAG 2.1 AA violations on every page and dialog the journeys open.
- **SC-006**: Zero pages scroll sideways at 320 or 412 px.
- **SC-007**: With the browser and the profile set to Spanish, French or Chinese, 100% of pages stay in English, and zero pages show a banned word.
- **SC-008**: In 100% of journey runs, no page's content changes after its first complete view without the person's action.
- **SC-009**: In the journey runs, 95% of pages show their complete first view within 10 seconds, and none takes longer than 30.
- **SC-010**: Each native app installs, signs in with a password, opens an outside link and saves an export, and the shell smoke check passes on Linux, macOS and Windows.
- **SC-011**: Zero features Waiting on the Platform lists as removed, off or never built appear, and 100% of the workarounds it lists as kept still work.
- **SC-012**: Every behaviour that differs from the first SIS is in the Deliberate Differences table, and nothing outside it differs.

## Assumptions

- **Source**: `iblai/sis` at commit `42a9317`, plus the uncommitted work on its `main` as of 2026-11-30 23:29 (+08:00), copied here as `reference/first-sis-uncommitted.diff` (sha256 `60b17fad920723ac…`, 19 files). Anything committed there later is ported as its own change.
- **Gaps**: Waiting on the Platform carries the first SIS's `TODOS.md`, with the uncommitted work's update; this repository keeps no `TODOS.md`.
- **Platform**: the same ibl.ai platform, endpoints and shared ibl.ai components as the first SIS, at the SDK release it runs.
- **Roles**: a teacher is a platform admin in this version; the learning platform's teacher role is shown, not changed.
- **Test infrastructure**: a throwaway platform with a token that can create accounts; the journeys that pass through email are checked by hand past the email until the DM's AgentMail API is available.
- **Native apps**: they load the live SIS host, with the signing identities and store accounts the first SIS uses.
- **The first SIS's tests**: its e2e journeys and checkpoint ledger are a cross-reference only; the journeys here replace them.
- **Inferred behaviour**: first-SIS behaviours marked "(inferred)" in the differences table are confirmed live before implementing.
- **Constitution**: version 6.0.0 (2026-12-01) matches this specification, including where platform gaps are recorded (Waiting on the Platform), English for now (Principle V), the community sample on `main` (Principles II, III and IV), the first run inside the app shell (Principle I) and read-only admin pages in User mode (Principle IV).
