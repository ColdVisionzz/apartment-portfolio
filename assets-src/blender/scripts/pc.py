"""Computer. Origin: on the desk, under the middle of the monitor, turned with it. Atlas: pc() in scripts/textures.ts.
In the room the origin is at (1.76, .73, .25), turned -20 degrees, so place() takes room coordinates and squares the rest up with the desk."""
W, H = .96, 1.06*432/271; W0 = .96
at = lambda x, y: (x/W, 1-y/H)
fine = lambda x, y: (x*512/246, 1-(271+y*512)/432)      # the sheet under the rest, at twice the detail: front, note, darkness
cl = lambda v, a, b: min(max(v,a),b)
clear(); root = empty('pc_root')
def place(x, y, z, turn=0):
    """Room point and turn to a place under the root, Blender axes."""
    a = math.radians(20); dx, dz = x-1.76, z-.25
    return V((dx*math.cos(a)+dz*math.sin(a), -(-dx*math.sin(a)+dz*math.cos(a)), y-.73)), (0,0,math.radians(20+turn))
F = -.16; CZ = .205; OZ = .2175      # front plane, middle of the front, middle of the glass
front = lambda p, n=None: fine(cl(p.x+.18,.001,.359), cl(.36-p.z,.001,.309))
def shell(p, n):
    if abs(n.y) >= max(abs(n.x),abs(n.z)) and n.y < 0: return front(p)
    d = cl(p.y-F, 0, .36)
    if abs(n.y) > max(abs(n.x),abs(n.z)): return at(p.x*.9+.76, .30+(.30-p.z)*.2)
    return at(.58+cl(p.x+.18,0,.36), d) if abs(n.z) > abs(n.x) else at(.58+cl(p.z-.05,0,.36), d)
dark = lambda p, n=None: fine(.37+(p.x*.3)%.09, .095+(p.z*.3+p.y)%.10)
plain = lambda p, n=None: at(.73+(p.x*.7+p.y*.6)%.2, .45+(p.z+p.y*.5)%.30)
M = Mesh(shell)
R = [ring(.20,.17,.185,.200,10), ring(.225,.20,.19,.095,12), ring(.27,.235,.198,.085,14), ring(.325,.285,.203,-.030,24), ring(.352,.302,CZ,-.040,50), ring(.36,.31,CZ,F+.030,60), ring(.36,.31,CZ,F+.006,60), ring(.349,.299,CZ,F,60)]
M.face(R[0][::-1], None, 'pc')
for i,(a,b) in enumerate(zip(R, R[1:])): loft(M, a, b, 'pc', False, .75 if i == 3 else 1)
lip = [ring(.286,.220,OZ,F,30), ring(.280,.214,OZ,F+.004,30)]; g0 = ring(.264,.198,OZ,F+.024)
loft(M, R[-1], lip[0], 'pc', False); loft(M, lip[0], lip[1], 'pc', False, .8)
M.uv = dark; loft(M, lip[1], g0, 'pc', False, 1.5)
S = Mesh(); glass(S, .264, .198, OZ, F+.024, .0045, 0, 'screen_pc', (-1,-.6,-.2,.2,.6,1))
# monitor leans back 2 degrees on its foot
n0 = len(M.f); M.uv = plain
M.lathe([(.108,.0),(.110,.010),(.100,.016),(.062,.020)], 14, (0,-.02,0), 'Z', 'pc', False, [.75,.9,.8])
M.lathe([(.060,.018),(.075,.058)], 10, (0,-.02,0), 'Z', 'pc', True, [.55]); remap(M, n0, lambda u, v: at(u*W0, (1-v)*1.06))
# What stands out of the front. Everything takes its picture straight from the front, where pc() draws it at the same place.
M.uv = front; SQ = (-1,1)
def raised(x, y, w, h, d, c):
    """A cap with its top left corner at (x, y) of the drawn front, d proud of it, its edge taken off by c."""
    cx, cz = x+w/2-.18, .36-y-h/2; w -= .0005; h -= .0005; q = [ring(w,h,cz,F+.001,0,cx,SQ), ring(w,h,cz,F-d+c*.8,0,cx,SQ), ring(w-2*c,h-2*c,cz,F-d,0,cx,SQ)]
    loft(M, q[0], q[1], 'pc', False); loft(M, q[1], q[2], 'pc', False); M.face(q[2], None, 'pc')
def surround(x, y, w, h, t, d):
    """A frame t wide round something, d proud."""
    cx, cz = x+w/2-.18, .36-y-h/2; q = [ring(w,h,cz,F+.001,0,cx,SQ), ring(w-.001,h-.001,cz,F-d,0,cx,SQ), ring(w-2*t-.0004,h-2*t-.0004,cz,F-d,0,cx,SQ), ring(w-2*t-.0014,h-2*t-.0014,cz,F-.0002,0,cx,SQ)]
    for a, b in zip(q, q[1:]): loft(M, a, b, 'pc', False)
px2 = 1/512
raised(10*px2, 139*px2, 28*px2, 9*px2, .0018, .0006)                           # badge
surround(103*px2, 138*px2, 43*px2, 12*px2, 2*px2, .0022)
for i in range(4): raised((106+i*10)*px2, 141*px2, 7*px2, 6*px2, .0042, .0009)
surround(153*px2, 135*px2, 18*px2, 15*px2, 2*px2, .0025)
raised(156*px2, 138*px2, 12*px2, 9*px2, .0062, .0012)                          # power
mon = M.make('monitor', root); scr = S.make('screen', root, (0,F,OZ))
# tower, on the floor in the corner behind the desk leg
T = Mesh(); tw, th, td = .176, .42, .44
def tower(p, n):
    if n.y < 0 and abs(n.y) >= max(abs(n.x),abs(n.z)): return at(.38+cl(p.x+tw/2,0,tw)*.18/tw, .42-cl(p.z,0,.42))
    if abs(n.z) > max(abs(n.x),abs(n.y)): return at(.47+cl(p.x+tw/2,0,tw), .44+cl(p.y+td/2,0,td))
    return at(cl(p.y+td/2,0,td), .86-cl(p.z,0,.42))
T.uv = tower; f = -td/2
T.box((tw-.006,td-.03,th-.018), (0,.015,th/2+.006), .002, 'pc')                                  # steel lid
q = [ring(tw,th-.012,th/2+.006,f+.030,0,0,(-1,1)), ring(tw,th-.012,th/2+.006,f+.008,0,0,(-1,1)), ring(tw-.012,th-.022,th/2+.006,f,0,0,(-1,1))]
loft(T, q[0], q[1], 'pc', False); loft(T, q[1], q[2], 'pc', False)
bx0, bx1, bz0, bz1 = -.0745, .0705, .312, .399                                                   # bays sit in a step
o = [V((bx0,f,bz0)),V((bx1,f,bz0)),V((bx1,f,bz1)),V((bx0,f,bz1))]; i_ = [p+V((0,.006,0)) for p in o]
loft(T, q[2], o, 'pc', False); loft(T, o, i_, 'pc', False, .6)
T.face([p for p in i_], None, 'pc', shade=.9)
T.box((.140,.006,.037), (-.002,f+.0025,.3765), .0015, 'pc')
T.box((.096,.005,.004), (-.006,f-.001,.291), 0, 'pc', None, .55)
n0 = len(T.f); T.uv = plain; T.lathe([(.017,-.001),(.0165,.006),(.0145,.0075),(.0,.0055)], 10, (.050,f,.262), 'Y', 'pc', False, [.75,1.1,.95]); remap(T, n0, lambda u, v: at(u*W0, (1-v)*1.06))
for x in (-.06,.06):
    for y in (-.16,.17): T.uv = dark; T.box((.03,.04,.014), (x,y,.005), 0, 'pc')
p0, r0 = place(2.196, 0, .315, 1.2); tow = T.make('tower', root, (0,0,0)); tow.location = p0; tow.rotation_euler = r0
# keyboard: a wedge with four islands of keys
K = Mesh(); kw, kd = .40, .15
def kb(p, n): return at(cl(p.x+kw/2,0,kw), .88+cl(kd/2-p.y,0,kd))
zt = lambda y: .013+(y+kd/2)/kd*.013
K.uv = kb
b = .004; o = [(-kw/2,-kd/2),(kw/2,-kd/2),(kw/2,kd/2),(-kw/2,kd/2)]; n_ = [(x-math.copysign(b,x), y-math.copysign(b,y)) for x,y in o]
sk = [V((x,y,.002)) for x,y in o]; u1 = [V((x,y,zt(y)-.003)) for x,y in o]; u2 = [V((x,y,zt(y))) for x,y in n_]
side = lambda p, n=None: at(.73+cl(p.x*.4+.09,0,.2), .50+p.z+(p.y+.1)*.3)
loft(K, sk, u1, 'pc', False, .7, side); loft(K, u1, u2, 'pc', False); K.face(u2, None, 'pc')
px = 1/256; k5 = 5*px
def island(c0, c1, r0, r1, h=.0065):
    x0, x1 = -kw/2+3*px+c0*k5-.5*px, -kw/2+3*px+c1*k5-.5*px; y1, y0 = kd/2-(4+r0*5)*px+.5*px, kd/2-(4+r1*5)*px+.5*px
    lo = [V((x,y,zt(y)-.0005)) for x,y in ((x0,y0),(x1,y0),(x1,y1),(x0,y1))]; s = .0016
    hi = [V((x,y,zt(y)+h)) for x,y in ((x0+s,y0+s),(x1-s,y0+s),(x1-s,y1-s),(x0+s,y1-s))]
    loft(K, lo, hi, 'pc', False, .62, lambda p: side(p)); K.face(hi, None, 'pc')
for c in ((0,1,0,1),(1.6,5.6,0,1),(6,10,0,1),(10.4,14.4,0,1),(0,14.6,1.4,6.4),(15.4,19.4,1.4,6.4)): island(*c)
cab = lambda k: [at(.73+(i%2)*.03, .80+(k%7)*.03+(i//2)*.03) for i in range(4)]
def cable(M, path, r=.0024):
    n0 = len(M.f); M.tube(path, r, 4, 'pc', False)
    for i in range(n0, len(M.f)): f_ = M.f[i]; M.f[i] = (f_[0], cab(i), *f_[2:])
cable(K, [(.10,kd/2-.002,.014),(.105,kd/2+.03,.006),(.13,kd/2+.08,.003),(.12,kd/2+.20,.003),(.07,kd/2+.33,.003),(.05,kd/2+.425,.003)])
p1, r1 = place(1.815, .73, .53, 2.5); key = K.make('keyboard', root, (0,0,0)); key.location = p1; key.rotation_euler = r1
# mouse
O = Mesh(); mw, md = .058, .100
O.uv = lambda p, n: at(.555+cl(p.x,-.032,.032), .965-cl(p.y,-.05,.05))
sec = [ring(mw*a, md*a2, 0, 0, 3.2, 0, (-1,-.55,0,.55,1)) for a,a2 in ((.97,.98),(1,1),(.86,.90),(.45,.55))]
hs = lambda y, k: (0, .012, .026+.006*math.cos((y+.012)*24), .031+.006*math.cos((y+.012)*24))[k]
RR = [[V((p.x, p.z, hs(p.z,k)*(1 if k < 2 else 1-.35*max(0,p.z/.05)))) for p in s] for k,s in enumerate(sec)]
for i,(a,b2) in enumerate(zip(RR, RR[1:])): loft(O, a, b2, 'pc', True, (.7,1,1)[i])
O.face(RR[-1], None, 'pc', True)
cable(O, [(0,.046,.010),(.003,.075,.004),(-.02,.13,.003),(-.012,.24,.003),(-.05,.36,.003),(-.06,.49,.003)])
p2, r2 = place(2.056, .73, .535, 9); mou = O.make('mouse', root, (0,0,0)); mou.location = p2; mou.rotation_euler = r2
# the note: glued along its top, half of it over the edge of the front, its foot curling out
N = Mesh(); nw = .076; us, vs_ = (0,.5,1), (0,.25,.55,1); t = math.radians(4)
def npt(u, v, back=0):
    x, z = (u-.5)*nw, (v-1)*nw; y = -.0012-.014*(1-v)**2*(.6+.8*u)+back; return V((.176+x*math.cos(t)+z*math.sin(t), F+y, .335-x*math.sin(t)+z*math.cos(t)))
N.grid([[npt(u,v) for u in us] for v in vs_], [[fine(.3668+u*.0764, .0782-v*.0764) for u in us] for v in vs_], 'pc')
N.grid([[npt(u,v,.0004) for u in us[::-1]] for v in vs_], [[fine(.370+u*.06,.012-v*.008) for u in us] for v in vs_], 'pc', True, .8)
note = N.make('note', root)
lean = Matrix.Rotation(math.radians(-2), 4, 'X')
for ob in (mon, scr, note):   # tips the head, not the foot
    for v in ob.data.vertices:
        w = v.co + ob.location
        if w.z > .045: v.co = lean @ (w-V((0,0,.05))) + V((0,0,.05)) - ob.location
all_ = [mon, scr, tow, key, mou, note]
for ob in (mon, tow, mou): sharpen(ob, 32)
ao([mon,scr,note,key,mou], dist=.14, low=.38, floor=0, lows=dict(screen=.75, keyboard=.5)); ao([tow], dist=.2, low=.4, floor=-.73)
result = dict(tris=tris(), total=sum(tris().values()), glass=[tuple(round(c,4) for c in scr.matrix_world@scr.data.vertices[i].co) for i in (0,5,30,35)]); assert result['total'] <= 2000, result
export('pc')
