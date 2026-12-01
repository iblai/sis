# Hand checks

The steps of AUTH-22 and AUTH-23 that pass through an email. Their tests run up to the email (the
invitation sent, the reset requested) and pass there; a person checks the rest by hand before each
release and records the result in its hand-over, until the DM's AgentMail API lets the tests read
the email (FR-056, research R6). Use the throwaway platform and an address whose mail you can read
(a plus-address of your own works); the test accounts' `@example.com` addresses receive nothing.

## AUTH-22 · An invited person signs up and lands on the platform's home

1. Signed in as the test admin, invite the address from Students → Invite Students.
2. Open the invitation email: it names the platform, and its link opens the sign-in app's join page
   for that platform.
3. Sign up with that address and a new password; confirm the address if the sign-in app asks.
4. Sign in: the SIS opens the platform's home as a member, with no admin rows in the sidebar.

## AUTH-23 · A password reset from the sign-in app's email

Reset the account AUTH-22 just made, never a stored test account: its new password would break the
next run's sign-in.

1. Signed out, open the SIS, choose the sign-in app's password reset, and enter the address.
2. Open the reset email: its link opens the sign-in app's reset page.
3. Set a new password, then sign in with it: the SIS opens the platform's home.

## Recording

In the hand-over, under the run it belongs to: the date, the build, the platform, and each ID with
its result (passed, or the step that failed and what showed).
