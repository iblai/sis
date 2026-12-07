# Data Model: Port the First SIS

The SIS keeps no records of its own (constitution II). Every entity below lives on the ibl.ai
platform; this file names where, the fields the SIS reads or writes, the checks it makes before
writing, and the states an entity moves through. Journey IDs in brackets point at the behaviour.

## Where data lives

| Store             | Reached through                         | Holds                                                                                                                                                                                                                                 |
| ----------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Data Manager (DM) | `<dmUrl>` with the DM token             | directory and memberships, student records and field definitions, platform metadata (the `sis` school data), groups, invitations, guardian watch groups, credentials, reports, the notification builder, analytics, the course search |
| Learning platform | the DM's edX proxy, `<dmUrl>/v1/lms`    | rosters, course roles, enrollments, progress, gradebook, course email, course tasks                                                                                                                                                   |
| Studio            | the DM's edX proxy, `<dmUrl>/v1/studio` | course dates and pacing, grading policy                                                                                                                                                                                               |
| Browser           | —                                       | the SDK's session, the page saved before sign-in (`redirect-to`, a path that can name a student's username), the per-platform User-mode choice and the sidebar cookie — never a student record                                        |

## School data: the platform metadata `sis` block, version 1

A save sends only the `sis` key, which the DM merges into the platform metadata, so other apps' keys (the member onboarding form's among them) stay. The first SIS writes the same block while both apps run, and its parser keeps only the fields
below, so the format stays exactly as it is. Each list is written whole (the DM merge replaces
arrays and never deletes a key), after re-reading it and refusing the save if it changed since it
was loaded. "Changed" compares that list (for School, its values and the GPA scale) with the copy the form opened on; for `sections`, only the saved course's row is compared, and that row alone is written into the list as re-read, so another course's placement saved meanwhile stays (D-124). A save landing between the re-read and the write still wins (Waiting on the Platform: Terms and course placements as a model).

| Field           | Shape                                                                                           | Rules                                                                                                                                                 |
| --------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `version`       | `1`                                                                                             | any other value reads as "a newer format" and nothing is written [SET-06]                                                                             |
| `school`        | `{ address?, phone?, timezone? }`                                                               | free text, trimmed at both ends; a cleared value is stored empty [SET-08, SET-09]                                                                                           |
| `gpaScale`      | `{ LETTER: points }`                                                                            | at least one letter; letters unique ignoring case, stored trimmed and in capitals, at most 100 characters (SET-11); points 0–100, at most two decimals (D-125); a removed letter is written as null [SET-10 to SET-12] |
| `years[]`       | `{ id, name, start, end }`                                                                      | `YYYY-MM-DD`; end on or after start; not removable while a term uses it [SET-13, SET-14, SET-16]                                                      |
| `terms[]`       | `{ id, yearId, name, start, end }`                                                              | a year is required; end on or after start [SET-15, SET-16]                                                                                            |
| `gradeLevels[]` | `{ id, name, order, groupId? }`                                                                 | `order` a whole number of at least 0, or absent for a blank, which sorts first here and reads as 0 in the first SIS (SET-21, D-148); `groupId` is the cohort group [SET-18 to SET-21]                                                 |
| `periods[]`     | `{ id, name, startTime, endTime }`                                                              | `HH:MM`; end on or after start [SET-22]                                                                                                               |
| `rooms[]`       | `{ id, name, capacity? }`                                                                       | capacity a whole number from 1 to 100,000 [SET-22]                                                                                                    |
| `subjects[]`    | `{ id, name }`                                                                                  | — [SET-22]                                                                                                                                            |
| `sections[]`    | `{ courseId, termId?, subjectId?, gradeLevelId?, roomId?, periodId?, days?, credits?, seats? }` | a course's placement; `days` from `mon` to `sun`; credits in halves, 0 or more; seats a whole number, 0 or more [CRS-40, CRS-41]                      |

Every list's `name` is stored trimmed, unique in its list ignoring case and at most 100 characters
[SET-24, D-93]. The SIS makes a row's `id` when the row is added: the first 8 characters of a random UUID. A placement naming a term, subject, grade level, room or period its list no longer holds shows that value as unset ("—", CRS-03).

`sections` is a field name only; no page shows the word (constitution V).

The block has no size bound: a placement adds about 200 bytes, every page that shows school data reads the whole metadata, and a school that outgrows it waits on Terms and course placements as a model (Waiting on the Platform).

## People

- **Member** (DM directory): username, email, name, `is_admin`, `is_staff`, active, joined. The
  directory lists active members and matches username or email; Students and Staff split one
  page by the flags (a workaround listed under Waiting on the Platform) [STU-02, STF-02].
- **Membership** (DM user–platform link): user id, platform key, active, `is_admin`. The user id is the learning platform's too (the DM keeps edX's), so membership writes, progress and the gradebook take one number, found from the username through the link, else the directory row [STU-54]. Moves:
  active ⇄ inactive [STU-26, STU-27]; admin ⇄ not admin [STF-09, STF-10].
- **Invitation** (DM, to the platform): email and state: pending until used on sign-up, never
  revoked (Waiting on the Platform) [STU-11 to STU-13].
- **Student record** (DM demographics per platform and username): date of birth, sex, primary
  language (ISO 639-1), nationality (ISO 3166-1 alpha-3), from the SIS's own copy of both lists, named in English by the browser (by the copy's English name where the browser has none); a stored code outside them shows as the code and goes back unchanged; and the fields the SIS doesn't show
  (country of birth, ethnicity, disability) sent back unchanged; custom values by key, including
  `country_of_residence` (alpha-3). The default fields' keys, which Overview reads whatever the
  definitions say: `student_id`, `grade_level`, `enrollment_status`, `homeroom`,
  `guardian_name`, `guardian_phone`, `emergency_contact_name`, `emergency_contact_phone`. A write
  replaces the record, so the SIS reads, merges and writes. A student reads only [STU-29,
  STU-31 to STU-42, MEM-07].
- **Student field** (DM field definitions): name, key, type (`text`, `number`, `date`,
  `select`, `boolean`), choices, required, active, display order. The key is lowercase with
  accents dropped, every run of characters other than `a`–`z` and `0`–`9` (typed underscores among them) turned into one `_`, no `_` at either end, and at most 255 characters [D-95]; a name that yields no
  key needs one typed. A Choice List (`select`) holds at least one choice (SET-31). After creation only required and active change [SET-28 to SET-35]. A value is text trimmed at both ends, any number, a date as `YYYY-MM-DD`, true or false, or one of the field's choices; a record holding a choice the field no longer lists shows it, and Save names that field until it changes [FR-060, STU-33], except Grade Level, whose choices keep the level the record holds when Setup no longer lists it (D-127, STU-36).
- **Guardian** (DM watch group "Guardians of <username>", one per student): its watchers are the
  guardians, each with the events they receive. The DM copies a notification to a watcher only
  for a type in their `events`, so an empty list receives nothing; Add Guardian sends every event
  `watcher-event-choices` lists, and re-subscribes a guardian who has none. The student can't be
  their own guardian; there is no guardian view [STU-50 to STU-53].
- **Session** (the SDK): tokens and user data from the sign-in app. The SIS never mints, refreshes
  or stores a credential of its own (constitution IV).

## Courses and grades

- **Course** (one course run): id `course-v1:ORG+NUMBER+RUN`, name, org, number, run, start, end.
  Listed courses are those the catalog search lists, joined with every course placed in a term; an
  unlisted course takes its name from the learning platform's course metadata [FR-027, CRS-02,
  CRS-50].
- **Course details** (Studio): start, end, enrollment start, enrollment end, self-paced. On save,
  unchanged days go back exactly as stored; a changed start is the start of its day and a changed
  end the end of its day (UTC); an end before its start, or an enrollment end after the course's end, is refused [CRS-38, CRS-39].
- **Grading policy** (Studio): assignment types `{ type, short label, count ≥ 1, drop < count,
weight 0–100 }` whose weights make 100 (rounded to two decimals), and letter cutoffs `{ LETTER: 0–1 }`, each with a letter, unique ignoring case (CRS-47),
  unique and strictly descending [CRS-46 to CRS-48].
- **Enrollment** (learning platform): course id, mode, since, status (active or dropped); it is this platform's when its course id's org is the platform's org [D-46]. Dropping is a
  link to the learning platform (Waiting on the Platform) [STU-40].
- **Course invitation** (DM): course id and username; an existing member is enrolled at once
  [CRS-22, STU-42].
- **Course role** (learning platform): Course Staff or Course Instructors; the SIS adds Course
  Staff and removes either, by email or else username [CRS-43 to CRS-45].
- **Progress** (learning platform, per learner and course): percent, letter, passing, completion,
  certificate (status and link), and each graded assignment's earned and possible [MEM-05,
  STU-44].
- **Gradebook entry** (learning platform): a learner's score on a graded assignment — earned,
  possible, attempted. An override carries earned, possible and a reason, with
  0 ≤ earned ≤ possible and possible > 0. History entries: earned, possible, time, who, reason.
  Moves: sent → applied by the learning platform [CRS-31 to CRS-35].
- **Class average** (DM analytics, per course): a percent, or none [GRD-04].
- **Term GPA** (computed): points × credits summed over courses with a letter on the school's
  scale and credits, divided by those credits, to two decimals [GRD-08, STU-44].

## Groups and messages

- **Group** (DM user group): id, name (1–255 characters), description, members. Membership is
  written whole, so it is never written from a member list that couldn't be read [GRP-17].
- **Course email** (learning platform): course, audience (learners, staff, myself; at least one),
  subject (up to 128 characters), message, and an optional send time [MSG-03 to MSG-09].
- **Scheduled email** (learning platform): id, subject, send time [MSG-08].
- **Announcement** (DM notification builder): audience (everyone, a group, or named users),
  channels (only those the platform offers), title, message. A preview returns the number of
  recipients; sending needs a preview of the current draft with at least one recipient
  [MSG-11 to MSG-18].
- **Notification** (the SDK inbox): title, body, time, read or unread [NOTIF-01 to NOTIF-07].

## Credentials and reports

- **Credential** (DM): id, name, description, type, image [CRD-01].
- **Issued credential** (DM assertion): id, credential, recipient, course, issued, expires,
  revoked, revocation reason, and a state: valid, revoked, or expired once `expires` has passed;
  a revoked one stays revoked. A member holds a credential while an assertion of it is valid; a
  revoked or expired one may be issued again. Moves: valid → revoked, valid → expired [STU-47 to
  STU-49, CRD-05, D-13].
- **Certificate generation** (learning platform course task) [CRD-06].
- **Report** (DM): identifier (`report_name`), name, whether it takes dates, state, download; Reports keeps `user-report`, `user-metadata-report`, `learner-metrics-report`, `user-group-member-list-report`, `user-group-metrics-report`, `course-report`, `course-summary-report`, `course-engagement-report`, `course-assignment-report`, `course-enrollment-report`, `monthly-course-access-report` and `course-grade-report` [RPT-01, D-87]. Moves: pending → running →
  completed, error (shown as Failed) or cancelled; completed → expired. The download exists only while the report is
  completed and not expired [RPT-02 to RPT-05].
- **Course report** (learning platform): download links and recent tasks (type, state, time)
  [RPT-07, RPT-08].

## Platform, onboarding and the sample school

- **Platform**: key, name, org, logo, sector, plan, and its paywall and monetization flags
  (`show_paywall`, `enable_monetization`) [SHELL-01, SHELL-13, SHELL-31, HOUSE-10].
- **Admin onboarding record** (DM per-user platform metadata): version 1, completed, organization
  name, sector, completed at [ONB-01 to ONB-05].
- **Member onboarding form** (platform metadata): enabled, questions by section, agents, and each
  member's answers. A member is sent to the form only while it has questions they haven't
  answered [ONB-06, ONB-07].
- **Sample school**: Northbridge Academy, fixed data in the SIS's code that answers every SIS read
  on the community platform; every write opens the upgrade dialog instead. It is constitution II's
  one exception and III's one stand-in [HOUSE-01 to HOUSE-08].

## States at a glance

| Entity            | States                                       | Moves                                                                  |
| ----------------- | -------------------------------------------- | ---------------------------------------------------------------------- |
| Membership        | active, inactive; admin, not admin           | Deactivate ⇄ Reactivate; Make Admin ⇄ Remove Admin                     |
| Invitation        | pending, used                                | used on sign-up or enrollment; never revoked (Waiting on the Platform) |
| Enrollment        | active, dropped                              | enrolled by invitation or import; dropped on the learning platform     |
| Grade override    | sent, applied                                | applied by the learning platform after a short delay                   |
| Issued credential | valid, revoked, expired                      | revoked with a reason; expired by date                                 |
| Report            | pending, running, accumulating, processing, storing, completed, error, cancelled, expired | Run; the platform finishes; time expires it                            |
| Admin onboarding  | not done, done                               | Complete at the end of the setup flow                                  |
| School data       | absent, version 1, newer                     | first Setup save creates it; a newer version is read-only here         |

**Codes in words** (FR-066): an enrollment mode reads Audit (`audit`), Verified (`verified`), Honor
(`honor`), Professional (`professional`, `no-id-professional`), Credit (`credit`), Master’s
(`masters`) or Executive Education (`executive-education`, `paid-executive-education`,
`unpaid-executive-education`), and any other code "Other" (`codes.mode` in `messages/en.json`);
the certificate statuses (MEM-05) and course task states (RPT-07) join this list with T132, from
the codes the platform returns.

Codes in words: each code the platform returns shows through a message key from a list — the report states above (error reads Failed; accumulating, processing and storing read Running), the learning platform's enrollment modes, certificate statuses and course task states — and a code the list lacks reads "Other" [FR-066, D-100].
