clear()
M = Mesh(); MU = 'mug'
M.lathe([(0,.0015),(.033,0),(.0385,.006),(.040,.094),(.0365,.095),(.0345,.010),(0,.007)], 12, m=MU, shades=[1,1,1,1,.95,.8])
# One picture covers the whole lathe: once around is .25 m, and v follows the profile. See glaze() in scripts/textures.ts.
M.f = [(q,[(a*.25/(2*math.pi*.040),b*.988) for a,b in u],m,s,h) for q,u,m,s,h in M.f]; body = len(M.f)
P = [(.036,0,.078),(.054,0,.0815),(.0655,0,.070),(.0665,0,.047),(.056,0,.027),(.036,0,.0205)]
M.tube([(x,0,z) for x,_,z in P], [.0052,.0056,.0052,.0050,.0052,.0058], 4, MU, caps=False, flat=.75, up=(0,0,1))
M.f[body:] = [(q,[(a,.045+b*.75) for a,b in u],m,s,h) for q,u,m,s,h in M.f[body:]]       # plain glaze for the handle
R = Matrix.Rotation(math.radians(-28), 3, 'Z')       # handle turned a little towards the viewer
M.f = [([R@p for p in q],u,m,s,h) for q,u,m,s,h in M.f]
mg = M.make('mug'); sharpen(mg, 50)
ao([mg], dist=.10, floor=-.0005, low=.35)
soften(mg, (MU,), .35)      # white glaze bounces light
result = dict(tris=tris())
export('mug')
