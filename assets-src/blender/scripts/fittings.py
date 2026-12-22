"""What is screwed to the room: light switch, socket, a loose piece of skirting, a ceiling panel that isn't seated, the strip light.
Origin: the room's own, back wall middle on the floor. Add it at (0, 0, 0). Atlas: fittings() in scripts/textures.ts. The panel uses the tiling `ceiling`."""
W, H = .34, .30
at = lambda x, y: (x/W, 1-y/H)
cl = lambda v, a, b: min(max(v,a),b)
clear(); root = empty('fittings_root'); M = Mesh(); P = lambda x, y, z: V((x, -z, y))     # room coordinates to Blender
def put(L, pos, turn):
    R = Matrix.Rotation(math.radians(turn), 3, 'Z')
    for pts, *rest in L.f: M.f.append(([R @ p + pos for p in pts], *rest))
def plate(L, w, h, t, ax, ay, tilt=0):
    R = Matrix.Rotation(math.radians(tilt), 3, 'Y'); sq = (-1,0,1)
    L.uv = lambda p, n: (lambda q: at(ax+cl(q.x+w/2,.001,w-.001), ay+cl(h/2-q.z,.001,h-.001)))(R.inverted() @ p)
    a, b, c = [[R @ p for p in ring(w-2*k, h-2*k, 0, y, 0, 0, sq)] for k,y in ((0,0),(0,-t+.003),(.004,-t))]
    loft(L, a, b, 'fittings', False, .85); loft(L, b, c, 'fittings', False); return c, R
S = Mesh(); c, R = plate(S, .08, .08, .011, 0, 0, 1.5); r0 = [R @ p for p in ring(.044,.044,.0,-.011,0,0,(-1,0,1))]; loft(S, c, r0, 'fittings', False)
r1 = [R @ (p+V((0,-.0045 if p.z > .001 else .001,0))) for p in ring(.043,.043,.0,-.011,0,0,(-1,0,1))]; loft(S, r0, r1, 'fittings', False, .7); S.face(r1, None, 'fittings')
put(S, P(-2.299,1.05,2.75), 90)
K = Mesh(); c, R = plate(K, .08, .15, .012, .09, 0, -2.5); K.face(c, None, 'fittings')
put(K, P(.47,.26,.0005), 0)
# skirting: a short length that came off its nails, and the gap it left
M.uv = lambda p, n: at(.195+(p.x*3)%.14, .005+p.z*.9); M.box((.018,.0138,.0615), (.352,-.0069,.0308), 0, 'fittings')
M.uv = lambda p, n: at(cl(p.x-.362,.001,.298), .16+cl(.062-p.z,.001,.059)) if abs(n.z) < .7 else at(cl(p.x-.362,.001,.298), .162)
M.box((.298,.012,.062), (.512,-.0225,.0318), .002, 'fittings', Matrix.Rotation(math.radians(-2.6),3,'Z') @ Matrix.Rotation(math.radians(.5),3,'Y'))
fit = M.make('fittings', root)
# ceiling panel: hangs on one corner. Its pattern continues the ceiling's
D = Mesh(); x0, x1, z0, z1, top = .702, 1.290, 1.016, 1.604, 2.4972
D.uv = lambda p, n: (p.x+2.31, 1-(5.216+p.y))
D.face([P(x0,top,z0),P(x1,top,z0),P(x1,top,z1),P(x0,top,z1)], None, 'ceiling', shade=.07)
drop = [(x0+.003,z0+.003,.003),(x1-.001,z0+.002,.012),(x1+.002,z1+.004,.034),(x0+.004,z1+.002,.014)]
lo = [P(x,top-d-.010,z) for x,z,d in drop]; hi = [P(x,top-d,z) for x,z,d in drop]
D.face(lo, None, 'ceiling', shade=.86)
for i in range(4): k = (i+1)%4; D.face([lo[k],lo[i],hi[i],hi[k]], None, 'ceiling', shade=1.0)
pan = D.make('ceiling_panel', root)
# strip light: tin back, ribbed plastic cover gone yellow, sagging at one end
L = Mesh(); SX, SZ, SY = -.2, 1.7, 2.498; sat = lambda x, y: (x/1.2, 1-y/.2)
u_ = lambda x: cl(x-SX+.6, .002, 1.198)
xs = [SX-.6+.2*i for i in range(7)]; sag = lambda x: .010*max(0,(x-SX)/.6)**2
sec = [(-.060,-.002),(-.060,-.018),(-.056,-.019),(-.050,-.042),(-.028,-.053),(.028,-.053),(.050,-.042),(.056,-.019),(.060,-.018),(.060,-.002)]
vs_ = [.18,.13,.001,.012,.032,.088,.108,.119,.13,.18]
for j in range(9):
    cover = 2 <= j < 7; A = lambda x, k: P(x, SY+sec[k][1]-(sag(x) if 2 <= k <= 7 else 0), SZ+sec[k][0])
    seg = xs if cover else [xs[0],xs[-1]]
    for a, b in zip(seg, seg[1:]):
        v0, v1 = (vs_[j], vs_[j+1]) if cover else (.125,.195)
        L.face([A(a,j),A(b,j),A(b,j+1),A(a,j+1)], [sat(u_(a),v0),sat(u_(b),v0),sat(u_(b),v1),sat(u_(a),v1)], 'strip_light', False, 1 if cover else .8)
for x, s in ((xs[0],1),(xs[-1],-1)):
    e = [P(x+.0005*s, SY+y-(sag(x) if 2 <= k <= 7 else 0), SZ+z) for k,(z,y) in enumerate(sec)]; L.face(e[::s*-1], [sat(.3+z,.14+.03*(k%2)) for k,(z,y) in enumerate(sec)][::s*-1], 'strip_light', False, .75)
st = L.make('strip', root)
ao([fit], dist=.03, low=.5); ao([pan], dist=.02, low=.9); ao([st], dist=.01, low=1)
result = dict(tris=tris(), total=sum(tris().values()), up=[round(p.normal.z,2) for p in pan.data.polygons]+[round(p.normal.z,2) for p in st.data.polygons][:14]); export('fittings')
