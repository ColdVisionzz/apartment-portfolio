"""The foot of a cheap single bed. Origin: on the floor, middle of the foot end. The foot end faces Blender +Y (the back wall), and the bed runs 2.1 m towards the visitor. The other end is never seen and is left out.
Atlas: bed() in scripts/textures.ts: the cover laid flat 1.5 x 2.15 at (0, 0), pine boards along y from x 1.53."""
W, H, L, TOP = 1.9, 2.15, 2.1, .45
at = lambda x, y: (x/W, 1-y/H)
clear(); root = empty('bed_root'); M = Mesh()
# bed end: two posts, a top rail and a board, none of them quite square any more
def board(size, c, lane, rot=None, bev=.004):
    k = max(range(3), key=lambda i: size[i]); o = [i for i in range(3) if i != k]
    def uv(p, n): q = p-V(c); a = [abs(n[i]) for i in o]; w = q[o[0]] if a[0] <= a[1] else q[o[1]]; return at(1.53+lane+.06+max(-.055,min(.055,w)), .06+q[k]+size[k]/2)
    M.uv = uv; M.box(size, c, bev, 'bed', rot)
for x, h, lane in ((-.427,.600,0),(.427,.604,.12)): board((.046,.046,h), (x,-.023,h/2), lane, None, .006)
board((.82,.024,.085), (0,-.023,.535), .24, Matrix.Rotation(math.radians(.35),3,'Y'), .006); board((.82,.018,.13), (0,-.023,.345), .12); board((.82,.022,.09), (0,-.023,.185), 0)
# the cover: down one side, over the mattress, down the other, tucked in behind the bed end
def bump(x, y):
    """Somebody sat here, somebody pulled there. Long soft folds, no two alike."""
    s = 0
    for cx, cy, a, l, w, h in ((.17,-.42,1.9,.34,.040,.030),(.02,-.60,2.25,.42,.036,.026),(.24,-.80,1.35,.30,.046,.028),(-.20,-.36,.7,.28,.044,.022),(-.08,-1.05,2.7,.45,.050,.026),(.28,-1.35,1.75,.35,.045,.026),(-.25,-1.5,.9,.4,.05,.022)):
        u = (x-cx)*math.cos(a)+(y-cy)*math.sin(a); v = -(x-cx)*math.sin(a)+(y-cy)*math.cos(a); s += 1.35*h*math.exp(-(v/w)**2-(u/l)**4)
    return s-.030*math.exp(-((x-.16)/.22)**2-((y+1.12)/.25)**2)
S = [-.42,-.445,-.450]; X = [-.41,-.34,-.27,-.20,-.13,-.06,.01,.08,.15,.21,.27,.33,.38,.42]; Y = [-.052,-.075]+[-.075-(L-.075)*(i/19)**1.15 for i in range(1,20)]
P, UV = [], []
for j, y in enumerate(Y):
    row, uv = [], []
    hem = lambda k: .175+.022*math.sin(y*7+k)+.012*math.sin(y*17+2*k)
    def side(k):
        out = .012*math.sin(y*13+k)+.008*math.sin(y*29+3*k); h = hem(k)
        return [V((k*(.462+out*1.5), y, h)), V((k*(.462+out), y, h+(TOP-h)*.45)), V((k*(.455+out*.3), y, TOP-.045))]
    top = [V((x, y, TOP-(.012 if abs(x) > .40 else 0)+bump(x,y)*(1 if abs(x) < .4 else .5))) for x in X]
    line = side(-1)+top+side(1)[::-1]
    if j == 0:
        for p in line: p.z = max(min(p.z, .40), .175)-.06; p.x *= .985    # tucked down
    d = 0
    for i, p in enumerate(line):
        d += (p-line[i-1]).length if i else 0; row.append(p); uv.append(at(min(1.495,.02+d), .02-y))
    P.append(row); UV.append(uv)
P, UV = P[::-1], UV[::-1]; M.grid(P, UV, 'bed')       # rows run away from the visitor, so the outside is up
o = M.make('bed', root); sharpen(o, 50); ao([o], dist=.16, floor=0, low=.45)
result = dict(tris=tris()); assert sum(tris().values()) <= 1200, result
export('bed'); save('bed')
