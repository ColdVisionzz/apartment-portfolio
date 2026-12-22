"""Wall calendar, .24 x .36, on a nail. Origin: middle, on the wall. Sheet `calendar`, 512 x 768. The corner that has been lifted every month curls."""
at = lambda x, y: (x/512, 1-y/768)
clear(); root = empty('calendar_root'); M = Mesh()
us = [0,.3,.55,.72,.86,1]; vs_ = [0,.10,.20,.32,.6,1]
def sheet(u, v, lift=1):
    k = max(0, (u-.55)/.45-v/.34)*lift; belly = .006*math.sin(math.pi*min(1,v*1.1))*(.4+.6*u)
    return V((-.12+.24*u-.012*k*k, -.004-belly-.034*k**1.3, -.18+.36*v+.015*k*k))
P = [[sheet(u,v) for u in us] for v in vs_]; UV = [[at(2+u*508,766-v*764) for u in us] for v in vs_]
M.grid(P, UV, 'print_calendar')
M.grid([[p+V((0,.0006,0)) for p in r[::-1]] for r in P], [[at(40+u*400,762-v*40) for u in us[::-1]] for v in vs_], 'print_calendar', True, .8)  # blank side of the sheet
Q = [[V((-.1185+.2375*u,-.0012-.004*math.sin(math.pi*v),-.1815+.36*v)) for u in (0,.5,1)] for v in (0,.5,1)]; M.grid(Q, [[at(30+u*440,755-v*30) for u in (0,.5,1)] for v in (0,.5,1)], 'print_calendar', True, .7)   # the months that never came
n0 = len(M.f); M.lathe([(.0022,0),(.0022,.012),(.0048,.012),(.0044,.0145),(0,.015)], 6, (.004,-.003,.170), 'Y', 'print_calendar', False); remap(M, n0, lambda u,v: at(330+u*300,275+v*300))
o = M.make('calendar', root, (0,0,0), (0,math.radians(1.2),0)); ao([o], dist=.05, low=.6)
result = dict(tris=tris()); export('calendar')
