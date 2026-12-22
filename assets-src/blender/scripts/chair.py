clear()
M = Mesh(); CH = 'chair'
# profile from the front lip back over the seat and up the back: (y, z, half width, how far the sides come forward)
pr = [(-.232,.424,.165,.0),(-.215,.446,.196,.004),(-.165,.455,.208,.014),(-.06,.449,.214,.022),(.06,.441,.212,.028),
      (.140,.449,.204,.036),(.186,.492,.198,.046),(.208,.575,.202,.052),(.226,.675,.205,.054),(.2405,.752,.197,.050),(.2470,.785,.178,.040),(.2510,.801,.142,.027),(.2640,.797,.138,.022)]
TH = .007; T_, B_, UT, UB = [], [], [], []; L = 0; n = None
for i,(y,z,w,c) in enumerate(pr):
    a, b = pr[max(i-1,0)], pr[min(i+1,len(pr)-1)]; t = V((0,b[0]-a[0],b[1]-a[1])).normalized()
    if i < len(pr)-2: n = V((0,-t.z,t.y))                                  # the rolled top keeps the back's direction
    if i: L += math.hypot(y-pr[i-1][0], z-pr[i-1][1])
    warp = .004 if i >= 8 else 0
    # across: rolled edge, outermost, crest, hollow, middle, and the same again
    sec = [(-w+.002,c-.017),(-w-.004,c-.007),(-w+.016,c),(-.66*w,.30*c),(0,0)]; sec += [(-x,h) for x,h in sec[-2::-1]]
    pt = lambda x, h: V((x, y, z + warp*x/w)) + n*h
    T_.append([pt(*q) for q in sec]); UT.append([(q[0], L) for q in sec])
    under = [sec[0]] + [(x, h-TH) for x,h in sec[3:6]] + [sec[-1]]
    B_.append([pt(*q) for q in under] if i < len(pr)-1 else [T_[-1][k] for k in (0,3,4,5,8)]); UB.append([(.5-q[0], L) for q in under])
B_[0] = [T_[0][k] for k in (0,3,4,5,8)]
for k, sh in enumerate((.6,1,.60,.76,.76,.60,1,.6)):                     # the rim catches the light, the hollow does not
    M.grid([r[k:k+2] for r in T_], [r[k:k+2] for r in UT], CH, True, sh)
M.grid([r[::-1] for r in B_], [r[::-1] for r in UB], CH)
for r, u, rev in ((T_[0],UT[0],1),(T_[-1],UT[-1],0)):                     # close the rolled corners
    for ix in ((0,1,2,3),(5,6,7,8)):
        ix = ix[::-1] if not rev else ix
        M.face([r[k] for k in ix], [u[k] for k in ix], CH)
bare = (1,1)                                         # visitor's right, back
for s in (-1,1):
    path = [(s*.205,-.225,.006),(s*.168,-.178,.375),(s*.162,-.166,.405),(s*.158,-.140,.4175),(s*.156,.085,.4115),(s*.160,.118,.398),(s*.167,.134,.366),(s*.208,.245,.006)]
    M.tube(path, .0105, 7)
    for yk, p in ((-1,path[0]),(1,path[-1])):
        if (s,yk) != bare: M.lathe([(0,0),(.0155,0),(.0145,.026),(.0108,.030)], 7, (p[0],p[1]-(.001*yk),0), 'Z', CH, True, shades=[.35]*3)
for y,z in ((-.125,.414),(.070,.409)): M.tube([(-.157,y,z),(.157,y,z)], .008, 6, caps=False)
# it rocks: tipped over the line between the two neighbouring feet until the bare tube meets the floor
a, b = V((.205,-.225,0)), V((-.208,.245,0)); ax = (b-a).normalized(); f = V((.208,.245,.006))
arm = (f-a) - ax*(f-a).dot(ax); th = math.asin(.006/V((arm.x,arm.y,0)).length)
R = Matrix.Rotation(th, 3, ax)
if (R@(f-a)+a).z > .003: R = Matrix.Rotation(-th, 3, ax)
M.f = [([R@(p-a)+a for p in P],u,m,sm,sh) for P,u,m,sm,sh in M.f]
ch = M.make('chair'); sharpen(ch, 50)
ao([ch], dist=.3, floor=-.0005, low=.32)
zs = [v.co.z for v in ch.data.vertices]
result = dict(tris=tris(), minz=min(zs), maxz=max(zs), bare=list(R@(f-a)+a))
export('chair')
