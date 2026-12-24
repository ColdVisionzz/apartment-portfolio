"""Nine framed diplomas. Origin: middle of the group, on the wall. Every frame's own origin is the middle of its paper; the tilt is on the object.
Paper sizes and cells on the sheet `diplomas` from DECISIONS.md. Mouldings: hangings() in scripts/textures.ts."""
PAPER = [(.30,.40),(.40,.30),(.35,.45),(.30,.40),(.40,.30),(.30,.42),(.21,.30),(.22,.15),(.22,.15)]
# corner of each paper on the sheet, and its pixels per metre. The degree is denser, 480 px wide, and so are the certificates, 726 px, in the strip under the top row
CELL = [(i%4*512, i//4*1024, 1100) for i in range(7)] + [(0,524,3300),(1024,524,3300)]; CELL[5] = (512,1024,1600)
#        x, y, degrees (positive leans left), moulding
SPOT = [(-.600,.200,1.1,'gold'),(-.160,.243,-1.6,'black'),(.312,.212,1.0,'pine'),(-.100,-.222,1.9,'black'),(-.556,-.250,-1.3,'pine'),(.345,-.308,-1.0,'black'),(.682,.262,1.7,'black'),(.688,-.060,-1.3,'thin'),(.680,-.316,1.0,'thin')]
# where the two pale streaks in the glass begin and end, their slant, and how much paler they are
STREAKS = [(.24,.40,.45,.49,.26,.12),(.66,.74,.78,.90,.18,.10),(.30,.60,.70,.80,.2,0),(.17,.22,.26,.43,.30,.10),(.40,.60,.70,.80,.2,0),(.52,.76,.80,.83,.34,.12),(.30,.60,.70,.80,.2,0),(.30,.60,.70,.80,.2,0),(.30,.60,.70,.80,.2,0)]
STRIP = dict(black=.37, gold=.40, pine=.43, thin=.43)
W, H = .72, .5
clear(); root = empty('frames_root'); random.seed(3); outer = []
for i, ((w,h),(x,z,deg,kind)) in enumerate(zip(PAPER, SPOT)):
    M = Mesh(); y0 = STRIP[kind]; F, D = (.011,.016) if kind == 'gold' else (.013,.013) if kind == 'black' else (.009,.011) if kind == 'thin' else (.015,.018)
    hw, hh = w/2, h/2; R = lambda e, y: [V((-hw-e,y,-hh-e)),V((hw+e,y,-hh-e)),V((hw+e,y,hh+e)),V((-hw-e,y,hh+e))]
    back, edge_, lip, deep = R(F,0), R(F,-D), R(0,-D+.0015), R(-.0012,-.005)
    s0 = random.uniform(0,.15)
    def bar(A, B, va, vb, tone):
        for k in range(4):
            j = (k+1)%4; l = w if k%2 == 0 else h; u0 = s0+.02+.11*(k//2); u = lambda t: ((u0+t)/W)
            M.face([A[k],A[j],B[j],B[k]], [(u(0),1-(y0+va)/H),(u(l),1-(y0+va)/H),(u(l),1-(y0+vb)/H),(u(0),1-(y0+vb)/H)], 'hangings', False, tone)
    bar(back, edge_, .007, .0035, .75); bar(edge_, lip, .0035, .0225, 1.); bar(lip, deep, .0225, .019, .7)
    # paper, not quite flat, behind glass that is only two pale streaks
    cx, cy, dense = CELL[i]; *mid, sk, pale = STREAKS[i]; us = [0,*mid,1]; vs_ = [0,.36,.7,1]
    ph = random.uniform(0,6); P, UV = [], []
    for v in vs_:
        row, uv = [], []
        for u in us:
            q = u if u in (0,1) else u+sk*(v-.5)
            d = 0 if v in (0,1) or u in (0,1) else .0016*math.sin(q*9+ph+v*4)
            row.append(V((-hw+q*w, -.0052-abs(d), -hh+v*h))); uv.append(((cx+1+q*(w*dense-2))/2048, 1-(cy+1+(1-v)*(h*dense-2))/2048))
        P.append(row); UV.append(uv)
    for r in range(3):
        for c in range(5):
            ix = ((r,c),(r,c+1),(r+1,c+1),(r+1,c)); M.face([P[a][b] for a,b in ix], [UV[a][b] for a,b in ix], 'print_diplomas', False, (.92 if not pale else .88+pale if c in (1,3) else .88))
    o = M.make(f'frame_{i+1}', root, (0,0,0), (0,math.radians(-deg),0)); o.location = (x,0,z)
    a = math.radians(deg); outer.append([(x+px*math.cos(a)-pz*math.sin(a), z+px*math.sin(a)+pz*math.cos(a)) for px,pz in ((-hw-F,-hh-F),(hw+F,-hh-F),(hw+F,hh+F),(-hw-F,hh+F))])
def dist(A, B):
    """Distance between two rectangles that don't overlap."""
    m = 9
    for P, Q in ((A,B),(B,A)):
        for p in P:
            for i in range(4):
                a, b = V(Q[i]), V(Q[(i+1)%4]); t = max(0,min(1,(V(p)-a).dot(b-a)/(b-a).length_squared)); m = min(m, (V(p)-a-(b-a)*t).length)
    return m
gaps = {f'{i+1}-{j+1}': round(dist(outer[i],outer[j]),3) for i in range(9) for j in range(i) if dist(outer[i],outer[j]) < .09}
flat_ = [p for q in outer for p in q]
result = dict(tris=tris(), gaps=gaps, x=(min(p[0] for p in flat_),max(p[0] for p in flat_)), y=(min(p[1] for p in flat_),max(p[1] for p in flat_)))
assert min(gaps.values()) >= .04, result
assert all(0 <= a[0]-a[4]/2 and a[3]+a[4]/2 <= 1.0001 for a in STREAKS), "a streak runs out of its frame"
fr = [o for o in bpy.data.objects if o.type == 'MESH']
ao(fr, dist=.012, low=.7)
export('frames')
