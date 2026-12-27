# Quality Quest LMS

Gamified ISO 9001:2026 awareness training for TAI & YOWI. Course document BEST-TRN-001-d02, draft for review.

> This repository can be public. Test answers and internal assessment results are encrypted in `content/private.enc`. Accounts and records are in the database, never here. **Never commit `CONTENT_KEY` or `content/private/`.**

## What it does

- **Learn:** 3 worlds, 9 levels, 1 Boss Level. Each level is Watch, Read, Explain like I'm 7, Play, Prove it.
- **Experience tracks:** Newbie, Career Shifter, Novice, Experienced, Tenured, Leader. The track sets level order, Fast Pass, timers, due days and bonus missions.
- **Roles:** Learner, Team Lead, Training Admin, Auditor, System Admin. The server checks every request.
- **Control:** invitations, due dates, 30-day checks, test insights, CSV export, append-only audit log.

## Run it on your computer

Needs Node 22. No database setup: without `DATABASE_URL` it uses an embedded PostgreSQL in `.data/`.

```bash
npm install
export CONTENT_KEY=...            # ask the course owner
ADMIN_EMAILS=you@example.com ADMIN_PASSWORD=change-this-first npm run dev
```

Open http://localhost:3000 and sign in with that email and password.

## Where things are

| Folder | Holds |
|---|---|
| `content/` | `game` (scripts and games) and `tracks` in plain text. `private.enc` holds the lessons with answers and the final-test bank, encrypted |
| `public/` | The website. `js/rules.js` holds XP and unlock rules, shared with the server |
| `server/` | `core.js` (all LMS rules), `permissions.js` (roles), database and HTTP code |
| `db/migrations/` | Database tables. Applied once each during the build |
| `demo/` | Browser demo with sample people. `npm run demo` builds `demo-dist/` |
| `test/` | Server tests (`npm test`) and a browser journey (`test/e2e.py`) |
| `docs/` | [Deployment](docs/DEPLOYMENT.md), [admin guide](docs/ADMIN_GUIDE.md), [video scripts](docs/VIDEO_SCRIPTS.md) |

## Change the wording

1. `npm run content:unlock` writes the private files to `content/private/`, which git ignores.
2. Edit the JSON files. Run `npm run validate` and `npm test`.
3. `npm run content:lock` updates `content/private.enc`. Commit that file.

The build stops if a question is broken or if private text sits in a public file.
