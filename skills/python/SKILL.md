---
name: python
description: Python development best practices — use when writing, reviewing, or debugging Python code. Covers project structure, type hints, testing, common pitfalls, and idiomatic patterns.
---

# Python Development

## Project structure

```
my_project/
├── src/
│   └── my_project/
│       ├── __init__.py
│       └── ...
├── tests/
│   └── test_*.py
├── pyproject.toml
└── README.md
```

Use `src/` layout to prevent accidental imports of the package without installation.

## pyproject.toml baseline

```toml
[build-system]
requires = ["hatchling"]
build-backend = "hatchling.build"

[project]
name = "my-project"
version = "0.1.0"
requires-python = ">=3.11"
dependencies = []

[project.optional-dependencies]
dev = ["pytest", "pytest-cov", "ruff", "mypy"]

[tool.ruff]
line-length = 100

[tool.mypy]
strict = true
```

## Type hints — always use them

```python
from collections.abc import Sequence
from typing import TypeAlias

# Prefer built-in generics (3.10+)
def process(items: list[str]) -> dict[str, int]:
    return {item: len(item) for item in items}

# Use TypeAlias for complex types
UserId: TypeAlias = int
```

Avoid `Any`. If you must use it, add a `# type: ignore[assignment]` comment explaining why.

## Dataclasses over plain dicts

```python
from dataclasses import dataclass, field

@dataclass(frozen=True)
class Order:
    id: int
    items: list[str] = field(default_factory=list)
    total: float = 0.0
```

Use `frozen=True` for value objects. Use `@dataclass` (mutable) for DTOs that are built up incrementally.

## Error handling

```python
# Define domain errors
class InsufficientFundsError(ValueError):
    def __init__(self, balance: float, amount: float) -> None:
        super().__init__(f"Balance {balance} is less than amount {amount}")
        self.balance = balance
        self.amount = amount

# Catch specific exceptions, not bare except
try:
    result = process_payment(amount)
except InsufficientFundsError as e:
    logger.warning("Payment failed", extra={"balance": e.balance})
    raise
```

Never silence exceptions with bare `except: pass`.

## Context managers for resources

```python
from contextlib import contextmanager
from typing import Generator

@contextmanager
def managed_connection(url: str) -> Generator[Connection, None, None]:
    conn = connect(url)
    try:
        yield conn
    finally:
        conn.close()
```

## Async patterns

```python
import asyncio
from asyncio import TaskGroup

# Use TaskGroup (3.11+) for concurrent tasks — cancels all on first failure
async def fetch_all(urls: list[str]) -> list[str]:
    async with TaskGroup() as tg:
        tasks = [tg.create_task(fetch(url)) for url in urls]
    return [t.result() for t in tasks]

# Avoid asyncio.gather() when you need structured cancellation
```

## Testing with pytest

```python
import pytest

# Parametrize over cases instead of repeating test bodies
@pytest.mark.parametrize("amount,expected", [
    (100, 90.0),
    (0, 0.0),
    (-1, pytest.raises(ValueError)),
])
def test_apply_discount(amount: int, expected: float | type) -> None:
    if isinstance(expected, float):
        assert apply_discount(amount, 0.10) == expected
    else:
        with expected:
            apply_discount(amount, 0.10)

# Use fixtures for shared setup
@pytest.fixture
def db(tmp_path):
    db = Database(tmp_path / "test.db")
    db.migrate()
    yield db
    db.close()
```

## Common pitfalls

**Mutable default arguments** — never do this:
```python
# BAD
def append(item, lst=[]):
    lst.append(item)
    return lst

# GOOD
def append(item, lst=None):
    if lst is None:
        lst = []
    lst.append(item)
    return lst
```

**Late binding in closures:**
```python
# BAD — all lambdas capture the same `i`
fns = [lambda: i for i in range(3)]

# GOOD — bind at creation
fns = [lambda i=i: i for i in range(3)]
```

**Chained comparisons are idiomatic:**
```python
# Pythonic
if 0 <= score <= 100:
    ...
```

## Logging

```python
import logging

logger = logging.getLogger(__name__)  # always use __name__

# Structured extra context
logger.info("Order processed", extra={"order_id": order.id, "total": order.total})

# Avoid f-strings in log calls — lazy formatting only runs if level is active
logger.debug("Processing %d items", len(items))  # correct
logger.debug(f"Processing {len(items)} items")   # wasteful if DEBUG is off
```

## Performance quick wins

- Use `__slots__` on dataclass-like classes with many instances
- Prefer `collections.deque` over `list` for queues
- Use `bisect` for sorted insertion instead of sorting after each insert
- Profile with `cProfile` + `snakeviz` before optimizing
