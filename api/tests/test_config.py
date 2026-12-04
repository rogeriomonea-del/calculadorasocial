from pathlib import Path

from app.config import ORIGENS_PADRAO, Config


def test_padroes() -> None:
    assert Config.do_ambiente({}) == Config(None, ORIGENS_PADRAO, 120, False)


def test_lido_do_ambiente() -> None:
    c = Config.do_ambiente(
        {
            "CALC_RELEASE_DIR": "/srv/release",
            "CALC_CORS_ORIGINS": "https://a.exemplo, https://b.exemplo,",
            "CALC_RATE_LIMIT": "0",
            "CALC_TRUST_PROXY": "1",
        }
    )
    assert c == Config(Path("/srv/release"), ("https://a.exemplo", "https://b.exemplo"), 0, True)
