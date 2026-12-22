"""python3 check_glb.py file.glb ... : names, triangles, size in three.js axes, UV range, colours, images."""
import json, struct, sys
def load(p):
    b = open(p,'rb').read(); n = struct.unpack('<I', b[12:16])[0]; return json.loads(b[20:20+n]), b[28+n:]
def acc(j, B, i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; k = {'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
    f, s = {5126:('f',4),5123:('H',2),5125:('I',4),5121:('B',1)}[a['componentType']]
    o = v.get('byteOffset',0)+a.get('byteOffset',0); d = struct.unpack_from('<%d%s'%(a['count']*k,f), B, o)
    return [d[x:x+k] for x in range(0,len(d),k)]
def qrot(q, v):
    x,y,z,w = q; c = lambda a,b:(a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
    t = [2*i for i in c((x,y,z),v)]; u = c((x,y,z),t); return [v[i]+w*t[i]+u[i] for i in range(3)]
for p in sys.argv[1:]:
    j, B = load(p); total = 0; lo, hi = [9]*3, [-9]*3
    print(f"\n{p.split('/')[-1]}  images={len(j.get('images',[]))} materials={[m['name'] for m in j['materials']]}")
    def walk(i, xf, depth):
        global total
        n = j['nodes'][i]; t = n.get('translation',[0,0,0]); q = n.get('rotation',[0,0,0,1])
        f = lambda v: xf([a+b for a,b in zip(qrot(q,v),t)])
        line = '  '*depth + n['name'] + ' at ' + str([round(c,3) for c in f([0,0,0])])
        if 'mesh' in n:
            l,h = [9]*3,[-9]*3
            for pr in j['meshes'][n['mesh']]['primitives']:
                T = j['accessors'][pr['indices']]['count']//3; total += T
                P = [f(v) for v in acc(j,B,pr['attributes']['POSITION'])]
                for v in P:
                    for k in range(3): l[k]=min(l[k],v[k]); h[k]=max(h[k],v[k]); lo[k]=min(lo[k],v[k]); hi[k]=max(hi[k],v[k])
                U = acc(j,B,pr['attributes']['TEXCOORD_0']); m = j['materials'][pr['material']]['name']
                C = pr['attributes'].get('COLOR_0'); sc = {5126:1,5123:65535,5121:255}[j['accessors'][C]['componentType']] if C is not None else 1
                cs = [c[0]/sc for c in acc(j,B,C)] if C is not None else None
                line += f"\n{'  '*depth}   {m}: {T} tris, u {min(u[0] for u in U):.3f}..{max(u[0] for u in U):.3f} v {min(u[1] for u in U):.3f}..{max(u[1] for u in U):.3f}, " + (f"AO {min(cs):.2f}..{max(cs):.2f} mean {sum(cs)/len(cs):.2f}" if cs else 'NO COLOR_0')
            line += f"\n{'  '*depth}   size {[round(h[k]-l[k],3) for k in range(3)]}"
        print(line)
        for c in n.get('children',[]): walk(c, f, depth+1)
    for r in j['scenes'][0]['nodes']: walk(r, lambda v:v, 1)
    print('TOTAL', total, 'tris; min', [round(c,3) for c in lo], 'max', [round(c,3) for c in hi])
