"""Shared helpers for the prop scripts. Fronts face Blender -Y, which exports to +Z.
Each prop script is exec'd in Blender after this file."""
import bpy, bmesh, math, os, random
from mathutils import Vector as V, Matrix, Quaternion
from mathutils.bvhtree import BVHTree

ROOT = '/home/coldvisions/Dev/3DPortfolio'
TINT = dict(laminate='cdbd96', plastic='d8cfae', steel='8d8c84', edging='5a3a24', chair='4a3020', frame='7a6a50',
            door_front='6b4a30', print_card='e8e2cc', print_note='e9dfa8', print_cv='efede4', print_nameplate='b9b4a2',
            cereal='f5cf2e', mug='b9b29a', chipboard='a8814f', mat='5f5340', mat_border='3f362b', lamp='c9752e', print_flap='9a988c', print_sticker='d9d2b8')

def paint(h, k=1.0):
    """'#rrggbb' as a linear vertex colour, times k."""
    h = h.lstrip('#'); return tuple(k*((c/12.92) if c <= .04045 else ((c+.055)/1.055)**2.4) for c in (int(h[i:i+2],16)/255 for i in (0,2,4)))

def clear():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    for c in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.lights, bpy.data.cameras, bpy.data.worlds):
        for d in list(c):
            if d.name != 'Render Result': c.remove(d)

def mat(name):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_backface_culling = True
    return m

def boxuv(p, n):
    a = [abs(c) for c in n]
    if a[2] >= max(a[0], a[1]): return (p.x, p.y)
    if a[1] >= a[0]: return (p.x if n.y < 0 else -p.x, p.z)
    return (p.y if n.x > 0 else -p.y, p.z)

class Mesh:
    """Collects faces: points in world space, one uv per corner, a material, a smooth flag, a fixed shade: a number, or paint() for a colour."""
    def __init__(s, uv=None): s.f = []; s.uv = uv   # uv(point, normal) replaces the tiling box projection, for props with their own picture
    def face(s, pts, uvs=None, m='steel', smooth=False, shade=1.0):
        pts = [V(p) for p in pts]
        if uvs is None:
            n = (pts[1]-pts[0]).cross(pts[2]-pts[0])
            uvs = [(s.uv or boxuv)(p, n) for p in pts]
        s.f.append((pts, uvs, m, smooth, shade))
    def grid(s, P, UV=None, m='steel', smooth=True, shade=1.0):
        """P[row][col], rows going up, columns going right as seen from outside."""
        for i in range(len(P)-1):
            for j in range(len(P[0])-1):
                ix = ((i,j),(i,j+1),(i+1,j+1),(i+1,j))
                s.face([P[a][b] for a,b in ix], UV and [UV[a][b] for a,b in ix], m, smooth, shade)
    def box(s, size, at=(0,0,0), bevel=.003, m='steel', rot=None, shade=1.0):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.scale(bm, vec=size, verts=bm.verts)
        if bevel: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=1, affect='EDGES')
        R = rot or Matrix.Identity(3)
        bm.normal_update()
        for f in bm.faces:
            uv = None if s.uv else [boxuv(v.co, f.normal) for v in f.verts]
            s.face([R @ v.co + V(at) for v in f.verts], uv, m, False, shade)
        bm.free()
    def tube(s, path, r, n=6, m='steel', caps=True, flat=1.0, up=None, smooth=True):
        """Sweep an n-gon along a path with steady frames. flat squashes the section."""
        path = [V(p) for p in path]; rings = []; L = 0
        t0 = (path[1]-path[0]).normalized()
        u = (V(up) if up else (V((1,0,0)) if abs(t0.x) < .8 else V((0,1,0)))); u = (u - t0*u.dot(t0)).normalized()
        rr = r if hasattr(r, '__len__') else [r]*len(path)
        for i, p in enumerate(path):
            d = (path[min(i+1,len(path)-1)] - path[max(i-1,0)]).normalized()
            u = (u - d*u.dot(d)).normalized(); w = d.cross(u)
            if i: L += (p-path[i-1]).length
            rings.append(([p + (u*math.cos(a)*flat + w*math.sin(a))*rr[i] for a in [2*math.pi*(k+.5)/n for k in range(n)]], L))
        for (A,la),(B,lb) in zip(rings, rings[1:]):
            for k in range(n):
                q = (k+1) % n; c = 2*math.pi*max(rr)/n
                s.face([A[k],A[q],B[q],B[k]], [(k*c,la),((k+1)*c,la),((k+1)*c,lb),(k*c,lb)], m, smooth)
        if caps: s.face(rings[0][0][::-1], None, m); s.face(rings[-1][0], None, m)
    def lathe(s, prof, n=12, at=(0,0,0), axis='Z', m='steel', smooth=True, shades=None):
        """prof: (radius, height) from the start outwards. Axis Z is up, axis Y points at the visitor."""
        def pt(r, h, a):
            p = V((r*math.cos(a), r*math.sin(a), h))
            if axis == 'Y': p = V((p.x, -p.z, p.y))
            return p + V(at)
        L = 0; R = max(r for r,_ in prof)
        for i,((r0,h0),(r1,h1)) in enumerate(zip(prof, prof[1:])):
            d = math.hypot(r1-r0, h1-h0); sh = shades[i] if shades else 1
            for k in range(n):
                a, b = 2*math.pi*k/n, 2*math.pi*(k+1)/n; c = 2*math.pi*R/n
                P = [(pt(r0,h0,a),(k*c,L)),(pt(r0,h0,b),(k*c+c,L)),(pt(r1,h1,b),(k*c+c,L+d)),(pt(r1,h1,a),(k*c,L+d))]
                if r0 < 1e-6: P.pop(1)
                elif r1 < 1e-6: P.pop(2)
                s.face([p for p,_ in P], [u for _,u in P], m, smooth, sh)
            L += d
    def make(s, name, parent=None, origin=(0,0,0), rot=None):
        """Geometry is given in world space, unrotated; rot is an Euler left on the object, about origin."""
        bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap'); sh = bm.faces.layers.float_vector.new('shade')
        ms = []; cache = {}
        def vert(p):
            k = tuple(round(c*2e5) for c in p)   # weld at 5 micrometres
            if k not in cache: cache[k] = bm.verts.new(p - V(origin))
            return cache[k]
        for pts, uvs, m, smooth, shade in s.f:
            vs = [vert(p) for p in pts]
            keep = [i for i, v in enumerate(vs) if v not in vs[:i]]      # quads that taper to a point
            if len(keep) < 3: continue
            vs, uvs = [vs[i] for i in keep], [uvs[i] for i in keep]
            if m not in ms: ms.append(m)
            try: f = bm.faces.new(vs)
            except ValueError: raise Exception(f'duplicate face in {name}')
            f.material_index = ms.index(m); f.smooth = smooth; f[sh] = shade if hasattr(shade, '__len__') else (shade,)*3
            for l, uv in zip(f.loops, uvs): l[uvl].uv = uv
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
        me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
        for m in ms: me.materials.append(mat(m))
        o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
        o.location = origin
        if rot: o.rotation_euler = rot
        if parent: o.parent = parent; o.location = V(origin) - V(parent.location)
        return o

SPAN = (-1, -.86, -.5, 0, .5, .86, 1)
def ring(w, h, cz, y, n=0, cx=0, span=SPAN):
    """Points round a w x h rectangle facing the visitor, counter-clockwise from bottom left. n rounds the corners: 6 soft, 14 tight, 0 square."""
    a = span[:-1]; q = [(u,-1) for u in a]+[(1,v) for v in a]+[(-u,1) for u in a]+[(-1,-v) for v in a]
    k = lambda u, v: (abs(u)**n+abs(v)**n)**(-1/n) if n else 1
    return [V((cx+u*k(u,v)*w/2, y, cz+v*k(u,v)*h/2)) for u,v in q]
def remap(M, n0, fn):
    """Moves the uvs of every face added since n0 = len(M.f) into an atlas."""
    for i in range(n0, len(M.f)): f = M.f[i]; M.f[i] = (f[0], [fn(*uv) for uv in f[1]], *f[2:])
def loft(M, A, B, m, smooth=True, shade=1.0, uv=None):
    """Skin between two rings. A is further back or further out than B."""
    for i in range(len(A)):
        k = (i+1) % len(A); P = [A[i],A[k],B[k],B[i]]; M.face(P, uv and [uv(p) for p in P], m, smooth, shade)
def glass(M, w, h, cz, y, bulge, n, m, span=SPAN):
    """Curved tube front filling ring(w, h, cz, y, n). UV 0..1 over the glass, picture top at the top."""
    def pt(u, v):
        t = max(abs(u),abs(v)); k = 1; b_ = bulge*((1-u*u)*(1-v*v))**.8
        if n and t: a, b = u/t, v/t; k = 1+((abs(a)**n+abs(b)**n)**(-1/n)-1)*t**4
        u, v = u*k, v*k
        return V((u*w/2, y-b_, cz+v*h/2)), ((u+1)/2, (v+1)/2)
    G = [[pt(u,v) for u in span] for v in span]
    M.grid([[p for p,_ in r] for r in G], [[t for _,t in r] for r in G], m)

def empty(name, at=(0,0,0), parent=None):
    o = bpy.data.objects.new(name, None); bpy.context.collection.objects.link(o)
    o.empty_display_size = .05; o.location = at
    if parent: o.parent = parent; o.location = V(at) - V(parent.location)
    return o

def sharpen(o, deg=40):
    """Smooth faces, but keep edges over the angle hard."""
    bm = bmesh.new(); bm.from_mesh(o.data)
    for e in bm.edges:
        e.smooth = not (len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(deg))
    bm.to_mesh(o.data); bm.free()

def ao(objs, dist=.25, floor=None, low=.3, rays=64, lows={}):
    """Ambient shade by ray casting, multiplied by each face's fixed shade, into colour attribute 'Color'."""
    bpy.context.view_layer.update()
    vs, fs = [], []
    for o in objs:
        b = len(vs); vs += [o.matrix_world @ v.co for v in o.data.vertices]
        fs += [[b+i for i in p.vertices] for p in o.data.polygons]
    if floor is not None:
        b = len(vs); vs += [V((x,y,floor)) for x,y in ((-9,-9),(9,-9),(9,9),(-9,9))]; fs.append([b,b+1,b+2,b+3])
    tree = BVHTree.FromPolygons(vs, fs)
    dirs = []
    for i in range(rays):  # cosine-weighted
        z = math.sqrt(1-(i+.5)/rays); a = i*2.39996; r = math.sqrt(1-z*z); dirs.append(V((r*math.cos(a), r*math.sin(a), z)))
    for o in objs:
        me = o.data; me.update()
        for a in list(me.color_attributes): me.color_attributes.remove(a)
        me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
        me.color_attributes.active_color_index = 0; me.color_attributes.render_color_index = 0
        col = me.color_attributes['Color']; sh = [tuple(d.vector) for d in me.attributes['shade'].data]
        R = o.matrix_world.to_3x3(); vals = {}
        for p in me.polygons:
            c = o.matrix_world @ p.center
            for li in p.loop_indices:
                n = (R @ me.corner_normals[li].vector).normalized(); w = o.matrix_world @ me.vertices[me.loops[li].vertex_index].co
                q = V((0,0,1)).rotation_difference(n); st = w.lerp(c, .06) + n*.0008
                hit = 0
                for d in dirs:
                    h = tree.ray_cast(st, q @ d, dist)
                    if h[0] is not None: hit += 1 - h[3]/dist
                lo = lows.get(o.name, low); v = lo + (1-lo)*(1-hit/rays)
                vals.setdefault((me.loops[li].vertex_index, tuple(round(x,2) for x in n)), []).append((li, v, sh[p.index]))
        for g in vals.values():
            m = sum(v for _,v,_ in g)/len(g)
            for li,_,s in g: col.data[li].color = (m*s[0],m*s[1],m*s[2],1)
        me.attributes.remove(me.attributes['shade'])

def soften(o, names, k):
    """Keep only a share k of the baked darkness on these materials."""
    me = o.data; col = me.color_attributes['Color']
    for p in me.polygons:
        if me.materials[p.material_index].name in names:
            for li in p.loop_indices: c = 1-(1-col.data[li].color[0])*k; col.data[li].color = (c,c,c,1)

def export(name):
    for m in bpy.data.materials:
        m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
        out = nt.nodes.new('ShaderNodeOutputMaterial'); b = nt.nodes.new('ShaderNodeBsdfPrincipled')
        b.inputs['Base Color'].default_value = (1,1,1,1); b.inputs['Metallic'].default_value = 0; b.inputs['Roughness'].default_value = .85
        nt.links.new(b.outputs[0], out.inputs[0])
    bpy.ops.export_scene.gltf(filepath=f'{ROOT}/public/models/{name}.glb', export_format='GLB', export_image_format='NONE',
        export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_apply=True, export_animations=False,
        export_yup=True, export_cameras=False, export_lights=False)

def preview(checker=False):
    """Preview materials: the real PNG if it exists, else a checker or the palette tint. Never exported."""
    used = {}
    for m in bpy.data.materials:
        nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Color'
        mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
        nt.links.new(vc.outputs[0], mx.inputs[7]); nt.links.new(mx.outputs[2], b.inputs['Base Color'])
        art = m.name[6:] if m.name.startswith('print_') else m.name
        names = (m.name, art, 'door' if m.name == 'door_front' else art)
        cand = [f'{ROOT}/public/textures/{d}{n}.png' for n in names for d in ('', 'print/', 'a/')]
        p = next((c for c in cand if os.path.exists(c)), None)
        used[m.name] = p
        if p and not checker:
            t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(p, check_existing=True); t.interpolation = 'Closest'
            nt.links.new(t.outputs[0], mx.inputs[6])
            if not (m.name.startswith('print_') or m.name in ('cereal','door_front')):   # tiling, metres per repeat as in src/engine/assets.ts
                uv = nt.nodes.new('ShaderNodeUVMap'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1/dict(mat=.6, chipboard=.25, mug=.25, lamp=.25).get(m.name,.5),)*3
                k_ = mp.inputs['Scale'].default_value[0]; mp.inputs['Location'].default_value = (0, 1-k_, 0); nt.links.new(uv.outputs[0], mp.inputs[0]); nt.links.new(mp.outputs[0], t.inputs[0])
        elif checker:
            im = bpy.data.images.get('uvgrid') or bpy.data.images.new('uvgrid', 1024, 1024)
            im.source = 'GENERATED'; im.generated_type = 'COLOR_GRID'
            t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; nt.links.new(t.outputs[0], mx.inputs[6])
        else:
            h = TINT[m.name]; mx.inputs[6].default_value = [((int(h[i:i+2],16)/255)**2.2) for i in (0,2,4)] + [1]
    return used

def shoot(path, cam, look, fov=50, size=(900,700), floor=None, shift=0):
    """Camera with a vertical field of view, like three.js."""
    sc = bpy.context.scene
    for o in list(bpy.data.objects):
        if o.name.startswith('_'): bpy.data.objects.remove(o)
    if not sc.world: sc.world = bpy.data.worlds.new('w')
    sc.world.use_nodes = True; bg = next((n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND'), None)
    if bg: bg.inputs[0].default_value = (.35,.37,.33,1); bg.inputs[1].default_value = .9
    c = bpy.data.cameras.new('_cam'); c.sensor_fit = 'VERTICAL'; c.angle = math.radians(fov); c.clip_start = .01; c.shift_y = -shift
    co = bpy.data.objects.new('_cam', c); sc.collection.objects.link(co); co.location = cam
    co.rotation_euler = (V(look)-V(cam)).to_track_quat('-Z','Y').to_euler(); sc.camera = co
    l = bpy.data.lights.new('_sun','SUN'); l.energy = 2.2; l.angle = .2
    lo = bpy.data.objects.new('_sun', l); sc.collection.objects.link(lo); lo.rotation_euler = (math.radians(40), 0, math.radians(-35))
    if floor is not None:
        me = bpy.data.meshes.new('_floor'); me.from_pydata([(-4,-4,floor),(4,-4,floor),(4,4,floor),(-4,4,floor)],[],[(0,1,2,3)])
        sc.collection.objects.link(bpy.data.objects.new('_floor', me))
    sc.render.resolution_x, sc.render.resolution_y = size; sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = 'Standard'
    sc.render.filepath = path; sc.render.image_settings.file_format = 'PNG'
    bpy.ops.render.render(write_still=True)

def save(name):
    for o in list(bpy.data.objects):
        if o.name.startswith('_'): bpy.data.objects.remove(o)
    bpy.ops.wm.save_as_mainfile(filepath=f'{ROOT}/assets-src/blender/{name}.blend', copy=True)

def tris(): return {o.name: sum(len(p.vertices)-2 for p in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH' and o.name[0] != '_'}
def openness(o):
    """Open edges and signed volume in ml. A closed shell gives (0, positive)."""
    b = bmesh.new(); b.from_mesh(o.data); r = sum(not x.is_manifold for x in b.edges); v = b.calc_volume(signed=True); b.free(); return r, round(v*1e6,2)
