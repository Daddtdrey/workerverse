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
retried for up to 24 hours. Decisions wait 5 minutes so an admin can undo them. In production, `SITE_URL` is required.

## Check it

    npm test
    npm run typecheck
    npm run build

## Where things are

- `lib/accounts.ts`: sign-up, login, sessions, profiles
- `lib/opportunities.ts`: opportunities and applications
- `lib/emails.ts`: the wording of every email, and the queue
- `lib/options.ts`: talent types, job types and the minimum age
- `app/`: pages, with form handling in `app/actions.ts`
- `data/`: the SQLite database. It holds personal details, so back it up and never share or commit it.
