"""Shared fixtures.

The tests run with two packages that offer the same fixtures: `pytest-homeassistant`
for the current Home Assistant and `pytest-homeassistant-custom-component` for 2026.3.
"""

from collections.abc import Generator
import json
from pathlib import Path
from unittest.mock import patch

from homeassistant.core import HomeAssistant
from homeassistant.setup import async_setup_component
import pytest

from custom_components.exo_floor_planner.const import DOMAIN

try:
    from pytest_homeassistant.common import MockConfigEntry
except ImportError:
    from pytest_homeassistant_custom_component.common import MockConfigEntry

ENTRYPOINTS = {"card": "card-abc123.js", "panel": "panel-def456.js"}


@pytest.fixture(autouse=True)
def _enable_custom_integrations(enable_custom_integrations: None) -> None:
    """Load integrations from custom_components in every test."""


@pytest.fixture
def hass_config_dir(hass_tmp_config_dir: str) -> str:
    """Use an empty configuration folder for every test."""
    return hass_tmp_config_dir


@pytest.fixture(autouse=True)
def frontend_dir(tmp_path: Path) -> Generator[Path]:
    """Use a tiny fake build, so the tests do not need Node."""
    directory = tmp_path / "frontend"
    directory.mkdir()
    (directory / "entrypoints.json").write_text(json.dumps(ENTRYPOINTS), "utf-8")
    for name in ENTRYPOINTS.values():
        (directory / name).write_text("export {};\n", "utf-8")
    with (
        patch("custom_components.exo_floor_planner.assets.FRONTEND_DIR", directory),
        patch(
            "custom_components.exo_floor_planner.assets.load_entrypoints.__defaults__",
            (directory,),
        ),
    ):
        yield directory


@pytest.fixture
def config_entry() -> MockConfigEntry:
    """Return a config entry that is not set up yet."""
    return MockConfigEntry(domain=DOMAIN, title="Exo Floor Planner")


@pytest.fixture
async def frontend_ready(hass: HomeAssistant) -> None:
    """Set up the frontend without the big frontend package."""
    hass.config.components.add("sun")
    with patch(
        "homeassistant.components.frontend._frontend_root",
        return_value=Path(__file__).parent,
    ):
        assert await async_setup_component(hass, "frontend", {})
        await hass.async_block_till_done()


@pytest.fixture
async def setup_integration(
    hass: HomeAssistant, frontend_ready: None, config_entry: MockConfigEntry
) -> MockConfigEntry:
    """Set up Exo Floor Planner and return its config entry."""
    config_entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(config_entry.entry_id)
    await hass.async_block_till_done()
    return config_entry
