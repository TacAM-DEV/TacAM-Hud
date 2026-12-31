# Copies the team logos named in cs2-scenes.json out of the local CS2 installation into media/logos (git-ignored).
# usage: python3 cs2-logos.py "<...>/Counter-Strike Global Offensive/game/csgo"
import json, os, struct, sys
here = os.path.dirname(os.path.abspath(__file__))
game = sys.argv[1]
target = os.path.join(here, 'media', 'logos')
os.makedirs(target, exist_ok=True)
wanted = {t['logo'] for t in json.load(open(os.path.join(here, 'cs2-scenes.json'), encoding='utf-8'))['teams'].values() if 'logo' in t}
with open(os.path.join(game, 'pak01_dir.vpk'), 'rb') as f:
    tree = f.read(struct.unpack('<7I', f.read(28))[2])
pos = 0
def text():
    global pos
    end = tree.index(b'\0', pos)
    value, pos = tree[pos:end].decode('utf-8', 'replace'), end + 1
    return value
while ext := text():
    while folder := text():
        while name := text():
            _, preload, archive, offset, length, _ = struct.unpack_from('<IHHIIH', tree, pos)
            data = tree[pos + 18:pos + 18 + preload]
            pos += 18 + preload
            if ext == 'vsvg_c' and folder.endswith('tournaments/teams') and name in wanted:
                with open(os.path.join(game, f'pak01_{archive:03d}.vpk'), 'rb') as pak:
                    pak.seek(offset)
                    data += pak.read(length)
                svg = data[data.index(b'<svg'):data.rindex(b'</svg>') + 6]
                open(os.path.join(target, f'{name}.svg'), 'wb').write(svg)
                print(name)
