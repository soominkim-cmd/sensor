import json, math, sys
import numpy as np, cv2
from PIL import Image
L=json.load(open('layout.json')); meta=json.load(open('meta.json'))
W=1920; canvas=Image.new('RGBA',(W,W),(26,29,38,255))
def M_t(x,y): return np.array([[1,0,x],[0,1,y],[0,0,1.]])
def M_r(d):
    a=math.radians(d); c,s=math.cos(a),math.sin(a); return np.array([[c,-s,0],[s,c,0],[0,0,1.]])
def M_s(sx,sy=None): sy=sx if sy is None else sy; return np.array([[sx,0,0],[0,sy,0],[0,0,1.]])
def draw(k,M,op=1.0):
    im=Image.open(k+'.png'); A=np.linalg.inv(M)
    t=im.transform((W,W),Image.AFFINE,tuple(A[:2].flatten()),resample=Image.BICUBIC)
    if op<1: 
        a=np.array(t); a[:,:,3]=(a[:,:,3]*op).astype(np.uint8); t=Image.fromarray(a)
    canvas.alpha_composite(t)
def part(k):
    p=L['parts'][k]; m=meta[k]
    return M_t(p['cx'],p['cy'])@M_r(p['rot'])@M_s(p.get('s',L['scale'])*(-1 if p['flip'] else 1),p.get('s',L['scale']))@M_t(-m['w']/2,-m['h']/2)
def finger(name, o=0.0):
    f=L['fingers'][name]; M=M_t(*f['base']); sF=L['fingerScale']
    out=[]
    for i,k in enumerate(f['segs']):
        m=meta[k]; dx=m['bot'][0]-m['top'][0]; h=m['h']
        alpha=math.degrees(math.atan2(dx,h))
        ang=f['rest'][i]+f['dir']*o*[24,14,9][i]
        M=M@M_r(ang)
        img=M@M_s(-1 if f['flip'] else 1,1)@M_r(alpha)@M_s(sF)@M_t(-m['top'][0],0)
        out.append((k,img))
        Lg=sF*math.hypot(dx,h)*(1-(L['overlap'] if i<len(f['segs'])-1 else 0))
        M=M@M_t(0,Lg)
    return out
o=float(sys.argv[1]) if len(sys.argv)>1 else 0
for k in ['upper','elbow','sphere','neck','wrist']: draw(k,part(k))
for n in ['middle','ring']:
    for k,M in finger(n,o): draw(k,M,0.45)
draw('palm',part('palm'))
for n in ['index','thumb']:
    for k,M in finger(n,o): draw(k,M)
ref=Image.open('/mnt/user-data/uploads/64225198-image.png').convert('RGBA')
c=canvas.convert('RGB'); r=ref.convert('RGB')
box=(560,0,1260,1720)
side=Image.new('RGB',(1400,1720)); side.paste(r.crop(box),(0,0)); side.paste(c.crop(box),(700,0))
side.resize((700,860)).save('cmp.jpg')
blend=Image.blend(r,c,0.5).crop(box).resize((700,1720)).save('blend.jpg')
c.crop((560,1150,1160,1720)).save('hand.jpg')
rr=np.array(r.convert('L')).astype(np.float32); cc=np.array(c.convert('L')).astype(np.float32)
ov=np.dstack([rr, cc, cc]).astype(np.uint8)
Image.fromarray(ov).crop((640,0,1240,640)).save('ov_top.jpg')
Image.fromarray(ov).crop((560,1100,1160,1720)).save('ov_hand.jpg')
