clear()
M = Mesh(); W, D, T, BR, VAL, TOPF = .60, .40, .015, .032, .0065, .0125      # border width, groove depth, height of the ribs
def ramp(x, st):                                               # piecewise linear, so neighbouring strips share exact edges
    for (a,p),(b,q) in zip(st, st[1:]):
        if x <= b: return p + (q-p)*(x-a)/(b-a)
    return st[-1][1]
def at(x, y, z):
    """Near right corner lifts in height only. The outline stays a rectangle."""
    u, v = x/W+.5, y/D+.5
    return V((x, y, z + .034*ramp(u, [(0,0),(.50,0),(.76,.36),(1,1)])*ramp(v, [(0,1),(.30,.34),(.62,0),(1,0)])))
uv = lambda x, y: (x+W/2, y+D/2)
x0, x1, y0, y1 = -W/2, W/2, -D/2, D/2; ix0, ix1, iy0, iy1 = x0+BR, x1-BR, y0+BR, y1-BR
cx = [ix0, 0, .26*W, ix1]; ry = [iy0, -.20*D, .12*D, iy1]
def quad(M, a, b, c, d, m, sh=1.0): M.face([at(*q) for q in (a,b,c,d)], [uv(q[0],q[1]+q[2]*.9) for q in (a,b,c,d)], m, False, sh)
# border, and the outer walls that show how thick it is
bx, by = [x0]+cx+[x1], [y0]+ry+[y1]
for a,b in zip(bx,bx[1:]):
    for lo,hi in ((y0,iy0),(iy1,y1)): quad(M,(a,lo,T),(b,lo,T),(b,hi,T),(a,hi,T),'mat_border')
    quad(M,(a,y0,0),(b,y0,0),(b,y0,T),(a,y0,T),'mat_border',.62); quad(M,(b,y1,0),(a,y1,0),(a,y1,T),(b,y1,T),'mat_border',.62)
for a,b in zip(ry,ry[1:]):
    for lo,hi in ((x0,ix0),(ix1,x1)): quad(M,(lo,a,T),(hi,a,T),(hi,b,T),(lo,b,T),'mat_border')
    quad(M,(ix0,a,TOPF),(ix0,b,TOPF),(ix0,b,T),(ix0,a,T),'mat_border',.6); quad(M,(ix1,b,TOPF),(ix1,a,TOPF),(ix1,a,T),(ix1,b,T),'mat_border',.6)
for a,b in zip(by,by[1:]):
    quad(M,(x1,a,0),(x1,b,0),(x1,b,T),(x1,a,T),'mat_border',.62); quad(M,(x0,b,0),(x0,a,0),(x0,a,T),(x0,b,T),'mat_border',.62)
# field: ribs run front to back like the printed ones. Every third printed groove (30 mm apart, 7.5 mm wide) is a real one.
prof = [(ix0,TOPF)]
for g in (.12,.21,.30,.39,.48):
    x = g+x0; prof += [(x,TOPF),(x+.0015,T-VAL),(x+.006,T-VAL),(x+.0075,TOPF)]
prof = sorted(prof+[(.26*W,TOPF)], key=lambda q: q[0]) + [(ix1,TOPF)]
for (xa,za),(xb,zb) in zip(prof,prof[1:]):
    for a,b in zip(ry,ry[1:]): quad(M,(xa,a,za),(xb,a,zb),(xb,b,zb),(xa,b,za),'mat', 1.0 if za == zb == TOPF else .6)
for y, r in ((iy0,1),(iy1,0)):                                 # the border's inner wall, front and back
    for a,b in zip(cx,cx[1:]):
        q = [(a,y,T-VAL),(b,y,T-VAL),(b,y,T),(a,y,T)]; quad(M,*(q[::-1] if r else q),'mat_border',.6)
o = M.make('doormat')
ao([o], dist=.03, floor=-.0004, low=.7)
result = dict(tris=tris()); assert result['tris']['doormat'] <= 250, result
export('doormat')
