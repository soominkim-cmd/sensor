import cv2, numpy as np, json, os, sys
from PIL import Image
thr=float(sys.argv[1]); gain=float(sys.argv[2]); gam=float(sys.argv[3])
im=cv2.imread('mobile.png')
im2=cv2.resize(im,None,fx=2,fy=2,interpolation=cv2.INTER_LANCZOS4)
hsv=cv2.cvtColor(im2,cv2.COLOR_BGR2HSV)
g=cv2.cvtColor(im2,cv2.COLOR_BGR2GRAY).astype(np.float32)
bg=cv2.morphologyEx(g,cv2.MORPH_OPEN,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(13,13)))
hp=np.clip(g-bg,0,255)
red=((hsv[...,1]>80)&(((hsv[...,0]<12)|(hsv[...,0]>165)))).astype(np.uint8)
grn=((hsv[...,1]>60)&(hsv[...,0]>35)&(hsv[...,0]<90)).astype(np.uint8)
m=cv2.dilate(red|grn,np.ones((5,5),np.uint8)); hp[m>0]=0
a=np.clip((hp-thr)*gain,0,255)/255.0
a=(a**gam*255).astype(np.uint8)
meta=json.load(open('out/meta.json'))
for n in ['m-arm','m-hand','m-fl','m-fr']:
    mk=cv2.imread(f'out/mask-{n}.png',0); mk=cv2.resize(mk,None,fx=2,fy=2,interpolation=cv2.INTER_NEAREST)
    b=cv2.bitwise_and(a,mk)
    nlab,lab,st,_=cv2.connectedComponentsWithStats((b>25).astype(np.uint8),8)
    small=np.isin(lab,[i for i in range(1,nlab) if st[i,4]<80]); b[small]=0
    mm=meta[n]; x,y,w,h=mm['x']*2,mm['y']*2,mm['w']*2,mm['h']*2
    rgba=np.zeros((h,w,4),np.uint8); rgba[...,:3]=(246,244,240); rgba[...,3]=b[y:y+h,x:x+w]
    cv2.imwrite(f'/tmp/{n}.png',rgba)
    Image.open(f'/tmp/{n}.png').save(f'/home/claude/offload-h04/public/assets/robot/{n}.webp',quality=92)
# composite preview at screen-like scale
can=np.zeros((3840,3840,4),np.uint8)
for n in ['m-arm','m-hand','m-fl','m-fr']:
    mm=meta[n]; x,y=mm['x']*2,mm['y']*2; t=cv2.imread(f'/tmp/{n}.png',cv2.IMREAD_UNCHANGED); h,w=t.shape[:2]
    can[y:y+h,x:x+w]=np.maximum(can[y:y+h,x:x+w],t)
P=Image.fromarray(cv2.cvtColor(can,cv2.COLOR_BGRA2RGBA)); bgc=Image.new('RGBA',P.size,(22,24,30,255)); bgc.alpha_composite(P)
bgc.crop((1300,1900,2300,3400)).save('/tmp/mprev-zoom.png')
s=bgc.crop((1200,0,2500,3500)); s.thumbnail((500,1350)); s.save('/tmp/mprev.png')
