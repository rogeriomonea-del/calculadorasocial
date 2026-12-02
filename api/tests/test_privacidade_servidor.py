"""Um uvicorn de verdade: a exceção de uma rota não chega ao log do servidor com valores do perfil.

O TestClient não passa pelo uvicorn, que registra o traceback (com a mensagem) de toda exceção que sai da app.
"""

import os
import socket
import subprocess
import sys
import time
from pathlib import Path

import httpx

API = Path(__file__).resolve().parents[1]
VALOR = "55555.5"  # o mesmo de tests/app_com_falha.py, que não se importa aqui: ele troca calcular_todas


def _porta_livre() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        porta: int = s.getsockname()[1]
        return porta


def test_uvicorn_real_nao_registra_a_mensagem_da_excecao() -> None:
    porta = _porta_livre()
    base = f"http://127.0.0.1:{porta}"
    comando = [
        sys.executable, "-m", "uvicorn", "tests.app_com_falha:app",
        "--host", "127.0.0.1", "--port", str(porta), "--no-access-log",
    ]  # fmt: skip
    ambiente = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
    servidor = subprocess.Popen(
        comando, cwd=API, env=ambiente, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True
    )
    try:
        limite = time.monotonic() + 60
        while True:
            assert servidor.poll() is None, "o uvicorn terminou antes de responder"
            try:
                if httpx.get(f"{base}/api/v1/saude", timeout=1).status_code == 200:
                    break
            except httpx.TransportError:
                pass
            assert time.monotonic() < limite, "o uvicorn não respondeu em 60 s"
            time.sleep(0.1)
        r = httpx.post(f"{base}/api/v1/posicao", json={"perfil": {"renda_pessoal_mensal": float(VALOR)}})
        assert r.status_code == 500
        assert r.json()["codigo"] == "erro_interno"
        assert len(r.headers["x-request-id"]) == 32
    finally:
        servidor.terminate()
        saida, _ = servidor.communicate(timeout=30)
    assert "RuntimeError" in saida  # o tipo vai para o log
    assert VALOR not in saida
    assert "Traceback" not in saida
