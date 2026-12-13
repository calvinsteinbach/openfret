"""Rendert das Stimmpedal mit Blender (Cycles) zu Bildern für die App.

Aufruf: blender -b -P tools/render_pedal.py -- [Arbeitsordner] [Samples]
Die Maße (Pixel im Pedalbild) stehen in src/features/tuner/device-layout.json und gelten für Blender und App.
Ausgabe (WebP) nach public/tuner/:
  body.webp            ganzes Pedal (Polyphonic-Titel, Regler auf POLY, Fußschalter oben, LEDs aus, Fenster leer)
  title-chromatic.webp Ausschnitt mit dem Titel "Chromatic Tuner"
  knob-<i>.webp        Ausschnitt um den Drehregler in 5°-Schritten, i = 0 (POLY) .. n-1 (CHROM), Licht bleibt fest
  foot-mic.webp, foot-tuning.webp  Ausschnitte mit gedrücktem Fußschalter (Mikrofon, Stimmung)
  button-down.webp     Ausschnitt mit gedrücktem Taster (Nadel/Strobe)
  led-mic.webp, led-needle.webp, led-strobe.webp  Ausschnitte mit leuchtender LED
  glass.webp           nur der Spiegelreflex des Displayglases (additiv über die LEDs zu legen)
Alle Ausschnitte haben weich auslaufende Ränder und werden in der App deckungsgleich über body.webp gelegt.
"""
import bpy, bmesh, json, math, os, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
L = json.load(open(os.path.join(ROOT, 'src/features/tuner/device-layout.json')))
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
WORK = args[0] if args else os.path.join(ROOT, 'build', 'pedal')
SAMPLES = int(args[1]) if len(args) > 1 else 384
PUB = os.path.join(ROOT, 'public', 'tuner')
os.makedirs(WORK, exist_ok=True)
os.makedirs(PUB, exist_ok=True)

IW, IH = L['image']
K = 1e-4  # 1 Bildpixel = 0,1 mm, das Gehäuse ist 74 mm breit
X = lambda p: (p - IW / 2) * K
Y = lambda p: (IH / 2 - p) * K
FONT_B = '/usr/share/fonts/noto/NotoSans-Bold.ttf'
FONT_K = '/usr/share/fonts/noto/NotoSans-Black.ttf'
FONT_BI = '/usr/share/fonts/noto/NotoSans-BlackItalic.ttf'

Z_SHELL = 0.036      # Oberseite des Gussgehäuses
Z_PANEL = 0.0405     # Oberseite der schwarzen Frontplatte
Z_LCD = 0.0368       # Boden des Anzeigefensters
Z_PEDAL = 0.046      # Oberseite des Fußschalters

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
col = sc.collection


# ---------------------------------------------------------------- Geometrie
def ring(rect, r, z, n=10):
    """Abgerundetes Rechteck (Pixel) als Punktfolge gegen den Uhrzeigersinn, Weltkoordinaten."""
    x0, y0, x1, y1 = X(rect[0]), Y(rect[3]), X(rect[2]), Y(rect[1])
    r = r * K
    pts = []
    for cx, cy, a0 in ((x1 - r, y1 - r, 0), (x0 + r, y1 - r, 90), (x0 + r, y0 + r, 180), (x1 - r, y0 + r, 270)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a), z))
    return pts


def grow(rect, d):
    return [rect[0] - d, rect[1] - d, rect[2] + d, rect[3] + d]


def verts(bm, pts):
    return [bm.verts.new(p) for p in pts]


def bridge(bm, a, b):
    n = len(a)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((a[i], a[j], b[j], b[i]))


def finish(name, bm, material, bevel=None, smooth=True, parent=None):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    col.objects.link(ob)
    if isinstance(material, list):
        for m in material: me.materials.append(m)
    elif material: me.materials.append(material)
    if smooth:
        for p in me.polygons: p.use_smooth = True
    if bevel:
        w, seg = bevel[:2]
        bv = ob.modifiers.new('bevel', 'BEVEL')
        bv.width = w; bv.segments = seg; bv.limit_method = 'ANGLE'; bv.angle_limit = math.radians(bevel[2] if len(bevel) > 2 else 30)
        bv.harden_normals = True
    if parent: ob.parent = parent
    return ob


def slab(name, rect, r, z0, z1, material, bevel=None, n=12, parent=None, smooth=True):
    bm = bmesh.new()
    top = verts(bm, ring(rect, r, z1, n)); bot = verts(bm, ring(rect, r, z0, n))
    bridge(bm, bot, top)
    bm.faces.new(top); bm.faces.new(list(reversed(bot)))
    return finish(name, bm, material, bevel, smooth=smooth, parent=parent)


def frame(name, rect_out, r_out, rect_in, r_in, z0, z1, material, bevel=None, chamfer=None, n=12):
    """Platte mit Ausschnitt; chamfer = (Breite px, Tiefe m): schräge Lünette in den Ausschnitt hinein."""
    bm = bmesh.new()
    ob_ = verts(bm, ring(rect_out, r_out, z0, n)); ot = verts(bm, ring(rect_out, r_out, z1, n))
    if chamfer:
        cw, cd = chamfer
        it = verts(bm, ring(grow(rect_in, cw), r_in + cw, z1, n))
        im = verts(bm, ring(rect_in, r_in, z1 - cd, n))
        ib = verts(bm, ring(rect_in, r_in, z0, n))
        bridge(bm, ob_, ot); bridge(bm, ot, it); bridge(bm, it, im); bridge(bm, im, ib); bridge(bm, ib, ob_)
    else:
        it = verts(bm, ring(rect_in, r_in, z1, n)); ib = verts(bm, ring(rect_in, r_in, z0, n))
        bridge(bm, ob_, ot); bridge(bm, ot, it); bridge(bm, it, ib); bridge(bm, ib, ob_)
    return finish(name, bm, material, bevel)


def cylinder(name, cx, cy, r, z0, z1, material, n=64, bevel=None, teeth=0, tooth=0.0):
    bm = bmesh.new()
    def circ(z, rr):
        pts = []
        for i in range(n):
            a = 2 * math.pi * i / n
            k = rr * (1 - tooth * (0.5 + 0.5 * math.cos(a * teeth))) if teeth else rr
            pts.append((X(cx) + k * K * math.cos(a), Y(cy) + k * K * math.sin(a), z))
        return verts(bm, pts)
    b = circ(z0, r); t = circ(z1, r)
    bridge(bm, b, t); bm.faces.new(t); bm.faces.new(list(reversed(b)))
    return finish(name, bm, material, bevel)


# ---------------------------------------------------------------- Materialien
def node(nt, kind, **inputs):
    n = nt.nodes.new(kind)
    for k, v in inputs.items():
        if k in n.inputs: n.inputs[k].default_value = v
        else: setattr(n, k, v)
    return n


def principled(name, color, rough, metallic=0.0, coat=0.0, coat_rough=0.05, spec=0.5, **extra):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metallic
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = coat_rough
    b.inputs['Specular IOR Level'].default_value = spec
    for k, v in extra.items(): b.inputs[k].default_value = v
    return m


def bump(m, scale, strength, distance=0.0001, targets=('Normal',), detail=2.0, kind='noise', stretch=(1, 1, 1), rough_range=None):
    """Feine Struktur über die Normale: Orangenhaut, Gummikorn, Bürstung."""
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = node(nt, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    if kind == 'voronoi':
        tx = node(nt, 'ShaderNodeTexVoronoi', Scale=scale); out = tx.outputs['Distance']
    else:
        tx = node(nt, 'ShaderNodeTexNoise', Scale=scale, Detail=detail, Roughness=0.55); out = tx.outputs['Fac']
    nt.links.new(mp.outputs['Vector'], tx.inputs['Vector'])
    bp = node(nt, 'ShaderNodeBump', Strength=strength, Distance=distance)
    nt.links.new(out, bp.inputs['Height'])
    for t in targets: nt.links.new(bp.outputs['Normal'], b.inputs[t])
    if rough_range:
        mr = node(nt, 'ShaderNodeMapRange'); mr.inputs['To Min'].default_value, mr.inputs['To Max'].default_value = rough_range
        nt.links.new(out, mr.inputs['Value']); nt.links.new(mr.outputs['Result'], b.inputs['Roughness'])
    return bp


def radial_brushed(name):
    """Alu, konzentrisch gedreht: Bürstrillen als Ringe um die Knopfachse."""
    m = principled(name, (0.78, 0.79, 0.80), 0.22, metallic=1.0)
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = node(nt, 'ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['Object'], sep.inputs[0])
    cx = node(nt, 'ShaderNodeCombineXYZ'); nt.links.new(sep.outputs['X'], cx.inputs['X']); nt.links.new(sep.outputs['Y'], cx.inputs['Y'])
    ln = node(nt, 'ShaderNodeVectorMath', operation='LENGTH'); nt.links.new(cx.outputs[0], ln.inputs[0])
    nz = node(nt, 'ShaderNodeTexNoise', noise_dimensions='1D', Scale=9000.0, Detail=6.0)
    nt.links.new(ln.outputs['Value'], nz.inputs['W'])
    bp = node(nt, 'ShaderNodeBump', Strength=0.35, Distance=0.00005)
    nt.links.new(nz.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    b.inputs['Anisotropic'].default_value = 0.7
    # Anisotropie tangential: Tangente um die Z-Achse
    tg = nt.nodes.new('ShaderNodeTangent'); tg.direction_type = 'RADIAL'; tg.axis = 'Z'
    nt.links.new(tg.outputs['Tangent'], b.inputs['Tangent'])
    return m


paint = principled('paint', (0.80, 0.80, 0.775), 0.32, coat=1.0, coat_rough=0.07, spec=0.5)
bump(paint, 1600.0, 0.10, 0.00012, targets=('Coat Normal',), detail=1.5)        # Orangenhaut im Klarlack
bump(paint, 9000.0, 0.04, 0.00003, targets=('Normal',), detail=3.0)
panel_mat = principled('panel', (0.012, 0.012, 0.013), 0.38, coat=0.6, coat_rough=0.12)
bump(panel_mat, 1400.0, 0.08, 0.0001, targets=('Coat Normal',), detail=1.5)
def smudge(m, lo, hi, scale=90.0, inp='Coat Roughness'):
    """Großflächige Rauheitsschwankung: Fingerabdrücke und Wischspuren, sichtbar nur im Glanz."""
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord'); nz = node(nt, 'ShaderNodeTexNoise', Scale=scale, Detail=5.0, Roughness=0.6)
    nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
    mr = node(nt, 'ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 0.35; mr.inputs['From Max'].default_value = 0.7
    mr.inputs['To Min'].default_value = lo; mr.inputs['To Max'].default_value = hi
    nt.links.new(nz.outputs['Fac'], mr.inputs['Value']); nt.links.new(mr.outputs['Result'], b.inputs[inp])
smudge(panel_mat, 0.08, 0.3)
smudge(paint, 0.05, 0.16, scale=60.0)
lcd = principled('lcd', (0.0015, 0.0015, 0.0018), 0.9, spec=0.02)
bezel_mat = principled('bezel', (0.02, 0.02, 0.022), 0.28, spec=0.6)
bump(bezel_mat, 6000.0, 0.05, 0.00003)
ink_w = principled('ink_white', (0.80, 0.80, 0.78), 0.55)
ink_r = principled('ink_red', (0.80, 0.03, 0.008), 0.45)
ink_d = principled('ink_dark', (0.025, 0.025, 0.027), 0.5)
rubber = principled('rubber', (0.03, 0.03, 0.031), 0.8, spec=0.3)
bump(rubber, 5200.0, 0.35, 0.00006, detail=4.0, rough_range=(0.68, 0.9))
rubber2 = principled('rubber2', (0.034, 0.034, 0.035), 0.5, spec=0.45)
bump(rubber2, 5200.0, 0.15, 0.00004, detail=3.0)
nickel = principled('nickel', (0.80, 0.80, 0.78), 0.18, metallic=1.0)
bump(nickel, 3000.0, 0.06, 0.00003)
steel = principled('steel', (0.62, 0.63, 0.65), 0.3, metallic=1.0)
bump(steel, 4000.0, 0.08, 0.00003)
knob_side = principled('knob_side', (0.72, 0.73, 0.75), 0.3, metallic=1.0)
knob_top = radial_brushed('knob_top')
black_plastic = principled('black_plastic', (0.01, 0.01, 0.011), 0.42, spec=0.5)
bump(black_plastic, 8000.0, 0.08, 0.00002)


def led_mat(name, color):
    m = principled(name, color, 0.08, spec=0.5, **{'Transmission Weight': 0.85, 'Emission Color': (*color, 1), 'Emission Strength': 0.0})
    return m


led_red = led_mat('led_red', (1.0, 0.05, 0.02))
led_green = led_mat('led_green', (0.08, 1.0, 0.12))


# ---------------------------------------------------------------- Pedal
def text(body, size_px, x_px, y_px, z, material, font=FONT_B, align='CENTER', spacing=1.0, extrude=0.0, bevel=0.0, parent=None):
    c = bpy.data.curves.new('t', 'FONT'); c.body = body; c.size = size_px * K
    c.font = bpy.data.fonts.load(font); c.align_x = align; c.align_y = 'CENTER'
    c.space_character = spacing; c.extrude = extrude; c.bevel_depth = bevel; c.bevel_resolution = 3
    ob = bpy.data.objects.new('t_' + body, c); ob.location = (X(x_px), Y(y_px), z)
    c.materials.append(material); col.objects.link(ob)
    if parent:
        mw = ob.matrix_world.copy(); ob.parent = parent; ob.matrix_parent_inverse = parent.matrix_world.inverted()
    return ob


def tri(x_px, y_px, s_px, z, material):
    bm = bmesh.new()
    v = verts(bm, [(X(x_px - s_px), Y(y_px), z), (X(x_px + s_px * 0.8), Y(y_px - s_px * 0.8), z), (X(x_px + s_px * 0.8), Y(y_px + s_px * 0.8), z)])
    bm.faces.new(v)
    return finish('arrow', bm, material, smooth=False)


body_r = L['body']
# Gussgehäuse: Wanne mit stark gerundeter Oberkante
shell = slab('shell', body_r, 64, 0.0, Z_SHELL, paint, bevel=(0.0042, 12, 30), n=16)
# schwarze Frontplatte mit Fenster und schräger Lünette
P = L['panel']; Wn = L['window']; BZ = L['bezel']
panel = frame('panel', P, 34, Wn, 16, Z_SHELL - 0.0005, Z_PANEL, panel_mat, bevel=(0.0006, 4, 25), chamfer=(BZ, 0.0032))
bez = frame('bezel', grow(Wn, BZ + 1), 16 + BZ + 1, Wn, 16, Z_PANEL - 0.0036, Z_PANEL - 0.00005, bezel_mat, chamfer=(BZ, 0.0032))
bez.hide_render = True  # die Lünette ist Teil der Platte; separater Rahmen nur zur Kontrolle
slab('lcd', grow(Wn, 2), 18, Z_LCD - 0.001, Z_LCD, lcd, smooth=False)
# Glas (nur im Glasdurchgang sichtbar)
glass = slab('glass', grow(Wn, BZ), 16 + BZ, Z_PANEL - 0.0011, Z_PANEL - 0.0003, None, smooth=False)
gm = bpy.data.materials.new('glass'); gm.use_nodes = True; gnt = gm.node_tree
for n_ in list(gnt.nodes): gnt.nodes.remove(n_)
g_out = gnt.nodes.new('ShaderNodeOutputMaterial'); g_mix = gnt.nodes.new('ShaderNodeMixShader')
g_tr = gnt.nodes.new('ShaderNodeBsdfTransparent'); g_gl = gnt.nodes.new('ShaderNodeBsdfGlossy')
g_fr = node(gnt, 'ShaderNodeFresnel', IOR=1.52)
g_tc = gnt.nodes.new('ShaderNodeTexCoord')
g_ns = node(gnt, 'ShaderNodeTexNoise', Scale=2600.0, Detail=8.0, Roughness=0.7)   # Staub und feine Kratzer
gnt.links.new(g_tc.outputs['Object'], g_ns.inputs['Vector'])
g_mr = node(gnt, 'ShaderNodeMapRange'); g_mr.inputs['From Min'].default_value = 0.55; g_mr.inputs['From Max'].default_value = 0.8
g_mr.inputs['To Min'].default_value = 0.015; g_mr.inputs['To Max'].default_value = 0.16
gnt.links.new(g_ns.outputs['Fac'], g_mr.inputs['Value']); gnt.links.new(g_mr.outputs['Result'], g_gl.inputs['Roughness'])
g_add = node(gnt, 'ShaderNodeMath', operation='MULTIPLY_ADD'); g_add.inputs[1].default_value = 2.2; g_add.inputs[2].default_value = 0.0
gnt.links.new(g_fr.outputs[0], g_add.inputs[0])
gnt.links.new(g_add.outputs[0], g_mix.inputs['Fac'])
gnt.links.new(g_tr.outputs[0], g_mix.inputs[1]); gnt.links.new(g_gl.outputs[0], g_mix.inputs[2]); gnt.links.new(g_mix.outputs[0], g_out.inputs['Surface'])
glass.data.materials.append(gm)
glass.hide_render = True

# Schrauben (Kreuzschlitz) in den Ecken der Frontplatte
for i, (sx, sy) in enumerate(((112, 76), (748, 76), (112, 588), (748, 588))):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=10.5 * K, location=(X(sx), Y(sy), Z_PANEL), segments=48, ring_count=24)
    s = bpy.context.object; s.scale = (1, 1, 0.36); s.data.materials.append(steel)
    for p in s.data.polygons: p.use_smooth = True
    for a in (0, 90):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(X(sx), Y(sy), Z_PANEL + 10.5 * K * 0.36))
        sl = bpy.context.object; sl.scale = (13 * K, 2.6 * K, 0.0012); sl.rotation_euler = (0, 0, math.radians(a + [20, 65, 110, 155][i]))
        sl.data.materials.append(black_plastic)

# Siebdruck auf der Frontplatte
ZT = Z_PANEL + 0.00004
kc = L['knob']['c']; kr = L['knob']['r']
for ang, lab, al in ((L['knob']['poly'], 'POLY', 'RIGHT'), (L['knob']['chromatic'], 'CHROM', 'LEFT')):
    a = math.radians(ang)
    dx, dy = math.sin(a), -math.cos(a)
    bpy.ops.mesh.primitive_cylinder_add(radius=3.2 * K, depth=0.00008, location=(X(kc[0] + dx * 62), Y(kc[1] + dy * 62), ZT), vertices=24)
    bpy.context.object.data.materials.append(ink_w)
    text(lab, 16, kc[0] + dx * 74 + (-4 if al == 'RIGHT' else 4), kc[1] + dy * 74 - 6, ZT, ink_w, align=al, spacing=1.12)
mx, my, mr = L['micLed']
text('MIC', 14, mx, my + 30, ZT, ink_w, spacing=1.15)
for key in ('needle', 'strobe'):
    lx, ly, lr = L['viewLeds'][key]
    text(key.upper(), 14, lx - 14, ly, ZT, ink_w, align='RIGHT', spacing=1.1)
bx, by, br = L['button']
text('VIEW', 12, bx, by + br + 16, ZT, ink_w, spacing=1.15)

# LEDs: Fassung und Linse
leds = {}
def led(key, x, y, r, material):
    cylinder('ledring_' + key, x, y, r + 3.2, Z_PANEL - 0.0002, Z_PANEL + 0.0005, black_plastic, n=40, bevel=(0.0002, 2))
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r * K, location=(X(x), Y(y), Z_PANEL + 0.0004), segments=40, ring_count=20)
    s = bpy.context.object; s.scale = (1, 1, 0.75); s.data.materials.append(material); s.name = 'led_' + key
    for p in s.data.polygons: p.use_smooth = True
    leds[key] = s
led('mic', mx, my, mr, led_red)
for key in ('needle', 'strobe'):
    lx, ly, lr = L['viewLeds'][key]; led(key, lx, ly, lr, led_green)

# Taster (Nadel/Strobe): Gummikappe in Metallring
cylinder('btn_ring', bx, by, br + 5, Z_PANEL - 0.0002, Z_PANEL + 0.0009, nickel, n=64, bevel=(0.0003, 3))
button = cylinder('btn_cap', bx, by, br, Z_PANEL, Z_PANEL + 0.0028, rubber2, n=64, bevel=(0.0009, 6))

# Drehregler: geriffelter Alu-Knopf mit Rock, gedrehte Deckfläche, Markierung
knob_root = bpy.data.objects.new('knob_root', None); col.objects.link(knob_root)
knob_root.location = (X(kc[0]), Y(kc[1]), 0)
bpy.context.view_layer.update()
def knob_part(ob):
    ob.parent = knob_root; ob.matrix_parent_inverse = knob_root.matrix_world.inverted(); return ob
knob_part(cylinder('knob_skirt', kc[0], kc[1], kr + 8, Z_PANEL - 0.0002, Z_PANEL + 0.0022, knob_side, n=96, bevel=(0.0006, 4)))
knob_part(cylinder('knob_body', kc[0], kc[1], kr, Z_PANEL + 0.002, Z_PANEL + 0.0105, knob_side, n=192, teeth=36, tooth=0.035, bevel=(0.0004, 2, 60)))
knob_part(cylinder('knob_top', kc[0], kc[1], kr - 3, Z_PANEL + 0.0105, Z_PANEL + 0.0112, knob_top, n=128, bevel=(0.0006, 5)))
bpy.ops.mesh.primitive_cube_add(size=1, location=(X(kc[0]), Y(kc[1] - (kr - 3) * 0.55), Z_PANEL + 0.0112))
mark = knob_part(bpy.context.object); mark.scale = (4.6 * K, (kr - 3) * 0.72 * K, 0.0002); mark.data.materials.append(ink_w)
bpy.ops.mesh.primitive_cube_add(size=1, location=(X(kc[0]), Y(kc[1] - kr - 4), Z_PANEL + 0.0022))
mark2 = knob_part(bpy.context.object); mark2.scale = (3.0 * K, 7 * K, 0.0003); mark2.data.materials.append(ink_d)

# Seitenteile: Beschriftung, Klinkenbuchsen
ZB = Z_SHELL + 0.00004
tri(86, 640, 10, ZB, ink_r); text('OUTPUT', 21, 102, 641, ZB, ink_d, align='LEFT', spacing=1.08)
tri(778, 640, 10, ZB, ink_r); text('INPUT', 21, 762, 641, ZB, ink_d, align='RIGHT', spacing=1.08)
TY = (L['title'][1] + L['title'][3]) / 2
title1 = text(L['titles']['polyphonic'] + ' Tuner', 46, 762, TY, ZB, ink_r, font=FONT_B, align='RIGHT', spacing=0.98)
text('OPENFRET', 22, 104, TY + 2, ZB, ink_d, font=FONT_K, align='LEFT', spacing=1.25)

for side in (-1, 1):
    x_edge = body_r[0] if side < 0 else body_r[2]
    jy = 640
    for j, (r0, r1, l, m, nn) in enumerate(((54, 54, 10, nickel, 6), (36, 36, 18, steel, 64))):
        bpy.ops.mesh.primitive_cylinder_add(radius=r0 * K, depth=l * K, vertices=nn,
                                            location=(X(x_edge + side * (l / 2 + (0 if j == 0 else 10))), Y(jy), 0.018), rotation=(0, math.radians(90), 0))
        o = bpy.context.object; o.data.materials.append(m)
        if nn > 6:
            for p in o.data.polygons: p.use_smooth = True
        bv = o.modifiers.new('b', 'BEVEL'); bv.width = 0.0004; bv.segments = 2; bv.harden_normals = True

# Zwei Fußschalter nebeneinander wie bei Doppelpedalen: weiße Wippe mit Gummiauflage, Aufdruck oben auf der Wippe,
# Prägung im Gummi. Links Mikrofon an/aus, rechts Stimmung weiterschalten.
hinges = {}
for name, F, label, emboss in (('mic', L['foot']['mic'], 'MIC ON / OFF', 'OPENFRET'), ('tuning', L['foot']['tuning'], 'TUNING', 'TUNING')):
    hinge = bpy.data.objects.new('hinge_' + name, None); col.objects.link(hinge)
    hinge.location = (0, Y(F[1]), Z_SHELL)
    bpy.context.view_layer.update()
    def to_hinge(ob, hinge=hinge):
        ob.parent = hinge; ob.matrix_parent_inverse = hinge.matrix_world.inverted(); return ob
    slab('gap_' + name, grow(F, 4), 40, Z_SHELL - 0.004, Z_SHELL + 0.0004, black_plastic, smooth=False)  # dunkle Rinne
    to_hinge(slab('pedal_' + name, F, 36, Z_SHELL - 0.002, Z_PEDAL, paint, bevel=(0.0024, 10, 30), n=16))
    R = [F[0] + 24, F[1] + 52, F[2] - 24, F[3] - 26]
    to_hinge(slab('rubber_' + name, R, 22, Z_PEDAL - 0.0005, Z_PEDAL + 0.0016, rubber, bevel=(0.0007, 4), n=14))
    to_hinge(frame('lip_' + name, R, 22, grow(R, -11), 13, Z_PEDAL + 0.0012, Z_PEDAL + 0.0022, rubber2, bevel=(0.0004, 3, 25)))
    to_hinge(text(emboss, 44 if emboss == 'OPENFRET' else 46, (R[0] + R[2]) / 2, (R[1] + R[3]) / 2, Z_PEDAL + 0.0014, rubber2, font=FONT_BI if emboss == 'OPENFRET' else FONT_K, spacing=1.06, extrude=0.00025, bevel=0.00012))
    to_hinge(text(label, 19, (F[0] + F[2]) / 2, F[1] + 27, Z_PEDAL + 0.00004, ink_d, font=FONT_K, spacing=1.15))
    if name == 'tuning':
        to_hinge(tri((F[0] + F[2]) / 2 + 54, F[1] + 27, -8, Z_PEDAL + 0.00004, ink_r))  # Pfeil nach rechts: weiterschalten
    hinges[name] = hinge
# Rändelschraube unten (Batteriefach)
bpy.ops.mesh.primitive_cylinder_add(radius=58 * K, depth=36 * K, vertices=72, location=(X(430), Y(body_r[3] + 6), 0.016), rotation=(math.radians(90), 0, 0))
ts = bpy.context.object; ts.data.materials.append(nickel)
for p in ts.data.polygons: p.use_smooth = True
ts.modifiers.new('b', 'BEVEL').width = 0.0006

# Boden als Schattenfänger
bpy.ops.mesh.primitive_plane_add(size=1.0, location=(0, 0, 0))
floor = bpy.context.object; floor.is_shadow_catcher = True
floor.data.materials.append(principled('floor', (0.8, 0.8, 0.8), 0.6))


# ---------------------------------------------------------------- Licht
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.9, 0.92, 1.0, 1)
w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.06


def area(name, loc, size, energy, target=(0, 0, 0.03), shape='RECTANGLE', size_y=None):
    ld = bpy.data.lights.new(name, 'AREA'); ld.energy = energy; ld.shape = shape; ld.size = size; ld.size_y = size_y or size
    o = bpy.data.objects.new(name, ld); o.location = loc; col.objects.link(o)
    d = (o.location - __import__('mathutils').Vector(target))
    o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    return o


key_l = area('key', (-0.20, 0.17, 0.20), 0.26, 8.0)         # Softbox oben links, nah: sichtbarer Lichtabfall
fill = area('fill', (0.30, -0.10, 0.32), 0.5, 3.0)        # Aufheller rechts
rim = area('rim', (0.05, -0.35, 0.18), 0.4, 2.0)         # Kante unten
top = area('top', (0.0, 0.02, 0.6), 0.5, 3.0)            # flaches Oberlicht, gleichmäßig
top.visible_glossy = False
# Schlagschatten auf dem Boden nur vom Oberlicht: kurz und weich, er passt so ins Bild. Die seitlichen Lichter
# beleuchten den Boden nicht (Light Linking), werfen aber weiter Schatten am Gerät selbst (Knopf, Fußschalter).
no_floor = bpy.data.collections.new('no_floor'); no_floor.objects.link(floor)
no_floor.collection_objects[0].light_linking.link_state = 'EXCLUDE'
for l in (key_l, fill, rim): l.light_linking.receiver_collection = no_floor
def band(name, half_w, strength, x_px, y_px, deg, z=0.3, sharp=12.0, length=0.4):
    """Leuchtband über dem Gerät, nur in Spiegelungen sichtbar; Helligkeit fällt quer zum Band weich ab."""
    ob = bpy.data.objects.new(name, bpy.data.meshes.new(name))
    bm = bmesh.new(); vv = verts(bm, [(-length / 2, -half_w, z), (-length / 2, half_w, z), (length / 2, half_w, z), (length / 2, -half_w, z)]); bm.faces.new(vv); bm.to_mesh(ob.data); bm.free()  # Normale nach unten, zum Gerät
    col.objects.link(ob)
    ob.visible_camera = False; ob.visible_diffuse = False; ob.visible_transmission = False; ob.visible_volume_scatter = False; ob.visible_shadow = False
    ob.rotation_euler = (0, 0, math.radians(deg)); ob.location = (X(x_px), Y(y_px), 0)
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree
    for n_ in list(nt.nodes): nt.nodes.remove(n_)
    out = nt.nodes.new('ShaderNodeOutputMaterial'); em = node(nt, 'ShaderNodeEmission', Strength=strength)
    tc = nt.nodes.new('ShaderNodeTexCoord'); sp = node(nt, 'ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['Generated'], sp.inputs[0])
    a = node(nt, 'ShaderNodeMath', operation='SUBTRACT'); a.inputs[1].default_value = 0.5; nt.links.new(sp.outputs['Y'], a.inputs[0])
    q = node(nt, 'ShaderNodeMath', operation='MULTIPLY'); nt.links.new(a.outputs[0], q.inputs[0]); nt.links.new(a.outputs[0], q.inputs[1])
    k = node(nt, 'ShaderNodeMath', operation='MULTIPLY'); k.inputs[1].default_value = -sharp; nt.links.new(q.outputs[0], k.inputs[0])
    e = node(nt, 'ShaderNodeMath', operation='EXPONENT'); nt.links.new(k.outputs[0], e.inputs[0])
    nt.links.new(e.outputs[0], em.inputs['Color']); nt.links.new(em.outputs[0], out.inputs['Surface'])
    ob.data.materials.append(m)
    return ob


# Studio-Softbox als weiches Band: Glanz auf Lack, Frontplatte, Knopf
sky = band('sky', 0.016, float(os.environ.get('PEDAL_SKY', '16.0')), 520, 330, -36, sharp=18.0)
# Lichtstreifen fürs Displayglas (nur Glasdurchgang): schmaler heller Streifen und breiter schwacher Schimmer
streak = band('streak', 0.014, float(os.environ.get('PEDAL_STREAK', '12.0')), 330, 210, -34, sharp=30.0)
streak2 = band('streak2', 0.03, 0.8, 560, 420, -34, sharp=24.0)
streak.hide_render = streak2.hide_render = True


# ---------------------------------------------------------------- Rendern
sc.render.engine = 'CYCLES'; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True
sc.cycles.seed = 7
sc.render.resolution_x = IW; sc.render.resolution_y = IH; sc.render.resolution_percentage = 100
sc.render.film_transparent = True
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '8'
sc.view_settings.view_transform = os.environ.get('PEDAL_VIEW', 'Khronos PBR Neutral')
for look in (('AgX - Medium High Contrast',) if sc.view_settings.view_transform == 'AgX' else ()) + ('None',):
    try:
        sc.view_settings.look = look; print('Look:', look); break
    except TypeError: continue
sc.view_settings.exposure = float(os.environ.get('PEDAL_EXPOSURE', '-1.9'))
prefs = bpy.context.preferences.addons['cycles'].preferences
for kind in ('OPTIX', 'CUDA', 'NONE'):
    try:
        prefs.compute_device_type = kind; prefs.get_devices()
        if kind != 'NONE' and any(d.type != 'CPU' for d in prefs.devices):
            for d in prefs.devices: d.use = d.type != 'CPU'
            sc.cycles.device = 'GPU'; print('Gerät:', kind); break
    except Exception: continue
cam = bpy.data.cameras.new('cam'); cam.type = 'ORTHO'; cam.ortho_scale = max(IW, IH) * K
co = bpy.data.objects.new('cam', cam); co.location = (0, 0, 0.5); col.objects.link(co); sc.camera = co
cam.clip_start = 0.01; cam.clip_end = 1.0

PASSES = os.environ.get('PEDAL_PASSES', 'all').split(',')


def render(name, rect=None):
    """Ganzes Bild oder nur ein Ausschnitt (Pixel [x0,y0,x1,y1]) über den Render-Rahmen."""
    r = sc.render
    if rect:
        r.use_border = True; r.use_crop_to_border = True
        r.border_min_x = rect[0] / IW; r.border_max_x = rect[2] / IW
        r.border_min_y = 1 - rect[3] / IH; r.border_max_y = 1 - rect[1] / IH
    else:
        r.use_border = False
    r.filepath = os.path.join(WORK, name + '.png')
    bpy.ops.render.render(write_still=True)
    return r.filepath


def webp(src, name, feather=0, q=86):
    """PNG -> WebP, optional mit weich auslaufendem Rand (Ausschnitte fügen sich nahtlos ins Gehäuse)."""
    dst = os.path.join(PUB, name + '.webp')
    cmd = ['magick', src]
    if feather:
        cmd += ['(', '+clone', '-alpha', 'extract', '(', '+clone', '-fill', 'black', '-colorize', '100', '-fill', 'white',
                '-draw', f'rectangle {feather},{feather} %[fx:w-1-{feather}],%[fx:h-1-{feather}]', '-blur', f'0x{feather / 2.2:.1f}', ')',
                '-compose', 'multiply', '-composite', ')', '-compose', 'CopyOpacity', '-composite']
    cmd += ['-quality', str(q), '-define', 'webp:alpha-quality=90', '-define', 'webp:method=6', dst]
    subprocess.run(cmd, check=True)
    print('->', dst, os.path.getsize(dst))


def px_rect(cx, cy, half):
    return [int(cx - half), int(cy - half), int(cx + half), int(cy + half)]


def want(p):
    return 'all' in PASSES or p in PASSES


knob_angles = [L['knob']['poly'] + (L['knob']['chromatic'] - L['knob']['poly']) * i / (L['knobFrames'] - 1) for i in range(L['knobFrames'])]
set_knob = lambda a: setattr(knob_root, 'rotation_euler', (0, 0, -math.radians(a)))
set_knob(knob_angles[0])
# Szene zum Ansehen in Blender speichern (vor den Durchgängen, die Teile verstecken oder verschieben)
BLEND = os.environ.get('PEDAL_BLEND', os.path.join(ROOT, 'tools', 'pedal.blend'))
if BLEND != '-':
    bpy.ops.wm.save_as_mainfile(filepath=BLEND, compress=True)

if want('body'):
    webp(render('body'), 'body', feather=22, q=93)
if want('knob'):
    kp = px_rect(kc[0], kc[1], L['knobPatch'] / 2)
    for i, a in enumerate(knob_angles):
        set_knob(a); webp(render(f'knob-{i}', kp), f'knob-{i}', feather=14, q=82)
    set_knob(knob_angles[0])
if want('title'):
    title1.data.body = L['titles']['chromatic'] + ' Tuner'
    webp(render('title-chromatic', L['title']), 'title-chromatic', feather=12)
    title1.data.body = L['titles']['polyphonic'] + ' Tuner'
if want('foot'):
    for name, hinge in hinges.items():
        hinge.rotation_euler = (math.radians(2.6), 0, 0)
        webp(render('foot-' + name, grow(L['foot'][name], 22)), 'foot-' + name, feather=14, q=86)
        hinge.rotation_euler = (0, 0, 0)
if want('button'):
    button.location.z -= 0.0011
    webp(render('button-down', px_rect(bx, by, 40)), 'button-down', feather=10)
    button.location.z += 0.0011
if want('led'):
    for m in (led_red, led_green):
        m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 6.0
    webp(render('led-mic', px_rect(mx, my, 30)), 'led-mic', feather=9)
    for key in ('needle', 'strobe'):
        lx, ly, lr = L['viewLeds'][key]
        webp(render('led-' + key, px_rect(lx, ly, 22)), 'led-' + key, feather=7)
    for m in (led_red, led_green):
        m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 0.0
if want('glass'):
    glass.hide_render = False; streak.hide_render = streak2.hide_render = False
    for ob in bpy.data.objects:
        if ob.type in ('MESH', 'FONT') and ob not in (glass, streak, streak2): ob.is_holdout = True
    for l in (key_l, fill, rim, top, sky): l.hide_render = True
    webp(render('glass', grow(Wn, BZ)), 'glass', q=88)
print('fertig')
