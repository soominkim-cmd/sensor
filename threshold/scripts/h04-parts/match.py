import cv2, numpy as np, json
ref=cv2.imread('/mnt/user-data/uploads/64225198-image.png',0).astype(np.float32)
ref=cv2.GaussianBlur(ref,(3,3),0)
meta=json.load(open('meta.json'))
res={}
def best(k, scales, angles=(0,), region=None):
    p=cv2.imread(k+'.png',cv2.IMREAD_UNCHANGED)[:,:,3].astype(np.float32)
    out=None
    R=ref if region is None else ref[region[1]:region[3],region[0]:region[2]]
    for s in scales:
        q=cv2.resize(p,None,fx=s,fy=s,interpolation=cv2.INTER_AREA)
        for a in angles:
            if a:
                h,w=q.shape; M=cv2.getRotationMatrix2D((w/2,h/2),a,1)
                c,sn=abs(M[0,0]),abs(M[0,1]); W,H=int(h*sn+w*c),int(h*c+w*sn)
                M[0,2]+=W/2-w/2; M[1,2]+=H/2-h/2; qq=cv2.warpAffine(q,M,(W,H))
            else: qq=q
            if qq.shape[0]>=R.shape[0] or qq.shape[1]>=R.shape[1]: continue
            r=cv2.matchTemplate(R,qq,cv2.TM_CCOEFF_NORMED)
            _,mx,_,loc=cv2.minMaxLoc(r)
            if out is None or mx>out[0]:
                cx=loc[0]+qq.shape[1]/2+(region[0] if region else 0); cy=loc[1]+qq.shape[0]/2+(region[1] if region else 0)
                out=(mx,s,a,cx,cy)
    return out
sc=np.arange(0.40,0.58,0.01)
for k,reg in [('sphere',(600,350,1200,900)),('neck',(650,600,1150,1100)),('wrist',(650,900,1200,1350)),('palm',(550,1100,1200,1550)),('elbow',(600,0,1250,600)),('upper',None)]:
    o=best(k,sc,region=reg); res[k]=o; print(k,[round(float(v),3) for v in o])
json.dump({k:[float(x) for x in v] for k,v in res.items()},open('match.json','w'))
