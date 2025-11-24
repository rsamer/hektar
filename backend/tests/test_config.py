import pytest

from app.core.config import Settings, get_settings


class TestCorsOrigins:
    def test_parses_a_comma_separated_list(self):
        settings = Settings(cors_origins="https://a.example, https://b.example")
        assert settings.cors_origin_list == ["https://a.example", "https://b.example"]

    def test_parses_a_json_array(self):
        settings = Settings(cors_origins='["https://a.example", "https://b.example"]')
        assert settings.cors_origin_list == ["https://a.example", "https://b.example"]

    def test_empty_value_yields_no_origins(self):
        assert Settings(cors_origins="").cors_origin_list == []


class TestSecretKey:
    def test_production_refuses_to_start_without_a_key(self, monkeypatch):
        monkeypatch.setenv("ENVIRONMENT", "production")
        monkeypatch.setenv("SECRET_KEY", "")
        get_settings.cache_clear()
        with pytest.raises(RuntimeError, match="SECRET_KEY"):
            get_settings()
        get_settings.cache_clear()

    def test_development_generates_an_ephemeral_key(self, monkeypatch):
        monkeypatch.setenv("ENVIRONMENT", "development")
        monkeypatch.setenv("SECRET_KEY", "")
        get_settings.cache_clear()
        assert get_settings().secret_key
        get_settings.cache_clear()
