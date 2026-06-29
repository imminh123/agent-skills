---
name: finance
description: Financial calculations, accounting patterns, and reporting — use when working on financial features, revenue reporting, invoicing, or any code that handles money. Covers money representation, rounding rules, accounting identities, and common formulas.
---

# Finance & Accounting

## Representing money in code

**Always store money as integer cents (or smallest currency unit), never as floats.**

```python
# BAD — float arithmetic is unpredictable
price = 1.10 + 2.20  # 3.3000000000000003

# GOOD — integers in cents
price_cents = 110 + 220  # 330

# Display
def format_usd(cents: int) -> str:
    return f"${cents / 100:,.2f}"
```

In PostgreSQL: `NUMERIC(12, 0)` for cents, `NUMERIC(14, 2)` if you need fractional cents (e.g., per-unit pricing).

In TypeScript: use a `Money` type backed by `bigint` for large amounts.

## Rounding rules

| Context | Rule |
|---------|------|
| Tax calculation | Round half-up (`ROUND_HALF_UP`) per line item, then sum |
| Currency conversion | Round to 4 decimal places mid-calculation, 2 at output |
| Per-unit pricing | Truncate (floor) at the line level, reconcile at invoice total |
| Splitting evenly | Distribute remainder to first N recipients |

```python
from decimal import Decimal, ROUND_HALF_UP

def round_currency(amount: Decimal) -> Decimal:
    return amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

# Split $100 three ways
def split_evenly(total_cents: int, n: int) -> list[int]:
    base = total_cents // n
    remainder = total_cents % n
    return [base + (1 if i < remainder else 0) for i in range(n)]
# split_evenly(100, 3) → [34, 33, 33]
```

## Core accounting identities

```
Assets = Liabilities + Equity
Revenue - Expenses = Net Income
Beginning Balance + Credits - Debits = Ending Balance (for liability/equity accounts)
Beginning Balance + Debits - Credits = Ending Balance (for asset/expense accounts)
```

**Double-entry bookkeeping**: every transaction has equal debits and credits.

```sql
-- Ledger entries table
CREATE TABLE journal_entries (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  entry_date  DATE NOT NULL,
  description TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE journal_lines (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  entry_id    BIGINT NOT NULL REFERENCES journal_entries(id),
  account_id  BIGINT NOT NULL REFERENCES accounts(id),
  debit_cents NUMERIC(14, 0) NOT NULL DEFAULT 0,
  credit_cents NUMERIC(14, 0) NOT NULL DEFAULT 0,
  CONSTRAINT balanced CHECK (debit_cents >= 0 AND credit_cents >= 0)
);

-- Verify balance: sum of all debits must equal sum of all credits
SELECT SUM(debit_cents) = SUM(credit_cents) AS is_balanced FROM journal_lines;
```

## Common financial formulas

### Gross Margin
```
Gross Margin % = (Revenue - COGS) / Revenue × 100
```

### Net Present Value (NPV)
```python
def npv(rate: float, cash_flows: list[float]) -> float:
    return sum(cf / (1 + rate) ** t for t, cf in enumerate(cash_flows))
```

### Compound Annual Growth Rate (CAGR)
```python
def cagr(beginning_value: float, ending_value: float, years: float) -> float:
    return (ending_value / beginning_value) ** (1 / years) - 1
```

### Monthly Recurring Revenue (MRR)
```sql
SELECT
  date_trunc('month', period_start) AS month,
  SUM(monthly_amount_cents) AS mrr_cents
FROM subscriptions
WHERE status = 'active'
  AND period_start <= date_trunc('month', now())
  AND (period_end IS NULL OR period_end > date_trunc('month', now()))
GROUP BY 1
ORDER BY 1;
```

### Customer Lifetime Value (LTV)
```
LTV = ARPU × Gross Margin % × (1 / Churn Rate)
```

### Burn Rate & Runway
```python
def runway_months(cash_balance: int, monthly_burn: int) -> float:
    if monthly_burn <= 0:
        return float("inf")
    return cash_balance / monthly_burn
```

## Invoice calculation pattern

```python
from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP

@dataclass
class LineItem:
    description: str
    quantity: Decimal
    unit_price_cents: int

    @property
    def subtotal_cents(self) -> int:
        raw = self.quantity * self.unit_price_cents
        return int(raw.quantize(Decimal("1"), rounding=ROUND_HALF_UP))

@dataclass
class Invoice:
    items: list[LineItem]
    tax_rate: Decimal  # e.g., Decimal("0.085") for 8.5%

    @property
    def subtotal_cents(self) -> int:
        return sum(item.subtotal_cents for item in self.items)

    @property
    def tax_cents(self) -> int:
        raw = self.subtotal_cents * self.tax_rate
        return int(raw.quantize(Decimal("1"), rounding=ROUND_HALF_UP))

    @property
    def total_cents(self) -> int:
        return self.subtotal_cents + self.tax_cents
```

## Currency conversion

```python
# Always record the exchange rate used at time of transaction
@dataclass
class FxConversion:
    source_amount_cents: int
    source_currency: str      # ISO 4217, e.g., "USD"
    target_currency: str
    exchange_rate: Decimal    # target per source, e.g., 0.92 for USD→EUR
    converted_at: datetime

    @property
    def target_amount_cents(self) -> int:
        raw = Decimal(self.source_amount_cents) * self.exchange_rate
        return int(raw.quantize(Decimal("1"), rounding=ROUND_HALF_UP))
```

Never recalculate historical conversions — store the rate used at the time.

## Fiscal periods

```sql
-- Helper: given a date, return the fiscal quarter (April year-start)
CREATE OR REPLACE FUNCTION fiscal_quarter(d DATE, fiscal_year_start_month INT DEFAULT 1)
RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$
  SELECT 'Q' || CEIL(
    (((EXTRACT(MONTH FROM d)::INT - fiscal_year_start_month + 12) % 12) + 1)::NUMERIC / 3
  )::INT || ' FY' || (
    EXTRACT(YEAR FROM d)::INT +
    CASE WHEN EXTRACT(MONTH FROM d)::INT < fiscal_year_start_month THEN -1 ELSE 0 END
    + 1
  )
$$;
```

## Audit trail requirements

Financial records must be **immutable** — never UPDATE or DELETE. Use soft corrections:

```sql
-- Reverse an incorrect entry with an equal and opposite entry
INSERT INTO journal_entries (entry_date, description)
VALUES (now(), 'Reversal of entry #123 — incorrect amount');

-- Then post the correct entry
INSERT INTO journal_entries (entry_date, description)
VALUES (now(), 'Corrected entry for invoice #456');
```
