import cv2, numpy as np, sys
name=sys.argv[1]
im=cv2.imread(f'{name}.png')
hsv=cv2.cvtColor(im,cv2.COLOR_BGR2HSV)
g=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY).astype(np.float32)
# remove shading: subtract a local background (morphological opening keeps broad fills, not thin lines)
bg=cv2.morphologyEx(g,cv2.MORPH_OPEN,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(9,9)))
hp=np.clip(g-bg,0,255)
# red tomato dots out
red=((hsv[...,1]>90)&(((hsv[...,0]<12)|(hsv[...,0]>165)))).astype(np.uint8)
red=cv2.dilate(red,np.ones((3,3),np.uint8))
hp[red>0]=0
a=np.clip((hp-6)*3.2,0,255).astype(np.uint8)
cv2.imwrite(f'{name}-alpha.png',a)
