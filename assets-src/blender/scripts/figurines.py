"""The four figurines, one factory: figurine_1 .. figurine_4.glb. Fronts to the visitor. The origin is on the axis of the base, half way up; the empty `rest` is where it stands.
Painted parts use `toy` with the paint in the vertex colours. Bases, papers and record covers use `print_figurines` (assets-src/print/figurines.html, 1024 x 1024 units, a row of 256 each).
The lit lamp of figurine_4 is its own mesh `lamp`, material `toy_lamp`."""
RAW, INK, CREAM = '#cbc2a4', '#24211c', '#ddd4b6'
BR, BH, Z0 = .040, .0153, .0153
MR = lambda a, ax: Matrix.Rotation(math.radians(a), 4, ax)
MT = Matrix.Translation

class Toy(Mesh):
    def __init__(s, row): super().__init__(); s.row = row
    def at(s, x, y): return (x/1024, 1-(y+256*s.row)/1024)
    def since(s, n0, col=None, X=None):
        """Paints and moves everything added since n0."""
        for i in range(n0, len(s.f)):
            p, uv, m, sm, sh = s.f[i]; s.f[i] = ([X @ q for q in p] if X else p, uv, m, sm, paint(col) if col else sh)
    def block(s, size, at, col, bevel=.0012, rot=None, miss=.35):
        """A box. On some of its bevels the paint didn't take."""
        n0 = len(s.f); s.box(size, at, bevel, 'toy', rot); A = size[0]*size[1]; k = 1.7*bevel
        for i in range(n0, len(s.f)):
            p = s.f[i][0]; thin = bevel and min((p[(j+1)%len(p)]-p[j]).length for j in range(len(p))) < k
            s.f[i] = (*s.f[i][:4], paint(RAW if thin and random.random() < miss else col))
    def turn(s, prof, at, cols, n=12, squash=(1,1), seam=True, X=None):
        """Turned body with a mould seam at both sides. cols: one colour per step, or a pair where the paint edge wanders."""
        C = [2*math.pi*k/n for k in range(n)]
        if seam: C = sorted([a for a in C if abs(math.sin(a)) > 1e-6]+[a+d for a in (0,math.pi) for d in (-.045,.045)])
        n = len(C); G = [[V((at[0]+r*squash[0]*math.cos(a)*(1+.018*(seam and abs(math.sin(a)) < .05)), at[1]+r*squash[1]*math.sin(a), at[2]+h)) for a in C] for r,h in prof]
        R = max(r for r,_ in prof)
        for i in range(len(prof)-1):
            c = cols if isinstance(cols, str) else cols[i]; L = [q*R for q in C]
            for k in range(n):
                j = (k+1)%n; P = [G[i][k],G[i][j],G[i+1][j],G[i+1][k]]; uv = [(L[k],prof[i][1]),(L[k]+.004,prof[i][1]),(L[k]+.004,prof[i+1][1]),(L[k],prof[i+1][1])]
                if prof[i][0] < 1e-6: P.pop(1); uv.pop(1)
                elif prof[i+1][0] < 1e-6: P.pop(2); uv.pop(2)
                line = seam and abs(math.sin((C[k]+C[j])/2 if j else 0)) < .02
                q = c if isinstance(c, str) else random.choice(c)
                s.face([X @ p for p in P] if X else P, uv, 'toy', True, paint(q, 1.35 if line else 1))
    def limb(s, path, r, col, n=6, flat=1):
        n0 = len(s.f); s.tube(path, r, n, 'toy', True, flat); s.since(n0, col)
    def ball(s, at, r, col, n=8, sq=(1,1,1)):
        n0 = len(s.f); s.lathe([(0,-r),(r*.75,-r*.66),(r,0),(r*.75,r*.66),(0,r)], n, (0,0,0), 'Z', 'toy'); s.since(n0, col, MT(at) @ Matrix.Diagonal((*sq,1)))
    def disc(s, at, r, h, col, n=10, X=None):
        """A flat button on something that faces the visitor."""
        n0 = len(s.f); s.lathe([(r,0),(r*.92,h),(0,h*1.15)], n, (0,0,0), 'Y', 'toy', False); s.since(n0, col, (X or MT((0,0,0))) @ MT(at))
    def card(s, w, h, t, X, front, back=None):
        """A sheet of paper: front and back are (x, y, w, h) on the row, or None for blank paper."""
        blank = lambda u, v: s.at(*{0:(311+u*.1,240+v*.1),1:(311,166),2:(311+u*8,90+v*60),3:(311+u*8,90+v*60)}[s.row])
        put = lambda q: (lambda u, v: s.at(q[0]+u*q[2], q[1]+(1-v)*q[3])) if q else blank
        c = [(0,0),(1,0),(1,1),(0,1)]; P = lambda u, v, y: X @ V(((u-.5)*w, y, (v-.5)*h))
        s.face([P(u,v,-t/2) for u,v in c], [put(front)(u,v) for u,v in c], 'print_figurines')
        s.face([P(u,v,t/2) for u,v in c[::-1]], [put(back)(1-u,v) for u,v in c[::-1]], 'print_figurines', shade=.95)
        for i in range(4): a, b = c[i], c[(i+1)%4]; s.face([P(*a,t/2),P(*b,t/2),P(*b,-t/2),P(*a,-t/2)], [blank(.1,.1)]*4, 'print_figurines', shade=.85)
    def base(s, col, chip=None):
        n = 24; b = .0011; ang = [2*math.pi*k/n for k in range(n)]
        rings = [[V((r*math.cos(a),r*math.sin(a),z)) for a in ang] for r,z in ((BR-b,0),(BR,b),(BR,BH-b),(BR-b,BH))]
        if chip is not None:
            for k, inn, dz in ((chip,.9,-.0036),(chip+1,.86,-.005),(chip+2,.93,-.002)): p = rings[3][k%n]; rings[3][k%n] = V((p.x*inn,p.y*inn,BH)); q = rings[2][k%n]; rings[2][k%n] = V((q.x*.985,q.y*.985,BH-b+dz))
        under = lambda p: s.at(832+p.x/BR*122, 128+p.y/BR*122); over = lambda p: s.at(20+(p.x/BR+1)*125, 90+(1-p.y/BR)*77)
        s.face(rings[0][::-1], [under(p) for p in rings[0][::-1]], 'print_figurines')
        s.face(rings[3], [over(p) for p in rings[3]], 'print_figurines')
        for k in range(n):
            j = (k+1)%n; c = (k-13)%n    # the name runs over ten of the 24 sides
            U = [(c*64,(c+1)*64) if c < 10 else (20+(c-10)%4*64, 84+(c-10)%4*64)][0]; V0, V1 = (79,1) if c < 10 else (240,170)
            s.face([rings[1][k],rings[1][j],rings[2][j],rings[2][k]], [s.at(max(U[0],1),V0),s.at(min(U[1],639),V0),s.at(min(U[1],639),V1),s.at(max(U[0],1),V1)], 'print_figurines', True)
            s.face([rings[0][k],rings[0][j],rings[1][j],rings[1][k]], None, 'toy', True, paint(col,.8))
            broken = chip is not None and (k-chip)%n in (0,1,2,n-1)
            s.face([rings[2][k],rings[2][j],rings[3][j],rings[3][k]], None, 'toy', not broken, paint(RAW if broken or random.random() < .22 else col))
    def seam(s, x, y, z0, z1, col, X=None):
        """The mould line on something square."""
        for k in (-1,1): n0 = len(s.f); s.box((.0012,.0011,z1-z0), (k*x,y,(z0+z1)/2), 0, 'toy'); s.since(n0, col, X)
    def finish(s, name, extra=None):
        """Centres it half way up, shades, exports and saves."""
        top = max(p.z for f in s.f for p in f[0]); C = V((0,0,top/2)); root = empty(name+'_root')
        for M in [s]+([extra] if extra else []): M.f = [([p-C for p in f[0]],*f[1:]) for f in M.f]
        obs = [s.make(name, root)]
        if extra: obs.append(extra.make('lamp', root))
        empty('rest', (0,0,-top/2), root)
        for o in obs: sharpen(o, 42)
        ao(obs, dist=.03, low=.42, lows=dict(lamp=.8))
        xs = [p for f in s.f for p in f[0]]; t = tris(); assert sum(t.values()) <= 1500, t
        export(name); save(name)
        return dict(tris=t, size=[round(max(p[i] for p in xs)-min(p[i] for p in xs),4) for i in range(3)], volume=openness(obs[0])[1])

def receptionist():
    clear(); random.seed(1); T = Toy(0); RED, COAT, WOOD = '#8a4437', '#4a4f3e', '#a98d5f'
    T.base('#5b3b2b')
    T.turn([(.016,Z0-.001),(.0185,.030),(.0165,.046),(.0180,.057),(.0140,.0655),(.0085,.0685),(.0085,.0740)], (0,.010,0), [COAT,COAT,COAT,COAT,(COAT,CREAM),CREAM], 12, (1.12,.88))
    T.block((.011,.003,.021), (0,-.0055,.0535), CREAM, 0, Matrix.Rotation(math.radians(-6),3,'X'))
    for k in (-1,1): T.block((.0085,.004,.0075), (k*.0052,-.0075,.0655), RED, .001, Matrix.Rotation(math.radians(k*14),3,'Y'))   # bow tie
    # the head: a letterbox with its lid up
    hx, hy, hz = .070, .046, .039; cz = .0735+hz/2
    T.block((hx,hy,hz), (0,.008,cz), RED, .003); T.seam(hx/2, .008, cz-hz/2+.004, cz+hz/2-.004, '#a25c4c')
    top = cz+hz/2; T.block((hx-.012,hy-.012,.0012), (0,.008,top), INK, 0)
    L = MT((0,.008+hy/2-.001,top-.001)) @ MR(-50,'X'); n0 = len(T.f); T.block((hx+.004,hy+.002,.0042), (0,-(hy+.002)/2,.0021), '#7c3b2f', .0012); T.since(n0, None, L)
    T.card(.047, .0289, .0014, MT((.003,-.0045,top+.0095)) @ MR(-13,'Y') @ MR(-4,'X'), (310,172,130,80), (310,84,130,84))
    T.block((.046,.0026,.0115), (0,-.0155,cz-.0095), '#b7ac8c', .0009); T.block((.037,.0012,.0042), (0,-.0172,cz-.0090), INK, 0)   # the slot, which does for a mouth
    for k in (-1,1): T.disc((k*.0145,-.0148,cz+.0085), .0068, .0014, CREAM); T.disc((k*.0145+.001,-.0160,cz+.0108), .0030, .0011, INK, 8)      # looking up at what is coming in
    # the counter, with the bell
    T.block((.054,.0150,.0335), (0,-.0205,Z0+.0162), WOOD, .0012); T.block((.044,.002,.021), (0,-.0278,Z0+.0165), '#8c6f45', 0); T.block((.060,.0185,.0036), (0,-.0205,Z0+.0345), '#c3ab7c', .0011)
    ct = Z0+.0363; n0 = len(T.f); T.lathe([(.0098,0),(.0098,.0012),(.0082,.0018),(.0074,.0060),(.0046,.0088),(.0014,.0096),(.0016,.0122),(0,.0126)], 10, (0,0,0), 'Z', 'toy'); T.since(n0, '#b59a4a', MT((.003,-.0215,ct-.0002)))
    T.limb([(-.017,.010,.0610),(-.034,.004,.0545),(-.0165,-.0180,ct+.0055)], [.0062,.0060,.0050], COAT); T.ball((-.0145,-.0200,ct+.0050), .0064, CREAM, 8, (1.15,1,.85))
    T.limb([(.017,.010,.0610),(.036,-.002,.0530),(.0445,-.0200,.0560)], [.0062,.0060,.0050], COAT); T.ball((.0460,-.0235,.0565), .0066, CREAM)
    T.card(.0345, .0460, .0014, MT((.0575,-.0255,.0735)) @ MR(9,'Y') @ MR(5,'X'), (450,84,126,168))
    return T.finish('figurine_1')

def bouncer():
    clear(); random.seed(2); T = Toy(1); SUIT, SKIN, MUST = '#474a43', '#b08a66', '#b0923f'
    T.base('#3b4440')
    for k in (-1,1):
        T.block((.019,.027,.009), (k*.0185,-.001,Z0+.0040), INK, .002); T.limb([(k*.0180,.004,Z0+.006),(k*.0175,.004,.044)], [.0112,.0128], SUIT, 7)
    T.turn([(0,.033),(.022,.034),(.037,.045),(.047,.064),(.052,.083),(.049,.0945),(.034,.1025),(.0135,.1060),(.0110,.1085)], (0,.004,0), [SUIT]*7+[CREAM], 14, (1,.50))
    # head, shades, headphones
    T.turn([(.0110,.1070),(.0150,.1110),(.0162,.1180),(.0150,.1260),(.0095,.1315),(0,.1330)], (0,.001,0), [SKIN]*4+['#5a4432'], 12, (1,.95))
    T.block((.027,.004,.0062), (0,-.0145,.1205), INK, 0); T.block((.0095,.0022,.0014), (.001,-.0150,.1125), '#5d3f30', 0)
    band = [(.0190*math.cos(a),.002,.1185+.0185*math.sin(a)) for a in [math.pi*k/7 for k in range(8)]]; T.limb(band, .0026, MUST, 5)
    for k in (-1,1): n0 = len(T.f); T.lathe([(0,0),(.0088,0),(.0088,.0050),(.0062,.0072),(0,.0072)], 10, (0,0,0), 'Z', 'toy'); T.since(n0, MUST, MT((k*.0148,.002,.1180)) @ MR(k*90,'Y'))
    # arms, folded: a wall with cuffs
    T.limb([(-.044,.003,.0885),(-.0525,-.010,.0740),(-.034,-.0265,.0690),(.014,-.0325,.0750)], [.0120,.0128,.0120,.0105], '#565a51', 7); T.ball((.0190,-.0320,.0760), .0098, SKIN, 7, (1.1,.8,.9))
    T.limb([(.044,.003,.0885),(.0525,-.010,.0720),(.036,-.0270,.0620),(-.012,-.0320,.0580)], [.0120,.0128,.0120,.0105], '#565a51', 7); T.ball((-.0170,-.0315,.0575), .0098, SKIN, 7, (1.1,.8,.9))
    # the camera rests on them
    for k in (-1,1): T.limb([(k*.0095,-.0065,.1075),(k*.0150,-.0220,.1010),(k*.0130,-.0300,.0960)], .0014, '#6d5a35', 4)
    T.block((.0300,.0125,.0180), (0,-.0315,.0925), '#8f8c7f', .0014); T.block((.0302,.0127,.0055), (0,-.0315,.0890), INK, 0); T.block((.0095,.0080,.0045), (-.002,-.0315,.1030), '#8f8c7f', 0)
    n0 = len(T.f); T.lathe([(.0072,0),(.0072,.0065),(.0056,.0075),(.0050,.0055),(0,.0050)], 12, (0,0,0), 'Y', 'toy', False); T.since(n0, INK, MT((.001,-.0370,.0918))); T.disc((.0010,-.0415,.0918), .0030, .0015, '#8a9584', 8)
    # the gate, a hand high
    for k in (-1,1): T.block((.0058,.0058,.0330), (k*.0225,-.0320,Z0+.0160), MUST, 0); T.block((.0076,.0076,.0040), (k*.0225,-.0320,Z0+.0340), MUST, 0)
    for z in (.0065,.0205): T.block((.0400,.0022,.0030), (0,-.0320,Z0+z), CREAM, 0)
    for i in range(5): T.block((.0034,.0026,.0235), (-.0142+.0071*i,-.0326,Z0+.0132+(.0008 if i == 3 else 0)), CREAM, 0, Matrix.Rotation(math.radians(5 if i == 3 else 0),3,'Y'))
    # four records behind his back
    for i, (x, roll, y) in enumerate(((.004,3,.0290),(-.005,-5,.0315),(.007,6,.0340),(.000,-3,.0365))):
        T.card(.0480, .0480, .0019, MT((x,y+.0015,Z0+.0252)) @ MR(roll,'Y') @ MR(-3,'X'), (311+84*i,85,78,78), (311+84*i,85,78,78))
    return T.finish('figurine_2')

def padlock():
    clear(); random.seed(3); T = Toy(2); BRASS, STEEL, WOOD = '#ad8d46', '#8d8b80', '#94714a'
    T.base('#6b6442', chip=23)
    # school desk
    dz = .0480; T.block((.058,.0310,.0036), (0,-.0195,dz), WOOD, .0011)
    for x in (-.0245,.0245):
        T.limb([(x,-.0305,Z0-.001),(x,-.0305,dz-.001)], .0019, STEEL, 5); T.limb([(x,-.0080,Z0-.001),(x,-.0080,dz-.001)], .0019, STEEL, 5)
    # the exam, half over the edge
    W = .046; k = W/200; pts = [(-.0150,dz+.0023,84),(-.0345,dz+.0026,166),(-.0362,dz+.0008,172),(-.0372,dz-.0090,210),(-.0392,dz-.0185,250)]
    for (y0,z0,a),(y1,z1,b) in zip(pts, pts[1:]):
        P = lambda s_, y, z, d=0: V((.002+s_*W/2+.0006*s_, y+d, z)); sh = 1.0
        T.face([P(-1,y1,z1),P(1,y1,z1),P(1,y0,z0),P(-1,y0,z0)], [T.at(311,b),T.at(509,b),T.at(509,a),T.at(311,a)], 'print_figurines', True)
        T.face([P(1,y1,z1,.0006),P(-1,y1,z1,.0006),P(-1,y0,z0,.0006),P(1,y0,z0,.0006)], [T.at(312,160),T.at(326,160),T.at(326,90),T.at(312,90)], 'print_figurines', True, .85)
    # chair
    T.block((.028,.0210,.0032), (0,.0220,.0370), WOOD, .0009); T.block((.028,.0032,.0170), (0,.0335,.0610), WOOD, .0009)
    for x in (-.0115,.0115): T.limb([(x,.0140,Z0-.001),(x,.0140,.036)], .0017, STEEL, 5); T.limb([(x,.0325,Z0-.001),(x,.0335,.0560)], .0017, STEEL, 5)
    # legs, knees together
    for k in (-1,1): T.limb([(k*.0110,.0160,.0440),(k*.0095,-.0040,.0420),(k*.0060,-.0080,.0300),(k*.0100,-.0060,Z0+.004)], .0040, BRASS, 6); T.block((.0100,.0170,.0065), (k*.0105,-.0085,Z0+.0030), INK, .0014)
    # the padlock, leaning away from question one
    X = MT((0,.0165,.0400)) @ MR(-11,'Y') @ MR(7,'X'); w, d, h = .060, .025, .049; n0 = len(T.f); cz = .0035+h/2
    T.block((w,d,h), (0,0,cz), BRASS, .0052, None, 0); T.seam(w/2, 0, .011, h-.005, '#c5a75c')
    T.block((w-.008,.0012,.0032), (0,-d/2,.0105), '#8a6d31', 0)
    for k in (-1,1):
        T.disc((k*.0128,-d/2+.0004,cz+.0085), .0088, .0016, CREAM, 12); T.disc((k*.0128-.0024,-d/2-.0010,cz+.0050), .0032, .0013, INK, 8)
        T.block((.0145,.0026,.0030), (k*.0135,-d/2-.0008,cz+.0195), '#6f5626', 0, Matrix.Rotation(math.radians(k*20),3,'Y'))
    T.disc((0,-d/2+.0004,cz-.0070), .0050, .0014, INK, 10); T.face([(-.0024,-d/2-.0011,cz-.0090),(-.0044,-d/2-.0011,cz-.0178),(.0044,-d/2-.0011,cz-.0178),(.0024,-d/2-.0011,cz-.0090)], None, 'toy', False, paint(INK))   # keyhole
    r = .0195; sh = [(-r,.002,h-.002),(-r,.002,h+.0120)]+[(-r*math.cos(a),.002,h+.0120+r*.95*math.sin(a)) for a in [math.pi*i/8 for i in range(1,8)]]+[(r,.002,h+.0120),(r,.002,h-.002)]
    T.limb(sh, .0056, STEEL, 8)
    for k in (-1,1): m = len(T.f); T.lathe([(.0078,0),(.0070,.0022),(.0050,.0024)], 10, (0,0,0), 'Z', 'toy'); T.since(m, '#c5a75c', MT((k*r,.002,h+.0032)))
    m = len(T.f); T.lathe([(0,-.0042),(.0030,-.0024),(.0034,0),(.0018,.0040),(0,.0075)], 6, (0,0,0), 'Z', 'toy'); T.since(m, '#b9c2b4', MT((w/2-.0035,-d/2-.0022,cz+.0150)))   # sweat
    T.since(n0, None, X)
    # one hand writes, the other holds the head up
    T.limb([(.0230,.0125,.0670),(.0440,.0040,.0600),(.0330,-.0180,.0560)], [.0044,.0044,.0040], BRASS); T.ball((.0315,-.0200,.0560), .0062, CREAM)
    a, b = V((.0215,-.0265,dz+.0025)), V((.0480,-.0090,.0900)); q = (b-a).normalized()
    T.limb([a,a+q*.006], [.0004,.0032], CREAM, 6); T.limb([a+q*.0059,b-q*.007], .0033, '#9a4433', 6); T.limb([b-q*.0071,b], .0036, CREAM, 6)
    T.limb([(-.0340,.0120,.0640),(-.0475,-.0060,dz+.0060),(-.0425,-.0040,.0760)], [.0044,.0046,.0040], BRASS); T.ball((-.0420,-.0020,.0800), .0064, CREAM)
    return T.finish('figurine_3')

def light():
    clear(); random.seed(4); T = Toy(3); CASE, LIMB, PALE = '#454a3c', '#7d7a6c', '#b9ad86'
    T.base('#4b4a45')
    for k in (-1,1): T.block((.0150,.0230,.0078), (k*.0135-.002,-.0030,Z0+.0036), INK, .0018); T.limb([(k*.0130-.002,.002,Z0+.005),(k*.0150-.002,-.002,.0310),(k*.0085-.001,.006,.0480)], .0048, LIMB, 7)
    # the head bends over the page
    X = MT((-.004,.0100,.0440)) @ MR(13,'Y') @ MR(13,'X'); n0 = len(T.f); w, d, h = .038, .024, .084
    T.block((w,d,h), (0,0,h/2), CASE, .0040, None, .12); T.block((w+.014,.0034,h+.010), (0,.0100,h/2), CASE, .0014, None, .3); T.seam((w+.014)/2, .0100, -.002, h+.002, '#676c5b')
    T.block((.018,.014,.006), (0,0,h+.002), CASE, .0012)
    zs = (.0150,.0420,.0690); r = .0110; lamp = Mesh()
    for i, z in enumerate(zs):
        if i: T.disc((0,-d/2+.0004,z), r, .0022, ('','#7a5a2a','#6a2f26')[i], 12)
        N = 7; A = [math.radians(-12+204*j/N) for j in range(N+1)]; o, q = r+.0022, r+.0004; y0, y1 = -d/2+.0005, -d/2-.0125
        p = lambda R, a, y: (R*math.cos(a), y+(.0060*(1-max(0,math.sin(a)))**2 if y == y1 else 0), z+R*math.sin(a))     # hoods, cut away towards their ends
        for a, b in zip(A, A[1:]):
            T.face([p(o,b,y0),p(o,a,y0),p(o,a,y1),p(o,b,y1)][::-1], None, 'toy', True, paint(CASE,1.15)); T.face([p(q,a,y0),p(q,b,y0),p(q,b,y1),p(q,a,y1)][::-1], None, 'toy', True, paint(INK))
            T.face([p(q,a,y1),p(q,b,y1),p(o,b,y1),p(o,a,y1)][::-1], None, 'toy', False, paint(PALE if i < 2 else CASE))
        for a, s_ in ((A[0],1),(A[-1],-1)): f = [p(q,a,y0),p(q,a,y1),p(o,a,y1),p(o,a,y0)]; T.face(f if s_ > 0 else f[::-1], None, 'toy', False, paint(CASE))
    for k in (-1,1): T.disc((k*.0046,-d/2-.0016,zs[2]-.0010), .0042, .0012, CREAM, 8); T.disc((k*.0046+.0010,-d/2-.0026,zs[2]-.0030), .0018, .0010, INK, 6)     # looking down
    T.since(n0, None, X)
    prof = [(r,0),(r*.80,.0022),(r*.42,.0036),(0,.0041)]; n = 12
    for (r0,h0),(r1,h1) in zip(prof, prof[1:]):
        for k in range(n):
            a, b = 2*math.pi*k/n, 2*math.pi*(k+1)/n; q = [(r0,h0,a),(r0,h0,b),(r1,h1,b),(r1,h1,a)]
            if r1 == 0: q.pop()
            lamp.face([X @ V((R*math.cos(t),-d/2-H_,zs[0]+R*math.sin(t))) for R,H_,t in q], [(.5+.5*R/r*math.cos(t),.5+.5*R/r*math.sin(t)) for R,H_,t in q], 'toy_lamp', True)
    # the page, on a board he holds out for everyone to see
    S_ = MT((.0420,-.0300,.0535)) @ MR(8,'Y') @ MR(-17,'X'); T.card(.0370, .0478, .0010, S_ @ MT((0,-.0014,0)), (310,84,130,168)); n0 = len(T.f); T.block((.0410,.0018,.0530), (0,0,0), '#8c6f45', .0006); T.block((.014,.0032,.0050), (0,-.0012,.0250), LIMB, .0008); T.since(n0, None, S_)
    T.limb([(.0190,.0000,.0820),(.0480,.0100,.0660),(.0600,-.0140,.0480)], [.0046,.0046,.0040], LIMB); T.ball((.0605,-.0190,.0460), .0062, CREAM)
    T.limb([(-.0190,.0010,.0720),(-.0440,-.0080,.0540),(.0060,-.0400,.0375)], [.0046,.0046,.0040], LIMB); T.ball((.0090,-.0420,.0375), .0060, CREAM)
    a, b = V((.0300,-.0365,.0455)), V((-.0060,-.0530,.0330)); q = (b-a).normalized()
    T.limb([a,a+q*.006], [.0004,.0028], INK, 6); T.limb([a+q*.0059,b], .0029, '#b0923f', 6)
    return T.finish('figurine_4', lamp)

result = {k: f() for k, f in (('1',receptionist),('2',bouncer),('3',padlock),('4',light)) if k in globals().get('ONLY', '1234')}
