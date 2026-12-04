"""CLI `calc-data`: fetch, extract, validate e build."""

from __future__ import annotations

import json
from datetime import date
from pathlib import Path
from typing import Annotated

import typer

from calc_data import build as build_mod
from calc_data import fetch as fetch_mod
from calc_data import ouro, paths, registry
from calc_data.fonte import Fonte
from calc_data.log import evento
from calc_data.schema import ler_distribuicoes
from calc_data.validate import contar_series, validar_diretorio

app = typer.Typer(help="Pipeline de dados da calculadora: fontes oficiais -> tabelas Parquet validadas.")


def _arquivos_baixados(raw_dir: Path) -> set[str]:
    manifest = raw_dir / "manifest.json"
    if not manifest.exists():
        return set()
    return set(json.loads(manifest.read_text(encoding="utf-8")))


def _fontes_com_falha(raw_dir: Path) -> dict[str, str]:
    """{fonte: erro} das fontes cujo último fetch falhou (raw/falhas.json)."""
    falhas = raw_dir / fetch_mod.FALHAS
    if not falhas.exists():
        return {}
    dados = json.loads(falhas.read_text(encoding="utf-8"))
    return {id_: str(e.get("erro", "")) for id_, e in dados.items()}


def _fontes_pedidas(fonte: list[str] | None) -> list[Fonte]:
    fontes = registry.descobrir()
    ids = fonte or sorted(fontes)
    desconhecidas = [i for i in ids if i not in fontes]
    if desconhecidas:
        typer.echo(f"fonte(s) desconhecida(s): {', '.join(desconhecidas)}", err=True)
        raise typer.Exit(2)
    return [fontes[i] for i in ids]


@app.command()
def fetch(
    fonte: Annotated[
        list[str] | None, typer.Option("--fonte", help="Id da fonte (repetível); padrão: todas.")
    ] = None,
    forcar: Annotated[
        bool, typer.Option("--forcar", help="Baixa de novo mesmo com o sha256 igual ao do manifest.")
    ] = False,
) -> None:
    """Baixa os arquivos das fontes para raw/ e grava raw/manifest.json; falhas vão para raw/falhas.json."""
    pedidas = _fontes_pedidas(fonte)
    r = fetch_mod.buscar(pedidas, paths.raw_dir(), forcar=forcar)
    for id_, erro in r.falhas.items():
        typer.echo(f"falha {id_}: {erro}")
    typer.echo(
        f"{len(r.baixados)} baixado(s), {len(r.atualizados)} já em dia, "
        f"{len(r.fontes_ok)} fonte(s) ok, {len(r.falhas)} fonte(s) com falha"
    )
    if r.falhas and not r.fontes_ok:
        raise typer.Exit(1)


@app.command()
def extract(
    fonte: Annotated[
        list[str] | None, typer.Option("--fonte", help="Id da fonte (repetível); padrão: todas.")
    ] = None,
) -> None:
    """Roda `extrair` de cada fonte cujos arquivos estão no manifest de raw/ e fora de raw/falhas.json."""
    pedidas = _fontes_pedidas(fonte)
    raw, staging = paths.raw_dir(), paths.staging_dir()
    baixados = _arquivos_baixados(raw)
    com_falha = _fontes_com_falha(raw)
    for f in pedidas:
        id_ = f.id
        if id_ in com_falha:
            evento("fonte_pulada", fonte=id_, falha_fetch=com_falha[id_])
            typer.echo(f"pulada {id_}: último fetch falhou (raw/falhas.json): {com_falha[id_]}")
            continue
        faltando = [a.nome for a in f.arquivos if a.nome not in baixados]
        if faltando:
            evento("fonte_pulada", fonte=id_, arquivos_ausentes=faltando)
            typer.echo(f"pulada {id_}: arquivos ausentes do manifest: {', '.join(faltando)}")
            continue
        tabelas = f.extrair(raw, staging)
        evento("fonte_extraida", fonte=id_, tabelas=tabelas)
        typer.echo(f"extraída {id_}: {', '.join(tabelas)}")


@app.command()
def validate(
    diretorio: Annotated[
        Path | None, typer.Option("--dir", help="Diretório a validar; padrão: staging/.")
    ] = None,
) -> None:
    """Valida as distribuições de staging/ (ou de um release); sai com 1 se houver falha."""
    alvo = diretorio or paths.staging_dir()
    try:
        tabela = ler_distribuicoes(alvo)
    except FileNotFoundError as e:
        typer.echo(f"FALHA {e}")
        raise typer.Exit(1) from e
    casos = ouro.CASOS
    falhas = validar_diretorio(alvo, registry.descobrir(), casos)
    evento("validacao_concluida", dir=str(alvo), linhas=len(tabela), falhas=len(falhas))
    if falhas:
        for f in falhas:
            typer.echo(f"FALHA {f.checagem} [{f.chave}] {f.detalhe}")
        raise typer.Exit(1)
    typer.echo(
        f"OK: {len(tabela)} linhas, {contar_series(tabela)} séries, {len(casos)}/{len(casos)} testes-ouro"
    )


@app.command()
def build(
    data: Annotated[
        str | None, typer.Option("--data", help="Versão do release (AAAA-MM-DD); padrão: hoje.")
    ] = None,
) -> None:
    """Valida staging/ e, se passar, grava release/<data>/ com manifest.json e só então release/ACTIVE."""
    try:
        versao = date.fromisoformat(data).isoformat() if data else date.today().isoformat()
    except ValueError as e:
        raise typer.BadParameter(f"data inválida '{data}'; use AAAA-MM-DD", param_hint="--data") from e
    try:
        destino = build_mod.construir(
            paths.staging_dir(),
            paths.release_dir(),
            paths.raw_dir(),
            versao,
            registry.descobrir(),
            ouro.CASOS,
        )
    except FileNotFoundError as e:
        typer.echo(f"FALHA {e}")
        raise typer.Exit(1) from e
    except build_mod.BuildRecusado as e:
        for f in e.falhas:
            typer.echo(f"FALHA {f.checagem} [{f.chave}] {f.detalhe}")
        typer.echo("build recusado: validate falhou; release/ não foi alterado")
        raise typer.Exit(1) from e
    typer.echo(f"release {versao} gravado em {destino}; ACTIVE -> {versao}")
