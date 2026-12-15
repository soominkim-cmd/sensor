import cv2, numpy as np, json
exec(open('match.py').read().split("sc=np.arange")[0])
def best2(k, region, angles, flips=(False,True), s=0.47):
    p=cv2.imread(k+'.png',cv2.IMREAD_UNCHANGED)[:,:,3].astype(np.float32)
    out=None
    for fl in flips:
        q0=p[:,::-1].copy() if fl else p
        R=ref[region[1]:region[3],region[0]:region[2]]
        q=cv2.resize(q0,None,fx=s,fy=s,interpolation=cv2.INTER_AREA)
        for a in angles:
            h,w=q.shape; M=cv2.getRotationMatrix2D((w/2,h/2),a,1)
            c,sn=abs(M[0,0]),abs(M[0,1]); W,H=int(h*sn+w*c),int(h*c+w*sn)
            M[0,2]+=W/2-w/2; M[1,2]+=H/2-h/2; qq=cv2.warpAffine(q,M,(W,H))
            if qq.shape[0]>=R.shape[0] or qq.shape[1]>=R.shape[1]: continue
            r=cv2.matchTemplate(R,qq,cv2.TM_CCOEFF_NORMED)
            _,mx,_,loc=cv2.minMaxLoc(r)
            if out is None or mx>out[0]:
                out=(round(mx,3),fl,a,loc[0]+W/2+region[0],loc[1]+H/2+region[1])
    return out
A=range(-90,95,5)
for k in ['elbow','upper']:
    print(k, best2(k,(500,0,1400,700),range(-30,35,5)))
for k in ['f1a','f1b','f1c','f2a','f2b','f2c','f3a','f3b','f3c','f4a','f4b','f4c','padA','padB']:
    print(k, best2(k,(600,1200,1150,1700),A))
