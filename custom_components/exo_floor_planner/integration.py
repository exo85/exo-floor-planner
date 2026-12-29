"""Start and stop Exo Floor Planner. `__init__.py` gives this to Home Assistant."""

from dataclasses import dataclass

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ConfigEntryError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.typing import ConfigType

from . import assets, backup, images, misplaced, websocket
from .const import DOMAIN
from .storage import PlanStore

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


@dataclass(slots=True)
class ExoData:
    """What a loaded config entry keeps in memory."""

    entrypoints: assets.Entrypoints
    plans: PlanStore
    images: images.ImageStore


type ExoConfigEntry = ConfigEntry[ExoData]


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Set up what can only be registered once per run."""
    await assets.async_register_static_files(hass)
    await misplaced.async_check_place(hass)
    websocket.async_register(hass)
    store = images.image_store(hass)
    hass.http.register_view(images.ImageUploadView(hass, store))
    hass.http.register_view(images.ImageView(hass, store))
    hass.http.register_view(backup.BackupView(hass, store))
    hass.http.register_view(backup.BackupRestoreView(hass, store))
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ExoConfigEntry) -> bool:
    """Set up Exo Floor Planner."""
    entrypoints = await hass.async_add_executor_job(assets.load_entrypoints)
    if entrypoints is None:
        raise ConfigEntryError(
            translation_domain=DOMAIN, translation_key="frontend_missing"
        )
    plans = PlanStore(hass)
    await plans.async_load()
    entry.runtime_data = ExoData(
        entrypoints=entrypoints, plans=plans, images=images.image_store(hass)
    )
    await assets.async_add_frontend(hass, entrypoints)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ExoConfigEntry) -> bool:
    """Unload Exo Floor Planner."""
    await assets.async_remove_frontend(hass, entry.runtime_data.entrypoints)
    if entry.disabled_by is not None:
        await assets.async_remove_dashboard_resource(hass)
    return True


async def async_remove_entry(hass: HomeAssistant, entry: ExoConfigEntry) -> None:
    """Clean up. The plans and pictures stay, for when it is added again."""
    await assets.async_remove_dashboard_resource(hass)
