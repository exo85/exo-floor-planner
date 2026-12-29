"""Test what happens when somebody copies the files to the wrong place."""

import json
from pathlib import Path
import shutil
import subprocess
import sys

from homeassistant.core import HomeAssistant
from homeassistant.helpers import issue_registry as ir
import pytest

from custom_components.exo_floor_planner import misplaced
from custom_components.exo_floor_planner.const import DOMAIN

SOURCE = Path(misplaced.__file__).parent


def fill(folder: Path, *names: str, version: str = "9.9.9") -> Path:
    """Write some files of Exo Floor Planner into a folder."""
    folder.mkdir(parents=True, exist_ok=True)
    manifest = {"domain": DOMAIN, "version": version}
    (folder / "manifest.json").write_text(json.dumps(manifest), "utf-8")
    for name in names:
        (folder / name).write_text("", "utf-8")
    return folder


def test_everything_is_right(tmp_path: Path) -> None:
    """Other integrations next to ours are no problem."""
    own = fill(tmp_path / DOMAIN, "__init__.py")
    (tmp_path / "alarmo").mkdir()
    assert misplaced.find_misplaced(own) is None


def test_files_next_to_the_folder(tmp_path: Path) -> None:
    """Only our files are listed, not what else is there."""
    folder = tmp_path / "home/custom_components"
    own = fill(folder / DOMAIN, "__init__.py", "const.py", version="0.3.0")
    (own / "frontend").mkdir()
    fill(folder, "__init__.py", "const.py", "new.py")
    for name in ("frontend", "alarmo", "__pycache__"):
        (folder / name).mkdir()
    found = misplaced.find_misplaced(own)
    assert found is not None
    assert (found.folder, found.version) == (folder, "9.9.9")
    assert found.names == ("__init__.py", "const.py", "frontend", "manifest.json")


def test_folder_in_the_folder(tmp_path: Path) -> None:
    """The folder of the zip was copied into the right folder."""
    own = fill(tmp_path / DOMAIN, "__init__.py")
    fill(own / DOMAIN, "__init__.py")
    found = misplaced.find_misplaced(own)
    assert found is not None
    assert found.folder == own / DOMAIN


@pytest.mark.parametrize("text", ["", "[]", "{", '{"domain": "something_else"}'])
def test_not_our_manifest(tmp_path: Path, text: str) -> None:
    """Files of others are none of our business."""
    own = fill(tmp_path / DOMAIN)
    (tmp_path / "manifest.json").write_text(text, "utf-8")
    assert misplaced.find_misplaced(own) is None


@pytest.fixture
def wrong_place(monkeypatch: pytest.MonkeyPatch) -> None:
    """Pretend that a newer version is next to the right folder."""
    found = misplaced.Misplaced(SOURCE.parent, "9.9.9", ("const.py", "frontend"))
    monkeypatch.setattr(misplaced, "find_misplaced", lambda own: found)


@pytest.mark.usefixtures("wrong_place", "setup_integration")
async def test_repair_message(
    hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch
) -> None:
    """People see it in Home Assistant, and it goes away when everything is right."""
    issue = ir.async_get(hass).async_get_issue(DOMAIN, misplaced.ISSUE)
    assert issue is not None
    assert issue.translation_placeholders is not None
    assert issue.translation_placeholders["wrong"] == "custom_components"
    assert issue.translation_placeholders["right"] == f"custom_components/{DOMAIN}"
    assert issue.translation_placeholders["found"] == "9.9.9"
    assert issue.translation_placeholders["names"] == "`const.py`, `frontend`"
    texts = json.loads((SOURCE / "translations/en.json").read_text("utf-8"))
    message = texts["issues"][misplaced.ISSUE]["description"]
    assert "9.9.9" in message.format(**issue.translation_placeholders)

    monkeypatch.setattr(misplaced, "find_misplaced", lambda own: None)
    await misplaced.async_check_place(hass)
    assert ir.async_get(hass).async_get_issue(DOMAIN, misplaced.ISSUE) is None


@pytest.mark.usefixtures("setup_integration")
async def test_no_message_when_everything_is_right(hass: HomeAssistant) -> None:
    """The files of this repository are in the right place."""
    assert ir.async_get(hass).async_get_issue(DOMAIN, misplaced.ISSUE) is None


def test_wrong_place_does_not_stop_other_integrations(tmp_path: Path) -> None:
    """Our start file alone in `custom_components` must not break the import of it.

    Home Assistant loads no custom integration at all when this import fails.
    """
    folder = tmp_path / "custom_components"
    (folder / "alarmo").mkdir(parents=True)
    (folder / "alarmo/__init__.py").write_text("NAME = 'alarmo'", "utf-8")
    shutil.copy(SOURCE / "__init__.py", folder)
    code = "from custom_components.alarmo import NAME; print(NAME)"
    result = subprocess.run(  # noqa: S603
        [sys.executable, "-c", code],
        cwd=tmp_path,
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.stdout.strip() == "alarmo", result.stderr
    assert "have to be in custom_components/exo_floor_planner" in " ".join(
        result.stderr.split()
    )
