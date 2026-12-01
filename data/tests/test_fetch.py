import hashlib
import json
from collections import Counter
from pathlib import Path

import httpx
import pytest
from typer.testing import CliRunner

from calc_data import cli, fetch
from calc_data.fonte import Arquivo, Fonte

runner = CliRunner()
CONTEUDO = b"conteudo do arquivo" * 100


def _fonte(id: str, *arquivos: Arquivo) -> Fonte:
    return Fonte(id=id, arquivos=arquivos, extrair=lambda r, s: [])


def _arq(nome: str) -> Arquivo:
    return Arquivo(nome, f"https://exemplo.invalid/{nome}", nome.upper())


class Servidor:
    """Responde por URL; `falhas[url]` = quantas respostas 503 antes do 200 (None = sempre 503)."""

    def __init__(self, falhas: dict[str, int | None] | None = None) -> None:
        self.falhas = falhas or {}
        self.chamadas: Counter[str] = Counter()

    def __call__(self, req: httpx.Request) -> httpx.Response:
        url = str(req.url)
        self.chamadas[url] += 1
        limite = self.falhas.get(url, 0)
        if limite is None or self.chamadas[url] <= limite:
            return httpx.Response(503)
        return httpx.Response(200, content=CONTEUDO + url.encode())

    def cliente(self) -> httpx.Client:
        return fetch.novo_cliente(httpx.MockTransport(self))


def _sem_espera(esperas: list[float] | None = None) -> fetch.Dormir:
    def dormir(s: float) -> None:
        if esperas is not None:
            esperas.append(s)

    return dormir


def test_retry_apos_duas_falhas_503(tmp_path: Path) -> None:
    a = _arq("a.xlsx")
    srv = Servidor({a.url: 2})
    esperas: list[float] = []
    entrada = fetch.baixar_arquivo(a, tmp_path, srv.cliente(), dormir=_sem_espera(esperas))
    assert srv.chamadas[a.url] == 3
    assert esperas == [1.0, 2.0]
    esperado = CONTEUDO + a.url.encode()
    assert (tmp_path / "a.xlsx").read_bytes() == esperado
    assert entrada["sha256"] == hashlib.sha256(esperado).hexdigest()
    assert entrada["bytes"] == len(esperado)


def test_erro_de_transporte_tambem_tem_retry(tmp_path: Path) -> None:
    a = _arq("a.xlsx")
    chamadas = Counter[str]()

    def handler(req: httpx.Request) -> httpx.Response:
        chamadas["n"] += 1
        if chamadas["n"] == 1:
            raise httpx.ConnectError("conexão recusada", request=req)
        return httpx.Response(200, content=b"ok")

    fetch.baixar_arquivo(a, tmp_path, fetch.novo_cliente(httpx.MockTransport(handler)), dormir=_sem_espera())
    assert chamadas["n"] == 2
    assert (tmp_path / "a.xlsx").read_bytes() == b"ok"


def test_quatro_tentativas_e_desiste_sem_deixar_arquivo(tmp_path: Path) -> None:
    a = _arq("a.xlsx")
    srv = Servidor({a.url: None})
    esperas: list[float] = []
    with pytest.raises(fetch.FonteIndisponivel, match="503"):
        fetch.baixar_arquivo(a, tmp_path, srv.cliente(), dormir=_sem_espera(esperas))
    assert srv.chamadas[a.url] == 4
    assert esperas == [1.0, 2.0, 4.0]
    assert list(tmp_path.iterdir()) == []


def test_erro_4xx_nao_tem_retry(tmp_path: Path) -> None:
    a = _arq("a.xlsx")
    chamadas = Counter[str]()

    def handler(req: httpx.Request) -> httpx.Response:
        chamadas["n"] += 1
        return httpx.Response(404)

    with pytest.raises(fetch.FonteIndisponivel, match="404"):
        fetch.baixar_arquivo(
            a, tmp_path, fetch.novo_cliente(httpx.MockTransport(handler)), dormir=_sem_espera()
        )
    assert chamadas["n"] == 1


def test_cliente_padrao_respeita_ambiente_e_timeout_de_conexao() -> None:
    c = fetch.novo_cliente()
    assert c.trust_env
    assert c.timeout.connect == 30.0


def test_falha_de_uma_fonte_nao_impede_a_outra_e_manifest_correto(tmp_path: Path) -> None:
    a, b1, b2 = _arq("a.xlsx"), _arq("b1.csv"), _arq("b2.csv")
    srv = Servidor({a.url: None})
    fontes = [_fonte("fa", a), _fonte("fb", b1, b2)]
    r = fetch.buscar(fontes, tmp_path, cliente=srv.cliente(), dormir=_sem_espera())

    assert r.baixados == ["b1.csv", "b2.csv"]
    assert set(r.falhas) == {"fa"}
    assert r.fontes_ok == ["fb"]
    manifest = json.loads((tmp_path / "manifest.json").read_text(encoding="utf-8"))
    assert set(manifest) == {"b1.csv", "b2.csv"}
    for arq in (b1, b2):
        e = manifest[arq.nome]
        conteudo = (tmp_path / arq.nome).read_bytes()
        assert e["url"] == arq.url
        assert e["fonte_id"] == arq.fonte_id
        assert e["sha256"] == hashlib.sha256(conteudo).hexdigest()
        assert e["bytes"] == len(conteudo)
        assert e["baixado_em"]
    falhas = json.loads((tmp_path / "falhas.json").read_text(encoding="utf-8"))
    assert set(falhas) == {"fa"}
    assert falhas["fa"]["arquivo"] == "a.xlsx"
    assert "503" in falhas["fa"]["erro"]
    assert sorted(p.name for p in tmp_path.iterdir()) == [
        "b1.csv",
        "b2.csv",
        "falhas.json",
        "manifest.json",
    ]


def test_segundo_fetch_nao_rebaixa_e_forcar_rebaixa(tmp_path: Path) -> None:
    a = _arq("a.xlsx")
    srv = Servidor()
    fontes = [_fonte("fa", a)]
    fetch.buscar(fontes, tmp_path, cliente=srv.cliente(), dormir=_sem_espera())
    assert srv.chamadas[a.url] == 1

    r = fetch.buscar(fontes, tmp_path, cliente=srv.cliente(), dormir=_sem_espera())
    assert srv.chamadas[a.url] == 1
    assert r.atualizados == ["a.xlsx"]
    assert r.baixados == []
    assert r.fontes_ok == ["fa"]

    r = fetch.buscar(fontes, tmp_path, forcar=True, cliente=srv.cliente(), dormir=_sem_espera())
    assert srv.chamadas[a.url] == 2
    assert r.baixados == ["a.xlsx"]


def test_arquivo_com_sha256_diferente_do_manifest_e_rebaixado(tmp_path: Path) -> None:
    a = _arq("a.xlsx")
    srv = Servidor()
    fontes = [_fonte("fa", a)]
    fetch.buscar(fontes, tmp_path, cliente=srv.cliente(), dormir=_sem_espera())
    (tmp_path / "a.xlsx").write_bytes(b"corrompido")
    r = fetch.buscar(fontes, tmp_path, cliente=srv.cliente(), dormir=_sem_espera())
    assert srv.chamadas[a.url] == 2
    assert r.baixados == ["a.xlsx"]
    assert (tmp_path / "a.xlsx").read_bytes() == CONTEUDO + a.url.encode()


def test_fonte_que_volta_a_funcionar_sai_de_falhas_json(tmp_path: Path) -> None:
    a, b = _arq("a.xlsx"), _arq("b.csv")
    fontes = [_fonte("fa", a), _fonte("fb", b)]
    fetch.buscar(
        fontes, tmp_path, cliente=Servidor({a.url: None, b.url: None}).cliente(), dormir=_sem_espera()
    )
    fetch.buscar(fontes[:1], tmp_path, cliente=Servidor().cliente(), dormir=_sem_espera())
    falhas = json.loads((tmp_path / "falhas.json").read_text(encoding="utf-8"))
    assert set(falhas) == {"fb"}


@pytest.fixture
def dados(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    monkeypatch.setenv("CALC_DATA_DIR", str(tmp_path))
    monkeypatch.setattr(fetch.time, "sleep", lambda s: None)
    return tmp_path


def _cli_com(monkeypatch: pytest.MonkeyPatch, srv: Servidor, fontes: list[Fonte]) -> None:
    monkeypatch.setattr(cli.registry, "descobrir", lambda: {f.id: f for f in fontes})
    original = fetch.novo_cliente
    monkeypatch.setattr(fetch, "novo_cliente", lambda: original(httpx.MockTransport(srv)))


def test_cli_fetch_segue_apos_falha_e_imprime_resumo(dados: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    a, b = _arq("a.xlsx"), _arq("b.csv")
    _cli_com(monkeypatch, Servidor({a.url: None}), [_fonte("fa", a), _fonte("fb", b)])
    r = runner.invoke(cli.app, ["fetch"])
    assert r.exit_code == 0, r.output
    assert (dados / "raw" / "b.csv").exists()
    assert "1 baixado(s)" in r.output
    assert "falha fa" in r.output


def test_cli_fetch_sai_1_se_nenhuma_fonte_baixou(dados: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    a = _arq("a.xlsx")
    _cli_com(monkeypatch, Servidor({a.url: None}), [_fonte("fa", a), _fonte("sem_arquivos")])
    r = runner.invoke(cli.app, ["fetch"])
    assert r.exit_code == 1, r.output


def test_cli_fetch_filtra_por_fonte_e_forcar(dados: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    a, b = _arq("a.xlsx"), _arq("b.csv")
    srv = Servidor()
    _cli_com(monkeypatch, srv, [_fonte("fa", a), _fonte("fb", b)])
    assert runner.invoke(cli.app, ["fetch", "--fonte", "fb"]).exit_code == 0
    assert srv.chamadas == Counter({b.url: 1})
    assert runner.invoke(cli.app, ["fetch", "--fonte", "fb"]).exit_code == 0
    assert srv.chamadas[b.url] == 1
    assert runner.invoke(cli.app, ["fetch", "--fonte", "fb", "--forcar"]).exit_code == 0
    assert srv.chamadas[b.url] == 2


def test_cli_fetch_fonte_desconhecida_sai_2(dados: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    _cli_com(monkeypatch, Servidor(), [])
    r = runner.invoke(cli.app, ["fetch", "--fonte", "nao_existe"])
    assert r.exit_code == 2
    assert "nao_existe" in r.output


def test_erro_de_decodificacao_de_uma_fonte_vai_para_falhas_json_e_a_outra_segue(tmp_path: Path) -> None:
    a, b = _arq("a.xlsx"), _arq("b.csv")
    chamadas = Counter[str]()

    def handler(req: httpx.Request) -> httpx.Response:
        chamadas[str(req.url)] += 1
        if str(req.url) == a.url:
            return httpx.Response(200, headers={"Content-Encoding": "gzip"}, content=b"nao e gzip")
        return httpx.Response(200, content=b"ok")

    fontes = [_fonte("fa", a), _fonte("fb", b)]
    cliente = fetch.novo_cliente(httpx.MockTransport(handler))
    r = fetch.buscar(fontes, tmp_path, cliente=cliente, dormir=_sem_espera())

    assert set(r.falhas) == {"fa"}
    assert r.fontes_ok == ["fb"]
    assert chamadas[a.url] == 1  # erro de decodificação não tem retry
    assert (tmp_path / "b.csv").read_bytes() == b"ok"
    assert not (tmp_path / "a.xlsx").exists()
    falhas = json.loads((tmp_path / "falhas.json").read_text(encoding="utf-8"))
    assert set(falhas) == {"fa"}
    assert "DecodingError" in falhas["fa"]["erro"]
