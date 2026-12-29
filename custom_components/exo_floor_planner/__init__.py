"""Exo Floor Planner: a 2D and 3D floor plan for Home Assistant."""

if __name__ == "custom_components":
    # Somebody copied the files next to the folder instead of into it. Python then
    # takes this file for the start of all custom integrations, and an error here would
    # stop every one of them, for example an alarm system. So nothing is loaded here.
    import logging

    logging.getLogger(f"{__name__}.exo_floor_planner").error(
        "The files of Exo Floor Planner are in the folder custom_components. They have "
        "to be in custom_components/exo_floor_planner. Please move them there"
    )
else:
    from .integration import (
        CONFIG_SCHEMA,
        async_remove_entry,
        async_setup,
        async_setup_entry,
        async_unload_entry,
    )

    __all__ = [
        "CONFIG_SCHEMA",
        "async_remove_entry",
        "async_setup",
        "async_setup_entry",
        "async_unload_entry",
    ]
