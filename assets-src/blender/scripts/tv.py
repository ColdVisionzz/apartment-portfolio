"""TV and its stand. Origin: middle of the cabinet, on top of the stand. Atlas: tv() in scripts/textures.ts."""
W, H = 1.06, 1.66
at = lambda x, y: (x/W, 1-y/H)
def front(p, n):
    if abs(n.y) >= max(abs(n.x), abs(n.z)): return at(p.x+.34, .56-p.z)
    d = p.y+.25
    return at(p.x+.34, .78-d) if n.z > abs(n.x) else at(.70+min(d,.2), .56-p.z)
def hump(p, n):
    d = max(p.y+.05, 0)
    if n.y > max(abs(n.x), abs(n.z)): return at(p.x+.30, .80+(.52-p.z)*.55)
    return at(p.x+.30, .80+d) if abs(n.z) > abs(n.x) else at(p.z+.02, .80+d)
dark = lambda p, n=None: at(.93+(p.x*.17)%.11, .05+(p.z+p.y)%.45)
swatch = lambda x, y: (lambda p, n: at(x+(p.x*3)%.03, y+(p.z*2+p.y)%.03))

clear(); root = empty('tv_root')
T = Mesh(front); F = -.25; CZ = .2875; OZ = .315
# shell, from the small end of the hump forward to the glass
R = [ring(.30,.25,.27,.25,8), ring(.38,.345,.29,.135,8), ring(.47,.45,.305,.120,10), ring(.57,.515,.2975,-.045,14)]   # tops at .395, .463, .53, .555: a visitor looks down over all the steps
T.uv = hump
T.face(R[0][::-1], None, 'tv')
for a, b in zip(R, R[1:]): loft(T, a, b, 'tv')
body = [ring(.662,.532,.288,-.05,30), ring(.68,.545,CZ,-.20,40), ring(.68,.545,CZ,F+.007,40), ring(.668,.533,CZ,F,40)]
loft(T, R[3], body[0], 'tv', False, .45)
T.uv = front
for a, b in zip(body, body[1:]): loft(T, a, b, 'tv')
lip = [ring(.56,.43,OZ,F,14), ring(.552,.422,OZ,F+.006,14), ring(.52,.39,OZ,F+.034,12)]
loft(T, body[3], lip[0], 'tv', False)
T.uv = dark; loft(T, lip[0], lip[1], 'tv', False, 1.6); loft(T, lip[1], lip[2], 'tv', False)
S = Mesh(); glass(S, .52, .39, OZ, F+.034, .022, 12, 'screen_tv')
# feet, and what evens them out
T.uv = dark
for x in (-.26, .26):
    for y in (-.17, .05): T.box((.05,.05,.018), (x,y,.007), 0, 'tv')
card = lambda p, n: at(.70+min(max(p.x+.31,0),.119), .58+min(max(p.y+.285,0),.099))
T.uv = card
c = [(-.285,-.12),(-.285,-.255),(-.283,-.282)]; zs = [(.0015,.0065),(.0015,.0065),(-.006,-.001)]     # one end droops over the edge
Lp = [[V((-.300,-.12,z)) for z in zs[0]], [V((-.304,-.252,z)) for z in zs[1]], [V((-.306,-.283,z-.0)) for z in zs[2]]]
Rp = [[V((-.222,-.12,z)) for z in zs[0]], [V((-.226,-.258,z)) for z in zs[1]], [V((-.229,-.292,z+.002)) for z in zs[2]]]
for i in range(2):
    T.face([Lp[i+1][1],Rp[i+1][1],Rp[i][1],Lp[i][1]], None, 'tv'); T.face([Lp[i][0],Rp[i][0],Rp[i+1][0],Lp[i+1][0]], None, 'tv', shade=.6)
    T.face([Lp[i][0],Lp[i+1][0],Lp[i+1][1],Lp[i][1]], None, 'tv', shade=.7); T.face([Rp[i+1][0],Rp[i][0],Rp[i][1],Rp[i+1][1]], None, 'tv', shade=.7)
T.face([Lp[2][0],Rp[2][0],Rp[2][1],Lp[2][1]], None, 'tv', shade=.6)
# flap: hinged at the bottom, never shuts
a = math.radians(24); fx0, fx1, fz, fh = -.004, .152, .024, .046
fp = lambda x, h, t: V((x, F-.002-math.sin(a)*h-math.cos(a)*t, fz+math.cos(a)*h-math.sin(a)*t))
T.uv = lambda p, n: at(.70+(p.x-fx0)*1.25, .70+min((fz+fh-p.z)*1.15, .058))
q = [(fx0,0),(fx1,0),(fx1,fh),(fx0,fh)]
T.face([fp(*k,.004) for k in q], None, 'tv'); T.face([fp(*k,0) for k in q[::-1]], None, 'tv', shade=.5)
for i in range(4): k = (i+1)%4; T.face([fp(*q[i],0),fp(*q[k],0),fp(*q[k],.004),fp(*q[i],.004)], None, 'tv', shade=1.3 if i == 2 else .7)
# energy label, its top half let go and curls down over itself
lx, lw, z0 = -.332, .044, .150
def lab(u, v):
    k = max(0, v-.5+(u-.5)*.25)/.6; return V((lx+u*lw, F-.0012-.030*k**1.2, z0+.088*v-.040*k**1.7))
us, vs_ = (0,.5,1), (0,.3,.5,.68,.84,1)
T.uv = None
G = [[lab(u,v) for u in us] for v in vs_]; UV = [[at(.841+u*.044, .672-v*.09) for u in us] for v in vs_]
T.grid(G, UV, 'tv'); T.grid([[p+V((0,.0004,.0004)) for p in r[::-1]] for r in G], [[at(.905+u*.04,.67-v*.08) for u in us] for v in vs_], 'tv', True, .75)
# two dumb buttons beside the two that work
def button(M, x, z, w, h, d, tone=1.):
    M.uv = lambda p, n: at(.72+(p.x-x), .73-(p.z-z)*1.4); M.box((w,d,h), (x,F-d/2+.001,z), .002, 'tv', None, tone)
root_o = [T.make('tv', root)]
sc = S.make('screen', root, (0,F,OZ))
bu, bd, pw = Mesh(), Mesh(), Mesh()
button(bu, .184, .055, .028, .017, .009, 1.5); button(bd, .2185, .055, .028, .017, .008, 1.5); button(pw, .296, .054, .036, .030, .013, 1.25)
ob = [bu.make('button_up', root, (.184,F,.055)), bd.make('button_down', root, (.2185,F,.055), (0,0,0)), pw.make('power', root, (.296,F,.054))]
sharpen(root_o[0], 38)
ao(root_o+[sc]+ob, dist=.12, low=.35, floor=-.0, lows=dict(screen=.75))
result = dict(tris=tris(), total=sum(tris().values())); assert result['total'] <= 1500, result
export('tv')
