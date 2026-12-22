clear()
W, H, TH = .90, 2.05, .040
DF = 'door_front'
root = empty('door_root')
# slab front lies at y=0, the frame stands 28 mm proud of it. The door swings inwards (+Y) on its left inner edge.
slab = Mesh(); b1, b2 = .003, .006         # crisp long edges, a rubbed bottom edge
x0, x1, z0, z1 = -W/2, W/2, .0, H
fu = lambda x, z: ((x+W/2)/W, (z)/H)
ring0 = [(x0,z0),(x1,z0),(x1,z1),(x0,z1)]
ring1 = [(x0+b1,z0+b2),(x1-b1,z0+b2),(x1-b1,z1-b1),(x0+b1,z1-b1)]
gx = [x0+b1, x0+.028, -.21, -.13, .13, .21, x1-.028, x1-b1]; gz = [z0+b2, .06, .49, .60, .665, .735, .80, 1.45, z1-.028, z1-b1]   # rows carry the baked shade, narrow at the frame
slab.grid([[(x,0,z) for x in gx] for z in gz], [[fu(x,z) for x in gx] for z in gz], DF, False)
for i in range(4):
    a, b, c, d = ring0[i], ring0[(i+1)%4], ring1[(i+1)%4], ring1[i]
    slab.face([(a[0],b1,a[1]),(b[0],b1,b[1]),(c[0],0,c[1]),(d[0],0,d[1])], [fu(*q) for q in (a,b,c,d)], DF)
    # edge faces repeat the first 4 cm of the print, folded round the corner
    fold = lambda p, k: (p[0]+(.04 if p[0]<0 else -.04)*k*(i%2), p[1]+(.04 if p[1]<1 else -.04)*k*(1-i%2))
    slab.face([(a[0],TH,a[1]),(b[0],TH,b[1]),(b[0],b1,b[1]),(a[0],b1,a[1])], [fu(*q) for q in (fold(a,1),fold(b,1),b,a)], DF)
slab.face([(x1,TH,z0),(x0,TH,z0),(x0,TH,z1),(x1,TH,z1)], [fu(x1,z0),fu(x0,z0),fu(x0,z1),fu(x1,z1)][::1], DF)

def plate(M, cx, cz, w, h, t, bev, tilt=0, y=0):
    """Raised plate on the slab: a front and a sloping rim, no hidden back."""
    c, s = math.cos(tilt), math.sin(tilt)
    P = lambda u, v, yy: (cx+u*c-v*s, yy, cz+u*s+v*c)
    o = [(-w/2,-h/2),(w/2,-h/2),(w/2,h/2),(-w/2,h/2)]; n = [(a-math.copysign(bev,a), b-math.copysign(bev,b)) for a,b in o]
    M.face([P(*q,y-t) for q in n])
    for i in range(4):
        k = (i+1)%4
        M.face([P(*o[i],y-t+bev), P(*o[k],y-t+bev), P(*n[k],y-t), P(*n[i],y-t)])
        M.face([P(*o[i],y), P(*o[k],y), P(*o[k],y-t+bev), P(*o[i],y-t+bev)])
HX, HZ = .386, 1.00
plate(slab, HX, HZ-.03, .042, .225, .006, .003, tilt=.012)                                    # lock plate
slab.lathe([(.0095,.0061),(.0095,.0095),(.0,.0095)], 8, (HX+.001,0,HZ-.085), 'Y', smooth=False)   # key cylinder
slab.face([(HX-.0012+dx,-.0098,HZ-.085+dz) for dx,dz in ((0,-.006),(.0036,-.006),(.0036,.006),(0,.006))], shade=.08)
slab.lathe([(.0235,.0),(.0215,.007),(.0145,.0085),(.0145,.004)], 10, (.386,0,1.205), 'Y')           # worn latch rosette
slab.lathe([(.0145,.0055),(.0,.0055)], 10, (.386,0,1.205), 'Y', shades=[.8])
slab.lathe([(.0135,.0),(.0125,.005),(.008,.006),(.0065,.0022)], 8, (.004,0,1.52), 'Y')              # peephole ring
slab.lathe([(.0065,.0022),(.0,.0022)], 8, (.004,0,1.52), 'Y', shades=[.06])
# letter slot surround with a dark mouth. Low on the door, so it is always seen from above.
SZ, SW, SH, ow, st = .70, .26, .06, .228, .005; oz0, oz1 = .679, .718
slot = Mesh()
ro = [(-SW/2,SZ-SH/2),(SW/2,SZ-SH/2),(SW/2,SZ+SH/2),(-SW/2,SZ+SH/2)]; ri = [(-ow/2,oz0),(ow/2,oz0),(ow/2,oz1),(-ow/2,oz1)]
rb = [(a-math.copysign(.003,a), b-math.copysign(.003,b-SZ)) for a,b in ro]
sp = lambda q, y: (q[0], y, q[1])
for i in range(4):
    k = (i+1)%4
    slot.face([sp(ro[i],0),sp(ro[k],0),sp(ro[k],-st+.002),sp(ro[i],-st+.002)])
    slot.face([sp(ro[i],-st+.002),sp(ro[k],-st+.002),sp(rb[k],-st),sp(rb[i],-st)])
    slot.face([sp(rb[i],-st),sp(rb[k],-st),sp(ri[k],-st),sp(ri[i],-st)])
    slot.face([sp(ri[i],-st),sp(ri[k],-st),sp(ri[k],-.0008),sp(ri[i],-.0008)], shade=.35)
slot.face([sp(q,-.0008) for q in ri], shade=.05)
door = slab.make('door', root, (-W/2, TH, 0))
slot = slot.make('slot', door, (0, 0, SZ))

# lever: a plain bar with a round rose, thick enough to read from the stairs
h = Mesh(); y0 = -.006
h.lathe([(.0255,.0055),(.0245,.0115),(.0120,.0135)], 12, (HX,0,HZ), 'Y')
h.tube([(HX,y0-.004,HZ),(HX,y0-.034,HZ),(HX-.008,y0-.046,HZ),(HX-.028,y0-.050,HZ),(HX-.118,y0-.049,HZ),(HX-.134,y0-.043,HZ)],
       [.0100,.0100,.0108,.0108,.0104,.0085], 8, flat=1.3, up=(0,0,1))
handle = h.make('handle', door, (HX,0,HZ), (0, math.radians(-2.5), 0))   # the free end hangs a little
sharpen(handle, 50)

# flap, hinged along its top edge, resting on the paper
fw, fh, ft, tz, yf = .24, .045, .0022, SZ+.0225, -st-.0006; TILT = 36
s = Mesh(); a = [(-fw/2,tz-fh),(fw/2,tz-fh),(fw/2,tz),(-fw/2,tz)]
s.face([sp(q,yf-ft) for q in a], [(0,0),(1,0),(1,1),(0,1)], 'print_flap')
s.face([sp(q,yf) for q in a[::-1]])
for i in range(4): k = (i+1)%4; s.face([sp(a[i],yf),sp(a[k],yf),sp(a[k],yf-ft),sp(a[i],yf-ft)])
s.tube([(-fw/2+.004,yf+.0005,tz+.001),(fw/2-.004,yf+.0005,tz+.001)], .0036, 6)
flap = s.make('flap_slot', door, (0, yf, tz), (math.radians(-TILT), 0, 0))

# CV: ONE sheet folded in three. A flat packet, level for two thirds, bent down for the last, its rounded fold in front.
cv = Mesh(); CW, IN, OUT, BEND = .19, .035, .130, 37; nx = 3
ts = [(-IN,0), (.030,0), (.072,.0), (.086,.35), (.097,.9), (.112,1), (OUT-.004,1.05)]      # length outside the slot, share of the bend
us_ = [0,.34,.68,1]; p = V((0,IN,oz0+.0040)); spine = []
for k,(l,b) in enumerate(ts):
    an = math.radians(BEND*b + .8)
    if k: d = l-ts[k-1][0]; am = (an+spine[-1][1])/2; p = p + V((0,-math.cos(am)*d,-math.sin(am)*d))
    spine.append((p.copy(), an, l))
def cvp(k, u, s, ahead=0.):
    """Point on the packet: k along the spine, u across, s -1..1 through the thickness, ahead past the end."""
    q, an, l = spine[k]; t = max(0,l)/OUT; e = 2*u-1
    h = .0031 + (.0008+.0007*e)*t**2                                                        # it springs open a little, more on the right
    d, n = V((0,-math.cos(an),-math.sin(an))), V((0,-math.sin(an),math.cos(an)))
    r = q + n*h*s + d*h*ahead
    return V((e*CW/2 - .003 + .022*(l+IN) - .004*t, r.y + e*.0022*t, r.z + .0014*t*(1-e*e) + .0022*e*t))
K = len(ts); vv = lambda k: 1-(ts[k][0]+IN)/(OUT+IN)*.97
blank = lambda n, m: [[(.10+.8*i/n, .018+.03*q/m) for i in range(n+1)] for q in range(m+1)]
for k in range(K-1):                                                                         # upper face, light
    cv.grid([[cvp(k+1,u,1) for u in us_],[cvp(k,u,1) for u in us_]], [[(u,vv(k+1)) for u in us_],[(u,vv(k)) for u in us_]], 'print_cv', True, 1.0 if k < 3 else .93)
arc = [math.radians(a) for a in (90,40,-10,-50,-90)]                                         # the fold
fold = [[cvp(K-1,u,math.sin(a),1.15*math.cos(a)) for u in us_] for a in arc]
for q,sh in enumerate((.70,.55,.46,.42)): cv.grid([fold[q+1],fold[q]], blank(nx,1), 'print_cv', False, sh)
cv.grid([[cvp(k,u,-1) for u in us_[::-1]] for k in range(K)][::-1], blank(nx,K-1), 'print_cv', True, .45)
for u, right in ((0,False),(1,True)):                                                        # three plies seen from the side
    for (a,b,sh) in ((1,.66,.85),(.66,.16,.3),(.16,-.16,.7),(-.16,-.66,.3),(-.66,-1,.6)):
        lo, hi = [cvp(k,u,b) for k in range(K)], [cvp(k,u,a) for k in range(K)]
        if right: lo, hi = lo[::-1], hi[::-1]
        cv.grid([lo,hi], blank(K-1,1), 'print_cv', False, sh)
    ring = [cvp(K-1,u,math.sin(a),1.15*math.cos(a)) for a in arc]
    cv.face(ring if not right else ring[::-1], [(.1+.01*i,.02+.004*(i%2)) for i in range(5)], 'print_cv', False, .6)
cvo = cv.make('cv', door, (0, 0, oz0))
tip = fold[3][1]

# worn sticker, low enough to clear the paper as seen from standing height
stk = Mesh(); KZ, KW, KH, rot = .570, .25, .06, math.radians(-1.3); us, vs_ = [0,.3,.72,.88,1], [0,.35,.7,1]
def st_pt(u, v):
    a, b = (u-.5)*KW, (v-.5)*KH; k = max(0, (u-.72)/.28 - v*1.1); lift = .0008 + .016*k**1.5
    a -= .006*k; b += .010*k**1.5
    return (.004+a*math.cos(rot)-b*math.sin(rot), -lift, KZ+a*math.sin(rot)+b*math.cos(rot))
stk.grid([[st_pt(u,v) for u in us] for v in vs_], [[(u,v) for u in us] for v in vs_], 'print_sticker')
sticker = stk.make('sticker', door, (.004, 0, KZ))

# frame: L section swept round the opening, mitred, with the stop on the visitor's side, and a low threshold
fr = Mesh(); inn, FW = W/2-.008, .070
prof = [(0,-.0025),(0,-.024),(.004,-.028),(FW-.006,-.028),(FW,-.022),(FW,.045),(.0115,.045),(.0115,-.0025)]   # (outwards, y); 4 mm inside edge, 6 mm outside
ztop = H-.006
def station(k, o): return ((-inn-o, 0), (-inn-o, ztop+o), (inn+o, ztop+o), (inn+o, 0))[k]
acc_ = 0
for k in range(3):
    ln = [2.05, .9, 2.05][k]; run = 0
    for i in range(len(prof)):
        (o0,ya),(o1,yb) = prof[i], prof[(i+1)%len(prof)]
        a, b = station(k,o0), station(k+1,o0); c, d = station(k+1,o1), station(k,o1); wd = math.hypot(o1-o0, yb-ya)
        al = lambda p: p[1] if k != 1 else p[0]
        fr.face([(a[0],ya,a[1]),(b[0],ya,b[1]),(c[0],yb,c[1]),(d[0],yb,d[1])], [(run,al(a)),(run,al(b)),(run+wd,al(c)),(run+wd,al(d))], 'frame')
        run += wd
fr.box((2*inn+.02, .070, .016), (0,.008,-.008+.0), .004, 'frame')
frame = fr.make('door_frame', root, (0,0,0), (0, math.radians(.0), 0))
objs = [door, slot, handle, flap, cvo, sticker, frame]
ao(objs, dist=.10, low=.35, lows=dict(cv=.8))
soften(door, ('door_front',), .5); soften(frame, ('frame',), .3); soften(sticker, ('print_sticker',), .4)
result = dict(tris=tris(), total=sum(tris().values()), tip=list(tip), cv=openness(cvo), frame_volume=openness(frame))
assert result['frame_volume'][1] > 0 and result['total'] <= 900, result
export('door')
