import xml.etree.ElementTree as ET, numpy as np, os
URDF='/home/claude/allegro/src/allegro_hand_controllers/urdf/allegro_hand_description_right.urdf'
MESHDIR='/home/claude/allegro/src/allegro_hand_controllers/meshes/'
def rpy2R(r,p,y):
    cr,sr,cp,sp,cy,sy=np.cos(r),np.sin(r),np.cos(p),np.sin(p),np.cos(y),np.sin(y)
    Rx=np.array([[1,0,0],[0,cr,-sr],[0,sr,cr]]);Ry=np.array([[cp,0,sp],[0,1,0],[-sp,0,cp]]);Rz=np.array([[cy,-sy,0],[sy,cy,0],[0,0,1]])
    return Rz@Ry@Rx
def T(xyz,rpy):
    M=np.eye(4); M[:3,:3]=rpy2R(*rpy); M[:3,3]=xyz; return M
def origin(el):
    o=el.find('origin') if el is not None else None
    if o is None: return np.eye(4)
    xyz=[float(v) for v in o.get('xyz','0 0 0').split()]; rpy=[float(v) for v in o.get('rpy','0 0 0').split()]
    return T(xyz,rpy)
def parse():
    r=ET.parse(URDF).getroot(); links={}; joints=[]
    for l in r.findall('link'):
        v=l.find('visual')
        if v is None: links[l.get('name')]=None; continue
        m=v.find('geometry/mesh'); fn=os.path.basename(m.get('filename')); sc=float(m.get('scale','1 1 1').split()[0])
        links[l.get('name')]=dict(mesh=fn,scale=sc,origin=origin(v))
    for j in r.findall('joint'):
        ax=j.find('axis'); lim=j.find('limit')
        joints.append(dict(name=j.get('name'),type=j.get('type'),parent=j.find('parent').get('link'),child=j.find('child').get('link'),
            origin=origin(j),axis=[float(v) for v in ax.get('xyz').split()] if ax is not None else [0,0,1],
            lower=float(lim.get('lower')) if lim is not None else 0,upper=float(lim.get('upper')) if lim is not None else 0))
    return links,joints
def axisangle(ax,a):
    ax=np.array(ax,float); ax/=np.linalg.norm(ax); K=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]])
    M=np.eye(4); M[:3,:3]=np.eye(3)+np.sin(a)*K+(1-np.cos(a))*K@K; return M
def fk(links,joints,q={}):
    W={'world':np.eye(4)}
    pending=list(joints)
    while pending:
        for j in list(pending):
            if j['parent'] in W:
                M=W[j['parent']]@j['origin']
                if j['type']=='revolute': M=M@axisangle(j['axis'],q.get(j['name'],0))
                W[j['child']]=M; pending.remove(j)
    return W
if __name__=='__main__':
    L,J=parse()
    for j in J: print(j['name'],j['type'],j['parent'],'->',j['child'],j['axis'],j['lower'],j['upper'])
    print({k:(v['mesh'] if v else None) for k,v in L.items()})
