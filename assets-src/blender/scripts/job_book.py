"""A job book, held and turned: .15 wide, .22 tall, .035 thick. Origin at its middle, front to the visitor, spine to the left.
UVs on the sheet book_1 .. book_4 in DECISIONS.md, 1024 x 512 units."""
at = lambda x, y: (x/1024, 1-y/512)
cl = lambda v, a, b: min(max(v,a),b)
clear(); root = empty('job_book_root'); M = Mesh()
X0, X1, T, B_ = -.066, .075, .0175, .0026     # hinge, fore edge, half thickness, board
# The cover seen from above, from the back board's fore edge round the spine to the front's: (x, depth, u on the sheet)
back = lambda x: 300*(X1-x)/(X1-X0); front = lambda x: 370+300*(x-X0)/(X1-X0)
arc = [(-.0685,.0168),(-.0725,.0120),(-.0747,.0045),(-.0747,-.0045),(-.0725,-.0120),(-.0685,-.0168)]
O = [(X1,T,0),(-.050,T,back(-.050)),(-.0575,T-.0013,back(-.0575)),(-.0635,T-.0002,back(-.0635))]
L = [0]
for a, b in zip(arc, arc[1:]): L.append(L[-1]+math.hypot(b[0]-a[0], b[1]-a[1]))
O += [(x,y,303+64*l/L[-1]) for (x,y),l in zip(arc,L)]
O += [(-.0635,-T+.0002,front(-.0635)),(-.0575,-T+.0013,front(-.0575)),(-.050,-T,front(-.050)),(X1,-T,670)]
I = [(X1,T-B_),(-.050,T-B_),(-.0575,T-B_-.0008),(-.0635,T-B_-.0002),(-.0675,.0138),(-.0700,.0100),(-.0718,.0040),(-.0718,-.0040),(-.0700,-.0100),(-.0675,-.0138),(-.0635,-T+B_+.0002),(-.0575,-T+B_+.0008),(-.050,-T+B_),(X1,-T+B_)]
rows = [(-.11,.0016),(-.1083,0),(.1083,0),(.11,.0016)]     # corners are rubbed round
cut = lambda x, c: x-c if x == X1 else x
cloth = lambda x, z: at(775+(x+.08)*1400, 285-z*1800)
n = len(O)
for (z0,c0),(z1,c1) in zip(rows, rows[1:]):
    for i in range(n-1):
        a, b = O[i], O[i+1]; v = lambda z: cl(220-z*2000,1,439)
        U = lambda q, c: cl(q[2]+(c*2100 if q[2] == 0 else -c*2100 if q[2] == 670 else 0),1,669)
        M.face([(cut(a[0],c0),a[1],z0),(cut(b[0],c0),b[1],z0),(cut(b[0],c1),b[1],z1),(cut(a[0],c1),a[1],z1)], [at(U(a,c0),v(z0)),at(U(b,c0),v(z0)),at(U(b,c1),v(z1)),at(U(a,c1),v(z1))], 'book', 3 < i < 10)
        a, b = I[i], I[i+1]
        M.face([(cut(b[0],c0),b[1],z0),(cut(a[0],c0),a[1],z0),(cut(a[0],c1),a[1],z1),(cut(b[0],c1),b[1],z1)], [cloth(b[0],z0),cloth(a[0],z0),cloth(a[0],z1),cloth(b[0],z1)], 'book', shade=.9)
    for a, b in ((I[0],O[0]),(O[-1],I[-1])):   # fore edges of the two boards
        M.face([(X1-c0,a[1],z0),(X1-c0,b[1],z0),(X1-c1,b[1],z1),(X1-c1,a[1],z1)], [cloth(.05+a[1]*.3,z0),cloth(.05+b[1]*.3,z0),cloth(.05+b[1]*.3,z1),cloth(.05+a[1]*.3,z1)], 'book', shade=1.1)
for i in range(n-1):
    for z, c, up in ((.11,.0016,1),(-.11,.0016,0)):
        q = [(cut(O[i][0],c),O[i][1],z),(cut(O[i+1][0],c),O[i+1][1],z),(cut(I[i+1][0],c),I[i+1][1],z),(cut(I[i][0],c),I[i][1],z)]
        uv = [cloth(p[0],p[1]+.04) for p in q]; M.face(q if up else q[::-1], uv if up else uv[::-1], 'book', shade=1.1)
# pages: 3 mm inside the boards, hollow at the fore edge
D = T-B_; Z = .107; F = [(.0720,-D),(.0708,-D*.4),(.0708,D*.4),(.0720,D)]; S = [(-.0665,D),(-.0705,.006),(-.0705,-.006),(-.0665,-D)]
pg = lambda x, y: at(692+(x+.0705)/.1425*286, 2+(y+D)/(2*D)*56)
ring_ = F+S
for i in range(8):
    a, b = ring_[i], ring_[(i+1)%8]; fore = i < 3
    uv = [at(692+(p[1]+D)/(2*D)*56, 285-z*2000) if fore else cloth(p[0],z) for p,z in ((a,-Z),(b,-Z),(b,Z),(a,Z))]
    M.face([(*a,-Z),(*b,-Z),(*b,Z),(*a,Z)], uv, 'book')
for z in (Z,-Z):
    # rows from the spine to the fore edge
    for (a,b,c,d) in ((S[3],F[0],F[1],S[2]),(S[2],F[1],F[2],S[1]),(S[1],F[2],F[3],S[0])):
        q = [(*p,z) for p in (a,b,c,d)]; uv = [pg(*p) for p in (a,b,c,d)]
        M.face(q if z > 0 else q[::-1], uv if z > 0 else uv[::-1], 'book')
o = M.make('book', root); sharpen(o, 35)
ao([o], dist=.02, low=.55)
result = dict(tris=tris(), open=openness(o)); assert openness(o)[0] == 0 and openness(o)[1] > 0 and sum(tris().values()) <= 300, result
export('job_book')
