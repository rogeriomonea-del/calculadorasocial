"""Logging estruturado: uma linha JSON por evento, em stderr."""

from __future__ import annotations

import json
import sys
from datetime import UTC, datetime
from typing import Any


def evento(nome: str, **campos: Any) -> None:
    registro = {"ts": datetime.now(UTC).isoformat(timespec="seconds"), "evento": nome, **campos}
    print(json.dumps(registro, ensure_ascii=False, default=str), file=sys.stderr, flush=True)
