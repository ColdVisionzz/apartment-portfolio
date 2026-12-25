"""The six figurines, one factory: figurine_door, _player, _suitcase, _bouncer, _padlock and _light.glb. ONLY = 'player' builds that one. New, shiny plastic toys. Fronts to the visitor. The origin is on the axis of the base, half way up; the empty `rest` is where it stands.
Plastic is material `gloss`: its colours are in the vertex colours, times a gentle baked shade. Labels, papers and covers use `print_figurines` (assets-src/print/figurines.html, 1024 x 1304 units: a row of 256 each, then the four names in cells of 512 x 140).
The logo on the suitcase is its own square, material `print_logo`. The lit lamp of figurine_light is its own mesh `lamp`, material `toy_lamp`. The player has a sheet of its own, `print_player`, 1024 x 396 units: one row and one name. Its disc is its own mesh `disc`, which turns about its middle. So has the door, `print_door`."""
RED, BLUE, YELLOW, GREEN, ORANGE, TEAL = '#b80c18', '#0a3cb4', '#f8b400', '#0a8a32', '#e05200', '#067880'
BLACK, DARK, WHITE, STEEL = '#000000', '#15171c', '#f2f0ea', '#aab0b8'
BR, BH = .040, .018
DEEP = .008       # how far a foot goes on below z = 0, to make room for a name that can be read on a phone
MR = lambda a, ax: Matrix.Rotation(math.radians(a), 4, ax)
MT = lambda x=0, y=0, z=0: Matrix.Translation((x, y, z))
I4 = Matrix.Identity(4)

def curve(pts, n):
    """A smooth line through the points (any number of coordinates), n steps between each two."""
    P = [tuple(2*a-b for a, b in zip(pts[0], pts[1])), *map(tuple, pts), tuple(2*a-b for a, b in zip(pts[-1], pts[-2]))]; out = []
    for a, b, c, d in zip(P, P[1:], P[2:], P[3:]):
        for k in range(n):
            t = k/n; out.append(tuple(.5*(2*q+(r-p)*t+(2*p-5*q+4*r-s)*t*t+(3*q-p-3*r+s)*t**3) for p, q, r, s in zip(a, b, c, d)))
    return out+[tuple(pts[-1])]

def bent(pts, rads, step=10):
    """A line with every corner rounded to its own radius, a point for every `step` degrees: elbows that don't crease."""
    P = [V(p) for p in pts]; out = [P[0]]
    for a, e, b, R in zip(P, P[1:], P[2:], rads):
        u, v = (a-e).normalized(), (b-e).normalized(); h = u.angle(v)/2; c = e+(u+v).normalized()*R/math.sin(h); p, q = e+u*R/math.tan(h)-c, e+v*R/math.tan(h)-c
        n = max(2, math.ceil(math.degrees(math.pi-2*h)/step)); w = p.angle(q); out += [c+(p*math.sin(w*(1-j/n))+q*math.sin(w*j/n))/math.sin(w) for j in range(n+1)]
    return out+[P[-1]]

class Toy(Mesh):
    def __init__(s, row, rows=4, art='print_figurines'): super().__init__(); s.row = row; s.names = 256*rows; s.high = s.names+140*((rows+1)//2); s.art = art
    def at(s, x, y): return (x/1024, 1-(y+256*s.row)/s.high)
    def name(s, x, z, h): return ((512*(s.row%2)+256+x*6400)/1024, 1-(s.names+140*(s.row//2)+70-(z-h/2)*6400)/s.high)     # metres from the middle of the name and up from its foot
    def since(s, n0, col, X=I4):
        """Paints and moves everything added since n0."""
        for i in range(n0, len(s.f)): p, uv, m, sm, sh = s.f[i]; s.f[i] = ([X @ q for q in p], uv, 'gloss' if col else m, True if col else sm, paint(col) if col else sh)
    def slab(s, w, h, d, R, r, col, X=I4, k=6, n=3):
        """A rounded box, w x h seen from the front, d deep. R rounds the outline, r every edge. k and n: steps round them, n = 0 leaves the edges square."""
        def ring(i, y):
            q = max(R-i, .0001); a, b = w/2-i-q, h/2-i-q
            return [V((sx*a+q*math.cos(t), y, sz*b+q*math.sin(t))) for sx, sz, t0 in ((1,-1,-90),(1,1,0),(-1,1,90),(-1,-1,180)) for t in [math.radians(t0+90*j/k) for j in range(k+1)]]
        arc = [(r*(1-math.sin(t)), r*(1-math.cos(t))) for t in [math.pi/2*j/n for j in range(n+1)]] if n else [(0,0)]
        G = [ring(i, d/2-o) for i, o in arc]+[ring(i, -d/2+o) for i, o in arc[::-1]]; n0 = len(s.f)
        for A, B in zip(G, G[1:]):
            if A[0].y-B[0].y > 1e-6: loft(s, A, B, 'gloss')
        s.face(G[0][::-1]); s.face(G[-1]); s.since(n0, col, X)
    def cushion(s, w, h, d, R, r, L, b, col, X, k=6, n=3, N=12):
        """A rounded box whose front swells by b, so the shine has something to slide over. The logo is the middle L x L of that front, part of the same skin: seen from the front its picture is flat and square."""
        def ring(i, y):
            q, a, c = R-i, w/2-R, h/2-R; C = [[V((sx*a+q*math.cos(t), y, sz*c+q*math.sin(t))) for t in [math.radians(t0+90*j/k) for j in range(k+1)]] for sx, sz, t0 in ((1,-1,-90),(1,1,0),(-1,1,90),(-1,-1,180))]
            return [p for A, B in zip(C, C[1:]+C[:1]) for p in A+[A[-1].lerp(B[0], j/(N-k)) for j in range(1, N-k)]]
        arc = [(r*(1-math.sin(t)), r*(1-math.cos(t))) for t in [math.pi/2*j/n for j in range(n+1)]]; G = [ring(i, d/2-o) for i, o in arc]+[ring(i, -d/2+o) for i, o in arc[::-1]]; n0 = len(s.f)
        for A, B in zip(G, G[1:]): loft(s, A, B, 'gloss')
        s.face(G[0][::-1])
        P = lambda i, j: (lambda x, z: V((x, -d/2-b*(1-abs(x/(w/2-r))**2.2)*(1-abs(z/(h/2-r))**2.2), z)))((i/N-.5)*L, (j/N-.5)*L)
        edge = [(i,0) for i in range(N)]+[(N,j) for j in range(N)]+[(i,N) for i in range(N,0,-1)]+[(0,j) for j in range(N,0,-1)]; o = N-k//2
        loft(s, G[-1], [P(*e) for e in edge[o:]+edge[:o]], 'gloss'); s.since(n0, col, X); n0 = len(s.f)
        s.grid([[P(i,j) for i in range(N+1)] for j in range(N+1)], [[(i/N,j/N) for i in range(N+1)] for j in range(N+1)], 'print_logo'); s.since(n0, None, X)
    def turn(s, prof, n, col, X=I4, squash=(1,1)):
        n0 = len(s.f); s.lathe(prof, n); s.since(n0, col, X @ Matrix.Diagonal((*squash,1,1)))
    def ball(s, at, r, col, n=16, sq=(1,1,1), X=I4):
        m = max(5, round(n*.5)); s.turn([(r*math.sin(a) if 0 < j < m else 0, -r*math.cos(a)) for j in range(m+1) for a in [math.pi*j/m]], n, col, X @ MT(*at) @ Matrix.Diagonal((*sq,1)))
    def grip(s, a, b, t, r, col, n=24):
        """A round hand with the stick a-b straight through its middle, so it closes round it cleanly. Returns its place."""
        c = a.lerp(b, t); s.ball((0,0,0), r, col, n, X=MT(*c) @ (b-a).to_track_quat('Z','Y').to_matrix().to_4x4()); return c
    def dome(s, x, z, y, r, h, col, X=I4, n=18, sq=(1,1)):
        """A flat button on something that faces the visitor."""
        s.turn([(r,-.0006),(r,h*.35),(r*.88,h*.75),(r*.6,h*.95),(0,h)], n, col, X @ MT(x,y,z) @ MR(90,'X'), sq)
    def limb(s, path, r, col, n=16, bend=15, X=I4, ends=(0,0)):
        """A bent, round arm through the points, with round ends if they show. r: one, or one per point. A new ring for every `bend` degrees, so straight parts cost nothing; 0 only uses the points."""
        r = r if hasattr(r, '__len__') else [r]*len(path); C = curve([(*p, q) for p, q in zip(path, r)], 12 if bend else 1); C = s.thin(C, bend) if bend else C; P = [V(c[:3]) for c in C]; Q = [c[3] for c in C]
        A, B = ([math.radians(88*(j+1)/e) for j in range(e)] for e in ends); a, b = (P[0]-P[1]).normalized(), (P[-1]-P[-2]).normalized()
        P = [P[0]+a*Q[0]*math.sin(t) for t in A[::-1]]+P+[P[-1]+b*Q[-1]*math.sin(t) for t in B]; Q = [Q[0]*math.cos(t) for t in A[::-1]]+Q+[Q[-1]*math.cos(t) for t in B]
        n0 = len(s.f); s.tube(P, Q, n, 'gloss'); s.since(n0, col, X)
    def thin(s, C, bend):
        P = [V(c[:3]) for c in C]; out, d0 = [0], P[1]-P[0]
        for i in range(1, len(P)-1):
            if math.degrees((P[i+1]-P[i]).angle(d0)) >= bend: out.append(i); d0 = P[i+1]-P[i]
        return [C[i] for i in out+[len(P)-1]]
    def rod(s, a, b, r, col, n=10, X=I4):
        n0 = len(s.f); s.tube([a, b], r, n, 'gloss'); s.since(n0, col, X)
    def print(s, w, h, X, q, m=None):
        """A flat picture facing the visitor: q is (x, y, w, h) on the row, or None for the logo."""
        uv = lambda u, v: s.at(q[0]+u*q[2], q[1]+(1-v)*q[3]) if q else (u, v)
        c = [(0,0),(1,0),(1,1),(0,1)]; s.face([X @ V(((u-.5)*w, 0, (v-.5)*h)) for u, v in c], [uv(*p) for p in c], m or s.art)
    def card(s, w, h, t, X, front, back=(205,130,30,40)):
        """Paper with a print on both sides."""
        n0 = len(s.f); s.box((w,t,h), (0,0,0), 0); s.since(n0, WHITE, X)
        s.print(w-.0008, h-.0008, X @ MT(0,-t/2-.0002,0), front); s.print(w-.0008, h-.0008, X @ MR(180,'Z') @ MT(0,-t/2-.0002,0), back)
    def sticker(s, X=I4): s.print(.038, .026, X @ MR(-9,'Z') @ MR(90,'X') @ MT(0,-.0002,0), (0,116,190,130))
    def base(s, col, w, sq=(1,1), round=48):
        """A round foot with the name on a label round its front, w metres as seen from the front. The letters are spread so they look flat from there. sq makes it oval."""
        r = .0032; arc = [math.pi/2*j/2 for j in range(3)]; b = -DEEP
        s.turn([(0,b),(BR-.0012,b),(BR,b+.0012)]+[(BR-r+r*math.cos(a), BH-r+r*math.sin(a)) for a in arc]+[(0,BH)], round, col, squash=sq); s.sticker(MT(0,0,b))
        n, z0, z1, R = 16, b+.0021, .0147, BR+.0003; E = Matrix.Diagonal((*sq,1)); A = [math.asin(w/2/R/sq[0])*(2*j/n-1) for j in range(n+1)]
        s.grid([[E @ V((R*math.sin(a), -R*math.cos(a), z)) for a in A] for z in (z0, z1)], [[s.name(sq[0]*R*math.sin(a), v, z1-z0) for a in A] for v in (0, z1-z0)], s.art)
    def finish(s, name, extra=None, right=0, part='lamp', about=(0,0,0), most=7500, size=1, domed=None):
        """Moves it to the right, centres it half way up, sizes it, shades, exports and saves."""
        xs = [p for f in s.f for p in f[0]]; low, top = (f(p.z for p in xs) for f in (min,max)); C = V((-right,0,(low+top)/2)); root = empty(name+'_root')
        for M in [s]+([extra] if extra else []): M.f = [([(p-C)*size for p in f[0]],*f[1:]) for f in M.f]
        obs = [s.make(name, root)]
        if extra: obs.append(extra.make(part, root, (V(about)-C)*size if part != 'lamp' else (0,0,0)))
        empty('rest', (right*size,0,(low-top)/2*size), root)
        for o in obs:   # flats stay flat, rounded edges carry the bend
            sharpen(o, 46); bpy.context.view_layer.objects.active = o
            m = o.modifiers.new('n', 'WEIGHTED_NORMAL'); m.keep_sharp = True; m.weight = 50; bpy.ops.object.modifier_apply(modifier='n')
            if domed: domed(o.data)
        ao(obs, dist=.022, low=.55, lows=dict(lamp=.95, disc=1))
        was = sum(tris().values())
        for o in obs:
            if o.name != 'disc': hollow(o)
        t = tris(); assert sum(t.values()) <= most, (was, t)
        export(name); save(name)
        return dict(was=was, tris=t, x=[round(f(p.x for p in xs)*size,4) for f in (min,max)], y=[round(f(p.y for p in xs)*size,4) for f in (min,max)], top=round((top-low)*size,4))

def hollow(o):
    """Drops the faces that lie wholly inside another part, where nobody can ever look."""
    bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update(); flat = [i for i, m in enumerate(o.data.materials) if m.name.startswith('print')]
    solid = bm.copy(); bmesh.ops.delete(solid, geom=[f for f in solid.faces if f.material_index in flat], context='FACES'); tree = BVHTree.FromBMesh(solid)
    def inside(p):
        """Counts the walls on the way out along five lines: more ways out than in means we stand inside something."""
        n = 0
        for d in (V((.31,.52,.80)), V((-.72,.21,.66)), V((.45,-.77,.45)), V((-.38,-.61,-.70)), V((.83,.40,-.39))):
            w, q = 0, p; d = d.normalized()
            for _ in range(60):
                h = tree.ray_cast(q, d)
                if h[0] is None: break
                w += 1 if h[1].dot(d) > 0 else -1; q = h[0]+d*1e-6
            n += w > 0
        return n >= 4
    gone = []
    for f in bm.faces:
        c = f.calc_center_median()
        if all(inside(p+f.normal*.00015) for p in [c]+[v.co.lerp(c, t) for v in f.verts for t in (.04,.35,.65,.8)]): gone.append(f)
    bmesh.ops.delete(bm, geom=gone, context='FACES'); bm.to_mesh(o.data); bm.free(); solid.free()

def suitcase():
    clear(); T = Toy(0); w, h, d, z0 = .080, .086, .034, .0165; cz = z0+h/2; F, K = -.0140, .0200     # front (before it swells) and back
    T.slab(.086, .0165+DEEP, .050, .004, .0035, RED, MT(0,0,(.0165-DEEP)/2), 5, 3); T.sticker(MT(0,0,-DEEP))
    W, L = .0385, .0190; T.face([(x,-.0252,(.0165-DEEP-L)/2+v) for x, v in ((-W,0),(W,0),(W,L),(-W,L))], [T.name(x, v, L) for x, v in ((-W,0),(W,0),(W,L),(-W,L))], 'print_figurines')
    T.cushion(w, h, d, .010, .0050, .0685, .0105, BLACK, MT(0,(F+K)/2,cz))
    T.slab(w+.0022, h+.0022, .0034, .0111, .0012, STEEL, MT(0,.006,cz), 7, 1)       # where the halves meet
    # handle and clasps
    top = z0+h; T.limb([(-.0165,.006,top-.002),(-.0165,.006,top+.008),(-.0105,.006,top+.0145),(.0105,.006,top+.0145),(.0165,.006,top+.008),(.0165,.006,top-.002)], .0040, DARK, 16, 9)
    for k in (-1,1):
        T.slab(.0125, .0050, .0125, .002, .0016, STEEL, MT(k*.0165,.006,top+.0015), 3, 1)
        T.slab(.0125, .0110, .0044, .0022, .0015, STEEL, MT(k*.0245,F,top-.0042), 3, 2); T.slab(.0072, .0042, .0030, .0014, .0010, DARK, MT(k*.0245,F-.0016,top-.0060), 2, 1)
    # the letter goes in by the P, the finished sheet comes out by the S
    for k, H in ((-1,.043),(1,.055)): T.slab(.0032, H, .0085, .0015, .0010, STEEL, MT(k*(w/2+.0002),-.0030,cz), 2, 1)
    T.card(.026, .036, .0022, MT(-.0430,-.0030,cz) @ MR(-3,'Y'), (570,4,130,180), (710,4,130,180))
    T.card(.028, .048, .0018, MT(.0485,-.0030,cz) @ MR(3,'Y'), (850,4,140,240))
    # behind: moulded ribs, hinges, a sticker: handle like glass
    for k in (-1,1): T.slab(.0050, .064, .0030, .0025, .0013, BLACK, MT(k*.0285,K,cz), 2, 1); T.slab(.0130, .0080, .0040, .002, .0014, STEEL, MT(k*.0165,K-.001,z0+.0085), 1, 1)
    T.print(.026, .026, MT(.002,K+.0002,cz+.006) @ MR(180,'Z') @ MR(6,'Y'), (250,116,130,130))
    return T.finish('figurine_suitcase', right=.010)       # the letter would stick out of a phone's picture

def bouncer():
    clear(); T = Toy(1); SKIN, NAVY = '#dc8a56', '#081642'
    T.base(YELLOW, .060)
    for k in (-1,1): T.ball((k*.0165,-.004,BH+.0040), .0105, DARK, 14, (1,1.45,.72)); T.limb([(k*.0160,.003,BH+.006),(k*.0160,.003,.046)], .0118, NAVY, 10, 0)
    T.turn([(0,.0335),(.0345,.0335)]+curve([(.0362,.0350),(.0420,.0560)], 1)+curve([(.0440,.0740),(.0418,.0870),(.0330,.0965),(.0120,.1040)], 3)+[(0,.1045)], 30, '#08225f', MT(0,.004,0), (1,.52))
    T.turn([(.0105,.1000),(.0105,.1055),(0,.1065)], 24, WHITE, MT(0,.003,0))      # collar
    H = MT(0,.001,.1200); T.ball((0,0,0), .0170, SKIN, 28, (1,.95,1.02), H)
    # shades
    for k in (-1,1): T.slab(.0150, .0092, .0040, .0036, .0016, BLACK, H @ MR(k*20,'Z') @ MT(k*.0014,-.0166,.0022), 4, 2); T.rod((k*.0145,-.0100,.0040), (k*.0172,.0010,.0036), .0011, BLACK, 8, H)
    T.slab(.0070, .0030, .0026, .0010, 0, BLACK, H @ MT(0,-.0174,.0044), 1, 0)
    # headphones
    a = [math.pi*(-.02+1.04*j/19) for j in range(20)]; T.limb([(.0190*math.cos(t),.002,.0010+.0200*math.sin(t)) for t in a], .0024, ORANGE, 10, 0, H)
    for k in (-1,1): T.turn([(0,0),(.0092,0),(.0101,.0012),(.0101,.0038),(.0090,.0056),(.0066,.0066)], 26, ORANGE, H @ MT(k*.0150,.002,0) @ MR(k*90,'Y')); T.turn([(.0068,.0058),(.0058,.0078),(0,.0078)], 24, DARK, H @ MT(k*.0150,.002,0) @ MR(k*90,'Y'))
    # arms, crossed: one over the other, each hand on the other arm
    for k, y in ((-1,-.0285),(1,-.0430)):
        A = bent([(k*.0360,.003,.0880),(k*.0605,-.0100,.0540),(0,y,.0665),(-k*.0365,-.0190,.0800)], (.0130,.040), 12); q = (A[-1]-A[-2]).normalized(); e = A[-1]-q*.0050
        T.limb(A[:-1]+[e], [.0098,.0088]+[.0083]*(len(A)-2), BLUE, 18, 0, ends=(4,0)); T.limb([e-q*.0030,e], .0094, BLUE, 18, 0, ends=(1,2)); T.ball(A[-1]+q*.0040, .0086, SKIN, 20, (1.08,.9,.95))
    # the camera rests on them
    for k in (-1,1): T.limb([(k*.0085,-.0050,.1050),(k*.0150,-.0220,.0990),(k*.0135,-.0285,.0930)], .0012, DARK, 4, 30)
    T.slab(.0310, .0190, .0120, .0040, .0016, STEEL, MT(0,-.0310,.0905), 5, 2); T.slab(.0318, .0080, .0126, .0010, 0, DARK, MT(0,-.0310,.0885), 1, 0); T.slab(.0095, .0045, .0080, .0012, 0, STEEL, MT(-.004,-.0310,.1008), 2, 0)
    T.turn([(.0078,0),(.0078,.0072),(.0058,.0080),(.0052,.0060),(0,.0072)], 32, DARK, MT(.002,-.0365,.0895) @ MR(90,'X')); T.dome(-.0115, .0965, -.0370, .0014, .0010, RED, n=14)
    # the gate, a hand high
    for k in (-1,1): T.rod((k*.0225,-.0300,BH-.001), (k*.0225,-.0300,BH+.0325), .0030, RED, 12); T.ball((k*.0225,-.0300,BH+.0345), .0038, RED, 12)
    for z in (.0070,.0205): T.rod((-.0210,-.0295,BH+z), (.0210,-.0295,BH+z), .0014, WHITE, 6)
    for i in range(5): T.slab(.0044, .0250, .0026, .0016, 0, WHITE, MT(-.0142+.0071*i,-.0308,BH+.0140), 2, 0)
    # four records behind him, fanned so each one shows
    for i, (x, roll) in enumerate(((-.0200,-10),(-.0070,-3),(.0070,4),(.0200,11))):
        q = (571+126*(i%2),5+126*(i//2),118,118); T.card(.0500, .0500, .0018, MT(x,.0275+.0024*i,BH+.0270+.0018*(abs(roll) > 5)) @ MR(roll,'Y'), q, q)
    return T.finish('figurine_bouncer')

def padlock():
    clear(); T = Toy(2); LIMB, BROWN = '#e09400', '#6a3000'
    T.base(TEAL, .068); dz = .0465
    # school desk
    T.slab(.060, .0320, .0046, .0060, .0022, RED, MT(0,-.0200,dz) @ MR(90,'X'), 6, 3)
    for x in (-.0240,.0240):
        for y in (-.0300,-.0090): T.rod((x*(.95 if y < -.02 else 1),y,BH-.001), (x,y,dz-.001), .0021, STEEL, 9)
    # the exam, half over the edge
    W = .046; pts = [(-.0110,dz+.0026,4),(-.0330,dz+.0026,84),(-.0365,dz+.0018,97),(-.0378,dz-.0020,108),(-.0386,dz-.0110,142),(-.0400,dz-.0195,174)]
    P = lambda j, i, o: V(((-1 if j == 0 else 1)*W/2+.001, pts[i][0]+o*[0,0,-.7,-1,-1,-1][i], pts[i][1]+o*[1,1,.7,0,0,0][i]))
    rows = range(len(pts)-1,-1,-1); T.grid([[P(0,i,.0003),P(1,i,.0003)] for i in rows], [[T.at(571,pts[i][2]),T.at(769,pts[i][2])] for i in rows], 'print_figurines')
    T.grid([[P(1,i,-.0003),P(0,i,-.0003)] for i in rows], [[T.at(210,140),T.at(230,140)] for i in rows], 'print_figurines')
    # chair
    T.slab(.030, .0230, .0040, .004, 0, RED, MT(0,.0210,.0375) @ MR(90,'X'), 4, 0); T.slab(.030, .0180, .0040, .005, 0, RED, MT(0,.0345,.0600), 4, 0)
    for x in (-.0115,.0115): T.rod((x,.0125,BH-.001), (x,.0125,.037), .0019, STEEL, 8); T.rod((x,.0325,BH-.001), (x,.0345,.0560), .0019, STEEL, 8)
    # legs, knees together, toes in
    for k in (-1,1): T.limb([(k*.0110,.0140,.0450),(k*.0080,-.0030,.0410),(k*.0060,-.0065,.0320),(k*.0105,-.0045,BH+.005)], .0038, LIMB, 10, 24, ends=(3,0)); T.ball((k*.0100,-.0080,BH+.0036), .0062, DARK, 14, (.95,1.45,.75))
    # the padlock, leaning away from question one
    X = MT(0,.0165,.0425) @ MR(-10,'Y') @ MR(6,'X'); w, d, h, e = .062, .027, .052, .0078; cz = .0025+h/2; f = -d/2
    T.slab(w, h, d, .015, e, YELLOW, X @ MT(0,0,cz), 7, 4)
    on = lambda x, z: (x, f+e-math.sqrt(e*e-max(0, z-h/2+e)**2)-.0007, cz+z)     # on the face, also where it curves away
    for k in (-1,1):
        T.dome(k*.0130, cz+.0095, f+.0002, .0098, .0030, WHITE, X, 30, (.92,1.08)); T.dome(k*.0130-.0022, cz+.0056, f-.0020, .0040, .0018, DARK, X, 24)
        T.limb([on(k*(.0143-.0076*math.cos(a)), .0172+.0066*math.sin(a)) for a in [math.radians(180-20*i) for i in range(1,7)]], [.0014,.0018,.0019,.0019,.0018,.0014], BROWN, 8, 0, X, (2,2))
    T.limb([(-.0095+.0190*i/18, f-.0006, cz-.0088+.0017*math.sin(i*math.pi/4)+.0014*i/18) for i in range(19)], .0014, BROWN, 8, 0, X, (2,2))     # a mouth that can't hold still
    r = .0195; T.limb([(-r,.001,h-.004)]+[(-r*math.cos(a),.001,h+.0100+r*.98*math.sin(a)) for a in [math.pi*i/20 for i in range(21)]]+[(r,.001,h-.004)], .0056, STEEL, 24, 0, X)
    for k in (-1,1): T.turn([(.0078,-.002),(.0078,.0010),(.0073,.0021),(.0062,.0026),(0,.0026)], 22, LIMB, X @ MT(k*r,.001,h+.0025))
    T.turn([(0,-.0044)]+curve([(.0012,-.0042),(.0030,-.0026),(.0036,-.0002),(.0026,.0030),(.0010,.0062)], 2)+[(0,.0083)], 14, '#2a9cf0', X @ MT(w/2-.0050,f+.0005,cz+.0185))     # sweat
    # the keyhole is behind, where he can't see who is trying it
    B = X @ MR(180,'Z'); T.dome(0, cz+.0100, f+.0002, .0058, .0010, DARK, B, 16); T.slab(.0052, .0150, .0014, .0012, 0, DARK, B @ MT(0,f-.0001,cz+.0020), 1, 0)
    # one hand writes, the other holds the head up
    a, b = V((.0195,-.0270,dz+.0032)), V((.0450,-.0110,.0885)); q = (b-a).normalized(); c = T.grip(a, b, .38, .0070, WHITE, 20)
    T.limb(bent([X @ V((.0200,0,.0230)),(.0490,.0040,.0600),c], (.009,), 13), .0038, LIMB, 13, 0)
    T.limb([a,a+q*.0035,a+q*.0080], [.0005,.0016,.0033], '#e8b070', 13, 0); T.rod(a+q*.0079, b-q*.0075, .0034, BLUE, 13); T.rod(b-q*.0077, b-q*.0045, .0036, STEEL, 13); T.limb([b-q*.0046,b-q*.0015], .0034, '#f0607e', 13, 0, ends=(0,3))
    T.limb(bent([X @ V((-.0200,0,.0240)),(-.0490,-.0080,dz+.0040),(-.0410,-.0055,.0770)], (.0075,), 13), .0038, LIMB, 13, 0); T.ball((-.0405,-.0050,.0800), .0066, WHITE, 20)
    return T.finish('figurine_padlock')

def light():
    clear(); T = Toy(3); LIMB = '#087028'
    T.base(ORANGE, .068)
    for k in (-1,1): T.ball((k*.0135-.004,-.0040,BH+.0042), .0092, DARK, 16, (1,1.45,.75)); T.limb([(k*.0130-.004,.002,BH+.005),(k*.0155-.004,.000,.0330),(k*.0095-.004,.008,.0480)], .0050, LIMB, 14, 15)
    # he bends over the page
    X = MT(-.0090,.0120,.0440) @ MR(15,'Y') @ MR(17,'X'); w, d, h = .038, .026, .082; F = -d/2
    T.slab(w+.0156, h+.0116, .0030, .0103, 0, '#8b9199', X @ MT(0,.0100,h/2), 9, 0); T.slab(w+.0140, h+.0100, .0050, .0095, .0010, DARK, X @ MT(0,.0100,h/2), 9, 2)
    T.slab(w, h, d, .0090, .0045, GREEN, X @ MT(0,0,h/2), 8, 4)
    zs = (.0150,.0410,.0670); r = .0106; lamp = Mesh()
    for i, z in enumerate(zs):
        # He bends down, so lamps that stood straight out from him hid behind their own hoods. They point at whoever holds him instead: every ring lies centred on the next.
        eye = X.to_3x3().inverted() @ (V((0,-.42,.066))-X @ V((0,F,z))); L = X @ MT(0,F,z) @ Matrix(((1,eye.x/eye.y,0,0),(0,1,0,0),(0,eye.z/eye.y,1,0),(0,0,0,1)))
        T.turn([(r+.0023,-.001),(r+.0023,.0010),(r+.0017,.0018),(r+.0006,.0020),(0,.0020)], 36, DARK, L @ MR(90,'X'))
        if i: T.dome(0, 0, -.0014, r, .0040, ('','#6b4300','#5c0a0c')[i], L, 34)
        N = 26; A = [math.radians(-32+244*j/N) for j in range(N+1)]; o, q = r+.0018, r+.0006; low = math.sin(A[0]); n0 = len(T.f)     # hoods, which run out into the ring at both ends
        p = lambda R, a, out: V((R*math.cos(a), -(.0012+.0100*(max(0, math.sin(a)-low)/(1-low))**1.25 if out else -.0005), R*math.sin(a)))
        for a, b in zip(A, A[1:]):
            for R0, ya, R1, yb in ((o,1,o,0),(q,0,q,1),(q,1,o,1)): T.face([p(R0,a,ya),p(R0,b,ya),p(R1,b,yb),p(R1,a,yb)])
        T.since(n0, DARK, L)
        if i: continue
        n = 34; prof = [(r*math.cos(t), .0014+.0042*math.sin(t)) for t in [math.pi/2*j/4 for j in range(5)]]; prof[-1] = (0, prof[-1][1])
        for (r0,h0),(r1,h1) in zip([(r,-.0006)]+prof, prof):
            for k in range(n):
                c = [(r0,h0,k),(r0,h0,k+1),(r1,h1,k+1),(r1,h1,k)][:3 if r1 == 0 else 4]
                lamp.face([L @ V((R*math.cos(t),-H,R*math.sin(t))) for R,H,K in c for t in [2*math.pi*(K%n)/n]], [(.5+.5*R/r*math.cos(t),.5+.5*R/r*math.sin(t)) for R,H,K in c for t in [2*math.pi*K/n]], 'toy_lamp', True)
    # behind: the lid over his batteries
    B = X @ MR(180,'Z') @ MT(0,-.0125,h/2); T.slab(.0300, .0460, .0020, .004, .0008, '#2a2e36', B, 3, 1); T.slab(.0110, .0040, .0034, .0015, .0010, DARK, B @ MT(0,0,.0215), 1, 1)
    for i in range(3): T.slab(.0180, .0018, .0030, .0008, 0, DARK, B @ MT(0,0,-.0100-.0040*i), 1, 0)
    # the page, on a board turned so everyone can see it
    S = MT(.0390,-.0290,.0530) @ MR(7,'Y') @ MR(-22,'X'); T.slab(.0440, .0580, .0026, .0035, .0010, BLUE, S, 4, 1); T.card(.0385, .0500, .0008, S @ MT(0,-.0017,-.0020), (570,4,190,247)); T.slab(.0170, .0060, .0050, .0020, .0014, STEEL, S @ MT(0,-.0014,.0262), 3, 1)
    T.limb(bent([X @ V((.0140,-.0050,.0470)),X @ V((.0330,-.0030,.0440)),(.0520,-.0010,.0610),(.0605,-.0170,.0530)], (.014,.008), 12), .0044, LIMB, 16, 0); T.ball((.0605,-.0200,.0520), .0068, WHITE, 20)
    a, b = V((.0290,-.0420,.0395)), V((-.0080,-.0600,.0255)); q = (b-a).normalized(); c = T.grip(a, b, .49, .0072, WHITE)
    T.limb(bent([X @ V((-.0110,0,.0350)),(-.0545,-.0110,.0520),(-.0160,-.0450,.0350),c], (.016,.045), 9), .0044, LIMB, 18, 0)
    T.limb([a,a+q*.0030,a+q*.0075], [.0005,.0014,.0030], '#e8b070', 16, 0); T.rod(a+q*.0074, b-q*.0040, .0031, YELLOW, 16); T.limb([b-q*.0041,b-q*.0010], .0031, '#f0607e', 16, 0, ends=(0,4))
    return T.finish('figurine_light', lamp)

def player():
    """A vertical CD player from about 2000, all invented: a silver middle with the disc upright behind a door, and a loudspeaker on each side."""
    clear(); T = Toy(0, 1, 'print_player'); SILVER, WOOD, CLOTH, GLASS = '#8d95a1', '#e2610a', '#1a1b20', '#bfeadf'
    T.base('#6a1fa8', .080, (1.67,.98))
    w, h, d, z0, F = .062, .1105, .040, BH-.0012, -.0225; cz = z0+h/2; y = F+d/2       # the player, and its front
    T.slab(w, h, d, .0085, .0045, SILVER, MT(0,y,cz), 4, 2)
    # the door: a raised silver rim with an edge of thick glass inside it, and behind that the pale well the disc stands in
    D = V((0,F,z0+h-.0350)); W = .0560
    def rim(a, b, ya, yb, R, col, k=4):
        """A flat, rounded frame between two squares, a wide outside and b wide inside, from depth ya to yb."""
        ring = lambda s_, r, y_: [V((D.x+sx*(s_/2-r)+r*math.cos(t), y_, D.z+sz*(s_/2-r)+r*math.sin(t))) for sx, sz, t0 in ((1,-1,-90),(1,1,0),(-1,1,90),(-1,-1,180)) for t in [math.radians(t0+90*j/k) for j in range(k+1)]]
        G = [ring(a, R, ya), ring(a, R, yb+.0008), ring(a-.0016, R-.0008, yb), ring(b, R-(a-b)/2, yb), ring(b, R-(a-b)/2, ya)]; n0 = len(T.f)
        for A, B in zip(G, G[1:]): loft(T, A, B, 'gloss')
        T.since(n0, col)
    rim(.0605, .0560, F+.0035, F-.0046, .0060, '#aeb5bf'); rim(.0572, .0538, F+.0005, F-.0043, .0042, GLASS, 3)   # the glass runs in under the rim and lies level with it, so no dark gap shows
    T.slab(.0545, .0545, .0008, .003, 0, '#8f98a4', MT(D.x,F-.0002,D.z), 2, 0)
    disc = Toy(0, 1, 'print_player'); R, n = .0258, 38; yd = F-.0020; ang = [2*math.pi*j/n for j in range(n)]; P = lambda r, a, y_: V((D.x+r*math.cos(a), y_, D.z+r*math.sin(a))); uv = lambda r, a: disc.at(690+r/R*119*math.cos(a), 128-r/R*119*math.sin(a))
    for a, b in zip(ang, ang[1:]+ang[:1]):
        disc.face([P(.004,a,yd),P(R,a,yd),P(R,b,yd),P(.004,b,yd)], [uv(.004,a),uv(R,a),uv(R,b),uv(.004,b)], 'print_player')
        disc.face([P(R,a,yd),P(R,a,yd+.0014),P(R,b,yd+.0014),P(R,b,yd)], [disc.at(565,3)]*4, 'print_player')
    T.dome(D.x, D.z, yd+.0004, .0068, .0022, '#aeb5bf', n=20)
    # the glass is only its shine: two streaks and a small one, clear of the disc so that it can turn behind them
    def streak(x, z, l, t, y_=F-.0030):
        u, v = V((.6428,0,.7660))*l/2, V((.7660,0,-.6428))*t/2; c = V((D.x+x,y_,D.z+z)); n0 = len(T.f); T.face([c-u+v,c+u+v,c+u-v,c-u-v]); T.since(n0, '#ffe6f4')
    streak(-.0130, .0105, .0220, .0025); streak(-.0085, .0072, .0220, .0009); streak(.0165, -.0165, .0100, .0014)
    # display and one row of buttons, all alike but the middle one
    z = z0+.0305; T.slab(.0520, .0150, .0030, .0030, .0010, BLACK, MT(0,F-.0004,z), 3, 1); T.print(.0460, .0115, MT(0,F-.00205,z), (250,130,240,60))
    for i in range(-2, 3): T.dome(i*.0110, z0+.0128, F+.0002, .0052 if i == 0 else .0038, .0026, '#e8178a' if i == 0 else WHITE, n=13)
    # loudspeakers, a little lower and further back
    for k in (-1, 1):
        S = MT(k*.0488,.0005,BH-.0010+.0490) @ MR(k*4,'Z'); T.slab(.0345, .0980, .0350, .0034, .0018, WOOD, S, 3, 2); T.slab(.0285, .0920, .0060, .0040, .0018, CLOTH, S @ MT(0,-.0172,0), 3, 1)
        for zc, r in ((-.0190,.0112),(.0230,.0070)):
            Q = S @ MT(0,-.0201,zc) @ MR(90,'X'); T.turn([(r+.0010,0),(r+.0006,.0009),(r-.0010,.0009),(r*.45,-.0001)], 18, '#565b66', Q); T.turn([(r*.48,-.0002),(r*.34,.0013),(0,.0018)], 10, '#8d939e', Q)
        # behind each: a port for the bass and two clamps for the cable
        T.turn([(.0088,0),(.0088,.0008),(0,.0004)], 14, CLOTH, S @ MR(180,'Z') @ MT(0,-.0174,.0220) @ MR(90,'X'))
        for x, c in ((-.0045,RED),(.0045,BLACK)): T.dome(-x, -.0300, -.0174, .0026, .0024, c, S @ MR(180,'Z'), 8)
    # behind: a dark plate with ribs, a row of ports, and what is left of the cable
    B = MT(0,y+d/2,0) @ MR(180,'Z'); T.slab(.0480, .0860, .0024, .004, .0008, '#3a3f49', B @ MT(0,-.0002,cz+.002), 3, 1)
    for i in range(6): T.slab(.0360, .0028, .0024, .0010, 0, DARK, B @ MT(0,-.0014,cz+.0360-.0062*i), 1, 0)
    for x, c in ((-.0140,RED),(-.0050,WHITE),(.0040,YELLOW)): T.turn([(.0036,0),(.0036,.0022),(.0022,.0022),(.0018,.0004),(0,.0004)], 12, c, B @ MT(x,-.0012,z0+.0385) @ MR(90,'X'))
    T.slab(.0070, .0070, .0022, .0010, 0, BLACK, B @ MT(.0145,-.0014,z0+.0385), 1, 0)
    T.slab(.0110, .0110, .0050, .0030, .0010, DARK, B @ MT(.0110,-.0022,z0+.0190), 2, 1)
    T.limb([B @ V(p) for p in ((.0110,-.0040,z0+.0190),(.0110,-.0085,z0+.0175),(.0095,-.0110,z0+.0110),(.0050,-.0118,z0+.0070))], .0021, BLACK, 8, 15, ends=(0,2))
    return T.finish('figurine_player', disc, part='disc', about=D+V((0,yd-F,0)), most=4000, size=.9)   # Rustam: 10% smaller, it looked too wide beside the others

def door():
    """Our own front door as a toy. Measures in metres of the real door (door.py), shrunk by S. What sits on the door is `BIG` larger than that, round its own place. Only thicknesses are chunkier."""
    clear(); T = Toy(0, 1, 'print_door'); BROWN, FRAME, WALL, METAL = '#6e3a08', '#f4f0e4', '#d6a548', '#a9b0ba'
    S, BIG = .052, 1.12; K = S*BIG; F, YC = .0100, .0155; Y = F-.0012; at = lambda x, z: (x*S, BH+z*S)       # the wall's front, its middle, and the face of the door
    T.base('#0a5cae', .070, (1.1,1), 40)
    top = 2.114*S; T.slab(.070, top+.008, .011, .0034, .0018, WALL, MT(0,YC,BH-.003+(top+.008)/2), 2, 2)
    def ring(w, h, r, y, k=2):
        """A rectangle with round corners that stands .1 of a real metre down in the foot."""
        a, b = w/2-r, (h+.1)/2-r/S; cz = (h-.1)/2
        return [V((sx*a+r*math.cos(t), y, BH+(cz+sz*b)*S+r*math.sin(t))) for sx, sz, t0 in ((1,-1,-90),(1,1,0),(-1,1,90),(-1,-1,180)) for t in [math.radians(t0+90*j/k) for j in range(k+1)]]
    def inside_and_out(X):
        """What both sides have: the frame and the leaf with its two moulded lines."""
        o, i, r, n0 = 1.024, .884, .0011, len(T.f); y0, y1 = F+.0004, F-.0034
        G = [ring(o*S,2.114,.0016,y0), ring(o*S,2.114,.0016,y1+r), ring(o*S-2*r,2.114-r/S,.0010,y1), ring(i*S+2*r*.7,2.044+r*.7/S,.0008,y1), ring(i*S,2.044,.0004,y1+r*.7), ring(i*S,2.044,.0004,y0)]
        for A, B in zip(G, G[1:]): loft(T, A, B, 'gloss')
        T.since(n0, FRAME, X); C = []        # the leaf: three panels that swell a little, so the shine slides over them, with a groove between each two
        for a, b in ((-.443,-.208),(-.192,.192),(.208,.443)): C += [((a+b+(b-a)*u)/2, Y+.0007*u*u, 1) for u in (-1,-.6,-.2,.2,.6,1)]+[(b+.008, Y+.0010, .45)]
        for (a, ya, s0), (b, yb, s1) in zip(C[:-1], C[1:-1]): T.face([X @ V((x*S, y, BH+h*S)) for x, y, h in ((a,ya,-.05),(b,yb,-.05),(b,yb,2.05),(a,ya,2.05))], None, 'gloss', True, paint(BROWN, min(s0,s1)))
    def lever(X, k):
        """Plate, rose and handle at x = .386, which points to the middle. k mirrors it for the other side."""
        x, z = at(k*.386, 1.0); L = X @ MT(x,Y,z)
        T.slab(.042*K, .225*K, .0014, .010*K, .0004, METAL, L @ MT(0,0,-.03*K), 2, 1); T.turn([(.0255*K,.0004),(.0245*K,.0010),(.012*K,.0013)], 12, METAL, L @ MR(90,'X'))
        T.limb([V((-k*a*K, -b*K, 0)) for a, b in ((0,.008),(0,.034),(.010,.047),(.030,.052),(.080,.052),(.126,.049))], .0125*K, METAL, 6, 24, L, (0,2))
        T.turn([(.0100*K,.0006),(.0095*K,.0010),(0,.0010)], 8, DARK, L @ MT(0,0,-.085*K) @ MR(90,'X'))
    B = MT(0,2*YC,0) @ MR(180,'Z'); inside_and_out(I4); inside_and_out(B); lever(I4, 1); lever(B, -1)
    T.print(.0664, top+.0022, B @ MT(0,F-.00012,BH+(top+.0022)/2), (250,4,142,240))
    # the lock above, and the peephole
    x, z = at(.386, 1.205); T.turn([(.0235*K,-.0002),(.0225*K,.0007),(.016*K,.0010),(0,.0010)], 10, METAL, MT(x,Y,z) @ MR(90,'X')); T.slab(.0045*K, .018*K, .0004, .0001, 0, BLACK, MT(x,Y-.0011,z), 1, 0)
    x, z = at(.004, 1.52); T.turn([(.0135*K,-.0002),(.0125*K,.0006),(.0080*K,.0007)], 10, METAL, MT(x,Y,z) @ MR(90,'X')); T.turn([(.0082*K,.0005),(.005*K,.0008),(0,.0009)], 8, BLACK, MT(x,Y,z) @ MR(90,'X'))
    # letter slot: plate, dark mouth, and the flap held open by a folded paper
    x, z = at(0, .70); T.slab(.26*K, .06*K, .0016, .006*K, .0004, METAL, MT(0,Y,z), 2, 1); T.slab(.228*K, .039*K, .0002, .003*K, 0, BLACK, MT(0,Y-.00085,z-.0015*K), 1, 0)
    H = MT(0,Y-.0010,z+.0240*K) @ MR(-36,'X') @ MT(0,0,-.0225*K); T.slab(.24*K, .045*K, .0005, .004*K, .0002, METAL, H, 2, 1); T.print(.232*K, .0405*K, H @ MT(0,-.0003,0), (570,8,420,73.3))
    def sheet(X, w, long, art, shade):
        """Stiff paper out of the slot, with one sharp crease across it."""
        P = [V((0,0,0))]; t = .0005
        for l, a in zip(long, (22,52)): P.append(P[-1]+V((0,-math.cos(math.radians(a)),-math.sin(math.radians(a))))*l*K)
        x, down, v = V((w*K/2,0,0)), V((0,t*.6,-t)), (0, long[0]/sum(long), 1); f = lambda q, uv=None, k=1: T.face([X @ p for p in q], uv, T.art if uv else 'gloss', False, (1 if uv else paint(WHITE, shade*k)))
        for i in (0, 1):
            a, b = P[i], P[i+1]
            f([b-x, b+x, a+x, a-x], [T.at(570+200*u, 96+140*n) for u, n in ((0,v[i+1]),(1,v[i+1]),(1,v[i]),(0,v[i]))] if art else None)
            f([a-x+down, a+x+down, b+x+down, b-x+down], None, .5); f([a+x, b+x, b+x+down, a+x+down], None, .8); f([b-x, a-x, a-x+down, b-x+down], None, .8)
        f([P[2]-x+down, P[2]+x+down, P[2]+x, P[2]-x], None, .9)
    N = MT(0,Y+.0004,z-.0105*K); sheet(N @ MR(-3,'Z'), .18, (.055,.044), True, 1); sheet(N @ MT(.012*K,.0002,-.012*K) @ MR(5,'Z'), .19, (.055,.054), False, .42)      # folded: the lower half lies askew
    x, z = at(.004, .515); T.slab(.25*K, .06*K, .0014, .006*K, .0002, WHITE, MT(x,Y,z), 2, 1); T.print(.24*K, .053*K, MT(x,Y-.00075,z), (780,96,240,53))
    # the doormat, moulded in one with the foot
    M = MT(0,-.0068,BH) @ MR(-90,'X'); T.slab(.60*S, .40*S, .0028, .0016, .0006, '#4d535c', M, 2, 1)
    for i in range(6): T.slab(.055*S, .31*S, .0010, .0006, 0, '#8b929c', M @ MT((i-2.5)*.086*S,-.0014,0), 1, 0)
    def domed(me):
        """The leaf is flat, but shines as if it were a little domed: only its normals bend, so the window's light finds it."""
        N = [n.vector.copy() for n in me.corner_normals]
        for p in me.polygons:
            c, n = p.center, p.normal; deep = c.y-Y if n.y < 0 else 2*YC-Y-c.y
            if abs(n.y) > .96 and -.0001 < deep < .0008 and abs(c.x) < .443*S:
                for i in p.loop_indices: v = me.vertices[me.loops[i].vertex_index].co; N[i] = V((.55*v.x/(.443*S), math.copysign(1, n.y), .36*(v.z-.004)/(1.02*S))).normalized()
        me.normals_split_custom_set(N)
    return T.finish('figurine_door', most=4000, domed=domed)

result = {f.__name__: f() for f in (door,player,suitcase,bouncer,padlock,light) if f.__name__ in globals().get('ONLY', 'door player suitcase bouncer padlock light').split()}
