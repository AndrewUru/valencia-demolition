"""Locate tree crowns missing from OpenStreetMap in the Jardí del Túria and the plots around it.

Measures the PNOA orthophoto (CC BY 4.0, scne.es) and writes x, z, radius in the
frame of the complex. The picture itself is neither stored nor distributed.
Usage: python scripts/measure-trees.py <osm-extract.json> <output.json>
"""
import json, math, io, sys, urllib.request
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

EXTRACT, OUTPUT = sys.argv[1:3]
LON, LAT = -0.3538799528383934, 39.45668192433169
AXIS = (0.754709580222772, -0.6560590289905073)
RAD, E2 = math.pi / 180, 0.00669437999014
W = math.sqrt(1 - E2 * math.sin(LAT * RAD) ** 2)
KE, KN = RAD * 6378137 * math.cos(LAT * RAD) / W, RAD * 6378137 * (1 - E2) / W ** 3
PARKS = (143066564, 165275644, 171159528)
# Read off the orthophoto: grounds of the Oceanogràfic and the vacant plots to the south-east.
PLOTS = (
    ((536, -60), (552, -118), (640, -190), (760, -232), (872, -185), (884, -62), (742, 2), (590, 58), (558, 62), (540, 0)),
    ((470, 143), (520, 124), (640, 88), (760, 50), (898, 14), (898, 205), (760, 188), (620, 168), (520, 152)),
)
STEP = 0.3  # metres per pixel
X0, X1, Z0, Z1 = -450, 900, -500, 210


def place(n):
    e, k = (n['lon'] - LON) * KE, (n['lat'] - LAT) * KN
    return e * AXIS[0] + k * AXIS[1], e * AXIS[1] - k * AXIS[0]


def picture(x, z, half=170):
    """Square of the orthophoto, north up; returns pixels and a sampler of the frame."""
    e, k = x * AXIS[0] + z * AXIS[1], x * AXIS[1] - z * AXIS[0]
    r = half * 1.42
    box = (LAT + (k - r) / KN, LON + (e - r) / KE, LAT + (k + r) / KN, LON + (e + r) / KE)
    url = ('https://www.ign.es/wms-inspire/pnoa-ma?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=OI.OrthoimageCoverage'
           '&STYLES=&CRS=EPSG:4326&BBOX=%f,%f,%f,%f&WIDTH=1600&HEIGHT=1600&FORMAT=image/jpeg' % box)
    req = urllib.request.Request(url, headers={'User-Agent': 'reference-lookup/1.0'})
    img = Image.open(io.BytesIO(urllib.request.urlopen(req, timeout=60).read())).convert('RGB')
    s = 1600 / (2 * r)

    def pixel(u, v):
        a, b = x - half + u * STEP, z - half + v * STEP
        return 800 + (a * AXIS[0] + b * AXIS[1] - e) * s, 800 - (a * AXIS[1] - b * AXIS[0] - k) * s
    p, q, t = pixel(0, 0), pixel(1, 0), pixel(0, 1)
    n = round(2 * half / STEP)
    return img.transform((n, n), Image.AFFINE, (q[0] - p[0], t[0] - p[0], p[0], q[1] - p[1], t[1] - p[1], p[1]), Image.BILINEAR)


elements = json.load(open(EXTRACT, encoding='utf8'))['elements']
nodes = {e['id']: e for e in elements if e['type'] == 'node'}
ways = {e['id']: e for e in elements if e['type'] == 'way'}
ring = lambda i: [place(nodes[n]) for n in ways[i]['nodes'] if n in nodes]
size = (round((X1 - X0) / STEP), round((Z1 - Z0) / STEP))
photo = Image.new('RGB', size)
for x in range(X0 + 170, X1, 340):
    for z in range(Z1 - 170, Z0 - 170, -340):
        photo.paste(picture(x, z), (round((x - 170 - X0) / STEP), round((z - 170 - Z0) / STEP)))
if len(sys.argv) > 3:
    photo.save(sys.argv[3], quality=88)

mask = Image.new('L', size)
draw = ImageDraw.Draw(mask)
to = lambda p: ((p[0] - X0) / STEP, (p[1] - Z0) / STEP)
for i in PARKS:
    draw.polygon([to(p) for p in ring(i)], fill=1)
for plot in PLOTS:
    draw.polygon([to(p) for p in plot], fill=1)
water = [e['id'] for e in ways.values() if e.get('tags', {}).get('natural') == 'water']
islands = []
for e in elements:
    if e['type'] == 'relation' and e.get('tags', {}).get('natural') == 'water':
        for m in e['members']:
            if m['ref'] in ways:
                (water if m['role'] == 'outer' else islands).append(m['ref'])
for ids, value in ((water, 0), (islands, 1)):
    for i in ids:
        if len(ring(i)) > 2:
            draw.polygon([to(p) for p in ring(i)], fill=value)
for e in ways.values():
    if e.get('tags', {}).get('bridge') or e.get('tags', {}).get('man_made') == 'bridge':
        draw.line([to(p) for p in ring(e['id'])], fill=0, width=round(9 / STEP))
known = [place(e) for e in nodes.values() if e.get('tags', {}).get('natural') == 'tree']

soft = np.asarray(photo.filter(ImageFilter.GaussianBlur(1.6)), dtype=float)
r, g, b = soft[..., 0], soft[..., 1], soft[..., 2]
crown = (r + g + b < 265) & (g > r - 4) & (np.asarray(mask) > 0)
# Distance to the edge of the canopy by repeated erosion, in steps of one pixel.
depth, left = np.zeros(crown.shape), crown.copy()
while left.any():
    depth += left
    inner = left.copy()
    inner[1:] &= left[:-1]; inner[:-1] &= left[1:]; inner[:, 1:] &= left[:, :-1]; inner[:, :-1] &= left[:, 1:]
    left = inner
depth *= STEP
found = []
taken = np.zeros(crown.shape, bool)
order = np.argsort(-depth, axis=None)
yy, xx = np.ogrid[:crown.shape[0], :crown.shape[1]]
for (i, j) in zip(*np.unravel_index(order, crown.shape)):
    d = depth[i, j]
    if d < 1.2:
        break
    if taken[i, j]:
        continue
    radius = min(6.0, d * 1.25)
    x, z = X0 + j * STEP, Z0 + i * STEP
    k = int(radius * 1.55 / STEP)
    a, c = slice(max(0, i - k), i + k + 1), slice(max(0, j - k), j + k + 1)
    taken[a, c] |= (yy[a] - i) ** 2 + (xx[:, c] - j) ** 2 <= k * k
    if all((x - p) ** 2 + (z - q) ** 2 > max(3.5, radius * 0.9) ** 2 for p, q in known):
        found.append([round(x, 1), round(z, 1), round(radius, 1)])
json.dump({'source': 'Obra derivada de PNOA CC-BY 4.0 scne.es', 'trees': found}, open(OUTPUT, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print(len(found), 'crowns')
if len(sys.argv) > 3:
    draw = ImageDraw.Draw(photo)
    for x, z, q in found:
        u, v = to((x, z)); q /= STEP
        draw.ellipse((u - q, v - q, u + q, v + q), outline=(255, 0, 255), width=2)
    photo.save(sys.argv[3], quality=85)
