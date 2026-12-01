"""Malhas para os mapas: `malhas/br_ufs.geojson` (IBGE) e `malhas/mundo.geojson` (Natural Earth 1:110m).

- UFs: malha de qualidade mínima da API de malhas do IBGE (features só com `codarea`); acrescenta
  `sigla` e `nome` da API de localidades (a mesma lida pela fonte `ufs`). Geometria intocada.
- Mundo: `ne_110m_admin_0_countries`, só com as properties `ISO_A3`, `NAME` e `CONTINENT`.
  `ISO_A3 = "-99"` (França, Noruega, ...) é trocado por `ISO_A3_EH` e, se este também for "-99",
  por `ADM0_A3`; códigos que o PIP escreve diferente são trocados pelo do PIP (Kosovo: `KOS` ->
  `XKX`); cada troca é registrada no log. Coordenadas arredondadas a 2 casas, sem pontos
  consecutivos repetidos; um polígono que some no arredondamento (anel com < 4 posições) sai da
  feature e é registrado no log; um país inteiro que some levanta `LayoutInesperado`.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pandas as pd
import pyarrow.parquet as pq

from calc_data.erros import LayoutInesperado
from calc_data.fonte import Arquivo, Falha, Fonte
from calc_data.log import evento
from calc_data.sources import ufs

ID = "malhas"
DIR = "malhas"
ARQ_BR = Arquivo(
    "ibge_malha_br_uf.geojson",
    "https://servicodados.ibge.gov.br/api/v3/malhas/paises/BR?formato=application/vnd.geo+json"
    "&qualidade=minima&intrarregiao=UF",
    "IBGE_MALHAS_UF",
)
ARQ_MUNDO = Arquivo(
    "ne_110m_admin_0_countries.geojson",
    "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/"
    "ne_110m_admin_0_countries.geojson",
    "NATURAL_EARTH_110M_ADMIN0",
)
SAIDA_BR = "br_ufs.geojson"
SAIDA_MUNDO = "mundo.geojson"
N_UFS = 27
N_PAISES = 177
CASAS = 2
LIMITE_BYTES_MUNDO = 350_000
PROPS_BR = frozenset({"codarea"})
PROPS_BR_SAIDA = ("codarea", "sigla", "nome")
PROPS_NE = ("ISO_A3", "ISO_A3_EH", "ADM0_A3", "NAME", "CONTINENT")
PROPS_MUNDO_SAIDA = ("ISO_A3", "NAME", "CONTINENT")
SEM_ISO = "-99"
TIPOS = ("Polygon", "MultiPolygon")
PAISES_OBRIGATORIOS = ("BRA", "USA")
# Código resolvido do Natural Earth -> código do PIP (mundo_paises), quando o par é inequívoco.
CODIGOS_PIP: dict[str, str] = {"KOS": "XKX"}
# Cobertura: país de mundo_paises com pop >= 1 milhão no ano mais recente precisa de geometria.
TABELA_PAISES_PIP = "mundo_paises.parquet"
POP_MIN_MILHOES = 1.0
# Exceções declaradas: países do PIP com >= 1 milhão que o Natural Earth 1:110m não desenha.
SEM_GEOMETRIA_110M = frozenset({"BHR", "HKG", "MUS", "SGP"})

Anel = list[list[float]]
Poligono = list[Anel]


def _features(caminho: Path) -> list[dict[str, Any]]:
    dados = json.loads(caminho.read_text(encoding="utf-8"))
    if not isinstance(dados, dict) or dados.get("type") != "FeatureCollection":
        raise LayoutInesperado(f"{caminho.name}: esperado um FeatureCollection GeoJSON")
    feats = dados.get("features")
    if not isinstance(feats, list) or not all(isinstance(f, dict) for f in feats):
        raise LayoutInesperado(f"{caminho.name}: 'features' deveria ser uma lista de objetos")
    return feats


def _poligonos(geom: Any) -> list[Any]:
    if not isinstance(geom, dict) or geom.get("type") not in TIPOS:
        tipo = geom.get("type") if isinstance(geom, dict) else type(geom).__name__
        raise LayoutInesperado(f"geometria esperada Polygon/MultiPolygon, veio {tipo}")
    coords = geom.get("coordinates")
    if not isinstance(coords, list):
        raise LayoutInesperado("geometria sem lista de coordenadas")
    return [coords] if geom["type"] == "Polygon" else coords


def problemas_geometria(geom: Any) -> list[str]:
    """Problemas de uma geometria Polygon/MultiPolygon (lista vazia = válida)."""
    try:
        polis = _poligonos(geom)
    except LayoutInesperado as e:
        return [str(e)]
    if not polis:
        return ["geometria sem polígonos"]
    problemas = []
    for i, p in enumerate(polis):
        if not isinstance(p, list) or not p:
            problemas.append(f"polígono {i} sem anéis")
            continue
        for j, anel in enumerate(p):
            ok = (
                isinstance(anel, list)
                and all(
                    isinstance(pt, list) and len(pt) == 2 and all(isinstance(c, int | float) for c in pt)
                    for pt in anel
                )
                and len(anel) >= 4
                and anel[0] == anel[-1]
            )
            if not ok:
                problemas.append(f"polígono {i} anel {j}: esperado anel fechado com >= 4 posições [x, y]")
    return problemas


def _conferir_geometria(geom: Any, onde: str) -> None:
    problemas = problemas_geometria(geom)
    if problemas:
        raise LayoutInesperado(f"{onde}: {'; '.join(problemas[:3])}")


def malha_ufs(caminho: Path, tabela_ufs: pd.DataFrame, esperadas: int = N_UFS) -> dict[str, Any]:
    """Malha das UFs do IBGE com `sigla` e `nome` acrescentados a partir de `tabela_ufs`."""
    feats = _features(caminho)
    if len(feats) != esperadas:
        raise LayoutInesperado(f"{caminho.name}: esperadas {esperadas} UFs (features), vieram {len(feats)}")
    por_codigo = tabela_ufs.set_index("codigo")
    saida: list[dict[str, Any]] = []
    for i, f in enumerate(feats):
        props = f.get("properties")
        if not isinstance(props, dict) or set(props) != PROPS_BR:
            veio = sorted(props) if isinstance(props, dict) else props
            raise LayoutInesperado(
                f"{caminho.name} feature {i}: properties esperadas {sorted(PROPS_BR)}, vieram {veio}"
            )
        cod = props["codarea"]
        if cod not in por_codigo.index:
            raise LayoutInesperado(f"{caminho.name} feature {i}: codarea '{cod}' não está na tabela de UFs")
        _conferir_geometria(f.get("geometry"), f"{caminho.name} codarea {cod}")
        uf = por_codigo.loc[cod]
        saida.append(
            {
                "type": "Feature",
                "properties": {"codarea": cod, "sigla": uf["sigla"], "nome": uf["nome"]},
                "geometry": f["geometry"],
            }
        )
    codigos = [f["properties"]["codarea"] for f in saida]
    if len(set(codigos)) != len(codigos):
        raise LayoutInesperado(f"{caminho.name}: codarea repetido em {sorted(codigos)}")
    saida.sort(key=lambda f: f["properties"]["codarea"])
    return {"type": "FeatureCollection", "features": saida}


def iso_a3(props: dict[str, Any]) -> str:
    """ISO_A3; se "-99", ISO_A3_EH; se este também for "-99", ADM0_A3; depois o código do PIP."""
    for chave in ("ISO_A3", "ISO_A3_EH", "ADM0_A3"):
        valor = str(props[chave])
        if valor != SEM_ISO:
            return CODIGOS_PIP.get(valor, valor)
    raise LayoutInesperado(f"{props['NAME']}: ISO_A3, ISO_A3_EH e ADM0_A3 todos '{SEM_ISO}'")


def _arredondar_anel(anel: Anel, casas: int) -> Anel:
    out: Anel = []
    for x, y in anel:
        p = [round(x, casas), round(y, casas)]
        if not out or out[-1] != p:
            out.append(p)
    return out


def _arredondar(geom: dict[str, Any], nome: str, casas: int) -> dict[str, Any]:
    polis: list[Poligono] = []
    for i, p in enumerate(_poligonos(geom)):
        externo = _arredondar_anel(p[0], casas)
        if len(externo) < 4:
            evento("malhas_poligono_removido", pais=nome, poligono=i, posicoes=len(p[0]))
            continue
        furos = []
        for j, furo in enumerate(p[1:], 1):
            r = _arredondar_anel(furo, casas)
            if len(r) < 4:
                evento("malhas_furo_removido", pais=nome, poligono=i, anel=j, posicoes=len(furo))
                continue
            furos.append(r)
        polis.append([externo, *furos])
    if not polis:
        raise LayoutInesperado(f"{nome}: a geometria inteira some ao arredondar para {casas} casas")
    if geom["type"] == "Polygon":
        return {"type": "Polygon", "coordinates": polis[0]}
    return {"type": "MultiPolygon", "coordinates": polis}


def malha_mundo(caminho: Path, esperados: int = N_PAISES, casas: int = CASAS) -> dict[str, Any]:
    """Países do Natural Earth com ISO_A3 resolvido, 3 properties e coordenadas arredondadas."""
    feats = _features(caminho)
    if len(feats) != esperados:
        raise LayoutInesperado(
            f"{caminho.name}: esperados {esperados} países (features), vieram {len(feats)}"
        )
    saida: list[dict[str, Any]] = []
    for i, f in enumerate(feats):
        props = f.get("properties")
        ausentes = [k for k in PROPS_NE if not isinstance(props, dict) or k not in props]
        if ausentes:
            raise LayoutInesperado(
                f"{caminho.name} feature {i}: properties esperadas {list(PROPS_NE)}, ausentes {ausentes}"
            )
        assert isinstance(props, dict)
        nome = str(props["NAME"])
        _conferir_geometria(f.get("geometry"), f"{caminho.name} {nome}")
        codigo = iso_a3(props)
        if codigo != props["ISO_A3"]:
            evento(
                "malhas_iso_a3_substituido",
                pais=nome,
                iso_a3=props["ISO_A3"],
                iso_a3_eh=props["ISO_A3_EH"],
                adm0_a3=props["ADM0_A3"],
                usado=codigo,
            )
        saida.append(
            {
                "type": "Feature",
                "properties": {"ISO_A3": codigo, "NAME": nome, "CONTINENT": props["CONTINENT"]},
                "geometry": _arredondar(f["geometry"], nome, casas),
            }
        )
    codigos = [f["properties"]["ISO_A3"] for f in saida]
    repetidos = sorted({c for c in codigos if codigos.count(c) > 1})
    if repetidos:
        raise LayoutInesperado(f"{caminho.name}: ISO_A3 repetido após a resolução: {repetidos}")
    return {"type": "FeatureCollection", "features": saida}


def _gravar(geo: dict[str, Any], destino: Path) -> None:
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_text(json.dumps(geo, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def extrair_de(
    estados: Path,
    br: Path,
    mundo: Path,
    staging_dir: Path,
    n_ufs: int = N_UFS,
    n_paises: int = N_PAISES,
) -> list[str]:
    tabela_ufs = ufs.ler_estados(estados, 0)  # só código/sigla/nome são usados aqui
    geo_br = malha_ufs(br, tabela_ufs, n_ufs)
    geo_mundo = malha_mundo(mundo, n_paises)
    nomes = []
    for geo, saida in ((geo_br, SAIDA_BR), (geo_mundo, SAIDA_MUNDO)):
        destino = staging_dir / DIR / saida
        _gravar(geo, destino)
        evento(
            "malha_gravada",
            fonte=ID,
            arquivo=saida,
            features=len(geo["features"]),
            bytes=destino.stat().st_size,
        )
        nomes.append(f"{DIR}/{Path(saida).stem}")
    return nomes


def extrair(raw_dir: Path, staging_dir: Path) -> list[str]:
    return extrair_de(
        raw_dir / ufs.ARQUIVO.nome, raw_dir / ARQ_BR.nome, raw_dir / ARQ_MUNDO.nome, staging_dir
    )


def _geometrias(feats: list[dict[str, Any]], arquivo: str, chave: str) -> list[Falha]:
    falhas = []
    for f in feats:
        problemas = problemas_geometria(f.get("geometry"))
        if problemas:
            falhas.append(Falha("malhas_geometria", f"{arquivo}:{f['properties'].get(chave)}", problemas[0]))
    return falhas


def _validar_br(caminho: Path, tabela_ufs: pd.DataFrame | None) -> list[Falha]:
    feats = _features(caminho)
    falhas = []
    codigos = {f["properties"].get("codarea") for f in feats}
    if len(feats) != N_UFS or len(codigos) != N_UFS:
        falhas.append(
            Falha("malhas_br_27", SAIDA_BR, f"esperadas {N_UFS} UFs distintas, há {len(codigos)} códigos")
        )
    if tabela_ufs is not None:
        por_codigo = tabela_ufs.set_index("codigo")
        for f in feats:
            p = f["properties"]
            cod = p.get("codarea")
            esperado = (
                (por_codigo.loc[cod, "sigla"], por_codigo.loc[cod, "nome"])
                if cod in por_codigo.index
                else None
            )
            if esperado != (p.get("sigla"), p.get("nome")):
                falhas.append(
                    Falha(
                        "malhas_br_ufs",
                        str(cod),
                        f"malha tem {(p.get('sigla'), p.get('nome'))}, ufs.parquet tem {esperado}",
                    )
                )
    return falhas + _geometrias(feats, SAIDA_BR, "codarea")


def _cobertura(codigos: set[Any], caminho_pip: Path) -> list[Falha]:
    """Países do PIP com pop >= 1 milhão no ano mais recente sem geometria (fora as exceções)."""
    t = pq.read_table(caminho_pip, columns=["ano", "code", "pop"]).to_pandas()
    ultimo = t[t["ano"] == t["ano"].max()]
    grandes = ultimo[ultimo["pop"] >= POP_MIN_MILHOES].sort_values("code")
    sem = grandes[~grandes["code"].isin(codigos | SEM_GEOMETRIA_110M)]
    if sem.empty:
        return []
    lista = ", ".join(f"{c} ({p:.2f} mi)" for c, p in zip(sem["code"], sem["pop"], strict=True))
    ano = int(t["ano"].max())
    return [
        Falha(
            "malhas_mundo_cobertura",
            SAIDA_MUNDO,
            f"{len(sem)} país(es) de {TABELA_PAISES_PIP} com pop >= {POP_MIN_MILHOES:g} milhão em {ano} "
            f"sem geometria: {lista}",
        )
    ]


def _validar_mundo(caminho: Path, caminho_pip: Path) -> list[Falha]:
    feats = _features(caminho)
    falhas = []
    codigos = {f["properties"].get("ISO_A3") for f in feats}
    for c in PAISES_OBRIGATORIOS:
        if c not in codigos:
            falhas.append(Falha("malhas_mundo_paises", c, f"{c} ausente de {SAIDA_MUNDO}"))
    if SEM_ISO in codigos:
        falhas.append(Falha("malhas_mundo_paises", SEM_ISO, f"ISO_A3 '{SEM_ISO}' em {SAIDA_MUNDO}"))
    tamanho = caminho.stat().st_size
    if tamanho >= LIMITE_BYTES_MUNDO:
        falhas.append(
            Falha("malhas_tamanho", SAIDA_MUNDO, f"{tamanho} bytes; limite {LIMITE_BYTES_MUNDO} bytes")
        )
    if caminho_pip.exists():
        falhas += _cobertura(codigos, caminho_pip)
    return falhas + _geometrias(feats, SAIDA_MUNDO, "ISO_A3")


def validar(diretorio: Path) -> list[Falha]:
    pasta = diretorio / DIR
    falhas = []
    for saida in (SAIDA_BR, SAIDA_MUNDO):
        if not (pasta / saida).exists():
            falhas.append(
                Falha("tabela_ausente", f"{DIR}/{saida}", f"ausente de {pasta} (rode fetch/extract de {ID})")
            )
    if (pasta / SAIDA_BR).exists():
        falhas += _validar_br(pasta / SAIDA_BR, ufs.ler_tabela(diretorio))
    if (pasta / SAIDA_MUNDO).exists():
        falhas += _validar_mundo(pasta / SAIDA_MUNDO, diretorio / TABELA_PAISES_PIP)
    return falhas


FONTE = Fonte(id=ID, arquivos=(ufs.ARQUIVO, ARQ_BR, ARQ_MUNDO), extrair=extrair, validar=validar)
