"""Check own 3D models (.glb) before they are stored.

Only what the 3D view can show gets in: one file with everything inside, that never
makes the browser of somebody load something from another address.
"""

import json
import struct
from typing import Any, Final

HEAD: Final = b"glTF"
MAX_JSON_BYTES: Final = 8 * 1024 * 1024
# More than this is slow on a wall tablet, and more than any piece of furniture needs.
MAX_TRIANGLES: Final = 300_000
# What the 3D view understands. Compressed models need a decoder that is not included.
EXTENSIONS: Final = {
    "KHR_lights_punctual",
    "KHR_materials_anisotropy",
    "KHR_materials_clearcoat",
    "KHR_materials_dispersion",
    "KHR_materials_emissive_strength",
    "KHR_materials_ior",
    "KHR_materials_iridescence",
    "KHR_materials_sheen",
    "KHR_materials_specular",
    "KHR_materials_transmission",
    "KHR_materials_unlit",
    "KHR_materials_volume",
    "KHR_mesh_quantization",
    "KHR_texture_transform",
    "EXT_texture_webp",
}
TRIANGLES: Final = 4


class ModelError(Exception):
    """The model can not be used."""


def check_glb(data: bytes) -> None:
    """Raise a clear error for everything that is not a complete model."""
    model = _read_json(data)
    if any(
        "uri" in entry for name in ("buffers", "images") for entry in _all(model, name)
    ):
        raise ModelError(
            "The model needs other files. "
            "Export it as one .glb file with everything inside"
        )
    required = model.get("extensionsRequired", [])
    if not isinstance(required, list):
        raise _damaged()
    if unknown := sorted(set(map(str, required)) - EXTENSIONS):
        raise ModelError(
            f"The model uses {', '.join(unknown)[:200]}, which is not supported. "
            "Export it without compression"
        )
    count = _count_triangles(model)
    if count == 0:
        raise ModelError("There is nothing to see in this model")
    if count > MAX_TRIANGLES:
        raise ModelError(
            f"The model has {count} triangles. More than {MAX_TRIANGLES} are too slow"
        )


def _damaged() -> ModelError:
    return ModelError("This is not a .glb model, or it is damaged")


def _read_json(data: bytes) -> dict[str, Any]:
    if len(data) < 20:
        raise _damaged()
    head, version, length, size, kind = struct.unpack_from("<4sIII4s", data)
    if head != HEAD:
        raise _damaged()
    if version != 2:
        raise ModelError("The model has an old format. Export it as glTF version 2")
    if length > len(data) or kind != b"JSON" or size > min(length - 20, MAX_JSON_BYTES):
        raise _damaged()
    try:
        model = json.loads(data[20 : 20 + size])
    except (ValueError, RecursionError) as err:
        raise _damaged() from err
    if not isinstance(model, dict):
        raise _damaged()
    return model


def _all(model: dict[str, Any], name: str) -> list[dict[str, Any]]:
    """Return a list of the model where every entry is an object."""
    entries = model.get(name, [])
    if not isinstance(entries, list) or not all(isinstance(e, dict) for e in entries):
        raise _damaged()
    return entries


def _count_triangles(model: dict[str, Any]) -> int:
    accessors = _all(model, "accessors")

    def corners(primitive: Any) -> int:
        if not isinstance(primitive, dict) or primitive.get("mode", TRIANGLES) != 4:
            return 0
        attributes = primitive.get("attributes")
        position = attributes.get("POSITION") if isinstance(attributes, dict) else None
        accessor = _entry(accessors, primitive.get("indices", position))
        count = accessor.get("count") if accessor else None
        return count if isinstance(count, int) and count > 0 else 0

    sizes = []
    for mesh in _all(model, "meshes"):
        primitives = mesh.get("primitives", [])
        if not isinstance(primitives, list):
            raise _damaged()
        sizes.append(sum(corners(p) for p in primitives) // 3)
    # The same mesh can be there many times.
    meshes = [node.get("mesh") for node in _all(model, "nodes")]
    return sum(_entry(sizes, mesh) or 0 for mesh in meshes)


def _entry(entries: list[Any], index: Any) -> Any:
    if isinstance(index, int) and 0 <= index < len(entries):
        return entries[index]
    return None
