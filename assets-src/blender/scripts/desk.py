clear()
W, D, TOP, TK, E, C = 1.40, .65, .73, .028, .002, .010
hx, hy = W/2-E, D/2-E; zb = TOP-TK
M = Mesh(); LA, ED = 'laminate', 'edging'
xs = [-hx,-.445,-.340,0,.27,.555,hx]; ys = [-hy,-.185,-.055,.17,hy]
broke = [(.030,.0),(.016,.011),(.004,.026)]          # the chipped front right corner, inset from the corner
# two knocks (the front one tiny) where the cereal camera looks: along the edge, inwards, and how deep the board is broken at the rim
CHIPS = dict(left=[(-.062,0,0),(-.074,.016,.006),(-.090,.023,.013),(-.112,.037,.018),(-.136,.027,.015),(-.155,.013,.008),(-.176,0,0)],
             front=[(-.408,0,0),(-.401,.004,.004),(-.392,.0085,.007),(-.384,.005,.009),(-.375,.0065,.005),(-.367,0,0)])
def on(side, a, inn): return (-hx+inn, a) if side == 'left' else (a, -hy+inn)
def cell(i, j):
    p = [(xs[i],ys[j]),(xs[i+1],ys[j]),(xs[i+1],ys[j+1]),(xs[i],ys[j+1])]
    if (i,j) == (5,0): p[1:2] = [(hx-a, -hy+b) for a,b in broke]+[(hx,-hy+.034)]
    if (i,j) == (0,0): p[0:1] = [(-hx,-hy+C),(-hx+C,-hy)]
    if (i,j) == (5,3): p[2:3] = [(hx,hy-C),(hx-C,hy)]
    if (i,j) == (0,3): p[3:4] = [(-hx+C,hy),(-hx,hy-C)]
    if (i,j) == (0,1): p += [on('left',a,b) for a,b,_ in CHIPS['left']]
    if (i,j) == (1,0): p[1:1] = [on('front',a,b) for a,b,_ in CHIPS['front']]
    return p
for i in range(6):
    for j in range(4): M.face([(x,y,TOP) for x,y in cell(i,j)], None, LA)
for side, ch in CHIPS.items():
    top = [V((*on(side,a,b),TOP)) for a,b,_ in ch]; mid = [V((*on(side,a,b*.55),TOP-.6*d-.001*(k%2))) for k,(a,b,d) in enumerate(ch)]; rim_ = [V((*on(side,a,0),TOP-d)) for a,_,d in ch]
    for A_, B_, sh in ((top,mid,.8),(mid,rim_,1.0)):
        for k in range(len(ch)-1): M.face([B_[k],B_[k+1],A_[k+1],A_[k]], None, 'chipboard', shade=sh)
    if side == 'left':                                  # in front the edging survives, only its top is gone
        for k in range(len(ch)-1): M.face([(rim_[k].x,rim_[k].y,zb),(rim_[k+1].x,rim_[k+1].y,zb),rim_[k+1],rim_[k]], None, 'chipboard', shade=.75)
low = [(-hx+C,-hy),(hx-.012,-hy),(hx,-hy+.012),(hx,hy-C),(hx-C,hy),(-hx+C,hy),(-hx,hy-C),(-hx,-hy+C)]
M.face([(x,y,zb) for x,y in low][::-1], None, LA, shade=.7)
# bare chipboard where the edging came off: 14 cm of the front, 9 cm of the side. The top edge is broken away.
A, B = (hx-.145,-hy), (hx,-hy+.09)
hi = [A]+[(hx-a,-hy+b) for a,b in broke]+[(hx,-hy+.034),B]; lo = [A,(hx-.05,-hy),(hx-.012,-hy),(hx,-hy+.012),(hx,-hy+.04),B]
for k in range(5):
    M.face([(*lo[k],zb),(*lo[k+1],zb),(*hi[k+1],TOP),(*hi[k],TOP)], None, 'chipboard', shade=.85)
def strip(path, z0, z1, t=E):
    """Edging along a path in plan, outside on the right hand side of travel (counter-clockwise round the top)."""
    n = len(path); nr = []
    for i in range(n):
        d = (V((*path[min(i+1,n-1)],0))-V((*path[max(i-1,0)],0))).normalized(); nr.append(V((d.y,-d.x,0)))
    O = [V((*p,0))+q*t for p,q in zip(path,nr)]; I = [V((*p,0)) for p in path]; L = 0
    up = lambda v,z: (v.x,v.y,z(v) if callable(z) else z)
    for i in range(n-1):
        d = (O[i+1]-O[i]).length; a = [(L,0),(L+d,0),(L+d,TK),(L,TK)]; b = .0012
        z0a, z0b, z1a, z1b = z0[i], z0[i+1], z1[i], z1[i+1]
        M.face([(O[i].x,O[i].y,z0a),(O[i+1].x,O[i+1].y,z0b),(O[i+1].x,O[i+1].y,z1b),(O[i].x,O[i].y,z1a)], a, ED)
        M.face([(O[i].x,O[i].y,z1a),(O[i+1].x,O[i+1].y,z1b),(I[i+1].x,I[i+1].y,z1b),(I[i].x,I[i].y,z1a)], [(L,TK),(L+d,TK),(L+d,TK+t),(L,TK+t)], ED)
        M.face([(I[i].x,I[i].y,z0a),(I[i+1].x,I[i+1].y,z0b),(O[i+1].x,O[i+1].y,z0b),(O[i].x,O[i].y,z0a)], [(L,-t),(L+d,-t),(L+d,0),(L,0)], ED)
        if path is peel: M.face([(I[i+1].x,I[i+1].y,z0b),(I[i].x,I[i].y,z0a),(I[i].x,I[i].y,z1a),(I[i+1].x,I[i+1].y,z1b)], [(L+d,0),(L,0),(L,TK),(L+d,TK)], ED, shade=.8)
        L += d
    for i, s in ((0,1),(n-1,-1)):
        q = [(I[i].x,I[i].y,z0[i]),(O[i].x,O[i].y,z0[i]),(O[i].x,O[i].y,z1[i]),(I[i].x,I[i].y,z1[i])]
        M.face(q[::s], [(0,0),(t,0),(t,TK),(0,TK)][::s], ED)
peel = None
for ring in ([B,(hx,.05),(hx,hy-C),(hx-C,hy),(0,hy),(-hx+C,hy),(-hx,hy-C),(-hx,-.062)], [(-hx,-.176),(-hx,-hy+C),(-hx+C,-hy)] + [(a,-hy) for a,_,_ in CHIPS['front']] + [(.25,-hy),A]):
    cut = {(a,-hy): d for a,_,d in CHIPS['front']}
    strip(ring, [zb-.0006]*len(ring), [TOP+.0004-cut.get(q,0) for q in ring])
# the loose end still hangs on, bending away from the desk and sagging
peel = [A,(A[0]+.028,-hy-.004),(A[0]+.055,-hy-.014),(A[0]+.078,-hy-.029),(A[0]+.094,-hy-.049)]
sag = [0,.0005,.003,.007,.012]
strip(peel, [zb-.0006-s for s in sag], [TOP+.0004-s for s in sag])
# steel frame, one leg knocked slightly out
for k,(x,y) in enumerate(((-.64,-.262),(.64,-.262),(.64,.262),(-.64,.262))):
    R = Matrix.Rotation(math.radians((.25,-.9,.2,-.3)[k]), 3, 'Y')
    c = V((x,y,zb)); h = zb-.014
    M.box((.032,.032,h), c + R@V((0,0,-h/2)), .004, 'steel', R)
    f = c + R@V((0,0,-h)); g = .017 if k != 1 else .015
    M.lathe([(0,0),(g,0),(g-.001,.0145)], 6, (f.x,f.y,0), 'Z', 'edging', False, shades=[.4,.45])
for s in (-1,1): M.box((.022,.50,.032), (s*.64,0,zb-.0165), 0, 'steel')
for y in (-.235,.262): M.box((1.25,.020,.032), (0,y,zb-.0165), 0, 'steel')
desk = M.make('desk')
ao([desk], dist=.35, floor=0, low=.32)
result = dict(tris=tris())
export('desk')
