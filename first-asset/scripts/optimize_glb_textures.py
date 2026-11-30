#!/usr/bin/env python3
"""Repack a GLB while converting opaque albedo PNGs to high-quality JPEGs."""

from __future__ import annotations

import argparse
import io
import json
import struct
from pathlib import Path

from PIL import Image


def align4(value: int) -> int:
    return (value + 3) & ~3


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path)
    parser.add_argument("--quality", type=int, default=90)
    args = parser.parse_args()

    glb = args.source.read_bytes()
    if glb[:4] != b"glTF" or struct.unpack_from("<I", glb, 4)[0] != 2:
        raise ValueError("Expected a glTF 2.0 binary file")

    json_length, json_type = struct.unpack_from("<II", glb, 12)
    if json_type != 0x4E4F534A:
        raise ValueError("Missing GLB JSON chunk")
    document = json.loads(glb[20 : 20 + json_length])

    binary_header = 20 + json_length
    binary_length, binary_type = struct.unpack_from("<II", glb, binary_header)
    if binary_type != 0x004E4942:
        raise ValueError("Missing GLB binary chunk")
    binary = glb[binary_header + 8 : binary_header + 8 + binary_length]

    albedo_images: set[int] = set()
    for material in document.get("materials", []):
        base_color = material.get("pbrMetallicRoughness", {}).get("baseColorTexture")
        if base_color is None:
            continue
        texture = document["textures"][base_color["index"]]
        albedo_images.add(texture["source"])

    replacements: dict[int, bytes] = {}
    for image_index in sorted(albedo_images):
        image = document["images"][image_index]
        view_index = image["bufferView"]
        view = document["bufferViews"][view_index]
        start = view.get("byteOffset", 0)
        source_bytes = binary[start : start + view["byteLength"]]
        texture = Image.open(io.BytesIO(source_bytes))
        if "A" in texture.mode:
            alpha_min, alpha_max = texture.getchannel("A").getextrema()
            if alpha_min != 255 or alpha_max != 255:
                continue
        output = io.BytesIO()
        texture.convert("RGB").save(
            output,
            format="JPEG",
            quality=args.quality,
            optimize=True,
            progressive=True,
            subsampling="4:4:4",
        )
        replacements[view_index] = output.getvalue()
        image["mimeType"] = "image/jpeg"

    packed = bytearray()
    views = document.get("bufferViews", [])
    for view_index in sorted(range(len(views)), key=lambda index: views[index].get("byteOffset", 0)):
        view = views[view_index]
        while len(packed) % 4:
            packed.append(0)
        source_start = view.get("byteOffset", 0)
        payload = replacements.get(
            view_index, binary[source_start : source_start + view["byteLength"]]
        )
        view["byteOffset"] = len(packed)
        view["byteLength"] = len(payload)
        packed.extend(payload)

    while len(packed) % 4:
        packed.append(0)
    document["buffers"][0]["byteLength"] = len(packed)

    json_bytes = json.dumps(document, separators=(",", ":"), ensure_ascii=False).encode()
    json_bytes += b" " * (align4(len(json_bytes)) - len(json_bytes))
    total_length = 12 + 8 + len(json_bytes) + 8 + len(packed)
    result = bytearray(struct.pack("<4sII", b"glTF", 2, total_length))
    result.extend(struct.pack("<II", len(json_bytes), 0x4E4F534A))
    result.extend(json_bytes)
    result.extend(struct.pack("<II", len(packed), 0x004E4942))
    result.extend(packed)
    args.destination.write_bytes(result)

    saved = len(glb) - len(result)
    print(f"Converted {len(replacements)} textures; saved {saved / 1024 / 1024:.1f} MiB")


if __name__ == "__main__":
    main()
