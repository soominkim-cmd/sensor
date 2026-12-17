"""Allegro Hand V5 Sense line data, built from the official STL meshes and URDF
(github.com/Wonikrobotics-git/allegro_hand_ros2_V5_Sense, MIT License, (c) 2026 WonikRobotics_official).
Geometry is not redrawn: crease lines come from the CAD mesh edges, silhouettes and occlusion from
decimated copies of the same meshes. Output: allegro.bin + allegro.json"""
import numpy as np, trimesh, fast_simplification, json, struct, networkx as nx
from urdf import *
from feat import rdp
THR=60; MINLEN=14.0; TOL=0.35; MINDIAG=10.0; Q=0.05  # mm per unit
def clean(m):
    parts=m.split(only_watertight=False)
    big=[p for p in parts if np.linalg.norm(p.extents)>=MINDIAG]
    return trimesh.util.concatenate(big) if big else m
def qem(m,red):
    v,f=fast_simplification.simplify(m.vertices.astype(np.float32),m.faces.astype(np.int32),target_reduction=red,agg=5)
    d=trimesh.Trimesh(v,f,process=True); d.merge_vertices(); return d
def cluster(m,cell):
    q=np.round(m.vertices/cell).astype(np.int64)
    u,inv=np.unique(q,axis=0,return_inverse=True); inv=inv.reshape(-1)
    V=np.zeros((len(u),3)); np.add.at(V,inv,m.vertices); V/=np.bincount(inv)[:,None]
    F=inv[m.faces]; ok=(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])
    return trimesh.Trimesh(V,F[ok],process=True)
def chains(m):
    a=np.degrees(m.face_adjacency_angles); sel=a>THR
    E=m.face_adjacency_edges[sel]; F=m.face_adjacency[sel]; fn=m.face_normals; en={}
    for (u,v),(f1,f2) in zip(E,F):
        n=fn[f1]+fn[f2]; en[(u,v)]=n; en[(v,u)]=n
    G=nx.Graph(); G.add_edges_from(map(tuple,E)); seen=set(); polys=[]
    for u,v in G.edges():
        if (u,v) in seen or (v,u) in seen: continue
        path=[u,v]; seen.add((u,v))
        for end in (0,1):
            while True:
                n=path[-1] if end==0 else path[0]
                if G.degree(n)!=2: break
                nb=[x for x in G.neighbors(n) if (n,x) not in seen and (x,n) not in seen]
                if not nb: break
                x=nb[0]; seen.add((n,x)); path.append(x) if end==0 else path.insert(0,x)
        P=m.vertices[path]
        if np.linalg.norm(np.diff(P,axis=0),axis=1).sum()<MINLEN: continue
        Qp=rdp(P,TOL); polys.append(Qp)
    return polys
L,J=parse(); meshes={}; order=[]
for name,info in L.items():
    if not info: continue
    key=info['mesh'].replace('.stl','')+'_'+str(abs(hash(tuple(np.round(info['origin'].flatten(),4))))%10000)
    info['key']=key
    if key in meshes: continue
    m=trimesh.load(MESHDIR+info['mesh']); m.merge_vertices()
    O=info['origin'].copy(); O[:3,3]*=1000; m.apply_transform(O)  # link frame, mm
    c=clean(m)
    polys=chains(c)
    big=[p for p in c.split(only_watertight=False) if np.linalg.norm(p.extents)>=16.0]
    cs=trimesh.util.concatenate(big) if big else c
    tgt=int(min(2200,max(700,len(cs.faces)*0.06)))
    v,f=fast_simplification.simplify(cs.vertices.astype(np.float32),cs.faces.astype(np.int32),target_count=tgt,agg=8) if len(cs.faces)>tgt else (cs.vertices,cs.faces)
    s=trimesh.Trimesh(v,f,process=True); s.merge_vertices()
    if len(s.faces)>tgt*1.6:  # QEM stalls on some multi-part meshes: fall back to vertex clustering
        cell=1.0
        while len(s.faces)>tgt*1.3 and cell<4:
            s2=cluster(cs,cell); cell*=1.3
            if len(s2.faces)<len(s.faces): s=s2
    z=cluster(s,6.0)
    meshes[key]=dict(polys=polys,sV=s.vertices,sF=s.faces,sE=s.face_adjacency_edges,sEF=s.face_adjacency,zV=z.vertices,zF=z.faces)
    order.append(key)
    print(key,len(polys),sum(len(p) for p in polys),'sil',len(s.faces),len(s.face_adjacency_edges),'z',len(z.faces))
# binary: per mesh blocks
buf=bytearray(); index={}
def put(arr,dt):
    global buf
    while len(buf)%4: buf+=b'\0'
    off=len(buf); a=np.ascontiguousarray(arr,dtype=dt); buf+=a.tobytes(); return [off,int(a.size)]
for k in order:
    m=meshes[k]
    pts=np.concatenate(m['polys']) if m['polys'] else np.zeros((0,3)); lens=np.array([len(p) for p in m['polys']])
    index[k]=dict(lp=put(np.round(pts/Q),'<i2'),ll=put(lens,'<u2'),
        sv=put(np.round(m['sV']/Q),'<i2'),sf=put(m['sF'],'<u2'),se=put(m['sE'],'<u2'),sef=put(m['sEF'],'<u2'),
        zv=put(np.round(m['zV']/Q),'<i2'),zf=put(m['zF'],'<u2'))
    assert len(m['sV'])<65536 and len(m['zV'])<65536 and len(m['sF'])<65536
open('allegro.bin','wb').write(bytes(buf))
links=[dict(name=n,mesh=i['key']) for n,i in L.items() if i]
joints=[dict(name=j['name'],type=j['type'],parent=j['parent'],child=j['child'],origin=np.round(j['origin'],6).tolist(),axis=j['axis'],lower=j['lower'],upper=j['upper']) for j in J if not j['name'].startswith('sensor')]
json.dump(dict(unit=Q,meshes=index,links=links,joints=joints,source='Wonik Robotics, allegro_hand_ros2_V5_Sense (MIT License), allegro_hand_description_right.urdf + meshes/*.stl'),open('allegro.json','w'))
print('bin',len(buf))
