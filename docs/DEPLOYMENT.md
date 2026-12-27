# Go live on Vercel

Code: `TAI-and-YOWI/quality-quest-lms` (public). Secrets and records never go in the repository.

| Where | What it holds |
|---|---|
| GitHub (public) | Program code, video scripts, games, and the encrypted `content/private.enc` |
| Vercel settings | `CONTENT_KEY`, admin email and first password, database address |
| Neon database | People, invitations, roles, progress, certificates, audit log |

## 1. Create the project

1. Vercel > Add New > Project > import `quality-quest-lms`. `vercel.json` sets the build; change nothing.
2. Storage > Create > Neon. Make a **new** database for this project. Do not reuse the document control database.
3. Settings > Environment Variables, for Production:

| Name | Value |
|---|---|
| `CONTENT_KEY` | From the course owner |
| `ADMIN_EMAILS` | Email of the first System Admin |
| `ADMIN_PASSWORD` | 12 characters or more, used for the first sign-in |
| `APP_URL` | Only if you use your own domain |

4. Deploy. The build checks the course and creates the tables. If it ran before the database was connected, deploy again.

Preview deployments: turn them off, or give them their own Neon branch and key, so tests never touch real records.

## 2. First sign-in

1. Sign in with the admin email and password.
2. Admin > Invite: invite a second System Admin, so you are never locked out.
3. Delete `ADMIN_PASSWORD` in Vercel and redeploy. Your account keeps its password.
4. Invite the Training Admin and the pilot group.

## Because the repository is public

- Protect `main` and require a review, because every change to `main` goes live.
- Add `CONTENT_KEY` as a GitHub Actions secret to run the tests on each change. GitHub does not give secrets to pull requests from other people's copies.
- If the key leaks: run `npm run content:unlock` with the old key and `npm run content:key` for a new one, replace the test questions, run `npm run content:lock`, and update Vercel. Old encrypted copies stay readable with the old key.
- Set 1 of the test questions was public in an early version, so it must not be used again.

## Backups and records

Neon keeps a restore history whose length depends on the plan. For training records, also export the People list each month and store it under your record retention rule.

## Another host

Any Node 22 server with PostgreSQL works: `npm ci --omit=dev && npm run build && NODE_ENV=production PORT=3000 node server/dev.js`, with HTTPS in front.
