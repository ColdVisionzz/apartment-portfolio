"""TV stand. Origin: middle, on the floor. Shares the tv atlas: outside (.62,.80), inside (0,1.12), glass (.62,1.26), cable (.94,1.26)."""
W, H = 1.06, 1.66
at = lambda x, y: (x/W, 1-y/H)
clear()
def wood(p, n):
    a = [abs(c) for c in n]
    if a[0] > max(a[1],a[2]): return at(.62+min(max(p.y+.21,0),.42), 1.25-p.z)
    if a[2] > a[1]: return at(p.x+.30, 1.12+(p.y+.21))
    return at(.622+(p.x+.30)*.68, 1.25-p.z) if p.z > .43 or p.z < .06 else at(.623+((p.x+.3)*7)%.03, 1.25-p.z)
def inner(p, n):
    a = [abs(c) for c in n]
    if a[2] > max(a[0],a[1]): return at(p.x+.30, 1.24+(p.y+.21))
    return at((p.y+.21 if a[0] > a[1] else p.x+.3), 1.62-p.z)
M = Mesh(wood)
M.box((.60,.42,.022), (0,0,.439), .003, 'tv')
for s in (-1,1): M.box((.020,.41,.428), (s*.289,.0,.214), .002, 'tv')
M.uv = inner
M.box((.56,.395,.018), (0,.004,.045), 0, 'tv'); M.box((.016,.37,.374), (.0,.01,.241), 0, 'tv', None, .9)
M.box((.272,.36,.014), (-.144,.014,.235), 0, 'tv', Matrix.Rotation(math.radians(1.2),3,'Y'), .9)                 # shelf on three pins out of four
M.face([(-.279,.19,.054),(.279,.19,.054),(.279,.19,.428),(-.279,.19,.428)], None, 'tv', shade=.7)               # hardboard back
M.uv = wood; M.box((.56,.018,.034), (0,-.175,.018), 0, 'tv', None, .8)
# the door that is left, ajar on the right; on the left only its hinges and what was behind it
a = math.radians(-7); hx, hy = .277, -.209
dp = lambda u, z, t: V((hx-math.cos(a)*u+math.sin(a)*t*0, hy+math.sin(a)*u-t, z))
q = [(.268,.056),(0,.056),(0,.424),(.268,.424)]; guv = lambda u, z: at(.622+(.268-u)*1.08, 1.646-(z-.056)*1.03)
M.face([dp(u,z,.005) for u,z in q], [guv(*k) for k in q], 'tv'); M.face([dp(u,z,0) for u,z in q[::-1]], [guv(*k) for k in q[::-1]], 'tv')
for i in range(4): k = (i+1)%4; M.face([dp(*q[i],0),dp(*q[k],0),dp(*q[k],.005),dp(*q[i],.005)], [at(.74,.74)]*4, 'tv', shade=.8)
kn = dp(.250,.25,.011); M.uv = lambda p, n: at(.72+(p.x-kn.x), .72+(p.z-kn.z)); M.box((.012,.014,.03), kn, .002, 'tv')
M.uv = lambda p, n: at(.915+(p.x*3)%.02, .60+(p.z*2)%.05)
for z in (.10,.38): M.box((.016,.010,.026), (-.272,-.204,z), 0, 'tv', None, .55)
# cables: out of the open half, over the floor, and down the back
def cab(path, r=.0042):
    P = [V(p) for p in path]; Q = [P[0]]
    for i in range(1,len(P)-1): Q += [P[i].lerp(P[i-1],.3), P[i].lerp(P[i+1],.3)]
    n0 = len(M.f); M.tube(Q+[P[-1]], r, 4, 'tv', False)
    for i in range(n0,len(M.f)):
        f = M.f[i]; M.f[i] = (f[0], [at(.95+(k%2)*.03, 1.30+(k//2)*.03) for k in range(4)], *f[2:])
cab([(-.05,.17,.42),(-.09,.10,.12),(-.16,-.10,.060),(-.22,-.20,.058),(-.27,-.245,.006),(-.39,-.20,.005),(-.44,.02,.005),(-.38,.20,.005)])
cab([(-.24,.17,.40),(-.18,.08,.16),(-.06,-.02,.060),(-.20,.06,.062),(-.10,.14,.10)])
cab([(-.10,.25,.60),(-.26,.24,.30),(-.36,.22,.03),(-.42,.10,.006),(-.36,.02,.006),(-.33,.16,.006)])
o = M.make('tv_stand'); sharpen(o, 40)
ao([o], dist=.30, floor=0, low=.30)
result = dict(tris=tris()); export('tv_stand')
