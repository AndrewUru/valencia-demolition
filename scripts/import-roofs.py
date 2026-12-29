"""Measure roof colours and build a small roof-only atlas from the official PNOA WMS.

Requires Python, Pillow and numpy. Original imagery stays in the external cache.
Run with --offline to reproduce the output from that cache without network access.
The atlas describes plan-view appearance, not roof slopes or building heights.
"""
import argparse
import base64
from concurrent.futures import ThreadPoolExecutor, as_completed
import hashlib
import io
import json
import math
from pathlib import Path
import tempfile
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SERVICE = "https://www.ign.es/wms-inspire/pnoa-ma"
LAYER = "OI.OrthoimageCoverage"
CELL, INTERIOR, SIZE = 13, 11, 2048
HEADERS = {"User-Agent": "ValenciaDemolition/0.4 (PNOA roof measurements)"}


def geometry_key(height, ring):
    """Same non-security identity check as src/geo/roofs.ts; rejects stale matches."""
    h = 2166136261
    for v in [round(height * 2), len(ring), *[round(v * 5) for p in ring for v in p]]:
        h = ((h ^ (v & 0xFFFFFFFF)) * 16777619) & 0xFFFFFFFF
    return h


def blocks_from(packed):
    data, at, x, z = base64.b64decode(packed), 0, 0, 0

    def count():
        nonlocal at
        n, k = 0, 1
        while True:
            b = data[at]
            at += 1
            n += (b & 127) * k
            if b <= 127:
                return n
            k *= 128

    blocks = []
    while at < len(data):
        height, ring = count() / 2, []
        for _ in range(count()):
            dx, dz = count(), count()
            x += -(dx + 1) // 2 if dx & 1 else dx // 2
            z += -(dz + 1) // 2 if dz & 1 else dz // 2
            ring.append([x / 5, z / 5])
        blocks.append(dict(height=height, ring=ring, key=geometry_key(height, ring)))
    return blocks


def transforms(arts):
    lon, lat = arts["center"]
    rad = math.pi / 180
    w = math.sqrt(1 - .00669437999014 * math.sin(lat * rad) ** 2)
    east = rad * 6378137 * math.cos(lat * rad) / w
    north = rad * 6378137 * (1 - .00669437999014) / w ** 3
    c, s = math.cos(arts["axis"] * rad), math.sin(arts["axis"] * rad)

    def mercator(x, z):
        u = lon + (x * c - z * s) / east
        v = lat - (x * s + z * c) / north
        return u * rad * 6378137, np.log(np.tan(math.pi / 4 + v * rad / 2)) * 6378137

    return mercator


def fetch(url, cache, offline=False):
    path = cache / (hashlib.sha256(url.encode()).hexdigest()[:24] + ".bin")
    if path.exists():
        return path.read_bytes()
    if offline:
        raise RuntimeError("Missing cached PNOA response: " + url)
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=HEADERS), timeout=55) as response:
                data = response.read()
            temporary = path.with_suffix(".part")
            temporary.write_bytes(data)
            temporary.replace(path)
            return data
        except Exception:
            if attempt == 2:
                raise
            time.sleep(1 + attempt)


def roof_pixels(image, pixel_ring):
    xs, ys = zip(*pixel_ring)
    box = (max(0, math.floor(min(xs))), max(0, math.floor(min(ys))),
           min(image.width, math.ceil(max(xs)) + 1), min(image.height, math.ceil(max(ys)) + 1))
    mask = Image.new("L", (box[2] - box[0], box[3] - box[1]))
    ImageDraw.Draw(mask).polygon([(x - box[0], y - box[1]) for x, y in pixel_ring], fill=255)
    # Avoid facade edges, trees and the darkest shadows when measuring the base colour.
    inside = np.asarray(mask.filter(ImageFilter.MinFilter(3))) > 0
    rgb = np.asarray(image.crop(box), dtype=np.float32)
    light = rgb @ np.array([.2126, .7152, .0722])
    green = (rgb[:, :, 1] > rgb[:, :, 0] * 1.08) & (rgb[:, :, 1] > rgb[:, :, 2] * 1.08)
    keep = inside & ~green & (light > 45) & (light < 240)
    if keep.sum() < 12 or keep.sum() < inside.sum() * .25:
        return None
    pixels = rgb[keep]
    colour = np.median(pixels, axis=0).astype(np.uint8)
    quality = min(100, round(float(keep.sum()) / max(1, int(inside.sum())) * 100))
    return colour, quality, box, keep


def measure_tile(key, members, blocks, mercator, cache, offline):
    ring_points = [p for i in members for p in blocks[i]["ring"]]
    # A north-up request bounding every roof in this group; nothing is clipped at tile seams.
    mx, my = mercator(np.array([p[0] for p in ring_points]), np.array([p[1] for p in ring_points]))
    box = [float(mx.min() - 12), float(my.min() - 12), float(mx.max() + 12), float(my.max() + 12)]
    width = height = 2048
    params = dict(SERVICE="WMS", VERSION="1.3.0", REQUEST="GetMap", LAYERS=LAYER, STYLES="",
                  CRS="EPSG:3857", BBOX=",".join(f"{v:.3f}" for v in box), WIDTH=width, HEIGHT=height, FORMAT="image/jpeg")
    url = SERVICE + "?" + urllib.parse.urlencode(params)
    try:
        raw = fetch(url, cache, offline)
    except Exception:
        # Some server mosaics fail at 2048 px. A smaller official WMS response is sufficient here.
        width = height = 1024
        params.update(WIDTH=width, HEIGHT=height)
        url = SERVICE + "?" + urllib.parse.urlencode(params)
        raw = fetch(url, cache, offline)
    image = Image.open(io.BytesIO(raw)).convert("RGB")
    if image.size != (width, height):
        raise ValueError("Unexpected PNOA image dimensions")
    image_pixels = np.asarray(image)

    def pixel(x, z):
        u, v = mercator(x, z)
        return (u - box[0]) / (box[2] - box[0]) * width, (box[3] - v) / (box[3] - box[1]) * height

    info_params = {**params, "REQUEST": "GetFeatureInfo", "LAYERS": "OI.MosaicElement", "QUERY_LAYERS": "OI.MosaicElement",
                   "INFO_FORMAT": "application/json", "I": width // 2, "J": height // 2, "FEATURE_COUNT": 5}
    info_url = SERVICE + "?" + urllib.parse.urlencode(info_params)
    info = json.loads(fetch(info_url, cache, offline))
    dates = sorted({str(f["properties"]["Fecha"]) for f in info.get("features", []) if f.get("properties", {}).get("Fecha")})
    results = []
    for i in members:
        block = blocks[i]
        xs, zs = zip(*block["ring"])
        px, py = pixel(np.array(xs), np.array(zs))
        measured = roof_pixels(image, list(zip(px, py)))
        if measured is None:
            continue
        colour, quality, crop, keep = measured
        # 11 x 11 samples encode this roof's actual plan-view pattern in a single shared atlas.
        xx, zz = np.meshgrid(np.linspace(min(xs), max(xs), INTERIOR), np.linspace(min(zs), max(zs), INTERIOR))
        u, v = pixel(xx, zz)
        u, v = np.clip(u.astype(int), 0, width - 1), np.clip(v.astype(int), 0, height - 1)
        source = image_pixels[v, u].copy()
        cu, cv = np.clip(u - crop[0], 0, keep.shape[1] - 1), np.clip(v - crop[1], 0, keep.shape[0] - 1)
        source[~keep[cv, cu]] = colour
        # Repeat edge texels into a one-pixel gutter; rendering uses linear filtering without mipmaps.
        padded = np.pad(source, ((1, 1), (1, 1), (0, 0)), mode="edge")
        rgb = int(colour[0]) * 65536 + int(colour[1]) * 256 + int(colour[2])
        results.append((i, [block["key"], rgb, i, quality], Image.fromarray(padded)))
    return results, dict(cell=list(key), dates=dates, map=url, mosaic=info_url)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--city", default="src/geo/city.json")
    parser.add_argument("--arts", default="src/geo/arts.json")
    parser.add_argument("--output", default="src/geo/roofs.json")
    parser.add_argument("--cache", default=str(Path(tempfile.gettempdir()) / "valencia-pnoa-roofs"))
    parser.add_argument("--retrieved", required=True, help="Date of this extraction, YYYY-MM-DD")
    parser.add_argument("--offline", action="store_true")
    parser.add_argument("--preview", help="Optional atlas JPEG for inspection")
    args = parser.parse_args()
    cache = Path(args.cache)
    cache.mkdir(parents=True, exist_ok=True)
    city_text = Path(args.city).read_text(encoding="utf-8")
    city, arts = json.loads(city_text), json.loads(Path(args.arts).read_text(encoding="utf-8"))
    blocks = blocks_from(city["blocks"])
    columns = SIZE // CELL
    if len(blocks) > columns ** 2:
        raise ValueError("Roof atlas capacity exceeded; choose a different atlas budget")
    identities = {}
    for block in blocks:
        previous = identities.get(block["key"])
        if previous and (previous["ring"] != block["ring"] or previous["height"] != block["height"]):
            raise ValueError("Roof geometry identity collision; refusing ambiguous matches")
        identities[block["key"]] = block
    capabilities_url = SERVICE + "?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetCapabilities"
    capabilities = fetch(capabilities_url, cache, args.offline)
    root = ET.fromstring(capabilities)
    constraints = [e.text for e in root.iter() if e.tag.split("}")[-1] == "AccessConstraints"]
    if not any("CC BY 4.0" in (c or "") for c in constraints):
        raise ValueError("The service licence has changed: review it before importing")
    groups = {}
    seen = set()
    for i, block in enumerate(blocks):
        if block["key"] in seen:
            continue
        seen.add(block["key"])
        xs, zs = zip(*block["ring"])
        key = (math.floor((min(xs) + max(xs)) / 2000), math.floor((min(zs) + max(zs)) / 2000))
        groups.setdefault(key, []).append(i)
    atlas = Image.new("RGB", (SIZE, SIZE), (150, 140, 123))
    records, tiles = [], []
    mercator = transforms(arts)
    with ThreadPoolExecutor(max_workers=2) as pool:
        jobs = {pool.submit(measure_tile, k, v, blocks, mercator, cache, args.offline): k for k, v in sorted(groups.items())}
        for done, job in enumerate(as_completed(jobs), 1):
            try:
                results, metadata = job.result()
            except Exception as error:
                if args.offline:
                    raise
                # Keep the procedural roof where a region could not be retrieved.
                tiles.append(dict(cell=list(jobs[job]), dates=[], error=str(error)))
                print(f"PNOA {done}/{len(jobs)} regions; unavailable {jobs[job]}: {error}", flush=True)
                continue
            tiles.append(metadata)
            for i, record, patch in results:
                records.append(record)
                atlas.paste(patch, ((i % columns) * CELL, (i // columns) * CELL))
            print(f"PNOA {done}/{len(jobs)} regions; {len(records)} measured roofs", flush=True)
    if len(records) < len(blocks) * .8:
        raise ValueError("Insufficient usable imagery; existing roof data was not replaced")
    encoded = io.BytesIO()
    atlas.save(encoded, "JPEG", quality=76, subsampling=0, optimize=True)
    dates = sorted({d for t in tiles for d in t["dates"]})
    date_label = ", ".join(dates) if dates else "fecha de vuelo no identificada"
    output = dict(version=1, source=f"Obra derivada de PNOA {date_label} CC-BY 4.0 scne.es",
                  licence="https://creativecommons.org/licenses/by/4.0/", service=SERVICE, layer=LAYER,
                  conditions="https://www.ign.es/resources/licencia/Condiciones_licenciaUso_IGN.pdf",
                  retrieved=args.retrieved, dates=dates, constraints=constraints,
                  citySha256=hashlib.sha256(city_text.encode()).hexdigest(),
                  method="OSM footprints; interior colour median; 11x11 plan-view samples; shadows and green pixels rejected. No height or slope inference.",
                  records=sorted(records, key=lambda r: r[2]), tiles=sorted(tiles, key=lambda t: t["cell"]),
                  atlas=dict(size=SIZE, cell=CELL, columns=columns, interior=INTERIOR,
                             image="data:image/jpeg;base64," + base64.b64encode(encoded.getvalue()).decode()))
    path = Path(args.output)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(output, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    temporary.replace(path)
    if args.preview:
        atlas.save(args.preview, quality=90)
    print(f"Saved {path}: {len(records)}/{len(blocks)} roofs, {path.stat().st_size} bytes, dates {dates}")


if __name__ == "__main__":
    main()
