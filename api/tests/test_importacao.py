def test_pacote_app_importavel() -> None:
    import app.engine

    assert app.engine.__name__ == "app.engine"
