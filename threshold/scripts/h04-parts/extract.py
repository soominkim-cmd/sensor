"""Cut the H04 parts out of the parts sheet as RGBA (white + luminance alpha). Pixels only, no tracing."""
import cv2, numpy as np, json, sys
from PIL import Image
SRC='/mnt/user-data/uploads/b4e6dda8-image.png'
OUT='/home/claude/offload-h04/public/assets/h04/'
im=cv2.imread(SRC); g=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY).astype(np.float32)
# box: x0,y0,x1,y1 (sheet px)
B={
 'shoulder':(300,245,1110,1027),
 'elbow':(1205,335,1867,1440),
 'upper':(1900,135,2685,1380),
 'lower':(280,1035,1067,2665),
 'base':(115,2725,1410,4612),
 'sphere':(1915,1320,2669,1942),
 'neck':(1915,1942,2669,2462),
 'wrist':(1915,2462,2669,3080),
 'palm':(1815,3060,2560,3550),
 'f1a':(1612,3470,1932,3900),'f1b':(1575,3880,1815,4232),'f1c':(1600,4205,1845,4545),
 'f2a':(2038,3552,2285,4013),'f2b':(2032,4000,2262,4362),'f2c':(2055,4342,2262,4668),
 'f3a':(2306,3582,2556,3957),'f3b':(2306,3957,2556,4243),'f3c':(2364,4226,2545,4535),
 'f4a':(2655,3480,2978,3923),'f4b':(2788,3890,3026,4243),'f4c':(2777,4223,3015,4565),
 'padA':(3105,3576,3385,3895),'padB':(3133,4192,3405,4513),
}
meta={}
for k,(x0,y0,x1,y1) in B.items():
    L=g[y0:y1,x0:x1].copy()
    # isolate components belonging to this box (drop slivers of neighbours at the edges)
    m=(L>28).astype(np.uint8); m=cv2.dilate(m,np.ones((9,9),np.uint8))
    n,lab,st,cen=cv2.connectedComponentsWithStats(m)
    keep=np.zeros_like(m)
    for i in range(1,n):
        x,y,w,h,a=st[i]
        touches=(x<=1 or y<=1 or x+w>=m.shape[1]-1 or y+h>=m.shape[0]-1)
        if a>max(1500,0.02*m.size) or not touches: 
            if a>200: keep[lab==i]=1
    keep=cv2.dilate(keep,np.ones((5,5),np.uint8))
    a=np.clip((L-6)/(255-6),0,1)*keep
    rgba=np.dstack([np.full_like(L,255),np.full_like(L,255),np.full_like(L,255),a*255]).astype(np.uint8)
    img=Image.fromarray(rgba,'RGBA')
    bb=img.getbbox(); img=img.crop(bb); ox,oy=x0+bb[0],y0+bb[1]
    img.save(f'/home/claude/parts/{k}.png')
    img.save(OUT+f'{k}.webp','WEBP',quality=88,alpha_quality=90,method=6)
    meta[k]={'x':ox,'y':oy,'w':img.width,'h':img.height}
json.dump(meta,open('meta.json','w'),indent=1)
print(json.dumps(meta))
