"""The figurine shelf. Origin: middle of the board's top, on the wall. Figurines stand at x -.255, -.085, .085, .255 and .08 from the wall. Atlas: hangings() in scripts/textures.ts."""
W, H = .72, .5
at = lambda x, y: (x/W, 1-y/H)
clear(); root = empty('shelf_root'); M = Mesh()
def board(p, n):
    x = p.x+.35; n = n.normalized()
    if n.z > .7: return at(.001+x*.998, .16+p.y*.995)
    if n.z < -.7: return at(.001+x*.998, .2-p.y)
    return at(.001+(x*.998 if abs(n.y) > .5 else .02-p.y), .17-p.z*.98)
M.uv = board
M.box((.70,.16,.02), (0,-.08,-.010), .0015, 'hangings')
S = Mesh(); 
def steel(p, n): return at(.02+abs(p.z)*1.0+abs(p.y), .464+(p.x-bx+.011)*1.35)
for bx, d in ((-.235,.150),(.252,.138)):      # one was put up without a tape measure
    M.uv = steel
    M.box((.022,.003,.125), (bx,-.0015,-.0835), 0, 'hangings'); M.box((.022,d-.02,.003), (bx,-(d-.02)/2,-.0215), 0, 'hangings', shade=.85)
    # the pressed strut between the two
    a, b = V((bx,-.003,-.105)), V((bx,-d+.035,-.024)); k = .005
    for s0, s1 in ((-1,0),(0,1)):
        q = [a+V((s0*k,0,0)),a+V((s1*k,-.004*(s1 == 0),-.003*(s1 == 0))),b+V((s1*k,-.003*(s1 == 0),-.002*(s1 == 0))),b+V((s0*k,0,0))]
        q[0] += V((0,-.004*(s0 == 0),-.003*(s0 == 0))); q[3] += V((0,-.003*(s0 == 0),-.002*(s0 == 0)))
        M.face(q, None, 'hangings', False, 1.0 if s0 else .75); M.face([p_+V((0,.0004,.0004)) for p_ in q[::-1]], None, 'hangings', False, .7)
o = M.make('shelf', root); ao([o], dist=.09, low=.5)
result = dict(tris=tris()); export('shelf')
