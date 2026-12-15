import cv2, numpy as np, json
def poly(shape, pts):
    m=np.zeros(shape,np.uint8); cv2.fillPoly(m,[np.array(pts,np.int32)],255); return m
def circ(shape,c,r):
    m=np.zeros(shape,np.uint8); cv2.circle(m,c,r,255,-1); return m
def corridor(shape,a,b,hw):
    a=np.array(a,float); b=np.array(b,float); d=(b-a)/np.linalg.norm(b-a); n=np.array([-d[1],d[0]])
    return poly(shape,[a+n*hw,b+n*hw,b-n*hw,a-n*hw])
out={}
def save(name,alpha,mask,anchor):
    cv2.imwrite(f'out/mask-{name}.png',mask)
    a=cv2.bitwise_and(alpha,mask)
    ys,xs=np.where(a>8)
    x0,x1,y0,y1=max(xs.min()-2,0),xs.max()+3,max(ys.min()-2,0),ys.max()+3
    rgba=np.zeros((y1-y0,x1-x0,4),np.uint8); rgba[...,:3]=(242,240,236); rgba[...,3]=a[y0:y1,x0:x1]
    cv2.imwrite(f'out/{name}.png',rgba)
    out[name]={'x':int(x0),'y':int(y0),'w':int(x1-x0),'h':int(y1-y0)}
import os; os.makedirs('out',exist_ok=True)
# ---------- desktop
A=cv2.imread('desk-alpha.png',0); sh=A.shape
S=(1375,970); E=(1185,295); W=(615,225)
# remove leftover tomato speckle: small blobs inside the tomato zone
n,lab,st,_=cv2.connectedComponentsWithStats((A>20).astype(np.uint8),8)
zone=poly(sh,[(400,480),(830,480),(830,860),(400,860)])
for i in range(1,n):
    if st[i,4]<90:
        m=(lab==i)
        if zone[m].any(): A[m]=0
fL=poly(sh,[(320,395),(470,355),(548,415),(532,505),(480,560),(470,830),(320,830)])
fR=poly(sh,[(672,405),(760,375),(840,440),(840,720),(730,720),(695,520)])
hand=cv2.bitwise_or(poly(sh,[(300,150),(560,150),(560,160),(725,160),(725,300),(800,380),(800,560),(300,560)]),circ(sh,W,64))
hand=cv2.bitwise_and(hand,cv2.bitwise_not(cv2.bitwise_or(fL,fR)))
fcut=cv2.bitwise_and(corridor(sh,E,W,50),poly(sh,[(662,0),(1920,0),(1920,1447),(662,1447)]))
fcut=cv2.bitwise_and(fcut,cv2.bitwise_not(circ(sh,W,64)))
hand=cv2.bitwise_and(hand,cv2.bitwise_not(fcut))
base=cv2.bitwise_or(cv2.bitwise_or(circ(sh,S,122),poly(sh,[(980,1015),(1800,1015),(1800,1447),(980,1447)])),poly(sh,[(1180,880),(1290,858),(1470,858),(1570,900),(1570,1015),(1180,1015)]))
fore=cv2.bitwise_or(circ(sh,E,104),corridor(sh,E,W,78))
fore=cv2.bitwise_and(fore,cv2.bitwise_not(cv2.bitwise_or(hand,cv2.bitwise_or(fL,fR))))
upper=corridor(sh,S,E,118)
upper=cv2.bitwise_and(upper,cv2.bitwise_not(cv2.bitwise_or(circ(sh,S,122),circ(sh,E,104))))
upper=cv2.bitwise_and(upper,cv2.bitwise_not(base))
save('d-base',A,base,S); save('d-upper',A,upper,S); save('d-fore',A,fore,E); save('d-hand',A,hand,W); save('d-fl',A,fL,(508,445)); save('d-fr',A,fR,(712,445))
# coverage check
allm=base|upper|fore|hand|fL|fR
miss=cv2.bitwise_and(A,cv2.bitwise_not(allm)); print('desk missed',int((miss>40).sum()))
cv2.imwrite('d-miss.png',miss)
# ---------- mobile
M=cv2.imread('mobile-alpha.png',0); sh=M.shape
n,lab,st,_=cv2.connectedComponentsWithStats((M>20).astype(np.uint8),8)
zone=poly(sh,[(760,1380),(960,1380),(960,1660),(760,1660)])
for i in range(1,n):
    if st[i,4]<40:
        m=(lab==i)
        if zone[m].any(): M[m]=0
mL=poly(sh,[(650,1235),(790,1225),(800,1330),(790,1680),(650,1680)])
mR=poly(sh,[(880,1290),(990,1270),(1060,1330),(1060,1700),(890,1700),(870,1400)])
mhand=poly(sh,[(640,990),(1100,990),(1100,1720),(640,1720)])
mhand=cv2.bitwise_and(mhand,cv2.bitwise_not(cv2.bitwise_or(mL,mR)))
marm=poly(sh,[(0,0),(1920,0),(1920,990),(0,990)])
save('m-arm',M,marm,None); save('m-hand',M,mhand,None); save('m-fl',M,mL,None); save('m-fr',M,mR,None)
allm=marm|mhand|mL|mR
miss=cv2.bitwise_and(M,cv2.bitwise_not(allm)); print('mobile missed',int((miss>40).sum()))
json.dump(out,open('out/meta.json','w'),indent=1); print(json.dumps(out))
