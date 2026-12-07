# Contract: Platform Endpoints the SIS Uses

Every call below exists on the ibl.ai platform today (constitution II); the port adds none. The
SIS's own calls send the DM token with no cookies; learning-platform and Studio calls go through
the DM's edX proxy. On the community platform the SIS's own reads are answered by the sample
school and its writes open the upgrade dialog; the SDK's calls go out as usual and write there only what FR-030 allows. Routes the proxy
refuses, and changes the SIS waits for, are listed in the spec under Waiting on the Platform. Every write in the three tables below is an admin write; the roster and course-role lists are reads sent by POST.

`<key>` is the platform key, `<C>` a course id, `<u>` a username. `<C>` goes into learning-platform and Studio paths as it is (`course-v1:ORG+NUMBER+RUN`), as the learning platform's own apps send it; every DM path segment and query value is percent-encoded.

## Data Manager — `<dmUrl>`

Dates go as `YYYY-MM-DD`: home's period is the last N days in UTC, today included, and Reports' From and To go as typed, left out when blank.

| Method and path                                                                                                                                 | Used for                                                                                           |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `GET /api/core/platform/users/?platform_key&query&page&page_size`                                                                               | directory lists (25), record and staff lookups (5), member pickers (10), palette (8), Add Many (each name's matches, page by page until the exact one) |
| `GET /api/core/users/platforms/?username&platform_key`                                                                                          | a member's link: status, admin and staff flags; a group member's flags when issuing (CRD-04)                                                                |
| `POST /api/core/users/platforms/` `{user_id, platform_key, active}` or `{…, is_admin}`                                                          | Deactivate, Reactivate; Make Admin, Remove Admin                                                   |
| `GET`, `PUT /api/core/platforms/<key>/<u>/demographics/`                                                                                        | the student record (read again just before each save, merge this admin's changes, write; D-119)                                                            |
| `GET`, `POST /api/core/platforms/<key>/demographics/fields/`                                                                                    | Student Fields list, Add Field, Seed Defaults, the residence field on first use                    |
| `PATCH`, `DELETE /api/core/platforms/<key>/demographics/fields/<key>/`                                                                          | Required, Active, the grade-level choices; Delete                                                  |
| `POST /api/core/platforms/<key>/demographics/fields/import/` (file)                                                                             | Import fields                                                                                      |
| `GET /api/core/platforms/<key>/demographics/fields/export/?export_format=csv`                                                                   | Export fields                                                                                      |
| `GET`, `PATCH /api/core/orgs/<key>/metadata/`                                                                                                   | the school data (`sis` block); re-read before each list save                                       |
| `GET /api/core/orgs/<key>/logo/`                                                                                                                | the platform logo (sidebar, preview)                                                               |
| `GET /api/search/global/?content=courses&tenant=<key>&limit=100&offset&return_facet=false`                                                      | every course the catalog lists, paged to the end                                                      |
| `GET /api/core/user-groups/?platform_key&page&page_size[&name]`                                                                                 | Groups list and search; group pickers (every page)                                                              |
| `GET /api/core/user-groups/<id>/?include_users=true`                                                                                            | a group and its members; term report; issuing to a group                                           |
| `POST /api/core/user-groups/` `{platform_key, name, description}`                                                                               | New Group; Create Cohort Group                                                                     |
| `PATCH /api/core/user-groups/<id>/` `{name, description}` or `{users_to_set}`                                                                   | rename; membership (whole list, read again just before each write; D-119)                                                      |
| `GET /api/core/user_groups/link/?group_id&platform_key&query` → `{count, next_page, previous_page, results: [{id, user_id, …}]}`; `POST …` `{id: <the group's id>, platform_key, user_id}` → 201; `DELETE …?id=<the link's id>&platform_key` → 200, with no body and no JSON `Content-Type`, which the gateway refuses (probed 2026-12-02, research R21) | cohort moves: the student's own link, found in the old group by `user_id`, deleted; a link added to the new group (D-109) |
| `DELETE /api/core/user-groups/<id>/`                                                                                                            | Delete group; undo of a cohort group whose link failed                                             |
| `GET /api/catalog/invitations/platform/?platform_key&active=true&page_size`                                                                     | the pending-invitations banner                                                                     |
| `GET`, `POST /api/catalog/invitations/course/?platform_key[&username&active&page_size]` `{course_id, username}`                                 | pending course invitations; Enroll (roster and record)                                             |
| `GET /api/core/watched-groups/?platform_key&limit&offset` (every page) and `GET …/<id>/?platform_key&watcher_limit&watched_user_limit`                              | guardians                                                                                          |
| `POST /api/core/watched-groups/?platform_key`; `POST …/<id>/watchers/?platform_key`; `DELETE …/<id>/watchers/<watcher>/?platform_key`           | Add Guardian (first one makes the group), each watcher with every event; Remove Guardian           |
| `GET /api/core/watched-groups/watcher-event-choices/?platform_key`; `PATCH …/<id>/watchers/<watcher>/?platform_key` `{events}`                  | the events a guardian receives and their names; subscribing a guardian who has none                |
| `GET /api/credentials/orgs/<key>/users/<caller>/?page&page_size`                                                                                | the platform's credentials (paged to the end where a picker needs all)                             |
| `POST /api/credentials/orgs/<key>/users/<caller>/<credential>/assertions/` `{recipient, course, narrative?}`                                    | Issue                                                                                              |
| `GET /api/credentials/orgs/<key>/users/<u>/assertions/?include_revoked=true&include_expired=true&page&page_size`                                | a student's credentials; My Credentials                                                            |
| `PUT /api/credentials/orgs/<key>/users/<caller>/assertions/<assertion>` `{revoked, revocationReason}`                                           | Revoke                                                                                             |
| `GET /api/reports/platforms/<key>/`; `GET …/<name>`; `POST …/new` `{report_name, start_date?, end_date?}`; `GET …/<report>/download?format=csv` | Reports: list, status, Run (no `force`: a still-current report comes back, 200, RPT-03), Download CSV; Course Grade Report                                      |
| `GET /api/notification/v1/orgs/<key>/notification-builder/context/`; `POST …/preview/`; `POST …/send/` `{build_id}`                             | Announcement channels, Preview, Send                                                               |
| `GET /api/platform/orgs/<key>/users/count?start_date&end_date`                                                                                  | home: registered                                                                                   |
| `GET /api/overview/orgs/<key>/active-users`, `…/average-grade`, `…/most-active-courses?length=6`, `…/learners?length=8`                         | home cards and panels; `average-grade` answers a percent from 0 to 100, to one decimal, and 0 when nothing is graded                                                                              |
| `GET /api/audience/orgs/<key>/enrollments/over-time?start_date&end_date`                                                                        | home: Enrollments chart                                                                            |
| `GET /api/performance/orgs/<key>/courses/<C>/grading/average`                                                                                   | Grades: class average                                                                              |
| `GET /api/perlearner/orgs/<key>/users/<u>/last-access`                                                                                          | Overview: Last Access                                                                              |

## Learning platform — `<dmUrl>/v1/lms`

| Method and path                                                                                                                                                             | Used for                                                                     |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `POST /courses/<C>/instructor/api/get_students_features`                                                                                                                    | the roster                                                                   |
| `POST /courses/<C>/instructor/api/get_students_features/csv`                                                                                                                | Request Roster CSV                                                           |
| `POST /courses/<C>/instructor/api/register_and_enroll_students` (file)                                                                                                      | Import (existing members only)                                               |
| `POST /courses/<C>/instructor/api/list_course_role_members` `rolename=staff\|instructor`                                                                                    | Teachers; Courses Taught                                                     |
| `POST /courses/<C>/instructor/api/modify_access` `unique_student_identifier, rolename, action`                                                                              | Add Teacher, Remove Teacher                                                  |
| `POST /courses/<C>/instructor/api/send_email` `send_to, subject, message, schedule`                                                                                         | Course Email, Schedule                                                       |
| `POST /courses/<C>/instructor/api/start_certificate_generation`                                                                                                             | Generate Certificates                                                        |
| `GET /api/instructor_task/v1/schedules/<C>/bulk_email/`                                                                                                                     | the Scheduled list                                                           |
| `GET /api/instructor/v1/tasks/<C>`; `GET /api/instructor/v1/reports/<C>`                                                                                                    | Course Reports: tasks, downloads                                             |
| `GET /api/enrollment/v1/enrollment?user=<u>`                                                                                                                                | a member's courses; a record's Enrollment                                    |
| `GET /api/course_home/v1/progress/<C>[/<student id>]`                                                                                                                       | standing, grades, term-report cells                                          |
| `GET /api/course_home/v1/course_metadata/<C>`                                                                                                                               | a course's header; names for placed courses the search doesn't list (FR-027) |
| `GET /api/grades/v1/gradebook/<C>/?page_size=50[&cursor][&user_contains]`; `GET …/grading-info`; `POST …/bulk-update`; `GET /api/grades/v1/subsection/<usage key>/?user_id` | Gradebook grid, columns, overrides, History                                  |

Not called: `api/ibl/*` (the rerun, the platform-wide teacher role), which the proxy refuses.

## Studio — `<dmUrl>/v1/studio`

| Method and path                                       | Used for       |
| ----------------------------------------------------- | -------------- |
| `GET`, `PUT /api/contentstore/v1/course_details/<C>`  | Term and Dates |
| `GET`, `POST /api/contentstore/v1/course_grading/<C>` | Grading Policy |

No longer called: `GET /api/contentstore/v1/home/courses?org=` (replaced by the course search in
the uncommitted work).

## Calls the SDK makes for the SIS

Session and platform resolution, the membership list (`GET /api/core/users/platforms/?username=`),
custom domains, permission checks, the admin onboarding record
(`/api/core/users/platform-metadata/`), the platform rename (`POST /api/core/platform/`), the
notification inbox, billing and plans, and the invitation dialogs. The SIS configures the SDK's
data layer so its learning-platform and Studio calls also take the edX proxy.

## Navigations

Not fetches: the sign-in app's sign-in, switch, sign-out, join and platform chooser; the learner
app (signed in through the sign-in app) for "Open in the Learning Platform"; the learning
platform's instructor dashboard (and its membership view for Drop); the $0 checkout; help,
support and documentation pages.
