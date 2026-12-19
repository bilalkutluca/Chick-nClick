# ADR 0001 · How the save is stored

Status: accepted · Date: 2026-10-21 · Decided in: #145 · PBI-04 (#64) · Design doc: §5.2, §6.2, §6.3, §7.1, §9

## Context

GDD §9 left this question open: how is the save kept in PostgreSQL? Several things depend on the answer:

- The save is always read and written as a whole: `POST /api/session` loads it and stores it again with the
  offline earnings, `PUT /api/save` replaces it ([API contract](../api.md)).
- Its fields will keep changing while Epics 2–4 add upgrades, achievements and feeds.
- Saves are versioned, and a save that is not based on the latest version must be refused, even if two devices
  send at the same time (§6.2-2).
- Offline time is measured from the server's timestamp of the last save, never the device clock (§5.2).
- The leaderboard sorts by total XP (§6.3). XP and eggs can pass 10^18, which is more than `bigint` holds (§7.1).

## Decision

One row per account in a `saves` table. The whole `SaveGame` document goes in a `jsonb` column. The values the
server needs to query or compare have their own columns:

| Column | Type | Content |
| --- | --- | --- |
| `user_id` | primary key, references `users`, `ON DELETE CASCADE` | One save per account |
| `version` | `integer` | 0 when the account is created, +1 on every accepted save |
| `saved_at` | `timestamptz` | Server time of the last accepted save; the API sends it as ms (`savedAt`) |
| `data` | `jsonb` | The `SaveGame` document, validated with `saveGameSchema` before it is written |
| `xp` | `double precision`, indexed (descending) | A copy of `data.xp`, written in the same statement |

In Prisma:

```prisma
model Save {
  userId  String   @id @map("user_id")
  version Int
  savedAt DateTime @map("saved_at") @db.Timestamptz(3)
  data    Json
  xp      Float
  user    User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([xp(sort: Desc)])
  @@map("saves")
}
```

- **The row is created together with the account**, with `newSave()` at version 0 (#145). The server never has to
  choose between an INSERT and an UPDATE.
- **The version check is one statement:** `UPDATE saves SET data = $3, xp = $4, version = version + 1,
  saved_at = now() WHERE user_id = $1 AND version = $2`. If it changes 0 rows, the answer is `409 STALE_VERSION`.
  PostgreSQL locks the row, so two devices can't both win.
- **`POST /api/session` stores the offline earnings with the same statement**, using the version it has just read.
  If it changes 0 rows, another request saved in between: the server reads the save again and computes the
  earnings once more. That way they are never added twice.
- **Old documents:** `data.schemaVersion` tells which format a row has. When the format changes, a migration
  function in `packages/shared` brings an old document up to date when it is read.
- The flag, the active session and guest status are columns of `users`. They belong to the server PBIs
  (PBI-23 onwards), not to the save document.

## Consequences

- Adding a field to the save needs a change in `save.ts`, not a database migration.
- The leaderboard query only reads indexed columns: `saves.xp` joined with `users`, without guests and flagged
  accounts.
- The friend profile (§6.4) needs `prestigeCount`, `maxChickenLevel` and the number of achievements from inside
  `data`. Reading them with `data->>'prestigeCount'` is fine for at most 100 friends. If it ever gets slow, they
  get their own columns, the same way as `xp`.
- `double precision` is the same 64-bit float as a JS `number`, so values come back exactly as they were sent.
  Prisma returns it as `number`.

## Alternatives that were rejected

- **A table per part of the save** (units, upgrades, achievements …): every new field would need a migration, and
  the save would be written across many tables on every request, although it is always read and written as a
  whole.
- **`numeric` for XP:** Prisma returns it as `Decimal`, so it would have to be converted on every read. The
  precision is not needed, because the game computes with `number` anyway.
- **`bigint` for XP:** it overflows at about 9.2 × 10^18 (§7.1).
- **`version` inside `data`:** the version check would have to read the JSON. As a column, it is a plain `WHERE`.
