"""Constants for Planhaus."""

from typing import Final

DOMAIN: Final = "planhaus"

# Files of the built frontend. Their names contain a content hash.
STATIC_URL: Final = "/planhaus_static"

PANEL_URL_PATH: Final = "planhaus"
PANEL_ELEMENT: Final = "planhaus-panel"
PANEL_TITLE: Final = "Planhaus"
PANEL_ICON: Final = "mdi:floor-plan"

# Sent when one plan changed (id and summary, or None when it was deleted), and when
# all plans were loaded (list of summaries).
SIGNAL_CHANGED: Final = f"{DOMAIN}_changed"
SIGNAL_LOADED: Final = f"{DOMAIN}_loaded"
