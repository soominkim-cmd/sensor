import cv2, numpy as np, json, sys
from skimage.morphology import skeletonize
def rdp(pts, eps):
    if len(pts)<3: return pts
    a=np.array(pts,float); s,e=a[0],a[-1]; d=e-s; n=np.hypot(*d)
    if n==0: dist=np.hypot(*(a-s).T)
    else: dist=np.abs(d[0]*(a[:,1]-s[1])-d[1]*(a[:,0]-s[0]))/n
    i=int(np.argmax(dist))
    if dist[i]>eps: return rdp(pts[:i+1],eps)[:-1]+rdp(pts[i:],eps)
    return [pts[0],pts[-1]]
N8=[(-1,-1),(-1,0),(-1,1),(0,-1),(0,1),(1,-1),(1,0),(1,1)]
SIL={'d':None,'m':None}
def silfor(name):
    k=name[0]
    if SIL[k] is None:
        SIL[k]=cv2.imread('desk-sil.png' if k=='d' else 'mobile-sil.png',0)
    return SIL[k]
def trace(name, up=3):
    im=cv2.imread(f'out/{name}.png',cv2.IMREAD_UNCHANGED); a=im[...,3]
    meta=json.load(open('out/meta.json'))[name]
    sil=silfor(name)[meta['y']:meta['y']+meta['h'],meta['x']:meta['x']+meta['w']]
    edge=np.zeros_like(sil); cs,_=cv2.findContours(sil,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE); cv2.drawContours(edge,cs,-1,255,1)
    dist=cv2.distanceTransform(cv2.bitwise_not(edge),cv2.DIST_L2,3)
    A=cv2.resize(a,None,fx=up,fy=up,interpolation=cv2.INTER_CUBIC)
    A=cv2.GaussianBlur(A,(3,3),0)
    sk=skeletonize(A>70)
    H,W=sk.shape
    ys,xs=np.nonzero(sk); S=set(zip(ys.tolist(),xs.tolist()))
    def nb(p): return [(p[0]+dy,p[1]+dx) for dy,dx in N8 if (p[0]+dy,p[1]+dx) in S]
    deg={p:len(nb(p)) for p in S}
    nodes={p for p,d in deg.items() if d!=2}
    seen=set(); paths=[]
    def walk(p,q):
        line=[p,q]; prev,cur=p,q
        while cur not in nodes:
            nx=[r for r in nb(cur) if r!=prev and frozenset((cur,r)) not in seen]
            if not nx: break
            seen.add(frozenset((cur,nx[0]))); prev,cur=cur,nx[0]; line.append(cur)
        return line
    for p in nodes:
        for q in nb(p):
            e=frozenset((p,q))
            if e in seen: continue
            seen.add(e); paths.append(walk(p,q))
    # loops without nodes
    for p in S:
        for q in nb(p):
            e=frozenset((p,q))
            if e in seen: continue
            seen.add(e); paths.append(walk(p,q))
    out=[]; strong=[]; mid=[]; outline=[]
    for pl in paths:
        if len(pl)<2*up+2: continue
        P=np.array([(x/up,y/up) for y,x in pl],float)
        closed=len(pl)>8 and pl[0]==pl[-1]
        k=7 if len(P)>14 else 3
        if len(P)>k:
            ker=np.ones(k)/k
            if closed:
                Q=np.vstack([P[-k:],P,P[:k]]); sm=np.vstack([np.convolve(Q[:,0],ker,'same'),np.convolve(Q[:,1],ker,'same')]).T[k:-k]
            else:
                pad=k//2; Q=np.vstack([np.repeat(P[:1],pad,0),P,np.repeat(P[-1:],pad,0)])
                sm=np.vstack([np.convolve(Q[:,0],ker,'valid'),np.convolve(Q[:,1],ker,'valid')]).T
                sm[0]=P[0]; sm[-1]=P[-1]
            P=sm
        pts=[tuple(p) for p in P]
        s=rdp(pts,0.18)
        # intensity of the original line
        inten=np.mean([a[min(int(y),a.shape[0]-1),min(int(x),a.shape[1]-1)] for x,y in pts[::3]])
        if len(s)>2:
            d=f'M{s[0][0]:.1f} {s[0][1]:.1f}'
            for i in range(1,len(s)-1):
                mx=(s[i][0]+s[i+1][0])/2; my=(s[i][1]+s[i+1][1])/2
                d+=f'Q{s[i][0]:.1f} {s[i][1]:.1f} {mx:.1f} {my:.1f}'
            d+=f'L{s[-1][0]:.1f} {s[-1][1]:.1f}'
        else:
            d='M'+'L'.join(f'{x:.1f} {y:.1f}' for x,y in s)
        near=np.mean([dist[min(int(y),dist.shape[0]-1),min(int(x),dist.shape[1]-1)]<6 for x,y in pts[::2]])
        if near>0.6 and inten>110: outline.append(d)
        else: (strong if inten>150 else mid if inten>95 else out).append(d)
    print(name,len(paths),'strong',len(strong),'mid',len(mid),'faint',len(out))
    print('  outline',len(outline))
    return {'o':''.join(outline),'s':''.join(strong),'d':''.join(mid),'f':''.join(out)}
res={n:trace(n) for n in sys.argv[1:]}
json.dump(res,open('out/skel.json','w'))
