import pytest
from fastapi import HTTPException
from . import providers4


@pytest.mark.parametrize("mode", ["demo", "test"])
def test_provider_block(monkeypatch, mode):
    monkeypatch.setattr(providers4, "MODE", mode)
    for operation in (providers4.client, lambda: providers4.get("unknown", "id")):
        with pytest.raises(HTTPException) as failure:
            operation()
        assert failure.value.status_code == 403
