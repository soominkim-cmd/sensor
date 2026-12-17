import numpy as np
from scipy.optimize import minimize
from urdf import *
L,J=parse()
R=0.045; T_=0.013  # tomato radius, half finger thickness
lim={j['name']:(j['lower'],j['upper']) for j in J if j['type']=='revolute'}
def q_of(x):
    a1,a2,a3,t12,t13,t14,t15=x
    q={}
    for b in (0,4,8):
        q[f'joint_{b}_0']=0; q[f'joint_{b+1}_0']=a1; q[f'joint_{b+2}_0']=a2; q[f'joint_{b+3}_0']=a3
    q.update(joint_12_0=t12,joint_13_0=t13,joint_14_0=t14,joint_15_0=t15); return q
def pts(q):
    W=fk(L,J,q); out=[]
    for f in ('2_0','3_0','3_0_tip','6_0','7_0','7_0_tip','10_0','11_0','11_0_tip','14_0','15_0','15_0_tip'):
        out.append(W['link_'+f][:3,3])
    return np.array(out),W
def cost(x):
    q=q_of(x[:7]); c=np.array([x[7],x[8],x[9]])
    P,W=pts(q); d=np.linalg.norm(P-c,axis=1)
    pen=0
    for n,(lo,hi) in zip(['joint_1_0','joint_2_0','joint_3_0','joint_12_0','joint_13_0','joint_14_0','joint_15_0'],zip(*[[lim[k][0] for k in ['joint_1_0','joint_2_0','joint_3_0','joint_12_0','joint_13_0','joint_14_0','joint_15_0']],[lim[k][1] for k in ['joint_1_0','joint_2_0','joint_3_0','joint_12_0','joint_13_0','joint_14_0','joint_15_0']]])):
        pass
    return np.sum((d-(R+T_))**2)
x0=[0.6,0.6,0.5,1.2,0.6,0.5,0.4,0.05,0,0.0]
bnds=[(-0.1,1.8),(-0.1,1.86),(-0.1,1.86),(0,1.78),(-0.26,1.78),(-0.05,1.85),(-0.09,1.8),(None,None),(None,None),(None,None)]
r=minimize(cost,x0,bounds=bnds); print(r.fun, np.round(r.x,3))
P,W=pts(q_of(r.x[:7])); print(np.round(np.linalg.norm(P-r.x[7:],axis=1),4))
np.save('grasp.npy',r.x)
