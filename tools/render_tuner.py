"""Rendert das Stimmgerät-Gehäuse mit Blender (Cycles) zu Bildern für die App.
Aufruf: blender -b -P tools/render_tuner.py -- <Ausgabeordner> [Samples]
Erzeugt je Gerät body-<name>.png (Gehäuse mit Schatten, Fenster innen schwarz) und glass-<name>.png (nur der Glasreflex).
Die Fenstermaße stehen in src/features/tuner/device-layout.json und gelten für Blender und App gleichermaßen.
Die LEDs zeichnet die App selbst, live, zwischen diese beiden Bilder."""
import bpy, bmesh, json, math, os, subprocess, sys
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LAYOUT = json.load(open(os.path.join(ROOT, 'src/features/tuner/device-layout.json')))
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = args[0] if args else os.path.join(ROOT, 'build', 'render')
SAMPLES = int(args[1]) if len(args) > 1 else 192
os.makedirs(OUT, exist_ok=True)
FONT = '/usr/share/fonts/liberation/LiberationSans-Bold.ttf'

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def rrect(w, h, r, n=14):
    pts = []
    for cx, cy, a0 in ((w/2-r, h/2-r, 0), (-w/2+r, h/2-r, 90), (-w/2+r, -h/2+r, 180), (w/2-r, -h/2+r, 270)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts

def slab(name, w, h, r, z0, z1, cx=0.0, cy=0.0):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    vs = [bm.verts.new((cx + x, cy + y, z0)) for x, y in rrect(w, h, r)]
    f = bm.faces.new(vs)
    r2 = bmesh.ops.extrude_face_region(bm, geom=[f])
    vv = [v for v in r2['geom'] if isinstance(v, bmesh.types.BMVert)]
    for v in vv: v.co.z = z1
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob

def mat(name, base, metallic=0.0, rough=0.5, **k):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*base, 1)
    b.inputs['Metallic'].default_value = metallic
    b.inputs['Roughness'].default_value = rough
    for key, v in k.items():
        if key in b.inputs: b.inputs[key].default_value = v
    return m

def brushed(name):
    m = mat(name, (0.085, 0.088, 0.095), 1.0, 0.34)
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (1.5, 1400, 1)
    ns = nt.nodes.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = 1.0; ns.inputs['Detail'].default_value = 6
    bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.22; bump.inputs['Distance'].default_value = 0.002
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'], ns.inputs['Vector'])
    nt.links.new(ns.outputs['Fac'], bump.inputs['Height']); nt.links.new(bump.outputs['Normal'], b.inputs['Normal'])
    rmp = nt.nodes.new('ShaderNodeMapRange'); rmp.inputs['To Min'].default_value = 0.26; rmp.inputs['To Max'].default_value = 0.46
    nt.links.new(ns.outputs['Fac'], rmp.inputs['Value']); nt.links.new(rmp.outputs['Result'], b.inputs['Roughness'])
    if 'Anisotropic' in b.inputs: b.inputs['Anisotropic'].default_value = 0.55
    return m

def text(body, size, x, y, z, material, spacing=1.0, rot=0):
    c = bpy.data.curves.new('t', 'FONT'); c.body = body; c.size = size
    c.font = bpy.data.fonts.load(FONT); c.align_x = 'CENTER'; c.align_y = 'CENTER'
    c.extrude = 0.0004; c.space_character = spacing
    ob = bpy.data.objects.new('t', c); ob.location = (x, y, z); ob.rotation_euler = (0, 0, rot)
    ob.data.materials.append(material); bpy.context.collection.objects.link(ob)
    return ob

def build(name, L):
    W, H = L['image']
    ax = 1.0; ay = H / W                      # Bildbreite = 1 Einheit
    px = lambda fx: (fx - 0.5) * ax           # Bruchteil der Bildbreite -> Welt x
    py = lambda fy: (0.5 - fy) * ay           # Bruchteil der Bildhöhe -> Welt y
    dx0, dy0, dx1, dy1 = L['device']; wx0, wy0, wx1, wy1 = L['window']
    dw, dh = (dx1 - dx0) * ax, (dy1 - dy0) * ay
    cx, cy = (px(dx0) + px(dx1)) / 2, (py(dy0) + py(dy1)) / 2
    thick = 0.05; r = 0.05
    metal = brushed('face')
    plate = slab('plate', dw, dh, r, -thick, 0.0, cx, cy); plate.data.materials.append(metal)
    # Fenster: Aussparung
    ww, wh = (wx1 - wx0) * ax, (wy1 - wy0) * ay
    wcx, wcy = (px(wx0) + px(wx1)) / 2, (py(wy0) + py(wy1)) / 2
    cut = slab('cut', ww, wh, 0.03, -0.02, 0.05, wcx, wcy)
    bo = plate.modifiers.new('cut', 'BOOLEAN'); bo.object = cut; bo.operation = 'DIFFERENCE'
    cut.hide_render = True; cut.hide_viewport = True
    bv = plate.modifiers.new('bevel', 'BEVEL'); bv.width = 0.006; bv.segments = 5; bv.limit_method = 'ANGLE'; bv.angle_limit = math.radians(35)
    # Fensterboden: dunkles Material
    floor = slab('floor', ww - 0.002, wh - 0.002, 0.03, -0.0199, -0.0189, wcx, wcy)
    floor.data.materials.append(mat('floor', (0.003, 0.003, 0.004), 0.0, 0.7, **{'Specular IOR Level': 0.05}))
    # Glas
    glass = slab('glass', ww + 0.004, wh + 0.004, 0.032, -0.0016, -0.0006, wcx, wcy)
    gm = bpy.data.materials.new('glass'); gm.use_nodes = True; nt = gm.node_tree
    for n in list(nt.nodes): nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial'); mix = nt.nodes.new('ShaderNodeMixShader')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent'); gl = nt.nodes.new('ShaderNodeBsdfGlossy')
    gl.inputs['Roughness'].default_value = 0.03; mix.inputs['Fac'].default_value = 0.16
    nt.links.new(tr.outputs[0], mix.inputs[1]); nt.links.new(gl.outputs[0], mix.inputs[2]); nt.links.new(mix.outputs[0], out.inputs['Surface'])
    glass.data.materials.append(gm)
    # Schrauben
    silver = mat('screw', (0.62, 0.64, 0.67), 1.0, 0.28); dark = mat('slot', (0.01, 0.01, 0.012), 0.0, 0.8)
    sr = 0.0095
    for i, (sx, sy) in enumerate(((dx0, dy0), (dx1, dy0), (dx0, dy1), (dx1, dy1))):
        ix = px(sx) + (0.03 if sx == dx0 else -0.03); iy = py(sy) + (-0.03 if sy == dy0 else 0.03)
        bpy.ops.mesh.primitive_uv_sphere_add(radius=sr, location=(ix, iy, 0.0))
        s = bpy.context.object; s.scale = (1, 1, 0.38); s.data.materials.append(silver)
        for p in s.data.polygons: p.use_smooth = True
        bpy.ops.mesh.primitive_cube_add(size=1, location=(ix, iy, sr * 0.38 - 0.0004))
        sl = bpy.context.object; sl.scale = (sr * 1.7, sr * 0.28, 0.0016); sl.rotation_euler = (0, 0, [0.5, 2.2, 1.1, 0.2][i]); sl.data.materials.append(dark)
    # Siebdruck
    paint = mat('paint', (0.86, 0.86, 0.83), 0.0, 0.62)
    paint2 = mat('paint2', (0.55, 0.55, 0.54), 0.0, 0.65)
    ty = py((dy0 + wy0) / 2) + 0.012
    text('OPENFRET', 0.044, px(0.5), ty + 0.014, 0.0006, paint, 1.18)
    text(L['title'], 0.0145, px(0.5), ty - 0.027, 0.0006, paint2, 1.35)
    return ax, ay, plate, floor, glass

def world_and_lights(strength):
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.012, 0.012, 0.014, 1)
    w.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0
    # Decke: großer Leuchtschirm mit diagonalem Verlauf, spiegelt sich im gebürsteten Metall
    ceil = bpy.data.objects.new('ceil', bpy.data.meshes.new('ceil'))
    bm = bmesh.new(); s = 5.0
    vs = [bm.verts.new(p) for p in ((-s, -s, 4), (s, -s, 4), (s, s, 4), (-s, s, 4))]; bm.faces.new(vs); bm.to_mesh(ceil.data); bm.free()
    bpy.context.collection.objects.link(ceil)
    m = bpy.data.materials.new('ceil'); m.use_nodes = True; nt = m.node_tree
    for n in list(nt.nodes): nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial'); em = nt.nodes.new('ShaderNodeEmission')
    tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); gr = nt.nodes.new('ShaderNodeTexGradient'); cr = nt.nodes.new('ShaderNodeValToRGB')
    mp.inputs['Rotation'].default_value = (0, 0, math.radians(-40)); mp.inputs['Scale'].default_value = (0.2, 0.2, 0.2); mp.inputs['Location'].default_value = (0.5, 0.5, 0)
    gr.gradient_type = 'LINEAR'
    cr.color_ramp.elements[0].position = 0.36; cr.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1)
    cr.color_ramp.elements[1].position = 0.66; cr.color_ramp.elements[1].color = (1, 1, 1, 1)
    em.inputs['Strength'].default_value = strength
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'], gr.inputs['Vector'])
    nt.links.new(gr.outputs['Fac'], cr.inputs['Fac']); nt.links.new(cr.outputs['Color'], em.inputs['Color']); nt.links.new(em.outputs[0], out.inputs['Surface'])
    ceil.data.materials.append(m)
    ceil.visible_camera = False
    # Leuchtstreifen: erscheint als diagonaler Lichtstreif im Glas und schwach im Metall
    st = bpy.data.objects.new('streak', bpy.data.meshes.new('streak'))
    bm2 = bmesh.new(); L2, W2 = 3.0, 0.065
    vs2 = [bm2.verts.new(p) for p in ((-L2, -W2, 2), (L2, -W2, 2), (L2, W2, 2), (-L2, W2, 2))]; bm2.faces.new(vs2); bm2.to_mesh(st.data); bm2.free()
    bpy.context.collection.objects.link(st); st.visible_camera = False
    st.rotation_euler = (0, 0, math.radians(-38)); st.location = (-0.2, 0.17, 0)
    sm = bpy.data.materials.new('streak'); sm.use_nodes = True; snt = sm.node_tree
    for n in list(snt.nodes): snt.nodes.remove(n)
    so2 = snt.nodes.new('ShaderNodeOutputMaterial'); se = snt.nodes.new('ShaderNodeEmission'); se.inputs['Strength'].default_value = 1.2
    tcs = snt.nodes.new('ShaderNodeTexCoord'); sep = snt.nodes.new('ShaderNodeSeparateXYZ'); mr = snt.nodes.new('ShaderNodeMath'); ab = snt.nodes.new('ShaderNodeMath'); pw = snt.nodes.new('ShaderNodeMath')
    snt.links.new(tcs.outputs['Generated'], sep.inputs[0])
    mr.operation = 'SUBTRACT'; mr.inputs[1].default_value = 0.5; snt.links.new(sep.outputs['Y'], mr.inputs[0])
    ab.operation = 'ABSOLUTE'; snt.links.new(mr.outputs[0], ab.inputs[0])
    pw.operation = 'MULTIPLY'; pw.inputs[1].default_value = 2.0; snt.links.new(ab.outputs[0], pw.inputs[0])
    inv = snt.nodes.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1.0; snt.links.new(pw.outputs[0], inv.inputs[1])
    sq = snt.nodes.new('ShaderNodeMath'); sq.operation = 'POWER'; sq.inputs[1].default_value = 2.0; snt.links.new(inv.outputs[0], sq.inputs[0])
    mul = snt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; snt.links.new(sq.outputs[0], mul.inputs[0]); mul.inputs[1].default_value = 1.0
    snt.links.new(mul.outputs[0], se.inputs['Color'])
    snt.links.new(se.outputs[0], so2.inputs['Surface']); st.data.materials.append(sm)
    # Sonne für den Schatten (schräg von oben links)
    sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 2.2; sun.angle = math.radians(6)
    so = bpy.data.objects.new('sun', sun); so.rotation_euler = (math.radians(-38), math.radians(-28), 0); bpy.context.collection.objects.link(so)
    return ceil, se

def setup_render(ax, ay, W, H, samples):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.use_denoising = True
    sc.render.resolution_x = W; sc.render.resolution_y = H; sc.render.resolution_percentage = 100
    sc.render.film_transparent = True; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for kind in ('OPTIX', 'CUDA', 'HIP', 'NONE'):
        try:
            prefs.compute_device_type = kind; prefs.get_devices()
            if kind != 'NONE' and any(d.type != 'CPU' for d in prefs.devices):
                for d in prefs.devices: d.use = d.type != 'CPU'
                sc.cycles.device = 'GPU'; print('Gerät:', kind); break
        except Exception: continue
    cam = bpy.data.cameras.new('cam'); cam.type = 'ORTHO'; cam.ortho_scale = ax
    co = bpy.data.objects.new('cam', cam); co.location = (0, 0, 3); co.rotation_euler = (0, 0, 0)
    bpy.context.collection.objects.link(co); sc.camera = co

def run(name, L):
    W, H = L['image']
    reset()
    ax, ay, plate, floor, glass = build(name, L)
    ceil, streak = world_and_lights(5.0)
    setup_render(ax, ay, W, H, SAMPLES)
    glass.hide_render = True
    bpy.context.scene.render.filepath = os.path.join(OUT, f'body-{name}.png'); bpy.ops.render.render(write_still=True)
    # Schlagschatten nachträglich aus der Silhouette (ImageMagick), das Gerät selbst bleibt unverändert
    f = os.path.join(OUT, f'body-{name}.png')
    try:
        subprocess.run(['magick', f, '(', '+clone', '-background', 'black', '-shadow', '38x7+3+7', ')', '+swap', '-background', 'none',
                        '-layers', 'merge', '+repage', '-gravity', 'NorthWest', '-extent', f'{W}x{H}', f], check=True)
    except (OSError, subprocess.CalledProcessError) as e: print('Schatten nicht erzeugt:', e)
    # Glasreflex allein: alles andere ist Holdout, die Decke leuchtet stärker
    glass.hide_render = False
    for ob in bpy.data.objects:
        if ob.type in ('MESH', 'FONT') and ob not in (glass, ceil) and ob.name != 'streak': ob.is_holdout = True
    ceil.data.materials[0].node_tree.nodes['Emission'].inputs['Strength'].default_value = 0.0
    streak.inputs["Strength"].default_value = 12.0
    bpy.context.scene.render.filepath = os.path.join(OUT, f'glass-{name}.png'); bpy.ops.render.render(write_still=True)

for n, L in LAYOUT.items(): run(n, L)
print('fertig', OUT)
