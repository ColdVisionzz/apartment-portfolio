"""Bookcase, its books and one tape. Origin: middle, on the floor. Atlas: bookcase() in scripts/textures.ts, spines from spines.json.
Empties slot_1 .. slot_4 are the job books: the middle of the book and how it is turned, spine towards the visitor. Copy both position and rotation.
In three.js metres from the origin (x right, y up, z to the visitor):
  slot_1  -.233, 1.274, .053   slot_2  -.063, 1.272, .051   slot_3  .083, 1.272, .055   slot_4  .186, 1.274, .050, leaning 5 degrees to the right
Each gap is at least .037 wide. The spines stand out 2 to 2.5 cm from their neighbours."""
import json
W, H = 1.62, 1.9
at = lambda x, y: (x/W, 1-y/H)
cl = lambda v, a, b: min(max(v,a),b)
unit = lambda f: (lambda p, n: f(p, n.normalized()))   # the kit hands over raw face normals
TOPS = [.07, .435, .80, 1.165, 1.53]; SAG = [0, .003, .013, .004, .002]   # the middle one has given up
sag = lambda i, x: SAG[i]*(1-(x/.38)**2)
clear(); root = empty('bookcase_root'); random.seed(9)
M = Mesh()
def side(x0, x1):
    """Outside faces use the outer picture, inside faces the one with peg holes. Depth .28, front at the left on both."""
    out = x0 if x0 < 0 else x1
    M.uv = unit(lambda p, n: at((1.08 if abs(p.x-out) < .001 and abs(n.x) > .7 else .78)+.002+cl(.14+p.y,0,.276), cl(1.9-p.z,.002,1.898)) if abs(n.x) > .7 else at(1.355-cl((p.x-x0)*.6,0,.012), cl(1.9-p.z,.002,1.898)))
    M.box((.02,.28,1.9), ((x0+x1)/2,0,.95), 0, 'bookcase')
side(-.40,-.38); side(.38,.40)
xs = [-.38,-.19,0,.19,.38]
for i in range(6):
    top = 1.892 if i == 5 else TOPS[i]; z = lambda x, d=0: top-d-(sag(i,x) if i < 5 else 0)
    ey = 1.2205+.02*[3,1,2,0,1,0][i]
    for a, b in zip(xs, xs[1:]):
        P = lambda x, y, d=0: V((x,y,z(x,d))); u = lambda x: cl(x+.38,.002,.758)
        M.face([P(a,-.135),P(b,-.135),P(b,.13),P(a,.13)], [at(u(a),1.208),at(u(b),1.208),at(u(b),.952),at(u(a),.952)], 'bookcase')
        M.face([P(a,-.135,.02),P(b,-.135,.02),P(b,-.135),P(a,-.135)], [at(u(a),ey+.019),at(u(b),ey+.019),at(u(b),ey),at(u(a),ey)], 'bookcase')
        M.face([P(a,.13,.02),P(b,.13,.02),P(b,-.135,.02),P(a,-.135,.02)], [at(u(a),.955),at(u(b),.955),at(u(b),1.05),at(u(a),1.05)], 'bookcase', shade=.7)
for z0, z1 in ((.05,.97),(.97,1.89)):   # hardboard back
    M.face([(-.38,.13,z0),(.38,.13,z0),(.38,.13,z1),(-.38,.13,z1)], [at(.002,.928),at(.758,.928),at(.758,.002),at(.002,.002)], 'bookcase')
M.face([(-.38,-.12,0),(.38,-.12,0),(.38,-.12,.052),(-.38,-.12,.052)], [at(.785,1.6),at(.785,.9),at(.83,.9),at(.83,1.6)], 'bookcase')  # kick board
case = M.make('bookcase', root)

# ---- books
SP = []
for row in json.load(open(ROOT+'/assets-src/blender/scripts/spines.json'))['rows']:
    x = 0; out = []
    for w, h, c, s in row['spines']: out.append((x, row['y'], w/1000, h/1000, c, s)); x += w/1000+.004
    SP.append(out)
B = Mesh(); used = 0
def book(b, X, front, depth=None):
    """b: a spine. X places a book that stands on z 0 with its left edge at x 0 and its spine at y 0."""
    global used; used += 1
    ax, ay, w, h, col, style = b; d = depth or min(.72*h, .2); r = 0 if style == 'folder' else min(.004, w*.16)
    q = [(0,r),(w*.22,r*.25),(w*.78,r*.25),(w,r)] if r else [(0,0),(w,0)]
    P = lambda x, y, z: X @ V((x, y+front, z)); e = .002
    for k, ((x0,y0),(x1,y1)) in enumerate(zip(q, q[1:])):
        s = 1 if len(q) == 2 else (.86,1,.8)[k]
        B.face([P(x0,y0,0),P(x1,y1,0),P(x1,y1,h),P(x0,y0,h)], [at(ax+cl(x0,e,w-e),ay+h-e),at(ax+cl(x1,e,w-e),ay+h-e),at(ax+cl(x1,e,w-e),ay+e),at(ax+cl(x0,e,w-e),ay+e)], 'bookcase', False, s)
    cw, ch = min(d,.22), min(h,.255); t = paint(col, 1.15); ux = 1.385+random.uniform(0,.015)
    B.face([P(0,d,0),P(0,r,0),P(0,r,h),P(0,d,h)], [at(ux+cw,.005+ch),at(ux,.005+ch),at(ux,.005),at(ux+cw,.005)], 'bookcase', shade=t)
    B.face([P(w,r,0),P(w,d,0),P(w,d,h),P(w,r,h)], [at(ux,.005+ch),at(ux+cw,.005+ch),at(ux+cw,.005),at(ux,.005)], 'bookcase', shade=t)
    if style == 'folder': B.face([P(0,0,h),P(w,0,h),P(w,d,h),P(0,d,h)], [at(1.56,.4),at(1.6,.4),at(1.6,.5),at(1.56,.5)], 'bookcase')
    else:  # boards at both sides of sunken pages
        k = .003
        for x0, x1 in ((0,k),(w-k,w)): B.face([P(x0,r,h),P(x1,r,h),P(x1,d,h),P(x0,d,h)], [at(1.4,.05),at(1.41,.05),at(1.41,.2),at(1.4,.2)], 'bookcase', shade=t)
        B.face([P(k,r*.4,h-.0015),P(w-k,r*.4,h-.0015),P(w-k,d,h-.0015),P(k,d,h-.0015)], [at(1.385,.283),at(1.385,.283+w),at(1.385+cw,.283+w),at(1.385+cw,.283)], 'bookcase', shade=.9)
T_ = Matrix.Translation; R_ = Matrix.Rotation
def stand(i, x, b, front, lean=0, turn=0):
    """Left foot at x. lean in degrees, positive to the right; then the right foot is where it stands. Returns where the next may begin."""
    w, h = b[2], b[3]; a = math.radians(lean); z = TOPS[i]-sag(i,x+w/2)+.0006
    if lean >= 0: X = T_((x+w,0,z)) @ R_(a,4,'Y') @ T_((-w,0,0)); end = x+w+max(0,h*math.sin(a)); X = T_((h*0+w*(1-math.cos(a))*0,0,w*math.sin(a)*0)) @ X
    else: X = T_((x+h*math.sin(-a),0,z)) @ R_(a,4,'Y'); end = x+h*math.sin(-a)+w*math.cos(a)
    book(b, X @ R_(math.radians(turn),4,'Z'), front); return end+random.uniform(.0006,.002)
def lying(i, x, z, b, front, turn):
    """On its side, spine to the front. Returns the height above it."""
    w, h = b[2], b[3]; book(b, T_((x,0,z)) @ R_(math.radians(turn),4,'Z') @ T_((-h/2,0,w)) @ R_(math.radians(90),4,'Y'), front); return z+w+.0004
f = lambda: -.105+random.uniform(-.008,.010)
A, C = SP
tall = A[3:]; short = C
def run(i, x, books, **k):
    for b in books: x = stand(i, x, b, f(), **k)
    return x
# top: three folders, a few tall ones that fell over, and nothing
x = run(4, -.372, A[:3]); x = stand(4, x, tall[0], f(), -6); x = stand(4, x, tall[13], f(), -9)
z = TOPS[4]-.001; z = lying(4, .235, z, tall[7], -.10, 5); lying(4, .225, z, tall[15], -.105, -4)
# the job books' shelf
top = TOPS[3]
SLOT = []
def slot(x, z, lean, out, w=.035):
    """x: left foot. The book's middle, and the empty that carries it."""
    a = math.radians(lean); y = -.105-out+.075; foot = x+w if lean > 0 else x
    c = V((foot,0,z)) + R_(a,3,'Y') @ V((-w/2 if lean > 0 else w/2, 0, .11)); c.y = y
    e = empty(f'slot_{len(SLOT)+1}', c, root); e.rotation_mode = 'QUATERNION'
    e.rotation_quaternion = (R_(a,4,'Y') @ R_(math.radians(90),4,'Z')).to_quaternion(); SLOT.append((round(c.x,4),round(c.z,4),round(-c.y,4),lean)); return x+w+.22*max(0,math.sin(a))
G = .0015
x = run(3, -.372, [short[4],short[9],short[0]]); x = slot(x+G, top-sag(3,x)+.0008, 0, .023)+G
x = run(3, x, [short[1],short[6],short[13],short[11],short[2]]); x = slot(x+G, top-sag(3,x)+.0008, 0, .021)+G
x = run(3, x, [short[19],short[15],short[8],short[3]]); x = slot(x+G, top-sag(3,x)+.0008, 0, .025)+G
x = run(3, x, [short[17],short[10]]); x = slot(x+G, top-sag(3,x)+.0008, 5, .020)
x = run(3, x+.001, [short[20],short[5]]); jobs_end = x
# the shelf that sags: full, and the tape on top of a pile
x = run(2, -.374, [tall[1],tall[11],short[14],tall[4],tall[2],short[7],tall[6],tall[9],short[18],tall[10],tall[16],short[12],tall[17]])
z = TOPS[2]-sag(2,.28)+.0006; px = max(x+.115,.262)
for b, t in ((short[21],3),(short[9],-2),(short[0],4)): z = lying(2, px, z, b, -.108, t)
vz = z
# leaning, with a hole somebody left
x = run(1, -.374, [tall[5],tall[8],short[16],tall[12],tall[3]]); x = stand(1, x, short[5], f(), -8); x = stand(1, x, tall[14], f(), -13)
x = .20; x = run(1, x, [tall[7],short[2],tall[0],short[13]]); low_end = x
# the bottom: heavy things nobody lifts
x = run(0, -.374, [A[1],A[0],tall[9],tall[13],tall[15],tall[17]]); x = stand(0, x, tall[2], f(), -7)
z = .07
for b, t in ((tall[4],2),(tall[1],-3),(short[8],1),(short[18],6)): z = lying(0, .235, z, b, -.10, t)
books = B.make('books', root)
# the tape
v = Mesh(); v.uv = unit(lambda p, n: at(1.383+cl(p.x+.095,0,.186), (.383+cl(p.y+.055,0,.106)) if abs(n.z) > .7 else .5+cl(.0125-p.z,.001,.024)))
v.box((.19,.105,.025), (0,0,0), 0, 'bookcase'); R = Matrix.Rotation(math.radians(-9),3,'Z')
for i, q in enumerate(v.f): v.f[i] = ([R @ p + V((px-.012,-.055,vz+.013)) for p in q[0]], *q[1:])
tape = v.make('vhs', root)
ao([case,books,tape], dist=.16, low=.34, floor=0)
soften(case, ['bookcase'], .85)
result = dict(tris=tris(), slots=SLOT, ends=(jobs_end,low_end), px=px, used=used, vz=vz)
assert jobs_end < .38 and low_end < .38 and sum(tris().values()) <= 1800, result
export('bookcase')
