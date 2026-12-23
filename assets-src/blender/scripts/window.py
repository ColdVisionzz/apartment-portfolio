"""Window frame, a healthy little fern, and the curtains with their rod and rings, which are one node because they never light up with the window. Origin: middle of the opening, on the wall. The openings are left free: the view is drawn 12 mm in front of the wall by the site.
Atlas: windowSet() in scripts/textures.ts."""
W, H = 1.3, 2.14
at = lambda x, y: (x/W, 1-y/H)
cl = lambda v, a, b: min(max(v,a),b)
clear(); root = empty('window_root'); random.seed(4)
M = Mesh()
def upright(x, w, y0, y1, z0, z1, ax, bev=.004):
    M.uv = lambda p, n: at(ax+.004+cl((p.x-x+w/2) if abs(n.x) < .7 else -p.y, 0, .07), .65-p.z)
    M.box((w,y1-y0,z1-z0), (x,-(y0+y1)/2,(z0+z1)/2), bev, 'window')
def across(z, h, y0, y1, x0, x1, ax, bev=.004, turned=False):
    """turned runs the strip the other way, so two pieces under each other don't chip at the same places."""
    M.uv = lambda p, n: at(ax+.004+cl((z+h/2-p.z) if abs(n.z) < .7 else -p.y, 0, .07), (.75-p.x) if turned else p.x+.75)
    M.box((x1-x0,y1-y0,h), ((x0+x1)/2,-(y0+y1)/2,z), bev, 'window')
upright(-.67,.06,0,.058,-.648,.648,.42); upright(.67,.06,0,.060,-.648,.648,.51); upright(.12,.05,0,.052,-.62,.62,.42)
across(.62,.06,0,.062,-.70,.70,.60); across(-.622,.056,0,.064,-.70,.70,.69)
for x0,x1 in ((-.64,.095),(.145,.64)):   # sashes
    across(.578,.030,.013,.036,x0,x1,.60,0); across(-.579,.036,.013,.036,x0,x1,.69,0,True)
    upright(x0+.015,.030,.013,.034,-.562,.563,.42,0); upright(x1-.015,.030,.013,.034,-.562,.563,.51,0)
metal = lambda p, n: at(1.0+(p.x*2)%.07, .36+(p.z*2)%.15)
M.uv = metal; M.box((.020,.010,.060), (.155,-.040,-.02), 0, 'window', None, .8); M.box((.014,.014,.085), (.157,-.052,-.052), .002, 'window', Matrix.Rotation(math.radians(4),3,'Y'))
def sill(p, n): return at(.792+cl(.165+p.y,0,.165) if abs(n.z) > .7 else .794, p.x+.75)
M.uv = sill; M.box((1.44,.160,.026), (0,-.080,-.664), .004, 'window', Matrix.Rotation(math.radians(.35),3,'Y'))
win = M.make('window', root)
# curtains: folds hang from hooks, deeper towards the hem
C = Mesh()
# rail: dead straight, because a slope of a few millimetres turns into steps in the coarse picture
n0 = len(C.f); RY, RZ, RR = -.188, .710, .0125
C.lathe([(0,-.0125),(.015,-.011),(.015,.0),(RR,.001),(RR,1.609),(.015,1.61),(.015,1.621),(0,1.6225)], 6, (0,0,0), 'Z', 'window', False)
for i in range(n0, len(C.f)): f = C.f[i]; C.f[i] = ([V((p.z-.810, RY+p.y, RZ-p.x)) for p in f[0]], *f[1:])
remap(C, n0, lambda u,v: at(1.0+u%.08, .36+v%.16))
C.uv = metal
for x in (-.76,.75): C.box((.014,.19,.014), (x,-.095,RZ), 0, 'window', None, .8)
HOOKS = []
def curtain(x0, x1, top, hem, folds, flip, seed, cols, tug=0):
    rows = [0,.03,.25,.62,1]; random.seed(seed); ph = [random.uniform(-.5,.5) for _ in range(12)]; P, UV = [], []
    for r in rows:
        row, uv, s0 = [], [], []
        for i in range(cols+1):
            u = i/cols; w = mixf(.9, 1.0+.10*r, min(1,r*3)); a = (.012+.016*r)*(1+ph[int(u*folds)%12]*.7)
            s = math.sin(u*folds*2*math.pi+ph[3]*r*2)
            x = (x0+x1)/2+(x1-x0)*(u-.5)*w + .010*math.cos(u*folds*2*math.pi)*r + ph[5]*.03*r*r
            z = top-(top-hem)*r - .012*(1-abs(s))*(r == 0) - tug*max(0,u-.72)/.28*(1-r)**3 + .008*math.sin(u*9+seed)*(r == 1)
            row.append(V((x, RY-.004-a*s, z))); s0.append(s); uv.append(at(.004+.392*(1-u if flip else u), .004+1.44*r))
        P.append(row); UV.append(uv)
        if r == 0: HOOKS.extend(row[i] for i in range(cols+1) if s0[i] > max(s0[max(0,i-1)], .3) and s0[i] >= s0[min(cols,i+1)])   # every fold that comes forward
    C.grid(P[::-1], UV[::-1], 'window')
mixf = lambda a,b,t: a+(b-a)*t
curtain(-.83,-.50,.688,-.745,4.5,True,3,20); curtain(.555,.80,.689,-.640,3.5,False,8,16,.055)
# a wooden ring on the rail for every fold, except that the last one has lost its curtain
for p in HOOKS:
    n0 = len(C.f); C.uv = lambda p_, n: at(.45+p_.y*.8+.02, .3+p_.z*.8); C.lathe([(0,-.004),(.0215,-.004),(.0215,.004),(0,.004)], 8, (0,0,0), 'Z', 'window', False)
    for i in range(n0, len(C.f)): f = C.f[i]; q = [V((p.x+v.z, RY+v.y, RZ-.0075-v.x)) for v in f[0]]; C.f[i] = (q, [at(.445+(v.y-RY)*.6, .3+(v.z-RZ)*.8) for v in q], *f[2:])
cur = C.make('curtains', root)
# the fern
L = Mesh(); px, py, pz = .405, -.092, -.650
n0 = len(L.f); L.lathe([(.040,0),(.050,.082),(.057,.083),(.058,.104),(.050,.105),(.048,.092)], 8, (px,py,pz), 'Z', 'window', True, [.9,.8,1.1,1.1,.6]); remap(L, n0, lambda u,v: at(.99+u*.8, max(.004,.138-v*1.0)))
L.uv = lambda p, n: at(1.0+(p.x-px+.05), .17+(p.y-py+.05)); L.lathe([(.049,.093),(0,.096)], 8, (0,0,0), 'Z', 'window'); f0 = len(L.f)-8
for i in range(f0, len(L.f)): f = L.f[i]; pts = [p+V((px,py,pz)) for p in f[0]]; L.f[i] = (pts, [at(1.0+(p.x-px+.05), .17+(p.y-py+.05)) for p in pts], *f[2:])
def frond(a, reach, rise, w, n, lane, twist):
    """A rib that rises and arches over, with leaflets that shrink towards the tip. Both sides of every leaflet."""
    d = V((math.cos(a), math.sin(a)*(.42 if math.sin(a) < 0 else .30), 0)); p = lambda t: V((px,py,pz+.090))+d*(.012+reach*t)+V((0,0,rise*(1-(1-t*1.35)**2)))
    side = d.normalized().cross(V((0,0,1))).normalized(); x0 = 1.206+.05*lane; y = lambda t: .16+.15*t
    for i in range(n):
        t0, t1 = .10+.90*i/n, .10+.90*(i+1)/n; tm = (t0+t1)/2; r = w*math.sin(math.pi*min(1,.16+tm*.80))**.8; k = V((0,0,.18*r)); A, B = p(t0), p(t1)
        for s_ in (-1,1):
            tip = A.lerp(B,.9)+(side*s_*math.cos(twist)+V((0,0,math.sin(twist)*s_)))*r+(B-A)*.45-k; pts = [A,B,tip] if s_ < 0 else [B,A,tip]; uv = [at(x0+.002,y(t0)),at(x0+.002,y(t1)),at(x0+.046,y(tm))]
            sh = .80+.20*tm; L.face(pts, uv, 'window', False, sh); L.face([q-V((0,0,.0006)) for q in pts[::-1]], uv[::-1], 'window', False, sh*.72)
    n0 = len(L.f); L.tube([V((px,py,pz+.088)),p(.08),p(.3)], [.0028,.0024,.0016], 3, 'window', False); remap(L, n0, lambda u,v: at(1.13+u%.05, .16+v%.11))
random.seed(12)
for i in range(11):     # the low, wide ones; seen from the room they stay inside the window frame
    a = math.radians(i*360/11+random.uniform(-9,9)); frond(a, random.uniform(.125,.155), random.uniform(.050,.085), .034, 8, i%2, random.uniform(-.25,.25))
for i in range(8):      # the young ones in the middle, standing up
    a = math.radians(i*45+20+random.uniform(-9,9)); frond(a, random.uniform(.060,.095), random.uniform(.125,.180), .028, 7, (i+1)%2, random.uniform(-.3,.3))
pl = L.make('plant', root)
sharpen(win, 40)
ao([win,cur,pl], dist=.14, low=.42, lows=dict(plant=.6))
t = tris(); assert t['plant'] <= 1000, t
result = dict(hooks=[tuple(round(c,3) for c in p) for p in HOOKS], tris=tris(), total=sum(tris().values())); export('window'); save('window')
