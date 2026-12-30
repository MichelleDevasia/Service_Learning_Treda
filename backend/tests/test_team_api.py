"""Offline checks for the team launcher and storage guard."""
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.services import storage_service
from team_api import connection


@pytest.mark.parametrize("url", [
    "", "not-a-url", "postgresql://dev:pass@localhost/test",
    "postgresql://postgres.project:pass@aws-0-test.pooler.supabase.com:5432/postgres",
    "postgresql://dev.project:pass@aws-0-test.pooler.supabase.com:6543/postgres",
    "postgresql://dev.project:pass@aws-0-test.pooler.supabase.com/postgres?host=localhost",
])
def test_invalid_or_privileged_connection(url):
    with pytest.raises(SystemExit):
        connection({"SUPABASE_DATABASE_URL": url})


def test_individual_password_and_tls():
    url = connection({
        "SUPABASE_DATABASE_URL": "postgresql://dev.project@aws-0-test.pooler.supabase.com:5432/postgres",
        "SUPABASE_DB_PASSWORD": "dummy@%:pw",
    })
    assert url.password == "dummy@%:pw"
    assert url.query["sslmode"] == "require"
    assert url.drivername == "postgresql+psycopg"


@pytest.mark.parametrize("provider", [None, "local", "supabase"])
def test_disabled_storage_blocks_legacy_keys(monkeypatch, provider):
    monkeypatch.setattr(storage_service, "get_settings", lambda: SimpleNamespace(STORAGE_PROVIDER="disabled"))
    with pytest.raises(HTTPException) as error:
        storage_service.get_storage_provider(provider)
    assert error.value.status_code == 503
