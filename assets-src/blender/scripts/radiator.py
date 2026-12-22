"""Radiator. Origin: middle, on the floor. Shares the window atlas: front 1.30 x .60 at (0, 1.53), z .06 to .66."""
W, H = 1.3, 2.14
at = lambda x, y: (x/W, 1-y/H)
cl = lambda v, a, b: min(max(v,a),b)
clear(); M = Mesh(); random.seed(2)
M.uv = lambda p, n: at(cl(p.x+.65+(.05-p.y)*.25*(1 if n.x > 0 else -1)*(abs(n.x) > .7), .003, 1.297), 1.53+cl(.66-p.z,.002,.6))
prof = [(-1,.045),(-1,-.030),(-.55,-.050),(.55,-.050),(1,-.030),(1,.045)]     # across, depth: open at the back
for i in range(13):
    x = -.6+i*.1; w = .0385; dy = random.uniform(-.0015,.0015); dz = random.uniform(-.002,.002)
    rows = []
    for z,kw,kd in ((.066,.55,.45),(.100,1,1),(.618,1,.97),(.656,.55,.40)):
        rows.append([V((x+a*w*kw, dy+(d*kd if d < 0 else d), z+dz)) for a,d in prof])
    M.grid(rows, None, 'window')
    M.face(rows[-1], None, 'window')
M.uv = lambda p, n: at(cl(p.x+.65,.003,1.297), 1.53+cl(.66-p.z,.002,.6)+(.0 if abs(n.y) > .5 else p.y*.2))
for z in (.125,.585): M.box((1.24,.040,.046), (0,.012,z), .006, 'window', None, .62)
for x in (-.45,.45): M.box((.030,.055,.074), (x,.012,.037), 0, 'window', None, .8)
# pipe, valve and its knob on the right, where it has always dripped
def rust(u, v): return at(1.19+u%.09, 1.99+v%.13)
n0 = len(M.f); M.tube([(.690,.012,-.002),(.690,.012,.10),(.686,.012,.120),(.672,.012,.125),(.630,.012,.125)], .0095, 6, 'window', False); M.lathe([(.017,.0),(.018,.030),(.012,.034)], 8, (.690,.012,.095), 'Z', 'window', False); remap(M, n0, rust)
n0 = len(M.f); M.lathe([(.012,.030),(.023,.034),(.025,.062),(.020,.068),(0,.069)], 9, (.690,.022,.112), 'Y', 'window', False); remap(M, n0, lambda u,v: at(.2+u, 1.66+v))
r = M.make('radiator'); sharpen(r, 42)
ao([r], dist=.09, low=.34, floor=0)
result = dict(tris=tris()); export('radiator')
