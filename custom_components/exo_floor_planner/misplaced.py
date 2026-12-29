"""Find files of Exo Floor Planner that somebody copied to the wrong place.

Who installs a release by hand can easily unpack it next to the right folder, or into a
second folder inside of it. Home Assistant then keeps using the old version, and nobody
knows why.
"""

from dataclasses import dataclass
import json
from pathlib import Path

from homeassistant.core import HomeAssistant
from homeassistant.helpers import issue_registry as ir
from homeassistant.loader import async_get_integration

from .const import DOMAIN

ISSUE = "files_in_wrong_place"


@dataclass(slots=True, frozen=True)
class Misplaced:
    """A copy in the wrong place."""

    folder: Path
    version: str
    # Only what belongs to Exo Floor Planner. Other integrations can be next to it.
    names: tuple[str, ...]


def find_misplaced(own: Path) -> Misplaced | None:
    """Look one folder above and one folder below. Runs in the executor."""
    for folder in (own.parent, own / own.name):
        try:
            manifest = json.loads((folder / "manifest.json").read_text("utf-8"))
            there = {path.name for path in folder.iterdir()}
            ours = {path.name for path in own.iterdir()}
        except OSError, ValueError:
            continue
        if isinstance(manifest, dict) and manifest.get("domain") == DOMAIN:
            return Misplaced(
                folder=folder,
                version=str(manifest.get("version", "?")),
                names=tuple(sorted((there & ours) - {"__pycache__", own.name})),
            )
    return None


async def async_check_place(hass: HomeAssistant) -> None:
    """Tell people under "Repairs" when their new files are in the wrong place."""
    own = Path(__file__).parent
    found = await hass.async_add_executor_job(find_misplaced, own)
    if found is None:
        ir.async_delete_issue(hass, DOMAIN, ISSUE)
        return
    integration = await async_get_integration(hass, DOMAIN)
    config = own.parent.parent
    ir.async_create_issue(
        hass,
        DOMAIN,
        ISSUE,
        is_fixable=False,
        severity=ir.IssueSeverity.WARNING,
        translation_key=ISSUE,
        translation_placeholders={
            "wrong": found.folder.relative_to(config).as_posix(),
            "right": own.relative_to(config).as_posix(),
            "found": found.version,
            "running": str(integration.version),
            "names": ", ".join(f"`{name}`" for name in found.names),
        },
    )
