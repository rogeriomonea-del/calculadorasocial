"""CLI `calc-data`: extract e validate."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Annotated

import typer

from calc_data import ouro, paths, registry
from calc_data.log import evento
from calc_data.schema import ler_distribuicoes
from calc_data.validate import contar_series, validar_diretorio

app = typer.Typer(help="Pipeline de dados da calculadora: fontes oficiais -> tabelas Parquet validadas.")


def _arquivos_baixados(raw_dir: Path) -> set[str]:
    manifest = raw_dir / "manifest.json"
    if not manifest.exists():
        return set()
    return set(json.loads(manifest.read_text(encoding="utf-8")))


@app.command()
def extract(
    fonte: Annotated[
        list[str] | None, typer.Option("--fonte", help="Id da fonte (repetível); padrão: todas.")
    ] = None,
) -> None:
    """Roda `extrair` de cada fonte cujos arquivos estão no manifest de raw/."""
    fontes = registry.descobrir()
    ids = fonte or sorted(fontes)
    desconhecidas = [i for i in ids if i not in fontes]
    if desconhecidas:
        typer.echo(f"fonte(s) desconhecida(s): {', '.join(desconhecidas)}", err=True)
        raise typer.Exit(2)
    raw, staging = paths.raw_dir(), paths.staging_dir()
    baixados = _arquivos_baixados(raw)
    for id_ in ids:
        f = fontes[id_]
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
