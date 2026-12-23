"""The noticeboard left of the door, .62 x .80 m. The origin is its middle, on the wall. Meshes: `board` (frame, felt and pins), `notes` (the neighbours' papers) and `flyer`, the visitor's.
Papers are (middle x, y up, width, height, tilt in degrees, z off the wall, curl of the bottom left and right corner, corner of the picture on the sheet). The felt's painted shadows in scripts/textures.ts follow these places."""
clear(); root = empty('noticeboard'); W, H, T, FR = .62, .80, .016, .013
at = lambda x, y: (x/.75, 1-y/.8)                         # metres on the board's own picture
B = Mesh(); a = lambda k, y: [V((sx*(W/2-k), -y, sz*(H/2-k))) for sx, sz in ((-1,-1),(1,-1),(1,1),(-1,1))]
R = [a(0,0), a(0,T-.002), a(.002,T), a(FR-.001,T), a(FR,.008)]
for i, (P, Q) in enumerate(zip(R, R[1:])):                # a thin profile, mitred at the corners
    for k in range(4):
        n = (k+1) % 4; L = H if k % 2 else W; u = [.604+.012*i, .614+.012*i]
        B.face([P[k],P[n],Q[n],Q[k]], [at(u[0],.0),at(u[0],L-.01),at(u[1],L-.01),at(u[1],.0)], 'noticeboard', shade=(.75,1.12,1,.8)[i])
w, h = W/2-FR, H/2-FR
B.face([(-w,-.008,-h),(w,-.008,-h),(w,-.008,h),(-w,-.008,h)], [at(0,.78),at(.6,.78),at(.6,0),at(0,0)], 'noticeboard')

def sheet(M, m, x, y, w, h, tilt, z, curl, uv, n=6, cut=0):
    """A paper held by pins at the top: flat in the middle, bowing out a little below, corners lifting. cut: how much of its foot is left out, for the strips."""
    r = math.radians(tilt)
    def p(u, v):
        d = z+.0025*(1-v)**2; low = 1-v
        for side, c in ((1-u,curl[0]),(u,curl[1])): t = max(0, side+low-1.35)/.65; d += c*t**1.7
        X, Z = (u-.5)*w, (v-.5)*h; return V((x+X*math.cos(r)-Z*math.sin(r), -d, y+X*math.sin(r)+Z*math.cos(r)))
    vs = [cut+(1-cut)*j/n for j in range(n+1)]
    M.grid([[p(i/n,v) for i in range(n+1)] for v in vs], [[uv(i/n,v) for i in range(n+1)] for v in vs], m)
    return p
S = lambda x, y, w, h: (lambda u, v: ((x+u*w)/512, 1-(y+(1-v)*h)/524))
N = Mesh(); F = Mesh()
water = sheet(N, 'print_noticeboard', -.205, .2525, .155, .215, 1.6, .0095, (.026,.004), S(165,280,155,215), 5)
rota  = sheet(N, 'print_noticeboard', -.150,-.2275, .250, .280, -.8, .0095, (.034,.010), S(0,0,250,280), 5)
glass_ = sheet(N, 'print_noticeboard', .130,-.2175, .240, .270, 2.1, .0110, (.006,.040), S(250,0,240,270), 6)
uv = S(0,280,165,240); foot = 40/240
cat   = sheet(N, 'print_noticeboard', -.200, .0400, .165, .240, -2.4, .0125, (0,0), uv, 4, foot)
for i in (0,1,3,4,6):                                     # strips to tear off. Two are gone, nobody called
    u0, u1 = i/7+.006, (i+1)/7-.006; k = (.012,.004,0,.009,.016,0,.005)[i]; A, C = cat(u0,foot), cat(u1,foot); D, E = cat(u0+.02*(i%3-1),.0), cat(u1+.02*(i%3-1),.0)
    for q in (D,E): q.y -= k
    N.face([D,E,C,A], [uv(u0,0),uv(u1,0),uv(u1,foot),uv(u0,foot)], 'print_noticeboard')
fly   = sheet(F, 'print_flyer', .085, .160, .390, .400, -.9, .0135, (.004,.036), lambda u, v: (u,v), 8)

def pin(P, c, r=.0078):
    n0 = len(B.f); B.lathe([(r*.55,0),(r*.5,.004),(r,.0065),(r*.82,.0105),(0,.0118)], 7, (P.x,P.y+.0005,P.z), 'Y', 'noticeboard', shades=[.5,.6,.85,1])
    for i in range(n0, len(B.f)): f = B.f[i]; B.f[i] = (f[0], [at(.705,.03+.06*c)]*len(f[1]), *f[2:])
pin(fly(.035,.968), 0, .0088); pin(fly(.965,.966), 1, .0088)
pin(water(.5,.955), 3); pin(rota(.06,.965), 2); pin(rota(.95,.96), 0); pin(glass_(.5,.95), 1); pin(cat(.505,.982), 0)
pin(V((-.004,-.008,-.335)), 3); pin(V((.268,-.008,-.058)), 2)
obs = [B.make('board', root), N.make('notes', root), F.make('flyer', root)]
sharpen(obs[0], 35); ao(obs, dist=.03, low=.6, lows=dict(flyer=.85))
result = dict(tris=tris(), total=sum(tris().values())); assert result['total'] <= 900, result
export('noticeboard'); save('noticeboard')
