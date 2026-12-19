# PBI-27 backend acceptance tests

Manual execution plan: [PBI-27-password-reset-by-email.md](PBI-27-password-reset-by-email.md). This file maps automated backend coverage.

Reference: issue #87, GDD §6.1 and docs/api.md.

The reusable HTTP contract in apps/api/src/test/password-reset-contract.ts runs with Supertest against both the memory store and real PostgreSQL. Only the outgoing Resend HTTP request is intercepted, so no provider credentials or real email delivery are needed. Every case creates its own application, clock, counters and unique account. PostgreSQL rows are cleaned up after the suite.

| Requirement | Automated checks |
| --- | --- |
| Reset email through Resend | Provider endpoint, authorization header, normalized recipient, fragment link usable through confirmation API |
| One-time expiring link | Concurrent confirmations produce one 204 and one 401; replacement invalidates old link; just-before and exact-expiry boundaries; GET cannot consume |
| New password, no signup verification | No mail at signup; reset changes login credentials; bcrypt policy boundaries; old cookies revoked; save preserved |
| No account enumeration | Identical empty 204/no cookie for known, unknown, email-throttled and provider-failure requests |
| Rate limits | Per-IP requests, normalized email across IPs, confirmation attempts; 429 RATE_LIMITED; window reset |
| API errors | 400 INVALID_REQUEST for invalid fields/JSON/UTF-8 length; 401 INVALID_CREDENTIALS for unknown/expired/replaced/consumed token; 404 on GET; bare unexpected 500 without details |
| Regression checks | Deterministic login/reset race, caller-input immutability, PostgreSQL stale-hash device-key rejection |

Unit command: npm test -- --project api password-reset

PostgreSQL command after applying migrations: npm run test:integration -w @chicken-farm/api -- --reporter=dot

The integration command requires DATABASE_URL pointing to an isolated test database. CI provisions PostgreSQL, applies migrations, checks schema equality and runs the full integration suite. Live provider delivery and staging checks remain separate from automated tests.
