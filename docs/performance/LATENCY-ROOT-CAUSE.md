# Dashboard latency — root cause analysis (2026-12-03)

## Measurements (production)
| What | Result |
|---|---|
| Query execution time (EXPLAIN ANALYZE, admin + artist dashboard queries) | **0.06–0.18 ms** |
| Largest table | 56 rows (`audit_logs`); bookings 12 |
| App functions run in | **iad1** (Washington DC) — `x-vercel-id: sin1::iad1::…` |
| Database runs in | **Render Oregon** (`*.oregon-postgres.render.com`) |
| Round trip iad1 ↔ Oregon | ~70 ms per query; a new TLS connection ≈ 7 round trips ≈ 0.5 s |
| Connections held | 43 idle app connections (oldest idle 10+ min) of `max_connections = 100` |
| Live TTFB `/admin/login` | 0.6 s – 7.0 s (cold function + proxy) |
| Cloudflare proxy routing from India | sometimes Marseille → Vercel Paris (`MRS` / `cdg1`): 6.2 s vs 0.69 s direct |

**Conclusion:** the database does no meaningful work. Latency is (1) distance between compute and
database multiplied by sequential round trips, (2) connection exhaustion from serverless pools,
(3) a proxy hop that sometimes routes Indian traffic through Europe. More indexes or Bloom filters
cannot speed up a 0.1 ms query; Postgres `bloom` indexes only help multi-column equality filters on
very large tables.

## Fixes in code
1. `vercel.json` → `regions: ["pdx1"]` (Portland): functions sit next to the Oregon database. Each
   query drops from ~70 ms to ~1–2 ms; a cold connection from ~500 ms to ~20 ms.
2. `src/server/db.ts`: pool `max` 10 → 5, `idle_session_timeout` (5 min) so Postgres reaps sessions
   abandoned by frozen instances, `pool.on("error")`, one safe retry on dead idle sockets,
   `application_name` per region for monitoring, dead clients destroyed after failed transactions.
3. `expireStaleHolds` (runs on dashboard, slot and booking loads): 1 statement instead of 1 + 2N + groups.
4. `currentUser()` memoised per request (layout and page shared one lookup instead of two).
5. `currentArtist()` for customer-account artists: 1 query instead of up to 3 sequential ones.
6. Checkout line items and schedule windows: one batched INSERT instead of one per row.
7. Migration `023_auth_lookup_indexes.sql`: indexes for per-request auth lookups (for growth).

## Recommended infrastructure changes (not done in code)
- **Best for Hyderabad users:** move the database to Render **Singapore** and set `regions: ["sin1"]`
  (~40–60 ms from India instead of ~250 ms to the US). Requires a DB dump/restore and a short write freeze.
- **Cloudflare:** set the `vaishora.com` records to DNS-only (grey cloud) and add the domains in Vercel
  directly, or at least cache static assets in the worker. Vercel's own edge has Mumbai (`bom1`).
- If Render's plan offers a connection pooler (PgBouncer), point `DATABASE_URL` at it.

## How to verify after deploy
- `curl -sI https://www.vaishora.com/api/features | grep x-vercel-id` → contains `::pdx1::`.
- Connections: `SELECT application_name, state, count(*) FROM pg_stat_activity GROUP BY 1,2;`
  should show a handful of `vaishora-pdx1` connections, not dozens.
