"""Path-trace the interface props with Blender (bpy). usage: python render_props.py <prop> [samples]
Art on the props is the project's own sticker / folder scans."""
import bpy, sys, math, os, random
from mathutils import Vector
R = os.path.abspath('public'); prop = sys.argv[1]; spp = int(sys.argv[2]) if len(sys.argv) > 2 else 64
OUT = os.path.abspath(sys.argv[3] if len(sys.argv) > 3 else 'props_raw'); os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; c = sc.cycles
c.samples = spp; c.use_denoising = True; c.device = 'CPU'; c.max_bounces = 6
sc.render.film_transparent = True; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
rad = math.radians

def srgb(h): 
    v = [int(h[i:i+2], 16)/255 for i in (1, 3, 5)]
    return (*[(x/12.92 if x <= .04045 else ((x+.055)/1.055)**2.4) for x in v], 1)
def mat(name, color='#ffffff', rough=.5, coat=0., metal=0., img=None, trans=0., bump=0., bscale=60., sheen=0., sss=0., alpha=False, emit=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; I = b.inputs
    I['Base Color'].default_value = srgb(color); I['Roughness'].default_value = rough; I['Metallic'].default_value = metal
    I['Coat Weight'].default_value = coat; I['Coat Roughness'].default_value = .06; I['Transmission Weight'].default_value = trans
    I['Sheen Weight'].default_value = sheen; I['Subsurface Weight'].default_value = sss
    if emit: I['Emission Color'].default_value = srgb(emit); I['Emission Strength'].default_value = 6
    if img:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(img); t.extension = 'EXTEND'
        nt.links.new(t.outputs['Color'], I['Base Color'])
        if alpha: nt.links.new(t.outputs['Alpha'], I['Alpha'])
    if bump:
        n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = bscale; n.inputs['Detail'].default_value = 6
        k = nt.nodes.new('ShaderNodeBump'); k.inputs['Strength'].default_value = bump; k.inputs['Distance'].default_value = .02
        tc = nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(tc.outputs['Object'], n.inputs['Vector'])
        nt.links.new(n.outputs[0], k.inputs['Height']); nt.links.new(k.outputs[0], I['Normal'])
    return m
def link(o, m=None):
    sc.collection.objects.link(o) if o.name not in sc.collection.objects else None
    if m: o.data.materials.clear(); o.data.materials.append(m)
    return o
def sheet(w, h, m, loc=(0, 0, 0), rot=(0, 0, 0), bend=None, n=40, uv=(0, 0, 1, 1), thick=.012):
    """subdivided paper; bend(u,v)->z"""
    vs, fs, uvs = [], [], []
    for j in range(n+1):
        for i in range(n+1):
            u, v = i/n, j/n; vs.append(((u-.5)*w, (v-.5)*h, bend(u, v) if bend else 0)); uvs.append((uv[0]+(uv[2]-uv[0])*u, uv[1]+(uv[3]-uv[1])*v))
    for j in range(n):
        for i in range(n): a = j*(n+1)+i; fs.append((a, a+1, a+n+2, a+n+1))
    me = bpy.data.meshes.new('s'); me.from_pydata(vs, [], fs); l = me.uv_layers.new()
    for p in me.polygons:
        p.use_smooth = True
        for li in p.loop_indices: l.data[li].uv = uvs[me.loops[li].vertex_index]
    o = bpy.data.objects.new('s', me); o.location = loc; o.rotation_euler = rot; link(o, m)
    if thick: s = o.modifiers.new('t', 'SOLIDIFY'); s.thickness = thick; s.offset = -1
    return o
def text(s, font, m, size=2, extrude=.12, bevel=.16, loc=(0, 0, 0), rot=(0, 0, 0)):
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = s; cu.font = bpy.data.fonts.load(font); cu.size = size
    cu.extrude = extrude; cu.bevel_depth = bevel; cu.bevel_resolution = 10; cu.resolution_u = 24; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
    o = bpy.data.objects.new('t', cu); o.location = loc; o.rotation_euler = rot; cu.materials.append(m); link(o); return o
def lathe(profile, m, loc=(0, 0, 0), rot=(0, 0, 0), seg=128, smooth=True):
    vs, fs = [], []; n = len(profile)
    for k in range(seg):
        a = 2*math.pi*k/seg
        vs += [(r*math.cos(a), r*math.sin(a), z) for r, z in profile]
    for k in range(seg):
        for i in range(n-1): a, b = k*n+i, ((k+1) % seg)*n+i; fs.append((a, b, b+1, a+1))
    me = bpy.data.meshes.new('l'); me.from_pydata(vs, [], fs); 
    for p in me.polygons: p.use_smooth = smooth
    o = bpy.data.objects.new('l', me); o.location = loc; o.rotation_euler = rot; link(o, m)
    if smooth: e = o.modifiers.new('e', 'EDGE_SPLIT'); e.split_angle = rad(35)
    return o
def light(loc, size, power, col='#ffffff'):
    d = bpy.data.lights.new('a', 'AREA'); d.size = size; d.energy = power; d.color = srgb(col)[:3]
    o = bpy.data.objects.new('a', d); o.location = loc; o.rotation_euler = (Vector((0, 0, 0))-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); link(o)
def camera(elev, scale, size=(560, 560), target=(0, 0, 0)):
    d = bpy.data.cameras.new('c'); d.type = 'ORTHO'; d.ortho_scale = scale; o = bpy.data.objects.new('c', d)
    e = rad(elev); t = Vector(target); o.location = t+Vector((0, -math.cos(e)*20, math.sin(e)*20)); o.rotation_euler = (rad(90-elev), 0, 0)
    link(o); sc.camera = o; sc.render.resolution_x, sc.render.resolution_y = size
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (.82, .88, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .55
light((-6, 5, 9), 4, 900, '#fff1dc'); light((7, -5, 6), 7, 160, '#cfdcff')
BAGEL = os.environ['BAGEL']; rnd = random.Random(4)
curl = lambda k, p=2.2: (lambda u, v: k*(max(0, u-.35)/.65)**p + .35*k*(max(0, .3-u)/.3)**p)
def stuck(slug, x, y, z, s, rot=0):
    im = bpy.data.images.load(f'{R}/art/stickers/{slug}.webp'); a = im.size[0]/im.size[1]; w_, h_ = (s, s/a) if a > 1 else (s*a, s)
    return sheet(w_, h_, mat('st', rough=.25, coat=.6, img=f'{R}/art/stickers/{slug}.webp', alpha=True), (x, y, z), (0, 0, rad(rot)), n=2, thick=0)

if prop == 'photos':
    P = mat('p', '#f6f2e8', .45, coat=.15, bump=.05, bscale=30)
    for i, (img, r, x, y, crop) in enumerate([('folders/star-horse.png', 17, .55, .1, (.08, .06, .92, .78)), ('folders/caterpillar-green.png', -13, -.5, .05, (.12, .06, .95, .78)), ('textures/scene-meadow.jpg', 3, 0, -.05, (.34, .12, 1, 1))]):
        z = i*.16; b = curl(.16+.05*i)
        o = sheet(2.5, 3.0, P, (x, y, z), (0, 0, rad(r)), b, thick=.03)
        q = sheet(2.12, 2.12, mat(f'i{i}', rough=.12, coat=1, img=f'{R}/{img}'), (0, .22, .012), bend=lambda u, v, b=b: b(.5+(u-.5)*2.12/2.5, v), uv=crop, thick=0); q.parent = o
    camera(56, 4.5)
elif prop == 'stickers':
    b = lambda u, v: .9*max(0, (u*.75+(1-v)*.65)-.95)**1.7
    sheet(3.2, 3.6, mat('back', '#eef0ea', .28, coat=.7), (.12, .1, -.06), (0, 0, rad(9)), curl(.12))
    o = sheet(3.2, 3.6, mat('back2', '#fdfcf7', .3, coat=.6), (0, 0, .06), (0, 0, rad(-5)), b)
    lay = [('trex', -.75, .95, 1.35, 6), ('cat-pink', .8, .95, 1.3, -4), ('fish-ok', -.8, -.45, 1.3, -6), ('star-face', .72, -.4, 1.2, 9), ('tomato', -.05, -1.25, .95, 4), ('monkey-red', .05, .32, .75, -8)]
    for s, x, y, k, r in lay: st = stuck(s, x, y, .03, k, r); st.parent = o
    camera(56, 4.7)
elif prop == 'letters':
    mk = lambda c: mat(c, c, .16, coat=1, sss=.05)
    text('A', BAGEL, mk('#ff5a3c'), 2.7, .1, .17, (-.78, .1, .3), (rad(8), rad(-6), rad(9)))
    text('a', BAGEL, mk('#ffc21f'), 2.7, .1, .085, (.95, -.12, .4), (rad(4), rad(10), rad(-10)))
    text('!', BAGEL, mk('#ff9ccb'), 1.7, .08, .07, (.42, 1.05, .1), (0, 0, rad(-20)))
    camera(60, 4.4)
elif prop == 'tape':
    def roll(x, y, z, r, h, img, col, rot):
        t = mat('t'+img, rough=.5, coat=.12, img=f'{R}/folders/{img}.png')
        for nd in t.node_tree.nodes:
            if nd.type == 'TEX_IMAGE':
                tc = t.node_tree.nodes.new('ShaderNodeTexCoord'); mp = t.node_tree.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (.13, .13, .13); mp.inputs['Location'].default_value = (.5, .36, .3)
                nd.projection = 'BOX'; nd.projection_blend = .2; nd.extension = 'REPEAT'; t.node_tree.links.new(tc.outputs['Object'], mp.inputs[0]); t.node_tree.links.new(mp.outputs[0], nd.inputs[0])
        side = mat('s'+img, col, .55, bump=.5, bscale=3); L = (x, y, z)
        lathe([(r, 0), (r, h)], t, L, rot)
        rings = [(r*.62+(r*.38)*i/40, h+(.006 if i % 2 else -.004)) for i in range(41)]
        lathe(rings, side, L, rot, smooth=False); lathe([(rr, h-z_) for rr, z_ in rings], side, L, rot, smooth=False)
        core = mat('c'+img, '#b58a5a', .85, bump=.4, bscale=14)
        lathe([(r*.62, h), (r*.55, h), (r*.55, 0), (r*.62, 0)], core, L, rot)
    roll(-.35, -.2, 0, 1.35, .62, 'star-horse', '#f07a9a', (0, 0, 0)); roll(.75, .55, .66, .98, .5, 'caterpillar-green', '#8fae3e', (rad(3), rad(9), 0)); 
    camera(48, 4.3, target=(0, 0, .3))
elif prop == 'papers':
    cols = ['#2f49d1', '#ff5a3c', '#ffc21f', '#ff9ccb', '#1f8f5f', '#f4efe2']
    for i, cc in enumerate(cols):
        a = -30+i*12; o = sheet(1.25, 3.1, mat(cc, cc, .75, bump=.35, bscale=26, sheen=.2), (0, 0, 0), (0, 0, 0), (lambda u, v: .1*v*v), thick=.02)
        piv = Vector((0, -1.4, i*.1)); o.rotation_euler = (0, 0, rad(-a)); off = Vector((0, 1.4, 0)); off.rotate(o.rotation_euler); o.location = piv+off
    lathe([(0, .5), (.13, .49), (.17, .45), (.18, .36)], mat('br', '#d9a441', .22, metal=1), (0, -1.15, .1))
    camera(60, 4.3, target=(0, .1, 0))
elif prop == 'folders':
    for i, (f, r, x, y) in enumerate([('fur-stars', 11, .35, .35), ('rabbits', -9, -.3, .15), ('strawberry', 3, .05, -.15)]):
        o = sheet(3.3, 2.75, mat(f, rough=.55, img=f'{R}/folders/{f}.png', alpha=True, coat=.1), (x, y, i*.2), (0, 0, rad(r)), curl(.12), thick=0)
    camera(58, 4.6)
elif prop == 'torch':
    body = mat('b', '#ffc21f', .3, coat=.9); dark = mat('d', '#22222a', .45); chrome = mat('ch', '#e8e8ee', .08, metal=1); glow = mat('g', '#fff3c4', .2, emit='#ffe9a0')
    rot = (rad(90), 0, rad(38)); d = Vector((math.sin(rad(38)), -math.cos(rad(38)), 0))
    G = lambda prof, m: lathe([(r*1.0, z-1.7) for r, z in prof], m, (0, 0, .55), rot)
    G([(0, 0), (.36, 0), (.42, .06), (.42, .34)], dark)
    ribs = [(.42, .34)]
    for i in range(9): z = .4+i*.17; ribs += [(.42, z), (.445, z+.03), (.445, z+.09), (.42, z+.12)]
    G(ribs+[(.42, 2.05), (.46, 2.12), (.74, 2.7)], body); G([(.74, 2.7), (.8, 2.72), (.82, 2.8), (.82, 3.1), (.77, 3.16), (.7, 3.14)], dark)
    G([(.7, 3.14), (.62, 2.98), (.3, 2.75), (.16, 2.7)], chrome); G([(.0, 2.98), (.1, 2.95), (.16, 2.84), (.16, 2.7)], glow)
    fwd = Vector((0, 0, 1)); fwd.rotate(__import__('mathutils').Euler(rot)); up = Vector((0, 0, 1))
    lathe([(0, .1), (.13, .09), (.17, .04), (.17, -.05)], mat('sw', '#ff5a3c', .3, coat=.8), Vector((0, 0, .55))+up*.44+fwd*(-.35))
    camera(50, 4.2, target=(0, 0, .4))
elif prop in ('knob', 'knob-dark'):
    c1 = {'knob': '#ff5a3c', 'knob-dark': '#f7f3e8'}[prop]
    pr = [(0, .5)]+[(.92*math.sin(t*math.pi/2/14), .16+.34*math.cos(t*math.pi/2/14)) for t in range(1, 15)]+[(.95, .1), (.92, 0)]
    lathe(pr, mat('k', c1, .14, coat=1, sss=.03)); camera(90, 2.05, (160, 160))
elif prop.startswith('label'):
    cc = {'label-red': '#e8412a', 'label-blue': '#2f49d1', 'label-black': '#1c1b22', 'label-green': '#1f8f5f'}[prop]
    b = lambda u, v: .018*math.sin(math.pi*v)**.5 + .02*(2*u-1)**6 + .006*math.sin(u*19)
    sheet(6, .92, mat('l', cc, .2, coat=.8, bump=.12, bscale=9), bend=b, n=90, thick=.03)
    light((-1.5, 1.1, 2.2), .5, 14, '#ffffff'); camera(90, 6.16, (1000, 160))
elif prop == 'ring':
    pts = [(-.62, .02), (-.7, .3), (-.45, .62), (0, .74), (.45, .62), (.7, .3), (.62, .02)]
    for dy in (-.1, .1):
        cu = bpy.data.curves.new('w', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = .062; cu.bevel_resolution = 8; cu.resolution_u = 24
        sp = cu.splines.new('NURBS'); sp.points.add(len(pts)-1); sp.use_endpoint_u = True; sp.order_u = 4
        for q, (x, z) in zip(sp.points, pts): q.co = (x, dy, z, 1)
        o = bpy.data.objects.new('w', cu); cu.materials.append(mat('m', '#d8d6d2', .16, metal=1)); link(o)
    light((-2, 2, 3), 1, 60); camera(90, 1.7, (240, 96))
elif prop == 'crayon':
    def cray(col, pap, x, y, z, a):
        rot_ = (0, rad(90), rad(a)); L_ = (x, y, z); wax = mat('w'+col, col, .42, coat=.25, bump=.25, bscale=18); pp = mat('p'+col, pap, .7, bump=.15, bscale=40)
        lathe([(0, 0), (.3, 0), (.32, .03), (.32, .25)], wax, L_, rot_); lathe([(.32, .25), (.345, .25), (.345, 2.6), (.32, 2.6)], pp, L_, rot_)
        lathe([(.347, .5), (.347, .56)], mat('k', '#1c1b22', .6), L_, rot_); lathe([(.347, 2.3), (.347, 2.36)], mat('k', '#1c1b22', .6), L_, rot_)
        lathe([(.32, 2.6), (.32, 2.72), (.24, 2.78), (.1, 3.3), (.06, 3.36), (0, 3.37)], wax, L_, rot_)
    cray('#2f49d1', '#5f78ee', -1.35, -.75, .35, 28); cray('#ff5a3c', '#ff8a70', -1.1, 1.1, .35, -22); cray('#1f8f5f', '#58b88b', -1.55, .1, .95, 4)
    camera(58, 4.3, target=(.1, 0, .3))
elif prop == 'peg':
    # a wooden clothes peg seen from the front: two halves, a wire spring round the middle
    for z in (0, .2):
        me = bpy.data.meshes.new('p'); T_ = .15
        out = [(-.2, -1.0), (-.13, -1.06), (.13, -1.06), (.2, -1.0), (.2, .82), (.15, 1.02), (.06, 1.08), (-.06, 1.08), (-.15, 1.02), (-.2, .82)]
        n = len(out); vs = [(x, y, z) for x, y in out]+[(x, y, z+T_) for x, y in out]
        me.from_pydata(vs, [], [tuple(range(n-1, -1, -1)), tuple(range(n, 2*n))]+[(i, (i+1) % n, n+(i+1) % n, n+i) for i in range(n)])
        o = bpy.data.objects.new('p', me); link(o, mat('w', '#d9aa6b', .55, coat=.12, bump=.55, bscale=7)); o.scale = (1, 1, 1)
        b_ = o.modifiers.new('b', 'BEVEL'); b_.width = .035; b_.segments = 4
    st = mat('st', '#cfd2d6', .2, metal=1)
    for y in (-.02, .07, .16, .25):
        cu = bpy.data.curves.new('w', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = .042; cu.bevel_resolution = 6; sp = cu.splines.new('NURBS'); pts = [(-.27, y-.03, .1), (-.24, y-.02, .36), (0, y, .44), (.24, y+.02, .36), (.27, y+.03, .1)]
        sp.points.add(4); sp.use_endpoint_u = True; sp.order_u = 4
        for q, c_ in zip(sp.points, pts): q.co = (*c_, 1)
        o = bpy.data.objects.new('w', cu); cu.materials.append(st); link(o)
    camera(90, 2.4, (200, 420))
elif prop == 'line':
    # the tray icon: three prints pegged on a string
    st = mat('s', '#e8dcc0', .8, bump=.6, bscale=40); wd = mat('w', '#d9aa6b', .55, coat=.15, bump=.4, bscale=9); wh = mat('pp', '#fbf8f0', .6)
    cu = bpy.data.curves.new('w', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = .045; sp = cu.splines.new('NURBS'); sp.points.add(4); sp.use_endpoint_u = True; sp.order_u = 4
    sg = lambda x: 1.18+.10*x*x
    for q, x in zip(sp.points, (-2.5, -1.2, 0, 1.2, 2.5)): q.co = (x, sg(x), .16, 1)
    o = bpy.data.objects.new('w', cu); cu.materials.append(st); link(o)
    A = os.environ.get('ART', R+'/art/pictures')
    for i, (f, x, a) in enumerate((('sunflowers', -1.42, 5), ('great-wave', 0, -3), ('pearl-earring', 1.42, -7))):
        y = sg(x)-.92; ro = (rad(-4), 0, rad(a)); sheet(1.16, 1.42, wh, (x, y, .05+i*.02), ro, thick=.03, bend=lambda u, v: .10*(1-v)**2); im_ = bpy.data.images.load(f'{A}/{f}.jpg'); ar = im_.size[0]/im_.size[1]; t_ = 1.02/1.12
        u = (0, .5-ar/t_/2, 1, .5+ar/t_/2) if ar < t_ else (.5-t_/ar/2, 0, .5+t_/ar/2, 1)
        sheet(1.02, 1.12, mat('i', img=f'{A}/{f}.jpg', rough=.25, coat=.5), (x+math.sin(rad(a))*-.08, y+.07, .075+i*.02), ro, uv=u, thick=0, bend=lambda u, v: .10*(1-v)**2)
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x-math.sin(rad(a))*.72, sg(x)-.10, .22), rotation=(0, 0, rad(a+4))); c_ = bpy.context.object; c_.scale = (.15, .56, .17); c_.data.materials.append(wd); b_ = c_.modifiers.new('b', 'BEVEL'); b_.width = .04; b_.segments = 4
    camera(70, 4.9, (640, 460), target=(0, .4, 0))
elif prop == 'pin':
    r = mat('r', '#ff5a3c', .12, coat=1, sss=.03)
    lathe([(0, .95), (.3, .94), (.36, .88), (.35, .8), (.2, .72), (.17, .3), (.34, .14), (.36, .06), (.3, 0), (0, 0)], r, (0, 0, .5), (rad(-14), rad(16), 0))
    camera(62, 1.7, (200, 200), target=(.1, .1, .95))
sc.render.filepath = f'{OUT}/{prop}.png'; bpy.ops.render.render(write_still=True)
