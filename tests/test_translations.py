"""The texts of Home Assistant itself have to be the same in every language."""

import json
from pathlib import Path
import re

import pytest

from custom_components import exo_floor_planner

FOLDER = Path(exo_floor_planner.__file__).parent / "translations"


def _texts(value: dict | str, path: str = "") -> dict[str, str]:
    if isinstance(value, str):
        return {path: value}
    return {
        key: text
        for name, inside in value.items()
        for key, text in _texts(inside, f"{path}.{name}").items()
    }


def _read(language: str) -> dict[str, str]:
    return _texts(json.loads((FOLDER / f"{language}.json").read_text("utf-8")))


@pytest.mark.parametrize("language", ["pl", "sv"])
def test_every_text_is_there(language: str) -> None:
    """All keys, and the same places for values."""
    english, own = _read("en"), _read(language)
    assert own.keys() == english.keys()
    for key, text in english.items():
        assert sorted(re.findall(r"{\w+}", own[key])) == sorted(
            re.findall(r"{\w+}", text)
        )
        assert key == ".title" or own[key] != text
