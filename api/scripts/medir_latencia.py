"""Mede a latência de POST /api/v1/posicao contra um uvicorn local (1 worker).

Sobe o uvicorn, mede o tempo até /saude responder 200 (startup, com a carga do release), dispara N pedidos
sequenciais com perfis variados (semente fixa) e relata p50/p95/p99 em ms. Sai com 1 se o p95 passar
do critério (padrão 50 ms) ou se algum pedido não voltar 200.

Uso (em api/):
    uv run python scripts/medir_latencia.py [--pedidos 2000] [--semente 42] [--criterio-p95 50]
"""

import argparse
import os
import random
import socket
import statistics
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

import httpx

from app.schemas.comum import UFS

API = Path(__file__).resolve().parents[1]


def _porta_livre() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        porta: int = s.getsockname()[1]
        return porta


def perfil_aleatorio(rng: random.Random) -> dict[str, Any]:
    """Perfil plausível e variado; às vezes sem alguns campos (o motor marca camadas indisponíveis)."""
    perfil: dict[str, Any] = {
        "renda_familiar_mensal": round(10 ** rng.uniform(2, 6), 2),
        "pessoas_na_familia": rng.randint(1, 8),
        "renda_pessoal_mensal": round(10 ** rng.uniform(2, 5.5), 2),
        "idade": rng.randint(18, 90),
        "sexo": rng.choice(["masculino", "feminino"]),
        "uf": rng.choice(UFS),
        "bens": round(10 ** rng.uniform(3, 8), 2),
        "dividas": round(10 ** rng.uniform(2, 6), 2),
    }
    for campo in ("renda_pessoal_mensal", "idade", "sexo", "bens", "dividas"):
        if rng.random() < 0.2:
            del perfil[campo]
    return perfil


def filtros_aleatorios(rng: random.Random) -> dict[str, Any]:
    filtros: dict[str, Any] = {"conceito_ir": rng.choice(["RTB", "RB1", "RB4", "RB10"])}
    if rng.random() < 0.5:
        filtros["data_referencia"] = [rng.randint(2020, 2025), rng.randint(1, 12)]
    if rng.random() < 0.2:
        filtros["ano"] = rng.randint(2012, 2024)
    return filtros


def percentil(valores: list[float], p: float) -> float:
    """Percentil pelo método do posto mais próximo (sem interpolação)."""
    ordenados = sorted(valores)
    return ordenados[max(0, min(len(ordenados) - 1, round(p / 100 * len(ordenados)) - 1))]


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("--pedidos", type=int, default=2000)
    parser.add_argument("--semente", type=int, default=42)
    parser.add_argument("--criterio-p95", type=float, default=50.0, help="ms")
    args = parser.parse_args(argv)

    porta = _porta_livre()
    base = f"http://127.0.0.1:{porta}"
    ambiente = {**os.environ, "CALC_RATE_LIMIT": "0"}
    comando = [sys.executable, "-m", "uvicorn", "app.main:app", "--port", str(porta), "--workers", "1"]
    inicio = time.perf_counter()
    servidor = subprocess.Popen(
        [*comando, "--no-access-log", "--log-level", "warning"],
        cwd=API,
        env=ambiente,
        stdout=subprocess.DEVNULL,
    )
    try:
        with httpx.Client(base_url=base, timeout=10) as cliente:
            while True:
                if servidor.poll() is not None:
                    print("o uvicorn terminou antes de responder", file=sys.stderr)
                    return 1
                try:
                    if cliente.get("/api/v1/saude").status_code == 200:
                        break
                except httpx.TransportError:
                    pass
                if time.perf_counter() - inicio > 60:
                    print("o uvicorn não respondeu em 60 s", file=sys.stderr)
                    return 1
                time.sleep(0.05)
            startup = time.perf_counter() - inicio

            rng = random.Random(args.semente)
            corpos = [
                {"perfil": perfil_aleatorio(rng), "filtros": filtros_aleatorios(rng)}
                for _ in range(args.pedidos)
            ]
            for corpo in corpos[:20]:  # aquecimento (caches de importação e do motor), fora da medida
                cliente.post("/api/v1/posicao", json=corpo)
            duracoes: list[float] = []
            falhas = 0
            for corpo in corpos:
                t0 = time.perf_counter()
                r = cliente.post("/api/v1/posicao", json=corpo)
                duracoes.append((time.perf_counter() - t0) * 1000)
                falhas += r.status_code != 200
    finally:
        servidor.terminate()
        servidor.wait(timeout=10)

    p50, p95, p99 = (percentil(duracoes, p) for p in (50, 95, 99))
    print(f"startup (até /saude 200): {startup:.2f} s")
    print(f"pedidos: {len(duracoes)}  semente: {args.semente}  não-200: {falhas}")
    print(f"p50: {p50:.1f} ms  p95: {p95:.1f} ms  p99: {p99:.1f} ms  máx: {max(duracoes):.1f} ms")
    print(f"média: {statistics.fmean(duracoes):.1f} ms")
    ok = p95 < args.criterio_p95 and falhas == 0
    print(f"critério p95 < {args.criterio_p95:g} ms: {'ok' if ok else 'FALHOU'}")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
