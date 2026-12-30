"""The websocket API. Everybody can read, only admins can write."""

from collections.abc import Awaitable, Callable
from functools import wraps
from typing import Any

from homeassistant.components import websocket_api
from homeassistant.components.websocket_api import ActiveConnection
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_connect
import probatio

from .const import DOMAIN, SIGNAL_CHANGED, SIGNAL_LOADED
from .schema import PlanInvalidError
from .storage import (
    PlanNotFoundError,
    PlanStore,
    RevisionConflictError,
    Summary,
    async_loaded_plans,
)

type Message = dict[str, Any]
type Handler = Callable[
    [HomeAssistant, ActiveConnection, Message, PlanStore], Awaitable[Any]
]


def _with_store(
    handler: Handler,
) -> Callable[[HomeAssistant, ActiveConnection, Message], Awaitable[None]]:
    """Give the handler the plans, send its result, and turn errors into messages."""

    @wraps(handler)
    async def wrapper(
        hass: HomeAssistant, connection: ActiveConnection, msg: Message
    ) -> None:
        if (plans := async_loaded_plans(hass)) is None:
            connection.send_error(
                msg["id"], "not_loaded", "Exo Floor Planner is not running"
            )
            return
        try:
            result = await handler(hass, connection, msg, plans)
        except PlanNotFoundError as err:
            connection.send_error(msg["id"], "not_found", str(err))
        except PlanInvalidError as err:
            connection.send_error(msg["id"], "invalid_plan", str(err))
        except RevisionConflictError as err:
            connection.send_error(msg["id"], "revision_conflict", str(err))
        else:
            connection.send_result(msg["id"], result)

    return wrapper


@websocket_api.websocket_command(
    {probatio.Required("type"): "exo_floor_planner/plan/list"}
)
@websocket_api.async_response
@_with_store
async def ws_list(
    hass: HomeAssistant, connection: ActiveConnection, msg: Message, plans: PlanStore
) -> list[Summary]:
    """List all plans."""
    return plans.async_list()


@websocket_api.websocket_command(
    {
        probatio.Required("type"): "exo_floor_planner/plan/get",
        probatio.Required("plan_id"): str,
        probatio.Optional("revision"): int,
    }
)
@websocket_api.async_response
@_with_store
async def ws_get(
    hass: HomeAssistant, connection: ActiveConnection, msg: Message, plans: PlanStore
) -> dict[str, Any]:
    """Return a plan, or an older version of it."""
    return {
        "id": msg["plan_id"],
        **plans.async_get(msg["plan_id"], msg.get("revision")),
    }


@websocket_api.websocket_command(
    {
        probatio.Required("type"): "exo_floor_planner/plan/versions",
        probatio.Required("plan_id"): str,
    }
)
@websocket_api.async_response
@_with_store
async def ws_versions(
    hass: HomeAssistant, connection: ActiveConnection, msg: Message, plans: PlanStore
) -> list[dict[str, Any]]:
    """List the versions that a user can go back to."""
    return plans.async_versions(msg["plan_id"])


@websocket_api.websocket_command(
    {
        probatio.Required("type"): "exo_floor_planner/plan/save",
        # Without an id, a new plan is made.
        probatio.Inclusive("plan_id", "existing"): str,
        probatio.Inclusive("base_revision", "existing"): int,
        probatio.Required("plan"): dict,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
@_with_store
async def ws_save(
    hass: HomeAssistant, connection: ActiveConnection, msg: Message, plans: PlanStore
) -> Summary:
    """Save a plan."""
    user = connection.user.name
    if "plan_id" not in msg:
        return await plans.async_create(msg["plan"], user)
    summary = await plans.async_save(
        msg["plan_id"], msg["base_revision"], msg["plan"], user
    )
    await _async_remove_unused_images(hass, plans)
    return summary


@websocket_api.websocket_command(
    {
        probatio.Required("type"): "exo_floor_planner/plan/restore",
        probatio.Required("plan_id"): str,
        probatio.Required("revision"): int,
        probatio.Required("base_revision"): int,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
@_with_store
async def ws_restore(
    hass: HomeAssistant, connection: ActiveConnection, msg: Message, plans: PlanStore
) -> Summary:
    """Go back to an older version."""
    return await plans.async_restore(
        msg["plan_id"], msg["revision"], msg["base_revision"], connection.user.name
    )


@websocket_api.websocket_command(
    {
        probatio.Required("type"): "exo_floor_planner/plan/delete",
        probatio.Required("plan_id"): str,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
@_with_store
async def ws_delete(
    hass: HomeAssistant, connection: ActiveConnection, msg: Message, plans: PlanStore
) -> None:
    """Delete a plan."""
    await plans.async_delete(msg["plan_id"])
    await _async_remove_unused_images(hass, plans)


@websocket_api.websocket_command(
    {
        probatio.Required("type"): "exo_floor_planner/plan/export",
        probatio.Required("plan_id"): str,
    }
)
@websocket_api.async_response
@_with_store
async def ws_export(
    hass: HomeAssistant, connection: ActiveConnection, msg: Message, plans: PlanStore
) -> dict[str, Any]:
    """Return the plan as it goes into a file."""
    return plans.async_get(msg["plan_id"])["plan"]


@websocket_api.websocket_command(
    {
        probatio.Required("type"): "exo_floor_planner/plan/import",
        # Anything: a wrong file gets a clear message from our own check.
        probatio.Required("data"): object,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
@_with_store
async def ws_import(
    hass: HomeAssistant, connection: ActiveConnection, msg: Message, plans: PlanStore
) -> Summary:
    """Make a new plan from a file. Never replaces an existing one."""
    return await plans.async_create(msg["data"], connection.user.name)


@websocket_api.websocket_command(
    {probatio.Required("type"): "exo_floor_planner/subscribe"}
)
@callback
def ws_subscribe(
    hass: HomeAssistant, connection: ActiveConnection, msg: Message
) -> None:
    """Send the list of plans now, and every change later.

    The browser subscribes again after a lost connection, and then also gets the
    changes that it missed.
    """
    if (plans := async_loaded_plans(hass)) is None:
        connection.send_error(
            msg["id"], "not_loaded", "Exo Floor Planner is not running"
        )
        return

    @callback
    def on_change(plan_id: str, summary: Summary | None) -> None:
        event = (
            {"type": "removed", "plan_id": plan_id}
            if summary is None
            else {"type": "changed", "plan": summary}
        )
        connection.send_event(msg["id"], event)

    @callback
    def on_loaded(summaries: list[Summary]) -> None:
        connection.send_event(msg["id"], {"type": "list", "plans": summaries})

    # Signals also reach us after the integration was loaded again.
    stop_changed = async_dispatcher_connect(hass, SIGNAL_CHANGED, on_change)
    stop_loaded = async_dispatcher_connect(hass, SIGNAL_LOADED, on_loaded)

    @callback
    def stop() -> None:
        stop_changed()
        stop_loaded()

    connection.subscriptions[msg["id"]] = stop
    connection.send_result(msg["id"])
    on_loaded(plans.async_list())


async def _async_remove_unused_images(hass: HomeAssistant, plans: PlanStore) -> None:
    for entry in hass.config_entries.async_loaded_entries(DOMAIN):
        await hass.async_add_executor_job(
            entry.runtime_data.images.remove_unused, plans.async_used_images()
        )


@callback
def async_register(hass: HomeAssistant) -> None:
    """Register all commands."""
    for command in (
        ws_list,
        ws_get,
        ws_versions,
        ws_save,
        ws_restore,
        ws_delete,
        ws_export,
        ws_import,
        ws_subscribe,
    ):
        websocket_api.async_register_command(hass, command)
