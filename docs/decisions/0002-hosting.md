# ADR 0002 · Where the game, the API and the database run

Status: accepted · Date: 2026-11-14 · Decided in: #129 · PBI-05 (#65) · Design doc: §7, §9

## Context

GDD §9 left the host open. Its criteria: HTTPS, Node.js and PostgreSQL, zero or very low cost, and whether the
server sleeps when idle (a sleeping server makes the first request slow).

What already runs:

- Staging has been on Render's free plan since Sprint 0 ([render.yaml](../../render.yaml)): the game as a static
  site, the API as a Docker web service in Frankfurt. Both deploy from `main` once the `ci` check has passed.
- The game and the API share one origin: the static site forwards `/api/*` to the API. The device-key cookie
  (httpOnly, Secure, `SameSite=Lax`) relies on that ([API contract](../api.md)).
- No database ran yet when this was decided. PBI-22 set it up with Prisma ([ADR 0001](0001-save-storage.md)); see
  "As built" below.

Limits of Render's free plan, checked on 14.11.2026 in [Render's docs](https://render.com/docs/free):

- A free web service spins down after 15 minutes without traffic; the next request waits about a minute.
- A free Render PostgreSQL database expires 30 days after it is created and is deleted after 14 more days. Only one
  is allowed per workspace, without backups.
- A workspace gets 750 free instance hours a month; a spun-down service uses none.
- Free web services cannot send on ports 25, 465 and 587, so no SMTP.

## Decision

| Part | Host | Plan |
| --- | --- | --- |
| Game (static site) | Render, unchanged | Free |
| API (Docker web service, Frankfurt) | Render, unchanged | Free; it may sleep |
| PostgreSQL | [Neon](https://neon.com), region AWS Europe (Frankfurt) `aws-eu-central-1` | Free |
| Domain | None for now; staging stays at https://chicknclick.onrender.com | Moved to PBI-22 (#82), then to PBI-51 (#111) |

- **The API may sleep.** The team accepts the wait of about a minute after 15 idle minutes, because it costs
  nothing and the game stays playable meanwhile ("Farm server offline", UC-1). We look at it again only if a
  playtest or the presentation suffers from it.
- **Neon Free**, checked on 14.11.2026 on [Neon's pricing page](https://neon.com/pricing): 1 GB storage and
  100 CU-hours of compute per project and month, scales to zero after 5 idle minutes, no end date, no credit card.
  It runs in the same region as the API.
- **Connection:** the Neon connection string goes into the API service on Render as the secret environment variable
  `DATABASE_URL`, set in the Render dashboard and never committed. Locally, `docker compose` keeps providing
  PostgreSQL ([.env.example](../../.env.example)).

## Consequences

- Nothing moves: `render.yaml`, the deploy after the `ci` check and the `/api/*` rewrite stay as they are. PBI-22
  creates the Neon project, adds `DATABASE_URL` on Render and brings the Prisma schema and migrations.
- After a pause the first request waits twice: Render wakes the API and Neon resumes the database. The client
  treats a slow or failed first request as "server offline" and tries again, as UC-1 already describes.
- Free limits to keep an eye on: Neon's 1 GB and 100 CU-hours a month, Render's 750 instance hours and its monthly
  bandwidth and build minutes.
- Password-reset mails (PBI-27) go out through an HTTP API such as Resend or Brevo (GDD §6.1), because SMTP ports
  are blocked on Render's free plan.
- A domain can be added later without moving anything: Render's free workspace includes 2 custom domains with
  automatic TLS ([Render's docs](https://render.com/docs/custom-domains)), so it takes DNS records and a `domains`
  entry in `render.yaml`. The GitHub Student Developer Pack offers one free year of a domain.

## As built (PBI-22, 15.11.2026)

The setup followed the decision; these details were settled while building it (#233, #234). The steps to repeat
it are in the [README](../../README.md#staging-setup-render-and-neon).

- **One connection string, the direct one.** `DATABASE_URL` is Neon's connection string without the pooler. The
  migrations need a direct connection, and a single server that keeps running opens few connections.
- **Migrations run when the container starts.** Render's free plan has no pre-deploy command. The container
  first asks the database which migrations it has and runs `prisma migrate deploy` only when the build has a new
  one. Running the Prisma CLI on every start took 32 s until the API answered on 0.1 CPU (the free instance)
  instead of 9 s, and the free instance starts again after every pause. A failed migration stops the start, and
  Render keeps the previous deploy.
- **Two health routes.** `/api/health` does not touch the database: Render calls it every few seconds, and that
  would keep Neon from scaling to zero. `/api/health/db` says whether the database answers.
- **TLS:** Neon's string says `sslmode=require`. The server's driver asks for `verify-full` by name, because the
  next major version of `pg` will stop checking the certificate for `require`. The variable itself keeps
  `require`: the Prisma CLI does not know `verify-full`.
- **PostgreSQL 18** on Neon. A Neon project cannot change its version, so `docker-compose.yml` and `ci` use the
  same major version (#405).
- **The domain is postponed again** (15.11.2026, decided by the Product Owner; the team talks about it later): from
  PBI-22 to PBI-51 (#111, task #150). Accepted consequence: the device-key cookie belongs to the address, so a
  guest account made on `chicknclick.onrender.com` cannot be reached from the domain and starts again there. That
  is fine while the game is only tested.

## Alternatives that were rejected

- **Render PostgreSQL (free):** expires after 30 days and is deleted 14 days later.
- **Supabase (free):** 500 MB, and free projects are paused after a week without activity.
- **Heroku with GitHub Student Developer Pack credits** ($13 a month for 24 months): a Basic dyno with Postgres
  Essential-0 would not sleep, but every member has to apply (18+), the deploy would have to be built again, and
  the credits end after two years. Not needed while sleeping is acceptable.
- **Paid plans** (for example Render's paid instances): cost money every month, which the course project does not
  need.
