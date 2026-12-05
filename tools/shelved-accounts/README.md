# Shelved: accounts and sign-up (December 2026)

Optional email + password accounts with a role question (resident, med student, physician,
nurse, other), per-user page history and an admin stats page, built on Supabase.
Paul decided to drop sign-up for now and use anonymous GoatCounter counts instead.

To revive: move `ctl-account.js`, `account/` and `stats/` back to the site root, run
`supabase-setup.sql` in a new Supabase project, fill in SUPABASE_URL and the publishable key
in `ctl-account.js`, have `ctl-notice.js` load it, add the pages to sw.js, and update the
privacy notice. Never commit the secret/service_role key.
Note: Supabase's built-in email only sends to project team members (2/hour); turn off
"Confirm email" or add custom SMTP before real users sign up.
