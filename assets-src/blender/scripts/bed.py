"""The foot of a cheap single bed. Origin: on the floor, middle of the foot end. The foot end faces Blender +Y (the back wall), and the bed runs 2.1 m towards the visitor. The other end is never seen and is left out.
Atlas: bed() in scripts/textures.ts: the cover laid flat 1.3 x 2.15 at (0, 0), the mattress's side from x 1.3, pine boards along y from x 1.53."""
W, H, L, TOP = 1.9, 2.15, 2.1, .45
at = lambda x, y: (x/W, 1-y/H)
clear(); root = empty('bed_root'); M = Mesh()
# bed end: two posts, a top rail and a board, none of them quite square any more
def board(size, c, lane, rot=None, bev=.004):
    k = max(range(3), key=lambda i: size[i]); o = [i for i in range(3) if i != k]
    def uv(p, n): q = p-V(c); a = [abs(n[i]) for i in o]; w = q[o[0]] if a[0] <= a[1] else q[o[1]]; return at(1.53+lane+.06+max(-.055,min(.055,w)), .06+q[k]+size[k]/2)
    M.uv = uv; M.box(size, c, bev, 'bed', rot)
for x, h, lane in ((-.427,.600,0),(.427,.604,.12)): board((.046,.046,h+.010), (x,-.023,h/2-.005), lane, None, .006)
board((.82,.024,.085), (0,-.023,.535), .24, Matrix.Rotation(math.radians(.35),3,'Y'), .006); board((.82,.018,.13), (0,-.023,.345), .12); board((.82,.022,.09), (0,-.023,.185), 0)
# side rails, and the mattress lying a little inside them
for k in (-1,1): board((.024,2.054,.115), (k*.435,-1.073,.1975), .12, None, .005)
M.uv = lambda p, n: at(1.33+p.z-.245, max(.01, -p.y)); M.box((.866,2.05,.180), (0,-1.075,.3350), .014, 'bed')
# the cover: an old duvet, hanging a hand's width down both sides, tucked in behind the bed end
def bump(x, y):
    """Somebody sat here, somebody pulled there. Long soft folds, no two alike."""
    s = 0
    for cx, cy, a, l, w, h in ((.17,-.42,1.9,.34,.040,.030),(.02,-.60,2.25,.42,.036,.026),(.24,-.80,1.35,.30,.046,.028),(-.20,-.36,.7,.28,.044,.022),(-.08,-1.05,2.7,.45,.050,.026),(.28,-1.35,1.75,.35,.045,.026),(-.25,-1.5,.9,.4,.05,.022)):
        u = (x-cx)*math.cos(a)+(y-cy)*math.sin(a); v = -(x-cx)*math.sin(a)+(y-cy)*math.cos(a); s += .6*h*math.exp(-(v/w)**2-(u/l)**4)
    return s-.012*math.exp(-((x-.16)/.22)**2-((y+1.12)/.25)**2)
def side(k, y):
    o = .005*math.sin(y*13+k)+.003*math.sin(y*29+3*k); h = .347+.004*math.sin(y*6+k)      # the hem, all but straight
    return [V((k*x, y, z)) for x, z in ((.428,h+.008),(.452+o,h),(.470+o,h+.014),(.475+o,h+.045),(.468+o*.6,TOP-.034),(.450+o*.3,TOP-.010))]
P, UV = [], []; X = [-.42+.84*i/17 for i in range(18)]; Y = [-.050,-.060,-.085]+[-.085-(L-.085)*(i/27)**1.1 for i in range(1,28)]
for j, y in enumerate(Y):
    line = side(-1,y)+[V((x, y, TOP+.010*(1-(x/.43)**4)+bump(x,y)*min(1,(.43-abs(x))/.08))) for x in X]+side(1,y)[::-1]
    for p in line: p.z -= (.10,.030,0)[min(j,2)]*max(0,(p.z-.33)/.12); p.x *= 1-.078*min(1,max(0,(y+.24)/.17))**2      # rounded off at the foot, and drawn in between the posts
    d = 0; uv = []
    for i, p in enumerate(line): d += (p-line[i-1]).length if i else 0; uv.append(at(min(1.29,.05+d), .02-y))
    P.append(line); UV.append(uv)
M.grid(P[::-1], UV[::-1], 'bed')       # rows run away from the visitor, so the outside is up
o = M.make('bed', root); sharpen(o, 50); ao([o], dist=.16, floor=0, low=.45)
result = dict(tris=tris()); assert sum(tris().values()) <= 2500, result
export('bed'); save('bed')
