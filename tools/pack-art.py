# Packs the rendered pictures into the small sprite sheets the game loads. usage: pack-art.py <art folder> <game folder>
import sys, json, glob, os, math
from PIL import Image, ImageDraw, ImageFilter
A, G = sys.argv[1:3]; I = os.path.join(G, 'img'); os.makedirs(I, exist_ok=True)
Z = 'islands speedway pirates toys newyork europe egypt canyon everest northpole japan australia safari dinos moon'.split()
P = sorted(glob.glob(f'{A}/plane-*.png')); s = Image.new('RGBA', (9 * 260, math.ceil(len(P) / 9) * 162), (0, 0, 0, 0))
for i, f in enumerate(P): s.alpha_composite(Image.open(f).convert('RGBA').resize((260, 162), Image.LANCZOS), (i % 9 * 260, i // 9 * 162))
s.save(f'{I}/planes.webp', quality=84, method=6)
T = sorted(glob.glob(f'{A}/track-*.png')); s = Image.new('RGB', (8 * 168, 4 * 126), (124, 207, 102))
for i, f in enumerate(T): s.paste(Image.open(f).convert('RGB').resize((168, 126), Image.LANCZOS), (i % 8 * 168, i // 8 * 126))
s.save(f'{I}/track.webp', quality=84, method=6); Image.open(f'{A}/build.png').convert('RGB').resize((640, 400), Image.LANCZOS).save(f'{I}/build.webp', quality=82, method=6)
L = []
for z in Z:
    for i, (k, n) in enumerate(json.load(open(f'{A}/stk-{z}.json'))): L.append((k, n, f'{A}/stk-{z}-{i:02d}.png'))
C = 10; R = math.ceil(len(L) / C); s = Image.new('RGB', (C * 176, R * 176))
for i, (k, n, f) in enumerate(L): s.paste(Image.open(f).convert('RGB').resize((176, 176), Image.LANCZOS), (i % C * 176, i // C * 176))
s.save(f'{I}/stickers.webp', quality=80, method=6)
open(os.path.join(G, 'js/stickers.js'), 'w').write('// Made by tools/pack-art.py: every landmark sticker, in sprite-sheet order.\nexport const STICKERS = ' + json.dumps([[k, n] for k, n, _ in L], ensure_ascii=False) + ';\n')
for z in Z: Image.open(f'{A}/zone-{z}.png').convert('RGB').resize((960, 600), Image.LANCZOS).save(f'{I}/zone-{z}.webp', quality=80, method=6)
# app icon: the jumbo jet in front of a big sun
N = 1024; ic = Image.new('RGB', (N, N)); d = ImageDraw.Draw(ic)
for y in range(N): t = y / N; d.line([(0, y), (N, y)], fill=tuple(int(a + (b - a) * t) for a, b in zip((22, 104, 214), (120, 208, 255))))
d.ellipse([190, 130, 834, 774], fill=(255, 209, 46)); d.ellipse([238, 178, 786, 726], fill=(255, 224, 110))
def cloud(x, y, k, c=(255, 255, 255)):
    for dx, dy, r in [(-150, 0, 80), (-60, -50, 105), (60, -30, 95), (150, 10, 75)]: d.ellipse([x + (dx - r) * k, y + (dy - r) * k, x + (dx + r) * k, y + (dy + r) * k], fill=c)
    d.rounded_rectangle([x - 225 * k, y, x + 220 * k, y + 85 * k], 42 * k, fill=c)
cloud(250, 850, 1.15); cloud(820, 900, 1.0)
pl = Image.open(P[0]).convert('RGBA'); w = 1010; pl = pl.resize((w, int(w * pl.height / pl.width)), Image.LANCZOS).rotate(8, Image.BICUBIC, expand=True); sh = Image.new('RGBA', pl.size, (8, 40, 110, 0)); sh.putalpha(pl.getchannel('A').filter(ImageFilter.GaussianBlur(14)).point(lambda v: int(v * .35)))
q = ic.convert('RGBA'); pos = (N // 2 - pl.width // 2, 470 - pl.height // 2); q.alpha_composite(sh.crop((max(0, -pos[0]), 0, sh.width, sh.height)), (max(0, pos[0]), pos[1] + 34)); q.alpha_composite(pl.crop((max(0, -pos[0]), 0, pl.width, pl.height)), (max(0, pos[0]), pos[1]))
q = q.convert('RGB')
for n in (512, 192, 180): q.resize((n, n), Image.LANCZOS).save(f'{I}/icon-{n}.png', optimize=True)
D = os.path.join(G, '../desktop'); os.makedirs(D, exist_ok=True); q.resize((256, 256), Image.LANCZOS).save(os.path.join(D, 'icon.ico'), sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
