"""Zeichnet das OpenFret-Logo: ein Gitarren-Schalloch als „O“.
Zwei Ringe (Rosette), im dunklen Loch sechs Saiten.

  python3 tools/make_icons.py           schreibt public/icon.svg und gibt das Logo für die App aus (app_logo)
  python3 tools/make_icons.py --png     erzeugt zusätzlich icon-180/192/512.png (braucht Playwright mit Chromium)

Homescreen-Symbol schwarz-weiß (wie OpenBite), in der App wird das Logo über CSS-Klassen in der Akzentfarbe gefärbt."""
import math, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public')
BG, FG = '#111213', '#f2f2f2'
C, HOLE = 256, 125  # Mitte und Radius des Lochs (Innenkante des Hauptrings)


def parts():
    """Liefert (Klasse, SVG-Element) für jede Form. Klassen: dk = Ringe, gz = Saiten."""
    out = [('dk', f'<circle cx="{C}" cy="{C}" r="196" fill="none" stroke-width="10"/>'),   # Außenring
           ('dk', f'<circle cx="{C}" cy="{C}" r="140" fill="none" stroke-width="30"/>')]   # Hauptring
    for i in range(6):  # sechs Saiten, nur über dem Loch
        x = C + (i - 2.5) * 24
        out.append(('gz', f'<rect x="{x - 2.5:.1f}" y="{C - HOLE}" width="5" height="{2 * HOLE}" clip-path="url(#ofHole)"/>'))
    return out


CLIP = f'<defs><clipPath id="ofHole"><circle cx="{C}" cy="{C}" r="{HOLE}"/></clipPath></defs>'


def icon_svg():
    body = ''.join(e.replace('/>', f' fill="{FG}"/>') if e.startswith('<rect') else e.replace('/>', f' stroke="{FG}"/>') for _, e in parts())
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">{CLIP}<rect width="512" height="512" fill="{BG}"/>{body}</svg>\n'


def app_logo():
    """Logo ohne Hintergrund für die App (Abschluss unter „Mehr“), Farben kommen aus style.css (.alogo .dk/.gz)."""
    body = ''.join(e.replace('<', f'<', 1).replace(' ', f' class="{k}" ', 1) for k, e in parts())
    return f'<svg class="alogo" viewBox="52 52 408 408" aria-hidden="true">{CLIP}{body}</svg>'


def pngs():
    from playwright.sync_api import sync_playwright
    svg = open(os.path.join(PUB, 'icon.svg')).read()
    with sync_playwright() as p:
        b = p.chromium.launch()
        for size in (180, 192, 512):
            pg = b.new_page(viewport={'width': size, 'height': size})
            pg.set_content(f'<html><body style="margin:0">{svg.replace("<svg ", f"<svg width={size} height={size} ", 1)}</body></html>')
            pg.screenshot(path=os.path.join(PUB, f'icon-{size}.png'))
        b.close()


if __name__ == '__main__':
    open(os.path.join(PUB, 'icon.svg'), 'w').write(icon_svg())
    if '--png' in sys.argv: pngs()
    print(app_logo())
