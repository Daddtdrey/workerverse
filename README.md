# Workers Universe

Workers sign up, build a talent profile and apply for paid work. Employers have no accounts: they contact the
team, and an admin posts the opportunity and picks from the applicants.

## Run it

    npm install
    npm run create-admin    # once, to make your admin login
    npm run dev             # http://localhost:3000

Copy `.env.example` to `.env.local` for settings. The "Hire talent" page stays hidden until a contact detail is set.

## Demo data

`npm run demo-data` adds made-up jobs, workers and applications. Before launch, remove them with
`npm run demo-data -- --remove`. Applications that real workers sent to demo jobs are removed too.

## Email

Password resets, application confirmations and decisions are queued in the database, then sent through any SMTP
provider set in `.env.local`. Without one, development saves emails as text files in `data/emails`. Failed sends are
retried for up to 48 hours. Decisions wait 2 minutes so an admin can undo them. In production, `SITE_URL` is required.

## Put it on Vercel

1. In the Vercel project, open Storage, add Turso, choose the Ireland region and connect it to the project. This sets
   `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`. Without them the deployment stops with an explanation.
2. In Settings, Environment Variables, add `SETUP_CODE` with at least 16 random characters. Add the `SMTP_` settings and
   `EMAIL_FROM` when you have an email account, and `SITE_URL` if you use your own domain.
3. Redeploy, open `/setup` on the live site and create the admin account. Then delete `SETUP_CODE`.

4. For photo and CV uploads, open Storage, create a **private** Blob store, connect it and redeploy. Uploads stay
   hidden until this is done.

Functions run in Dublin (`vercel.json`), so keep the database in Ireland. Failed emails are retried whenever another
email is sent, and once a day.

## Check it

    npm test
    npm run typecheck
    npm run build

## Where things are

- `lib/accounts.ts`: sign-up, login, sessions, profiles
- `lib/opportunities.ts`: opportunities and applications
- `lib/emails.ts`: the wording of every email, and the queue
- `lib/files.ts`, `lib/storage.ts`: photos and CVs, who may open them, and where they are kept
- `lib/options.ts`: talent types, job types and the minimum age
- `app/`: pages, with form handling in `app/actions.ts`
- `lib/db.ts`: the database, a file on your computer or Turso when online
- `data/`: the SQLite database file. It holds personal details, so back it up and never share or commit it.
