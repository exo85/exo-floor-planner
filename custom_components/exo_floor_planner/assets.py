"""Everything that makes the frontend of Exo Floor Planner available in the browser."""

from dataclasses import dataclass
import json
import logging
from pathlib import Path

from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.components.lovelace.const import LOVELACE_DATA
from homeassistant.components.lovelace.resources import ResourceStorageCollection
from homeassistant.core import HomeAssistant

from .const import (
    PANEL_ELEMENT,
    PANEL_ICON,
    PANEL_TITLE,
    PANEL_URL_PATH,
    STATIC_URL,
)

_LOGGER = logging.getLogger(__name__)

FRONTEND_DIR = Path(__file__).parent / "frontend"


@dataclass(frozen=True, slots=True)
class Entrypoints:
    """URLs of the two scripts that Home Assistant loads."""

    card_url: str
    panel_url: str


def load_entrypoints(directory: Path = FRONTEND_DIR) -> Entrypoints | None:
    """Read which hashed files the build made. Blocking: run in the executor."""
    try:
        names = json.loads((directory / "entrypoints.json").read_text("utf-8"))
        return Entrypoints(
            card_url=f"{STATIC_URL}/{names['card']}",
            panel_url=f"{STATIC_URL}/{names['panel']}",
        )
    except (OSError, ValueError, KeyError) as err:
        _LOGGER.error("Can not read the frontend files in %s: %s", directory, err)
        return None


async def async_register_static_files(hass: HomeAssistant) -> None:
    """Serve the built frontend. File names have a hash, so browsers can keep them."""
    await hass.http.async_register_static_paths(
        [StaticPathConfig(STATIC_URL, str(FRONTEND_DIR), cache_headers=True)]
    )


async def async_add_frontend(hass: HomeAssistant, urls: Entrypoints) -> None:
    """Load the card on every page and add the page to the sidebar."""
    frontend.add_extra_js_url(hass, urls.card_url)
    await panel_custom.async_register_panel(
        hass,
        frontend_url_path=PANEL_URL_PATH,
        webcomponent_name=PANEL_ELEMENT,
        sidebar_title=PANEL_TITLE,
        sidebar_icon=PANEL_ICON,
        module_url=urls.panel_url,
        require_admin=False,
    )
    await _async_set_dashboard_resource(hass, urls.card_url)


async def async_remove_frontend(hass: HomeAssistant, urls: Entrypoints) -> None:
    """Undo async_add_frontend, except for the dashboard resource."""
    frontend.remove_extra_js_url(hass, urls.card_url)
    frontend.async_remove_panel(hass, PANEL_URL_PATH, warn_if_unknown=False)


async def async_remove_dashboard_resource(hass: HomeAssistant) -> None:
    """Remove our dashboard resource, when the integration is removed or off."""
    await _async_set_dashboard_resource(hass, None)


async def _async_set_dashboard_resource(hass: HomeAssistant, url: str | None) -> None:
    """Keep exactly one dashboard resource for the card, or none.

    Dashboards wait for their resources before they draw cards, but not for extra
    scripts. Without the resource a card can show "Custom element doesn't exist"
    for a moment. The browser loads the file only once, because the URL is the same.
    """
    lovelace = hass.data.get(LOVELACE_DATA)
    resources = lovelace.resources if lovelace else None
    if not isinstance(resources, ResourceStorageCollection):
        return  # Resources are managed in YAML: the extra script has to do.

    # Load the list first. Older versions of Home Assistant do not do this when an
    # item is created, and would then overwrite the resources of the user.
    await resources.async_get_info()

    ours = [
        item
        for item in resources.async_items()
        if str(item.get("url", "")).startswith(f"{STATIC_URL}/")
    ]
    if url is None:
        obsolete = ours
    elif not ours:
        await resources.async_create_item({"res_type": "module", "url": url})
        return
    else:
        obsolete = ours[1:]
        if ours[0]["url"] != url:
            await resources.async_update_item(ours[0]["id"], {"url": url})
    for item in obsolete:
        await resources.async_delete_item(item["id"])
