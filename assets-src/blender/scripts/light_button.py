clear()
root = empty('light_button')
P = Mesh(); s = .04; t = .011; c = .006; b = .0035
def oct_(h, k): return [(-h+k,-h),(h-k,-h),(h,-h+k),(h,h-k),(h-k,h),(-h+k,h),(-h,h-k),(-h,-h+k)]
A, F = oct_(s, c), oct_(s-b, c-.001); at = lambda q, y: (q[0], y, q[1])
for i in range(8):
    k = (i+1)%8
    P.face([at(A[i],0),at(A[k],0),at(A[k],-t+b),at(A[i],-t+b)], None, 'plastic')
    P.face([at(A[i],-t+b),at(A[k],-t+b),at(F[k],-t),at(F[i],-t)], None, 'plastic')
P.face([at(q,-t) for q in F], None, 'plastic')
P.lathe([(.0245,t-.0004),(.0232,t+.0035),(.0176,t+.0006)], 10, (0,0,0), 'Y', 'plastic', shades=[1,.7])
plate = P.make('plate', root)
B = Mesh()
B.lathe([(.0172,t),(.0168,t+.0075),(.0148,t+.0092),(.0062,t+.0086)], 10, (0,0,0), 'Y', 'plastic', shades=[.8,1,1])
B.lathe([(.0062,t+.0086),(.0,t+.0098)], 10, (0,0,0), 'Y', 'lamp')
btn = B.make('button', root, (0,-t,0))
for o in (plate, btn): sharpen(o, 35)
ao([plate, btn], dist=.02, low=.45)
result = dict(tris=tris(), total=sum(tris().values())); export('light_button')
