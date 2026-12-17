import numpy as np, trimesh, fast_simplification, networkx as nx
from urdf import MESHDIR
def decimate(m,target):
    if len(m.faces)<=target: return m
    v,f=fast_simplification.simplify(m.vertices.astype(np.float32),m.faces.astype(np.int32),target_reduction=1-target/len(m.faces),agg=7)
    d=trimesh.Trimesh(v,f,process=True); d.merge_vertices(); return d
def chains(m,thr=55,minlen=6.0,tol=0.25):
    a=np.degrees(m.face_adjacency_angles); E=m.face_adjacency_edges[a>thr]
    # boundary edges too
    G=nx.Graph(); G.add_edges_from(map(tuple,E))
    polys=[]
    # split graph into simple paths at nodes of degree!=2
    seen=set()
    for u,v in G.edges():
        if (u,v) in seen or (v,u) in seen: continue
        path=[u,v]; seen.add((u,v))
        for end in (0,1):
            while True:
                n=path[-1] if end==0 else path[0]
                if G.degree(n)!=2: break
                nb=[x for x in G.neighbors(n) if (n,x) not in seen and (x,n) not in seen]
                if not nb: break
                x=nb[0]; seen.add((n,x))
                if end==0: path.append(x)
                else: path.insert(0,x)
        P=m.vertices[path]; l=np.linalg.norm(np.diff(P,axis=0),axis=1).sum()
        if l>=minlen: polys.append(rdp(P,tol))
    return polys
def rdp(P,eps):
    if len(P)<3: return P
    a,b=P[0],P[-1]; ab=b-a; n=np.linalg.norm(ab)
    if n<1e-9: d=np.linalg.norm(P-a,axis=1)
    else: d=np.linalg.norm(np.cross(P-a,ab),axis=1)/n
    i=np.argmax(d)
    if d[i]>eps: return np.vstack([rdp(P[:i+1],eps)[:-1],rdp(P[i:],eps)])
    return np.array([a,b])
if __name__=='__main__':
    for fn in ['G1.stl','L2.stl','L3.stl','T1.stl','L5.stl','L1.stl']:
        m=trimesh.load(MESHDIR+fn); m.merge_vertices()
        for thr,ml in [(55,6),(55,12),(70,10)]:
            P=chains(m,thr,ml); print(fn,thr,ml,len(P),sum(len(p) for p in P))
        d=decimate(m,2500); print(' dec',len(d.faces))
