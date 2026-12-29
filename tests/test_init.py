"""Test setup, unload and removal, and what they do to the frontend."""

from http import HTTPStatus
from pathlib import Path
from typing import Any

from homeassistant.components.frontend import DATA_EXTRA_MODULE_URL, DATA_PANELS
from homeassistant.components.lovelace.const import LOVELACE_DATA
from homeassistant.config_entries import ConfigEntryDisabler, ConfigEntryState
from homeassistant.core import HomeAssistant
import pytest

from custom_components.planhaus.const import STATIC_URL

from .conftest import ENTRYPOINTS, MockConfigEntry

CARD_URL = f"{STATIC_URL}/{ENTRYPOINTS['planhaus']}"
PANEL_JS_URL = f"{STATIC_URL}/{ENTRYPOINTS['panel']}"
OTHER = {"id": "other", "type": "module", "url": "/local/other-card.js"}


def resource_urls(hass: HomeAssistant) -> list[str]:
    """Return the URLs of all dashboard resources."""
    return [item["url"] for item in hass.data[LOVELACE_DATA].resources.async_items()]


async def test_setup_and_unload(
    hass: HomeAssistant, setup_planhaus: MockConfigEntry
) -> None:
    """The script and the sidebar page appear, and disappear again."""
    assert setup_planhaus.state is ConfigEntryState.LOADED
    assert CARD_URL in hass.data[DATA_EXTRA_MODULE_URL].urls
    panel = hass.data[DATA_PANELS]["planhaus"]
    assert panel.sidebar_title == "Planhaus"
    assert panel.require_admin is False
    assert panel.config["_panel_custom"]["module_url"] == PANEL_JS_URL
    assert resource_urls(hass) == [CARD_URL]

    assert await hass.config_entries.async_unload(setup_planhaus.entry_id)
    assert CARD_URL not in hass.data[DATA_EXTRA_MODULE_URL].urls
    assert "planhaus" not in hass.data[DATA_PANELS]

    # Loading again must not fail or add things twice.
    assert await hass.config_entries.async_setup(setup_planhaus.entry_id)
    assert resource_urls(hass) == [CARD_URL]


async def test_serves_files(
    hass: HomeAssistant, setup_planhaus: MockConfigEntry, hass_client: Any
) -> None:
    """The browser can load the files."""
    client = await hass_client()
    response = await client.get(CARD_URL)
    assert response.status == HTTPStatus.OK
    assert "javascript" in response.headers["Content-Type"]


async def test_missing_build(
    hass: HomeAssistant,
    frontend_ready: None,
    config_entry: MockConfigEntry,
    frontend_dir: Path,
) -> None:
    """Without the built files there is a clear error, not a broken page."""
    (frontend_dir / "entrypoints.json").unlink()
    config_entry.add_to_hass(hass)
    assert not await hass.config_entries.async_setup(config_entry.entry_id)
    assert config_entry.state is ConfigEntryState.SETUP_ERROR
    assert config_entry.error_reason_translation_key == "frontend_missing"


@pytest.fixture
def stored_resources(hass_storage: dict[str, Any]) -> list[dict[str, Any]]:
    """Put a resource of the user in storage, before Home Assistant loads it."""
    items = [dict(OTHER)]
    hass_storage["lovelace_resources"] = {
        "version": 1,
        "key": "lovelace_resources",
        "data": {"items": items},
    }
    return items


async def test_keeps_other_resources(
    hass: HomeAssistant, stored_resources: list, setup_planhaus: MockConfigEntry
) -> None:
    """Resources of the user survive, also when the list was not loaded yet."""
    assert resource_urls(hass) == [OTHER["url"], CARD_URL]


async def test_updates_old_resource(
    hass: HomeAssistant,
    stored_resources: list,
    frontend_ready: None,
    config_entry: MockConfigEntry,
) -> None:
    """After an update there is one resource with the new URL, not two."""
    stored_resources += [
        {"id": "a", "type": "module", "url": f"{STATIC_URL}/planhaus-old1.js"},
        {"id": "b", "type": "module", "url": f"{STATIC_URL}/planhaus-old2.js"},
    ]
    config_entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(config_entry.entry_id)
    assert resource_urls(hass) == [OTHER["url"], CARD_URL]


async def test_remove(
    hass: HomeAssistant, stored_resources: list, setup_planhaus: MockConfigEntry
) -> None:
    """Removing Planhaus removes only its own resource."""
    await hass.config_entries.async_remove(setup_planhaus.entry_id)
    assert resource_urls(hass) == [OTHER["url"]]


async def test_disable(hass: HomeAssistant, setup_planhaus: MockConfigEntry) -> None:
    """A disabled integration leaves no broken resource behind."""
    await hass.config_entries.async_set_disabled_by(
        setup_planhaus.entry_id, ConfigEntryDisabler.USER
    )
    assert resource_urls(hass) == []
