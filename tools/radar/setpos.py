"""Builds apps/hud/src/assets/radar-setpos from the setpos.gg minimaps (CC BY 4.0).

Usage: python3 tools/radar/setpos.py [commit]     (needs Pillow)

Single maps are copied, the two floors of Nuke and Vertigo are stacked into one
image so viewers see both at once. Prints the entries for SETPOS_CALIBRATION
(packages/shared/src/radar.ts) and SETPOS_CONTENT (radar/maps.ts).
"""
import io, json, sys, urllib.request
from pathlib import Path

from PIL import Image

COMMIT = sys.argv[1] if len(sys.argv) > 1 else '6176dd632803196da4ea1036b31217f655fb4631'
BASE = f'https://raw.githubusercontent.com/setposgg/cs2-minimaps/{COMMIT}/'
OUT = Path(__file__).resolve().parents[2] / 'apps/hud/src/assets/radar-setpos'
GAME_NAMES = {'cobblestone': 'de_cbble', 'office': 'cs_office', 'italy': 'cs_italy'}
# Train's upper drawing already contains the whole map, so only these two are stacked.
STACKED = ('nuke', 'vertigo')
SIZE, GAP, MARGIN = 1024, 8, 6


def fetch(path):
    with urllib.request.urlopen(BASE + path, timeout=30) as res:
        return res.read()


def picture(files, size='1024'):
    return Image.open(io.BytesIO(fetch(files['dark']['png'][size]))).convert('RGBA')


def content(image):
    return image.getchannel('A').point(lambda a: 255 if a > 40 else 0).getbbox()


OUT.mkdir(parents=True, exist_ok=True)
maps = json.loads(fetch('maps.json'))
calibration, origins = [], []
for slug, entry in maps.items():
    name = GAME_NAMES.get(slug, f'de_{slug}')
    c = entry['calibration']
    if slug in STACKED:
        floors = [picture(entry['files'], '2048'), picture(entry['lower']['files'], '2048')]
        boxes = [tuple(v / 2 for v in content(f)) for f in floors]
        height = sum(b[3] - b[1] for b in boxes)
        k = min(1, (SIZE - 2 * MARGIN - GAP) / height)
        image = Image.new('RGBA', (SIZE, SIZE))
        # Same x offset for both floors: they share one calibration.
        dx = round((SIZE - k * (boxes[0][0] + boxes[0][2])) / 2)
        top, offsets = MARGIN, []
        for floor, box in zip(floors, boxes):
            dy = round(top - k * box[1])
            side = round(SIZE * k)
            layer = Image.new('RGBA', (SIZE, SIZE))
            layer.paste(floor.resize((side, side), Image.LANCZOS), (dx, dy))
            image.alpha_composite(layer)
            offsets.append((side / SIZE, dx, dy))
            top += k * (box[3] - box[1]) + GAP
        image.save(OUT / f'setpos-{name.split("_", 1)[1]}.png', optimize=True)
        z = entry['lower']['belowZ']
        args = f"{c['posX']}, {c['posY']}, {c['scale']}"
        rows = [
            f"    {{ id: '{i}', ...overview({args}, {k:.6g}, {x}, {y}), {limit}: {z} }},"
            for i, limit, (k, x, y) in zip(('high', 'low'), ('minHeight', 'maxHeight'), offsets)
        ]
        calibration.append(f'  {name}: [\n' + '\n'.join(rows) + '\n  ],')
    else:
        raw = fetch(entry['files']['dark']['png']['1024'])
        (OUT / f'setpos-{name.split("_", 1)[1]}.png').write_bytes(raw)
        image = Image.open(io.BytesIO(raw)).convert('RGBA')
        calibration.append(f"  {name}: [{{ id: 'default', ...overview({c['posX']}, {c['posY']}, {c['scale']}) }}],")
    left, top = content(image)[:2]
    origins.append(f'  {name}: [{left}, {top}],')
print('\n'.join(calibration), '\n')
print('\n'.join(origins))
