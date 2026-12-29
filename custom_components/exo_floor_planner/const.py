"""Constants for Exo Floor Planner."""

from typing import Final

DOMAIN: Final = "exo_floor_planner"

# Files of the built frontend. Their names contain a content hash.
STATIC_URL: Final = "/exo_floor_planner_static"

PANEL_URL_PATH: Final = "exo-floor-planner"
PANEL_ELEMENT: Final = "exo-floor-planner-panel"
PANEL_TITLE: Final = "Exo Floor Planner"
PANEL_ICON: Final = "mdi:floor-plan"

# Sent when one plan changed (id and summary, or None when it was deleted), and when
# all plans were loaded (list of summaries).
SIGNAL_CHANGED: Final = f"{DOMAIN}_changed"
SIGNAL_LOADED: Final = f"{DOMAIN}_loaded"
