clear()
W, D, H, T, C = .19, .065, .30, .0012, .0025     # wide, deep, high, card thickness, corner chamfer
hw, hd = W/2, D/2
S = 1024
def uv(x, y): return (x/S, 1 - y/S)

def bend(p):
    """All wear on the shape, as one function of position so shared borders stay shut."""
    x, y, z = p; t = max(0, min(1, z/H))
    belly = max(0, 1-(x/hw)**2) * math.sin(math.pi*t)**.8
    y += (-.005 if y < 0 else .0025) * belly * min(1, abs(y)/(hd-.004))
    # dent in the front, low on the right, and a crushed upper left corner
    if y < 0: y += .0032*math.exp(-((x-.045)**2+(z-.085)**2)/.0007)
    k = math.exp(-((x+hw)**2+(y+hd)**2+(z-.262)**2)/.0009)
    x += .0038*k; y += .0034*k
    # side panels suck in a little, the top leans to the right and back
    x -= math.copysign(.0009, x)*math.sin(math.pi*t)*max(0, 1-(y/hd)**2)*min(1, abs(x)/hw)
    x += .006*t; y += .004*t; z += .0018*(x/hw)*t
    return V((x, y, z))

rows = [0,.035,.085,.135,.19,.245,.28,H]
xs = [-hw+C, -.045, .0, .045, hw-C]
ds = [0, C, D/2, D-C, D]           # depth stations along a side
def outer(x, y, z): return bend((x, y, z))
def inner(x, y, z):
    i = T + (.0012 if .01 < z < H else 0)            # the middle row hides deeper, clear of the dents
    return bend((x*(1-i/hw), y*(1-i/hd), z if z > .01 else T))
G = lambda i, j, n, m: uv(12 + 470*i/n, 882 + 130*j/m)     # grey card, a few pixels inside its area

front, back, body = Mesh(), Mesh(), Mesh()
def side_pts(sgn):   # going right as seen from outside; +1 starts at the front, -1 at the back
    out = []
    for d in ds:
        y = -hd+d if sgn > 0 else hd-d
        out.append((sgn*(hw - (C if d in (0, D) else 0)), y, d))
    return out
for M, sgn, px in ((front,-1,0),(back,1,510)):
    cols = xs if sgn < 0 else xs[::-1]
    U = lambda x: px + 2000*(x+hw if sgn < 0 else hw-x)
    M.grid([[outer(x, sgn*hd, z) for x in cols] for z in rows], [[uv(U(x), 730-2000*z) for x in cols] for z in rows], 'cereal')
    ic = cols[::-1]
    M.grid([[inner(x, sgn*hd, z) for x in ic] for z in (0,.262,H)], [[G(i,1-j,4,1) for i in range(5)] for j in (0,.87,1)], 'cereal')
    M.grid([[outer(x, sgn*hd, H) for x in cols],[inner(x, sgn*hd, H) for x in cols]], [[G(i,1-j*.03,4,1) for i in range(5)] for j in (0,1)], 'cereal', False)
for sgn, px in ((1,380),(-1,890)):
    sp = side_pts(sgn)
    body.grid([[outer(x,y,z) for x,y,_ in sp] for z in rows], [[uv(px+2000*d, 730-2000*z) for *_,d in sp] for z in rows], 'cereal')
    ip = sp[::-1]
    body.grid([[inner(x,y,z) for x,y,_ in ip] for z in (0,.262,H)], [[G(i,1-j,4,1) for i in range(5)] for j in (0,.87,1)], 'cereal')
    body.grid([[outer(x,y,H) for x,y,_ in sp],[inner(x,y,H) for x,y,_ in sp]], [[G(i,1-j*.03,4,1) for i in range(5)] for j in (0,1)], 'cereal', False)
# bottom panel hinges on the front at y=730, plain fold-out net
def bx(x, y): return math.copysign(hw - (C if abs(y) > hd-C/2 else 0), x) if abs(x) > hw-C-1e-6 else x
ys = [-hd+d for d in ds]
P = [[outer(bx(x,y), y, 0) for x in xs] for y in ys]
Q = [[uv(2000*(x+hw), 730+2000*(y+hd)) for x in xs] for y in ys]
body.grid(P[::-1], Q[::-1], 'cereal', False)                 # faces down
P = [[inner(bx(x,y), y, 0) for x in xs] for y in ys]
body.grid(P, [[G(i,4-j,4,4) for i in range(5)] for j in range(5)], 'cereal', False)  # faces up

def flap(M, hinge0, hinge1, ang, length, taper, px, curl=0., n=4, k=2):
    """Card slab from a hinge line, print on the outside, hinge at atlas y=130 like the fold-out net.
    ang 0 lies flat inwards over the box, 90 stands up. hinge0->hinge1 goes right for someone facing the flap
    with its hinge at the far side; px are the atlas columns at those two ends."""
    a, b = V(hinge0), V(hinge1); right = (b-a).normalized(); inward = right.cross(V((0,0,1)))
    top, bot, UVt = [], [], []; at = V((0,0,0)); step = length/k
    for j in range(k+1):
        s = j/k; an = math.radians(ang + curl*s)
        d = inward*math.cos(an) + V((0,0,1))*math.sin(an); nrm = d.cross(right)
        if j: at = at + d*step
        r1, r2, r3 = [], [], []
        for i in range(n+1):
            f = i/n; e = taper*s*(1-2*f); p = a.lerp(b, f) + right*e + at
            r1.append(p + nrm*T); r2.append(p)
            r3.append(uv(px[0]+(px[1]-px[0])*f + 2000*e*(1 if px[1] > px[0] else -1), 130 - 2000*length*s))
        top.append(r1); bot.append(r2); UVt.append(r3)
    M.grid(top[::-1], UVt[::-1], 'cereal')
    M.grid(bot, [[G(i,k-j,n,k) for i in range(n+1)] for j in range(k+1)], 'cereal')
    g = lambda c: [[G(i,1-q*.03,c,1) for i in range(c+1)] for q in (0,1)]
    M.grid([bot[0][::-1], top[0][::-1]], g(n), 'cereal', False)
    M.grid([bot[-1], top[-1]], g(n), 'cereal', False)
    M.grid([[r[0] for r in bot], [r[0] for r in top]], g(k), 'cereal', False)
    M.grid([[r[-1] for r in bot][::-1], [r[-1] for r in top][::-1]], g(k), 'cereal', False)
def rim(x, y): return bend((x, y, H))
e = .003
flapM = Mesh(); hb = (rim(-hw+e, hd-T), rim(hw-e, hd-T))
flap(flapM, *hb, 28, .0635, .004, (884,516), curl=16)                                             # outer, hinged at the back
inn = Mesh()
flap(inn, rim(hw-e, -hd+T), rim(-hw+e, -hd+T), -58, .045, .010, (374,6), curl=-14, n=2)          # front, folded in
flap(inn, rim(-hw+T, -hd+e), rim(-hw+T, hd-e), -30, .055, .008, (1014,896), n=2, k=1)            # left
flap(inn, rim(hw-T, hd-e), rim(hw-T, -hd+e), -44, .055, .008, (504,386), n=2, k=1)               # right
# inner bag: a crumpled closed lump that shows between the flaps
bag = Mesh(); random.seed(4); N = 8
def ring(rx, ry, z, j): return [bend((rx*math.cos(a)+j*random.uniform(-1,1), .004+ry*math.sin(a)+j*.5*random.uniform(-1,1), z+j*1.6*random.uniform(-1,1))) for a in [2*math.pi*i/N for i in range(N)]]
R = [ring(.078,.022,.215,.0), ring(.070,.020,.272,.003), ring(.054,.006,.306,.005)]
for i in range(2):
    for q in range(N):
        n_ = (q+1) % N; u = lambda q_, h: uv(535+470*q_/N, 1012-125*h/2)
        bag.face([R[i][q],R[i][n_],R[i+1][n_],R[i+1][q]], [u(q,i),u(q+1,i),u(q+1,i+1),u(q,i+1)], 'cereal', False)
for r, s in ((R[0][::-1],-1),(R[2],1)):
    ix = range(N)[::s]
    bag.face(r, [uv(770+200*math.cos(6.283*i/N), 942-55*s*math.sin(6.283*i/N)) for i in ix], 'cereal')

root = empty('cereal', (0,0,H/2)); empty('rest', (0,0,0), root)
objs = [front.make('front', root, (0,0,H/2)), back.make('back', root, (0,0,H/2)), body.make('body', root, (0,0,H/2)),
        flapM.make('flap', root, tuple((hb[0]+hb[1])/2)), inn.make('flaps_inner', root, (0,0,H/2)), bag.make('bag', root, (0,0,H/2))]
for o in objs: sharpen(o, 50)
ao(objs, dist=.08, low=.35)

# checks: every separate shell closed, print never mirrored
bm = bmesh.new()
for o in objs[:3]: bm.from_mesh(o.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
open_body = sum(not x.is_manifold for x in bm.edges); vol = bm.calc_volume(signed=True); bm.free()
# seen straight on, the grey inside must never poke through the print
bpy.context.view_layer.update(); vs, fs, grey = [], [], []
for o in objs[:3]:
    b = len(vs); vs += [o.matrix_world @ v.co for v in o.data.vertices]
    for p in o.data.polygons:
        fs.append([b+i for i in p.vertices]); grey.append(all(o.data.uv_layers[0].data[l].uv.y < 1-869/S for l in p.loop_indices))
tree = BVHTree.FromPolygons(vs, fs); poke = 0
for i in range(60):
    for j in range(100):
        a, z = (i+.5)/60-.5, .003+.293*j/99
        for o_, d_ in (((a*.18+.006*(z/H),-1,z),(0,1,0)),((a*.18+.006*(z/H),1,z),(0,-1,0)),((-1,a*.055+.004*(z/H),z),(1,0,0)),((1,a*.055+.004*(z/H),z),(-1,0,0))):
            h_ = tree.ray_cast(V(o_), V(d_)); poke += h_[2] is None or grey[h_[2]]
mir = {}
for o in objs:
    u = o.data.uv_layers[0].data
    for p in o.data.polygons:
        q = [u[i].uv for i in p.loop_indices]; a = sum(q[i].x*q[(i+1)%len(q)].y-q[(i+1)%len(q)].x*q[i].y for i in range(len(q)))
        if a <= 0: mir[o.name] = mir.get(o.name,0)+1
assert poke == 0 and open_body == 0 and not mir, (poke, open_body, mir)
result = dict(poke=poke, tris=tris(), total=sum(tris().values()), open_body=open_body, vol_ml=vol*1e6, others={o.name:openness(o) for o in objs[3:]}, mirrored=mir)
export('cereal')
