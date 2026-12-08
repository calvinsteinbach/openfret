"""Zeichnet das App-Symbol (Griffbrett mit drei Fingerpunkten, eckig) als SVG und PNG."""
import os
from PIL import Image, ImageDraw
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public')
BG, FG, AC = '#111213', '#f2f2f2', '#f39a3d'

def shapes(s):
    u = s / 100
    out = [('rect', (0, 0, s, s), BG)]
    x0, x1, y0, y1 = 24 * u, 76 * u, 20 * u, 82 * u
    out.append(('rect', (x0 - 1 * u, y0 - 5 * u, x1 + 1 * u, y0), FG))  # Sattel
    for i in range(6):
        x = x0 + i * (x1 - x0) / 5
        out.append(('rect', (x - 0.9 * u, y0, x + 0.9 * u, y1), FG))
    for r in range(1, 5):
        y = y0 + r * (y1 - y0) / 4
        out.append(('rect', (x0, y - 0.7 * u, x1, y + 0.7 * u), FG))
    for si, fr in ((1, 3), (2, 2), (4, 1)):  # C-Dur-Form
        x = x0 + si * (x1 - x0) / 5; y = y0 + (fr - 0.5) * (y1 - y0) / 4
        out.append(('rect', (x - 5.5 * u, y - 5.5 * u, x + 5.5 * u, y + 5.5 * u), AC))
    return out

def png(size, name):
    im = Image.new('RGB', (size, size)); d = ImageDraw.Draw(im)
    for _, box, col in shapes(size): d.rectangle([round(v) for v in box], fill=col)
    im.save(os.path.join(PUB, name))

def svg():
    parts = [f'<rect x="{b[0]:.1f}" y="{b[1]:.1f}" width="{b[2]-b[0]:.1f}" height="{b[3]-b[1]:.1f}" fill="{c}"/>' for _, b, c in shapes(100)]
    open(os.path.join(PUB, 'icon.svg'), 'w').write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' + ''.join(parts) + '</svg>\n')

if __name__ == '__main__':
    for s, n in ((180, 'icon-180.png'), (192, 'icon-192.png'), (512, 'icon-512.png')): png(s, n)
    svg(); print('Symbole fertig')
