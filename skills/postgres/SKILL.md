---
name: postgres
description: PostgreSQL best practices — use when writing SQL queries, designing schemas, or tuning database performance. Covers indexing, query patterns, migrations, and common anti-patterns.
---

# PostgreSQL

## Schema design principles

- Every table gets a `created_at` and `updated_at` timestamptz
- Use `BIGINT GENERATED ALWAYS AS IDENTITY` for surrogate PKs (not `SERIAL`)
- Prefer `TEXT` over `VARCHAR(n)` — Postgres stores them the same way; length constraints belong in application logic
- Use `TIMESTAMPTZ` not `TIMESTAMP` — always store UTC, display in the user's timezone at the application layer
- Use `NUMERIC` for money, never `FLOAT`

```sql
CREATE TABLE orders (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     BIGINT NOT NULL REFERENCES users(id),
  total_cents NUMERIC(12, 0) NOT NULL,
  status      TEXT NOT NULL DEFAULT 'pending',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

## Indexes

```sql
-- B-tree (default) for equality and range queries
CREATE INDEX ON orders (user_id);
CREATE INDEX ON orders (created_at DESC);

-- Partial index — only index the rows you actually query
CREATE INDEX ON orders (status) WHERE status != 'completed';

-- Covering index — avoids a heap fetch
CREATE INDEX ON orders (user_id) INCLUDE (total_cents, status);

-- Composite index — column order matters: put the equality column first
CREATE INDEX ON order_items (order_id, product_id);
```

Rule of thumb: an index helps when it filters out >90% of rows. Don't index low-cardinality columns (status with 3 values) unless using a partial index.

## Common query patterns

### Upsert
```sql
INSERT INTO user_preferences (user_id, key, value)
VALUES ($1, $2, $3)
ON CONFLICT (user_id, key)
DO UPDATE SET value = EXCLUDED.value, updated_at = now();
```

### Pagination with keyset (faster than OFFSET for large tables)
```sql
SELECT id, created_at, title
FROM posts
WHERE created_at < $1  -- cursor from previous page
ORDER BY created_at DESC
LIMIT 20;
```

### Aggregates with window functions
```sql
SELECT
  user_id,
  total_cents,
  SUM(total_cents) OVER (PARTITION BY user_id ORDER BY created_at) AS running_total,
  ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY created_at DESC) AS rn
FROM orders;
```

### Lateral join — call a function or subquery per row
```sql
SELECT u.id, recent.order_count
FROM users u
CROSS JOIN LATERAL (
  SELECT COUNT(*) AS order_count
  FROM orders o
  WHERE o.user_id = u.id
    AND o.created_at > now() - interval '30 days'
) recent;
```

### CTE for readability (not performance — CTEs are not optimization fences in Postgres 12+)
```sql
WITH monthly_revenue AS (
  SELECT date_trunc('month', created_at) AS month,
         SUM(total_cents) AS revenue
  FROM orders
  WHERE status = 'completed'
  GROUP BY 1
)
SELECT month, revenue,
       LAG(revenue) OVER (ORDER BY month) AS prev_revenue
FROM monthly_revenue
ORDER BY month;
```

## Migrations

- Always write both `up` and `down` migrations
- Never drop columns in the same migration that removes code referencing them — two-phase: deploy code first (ignore old column), then drop column
- Adding a NOT NULL column: add nullable first, backfill, then add constraint
- Use `ALTER TABLE ... ADD COLUMN ... DEFAULT ...` for zero-downtime — Postgres 11+ stores the default in catalog, not on disk

```sql
-- Zero-downtime NOT NULL addition
ALTER TABLE orders ADD COLUMN region TEXT;
UPDATE orders SET region = 'us-east-1' WHERE region IS NULL;
ALTER TABLE orders ALTER COLUMN region SET NOT NULL;
ALTER TABLE orders ALTER COLUMN region SET DEFAULT 'us-east-1';
```

## EXPLAIN ANALYZE

Always run with `BUFFERS` and `ANALYZE` to see real costs:

```sql
EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT * FROM orders WHERE user_id = 42;
```

Key things to look for:
- **Seq Scan on a large table** — likely missing index
- **Nested Loop with large outer** — consider a Hash Join hint or add index
- **Rows estimate vs actual off by >10x** — run `ANALYZE <table>` to update statistics

## Transactions and locking

```sql
-- Explicit locking for read-modify-write (avoid lost updates)
BEGIN;
SELECT balance FROM accounts WHERE id = $1 FOR UPDATE;
UPDATE accounts SET balance = balance - $2 WHERE id = $1;
COMMIT;

-- Advisory locks for application-level mutual exclusion
SELECT pg_advisory_xact_lock(hashtext('job:' || job_id::text));
```

Avoid long-held transactions — they block autovacuum and create lock queues.

## Useful built-in functions

```sql
-- JSON
SELECT data->>'name' FROM profiles;           -- text
SELECT data->'address'->>'city' FROM profiles; -- nested
SELECT jsonb_agg(row_to_json(t)) FROM t;       -- aggregate rows to JSON

-- Arrays
SELECT ARRAY_AGG(id ORDER BY created_at) FROM orders WHERE user_id = $1;
SELECT * FROM orders WHERE $1 = ANY(tags);

-- Text search
SELECT * FROM articles
WHERE to_tsvector('english', content) @@ plainto_tsquery('english', $1);
```

## Anti-patterns to avoid

- `SELECT *` in application code — list columns explicitly to avoid breaking on schema changes
- `NOT IN (subquery)` when subquery can return NULL — use `NOT EXISTS` instead
- Storing comma-separated values in TEXT — use an array column or a junction table
- `LIKE '%term%'` on large tables — use full-text search or pg_trgm index
