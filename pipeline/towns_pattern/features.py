"""From the additive sums of measure.c to the numbers that describe a pattern."""
import numpy as np
AREA=0;N1,N3,N4,N5,K,SLEN,SCHORD,STURN=6,7,8,9,10,11,12,13;HLEN=14;C4=22;RLOC=26;HDIR=32;KDIR=50;BDIR=68;MDIR=86;LSTR=107
NAMES=['street km per km2 (ln)','junctions per km2 (ln)','dead ends','four-way','long : short side (ln)','order of the cell','order nearby','turning, rad per 100 m','detour','straight length','pieces under 50 m','pieces over 215 m','service lanes (ln)']
def shape(v):
    """-> F (n, 13), direction of the long sides 0..pi, evidence (street pieces)"""
    v=np.asarray(v,'f8');e=1e-9;A=v[:,AREA]/1e6;L=v[:,2:5].sum(1)/1e3;L2=v[:,HDIR:HDIR+18].sum(1);n1,n3,n4,n5,k=(v[:,i] for i in (N1,N3,N4,N5,K));J=n3+n4+n5
    a=np.arctan2(v[:,C4+1],v[:,C4])/4;b=np.arange(18)*np.pi/18;d=b[None]-a[:,None];q=np.cos(2*d);la=np.clip((q-.6)/.2,0,1);lb=np.clip((-q-.6)/.2,0,1);kd=v[:,KDIR:KDIR+18];bd=v[:,BDIR:BDIR+18]
    # a little of the overall mean is mixed in, so that few pieces do not give wild ratios
    m=(v[:,SLEN]+100)/(k+1);ma=((bd*la).sum(1)+2*m)/((kd*la).sum(1)+2);mb=((bd*lb).sum(1)+2*m)/((kd*lb).sum(1)+2);th=np.where(ma>=mb,a,a+np.pi/2)%np.pi
    F=np.stack([np.log((L+.05)/(A+.02)),np.log((J+.5)/(A+.05)),(n1+.25)/(n1+J+1),(n4+n5+.25)/(J+1),np.abs(np.log(ma/mb)),np.hypot(v[:,C4],v[:,C4+1])/(L2+e),v[:,RLOC]/(v[:,RLOC+1]+e),v[:,STURN]/(v[:,SLEN]+50)*100,np.minimum(v[:,SLEN]/(v[:,SCHORD]+e)-1,1),(v[:,LSTR]+20)/(v[:,SLEN]+50),(v[:,HLEN]+v[:,HLEN+1]+.3)/(k+1),(v[:,HLEN+6]+v[:,HLEN+7]+.2)/(k+1),np.log((v[:,5]/1e3+.1)/(L+.5))],1)
    return np.nan_to_num(F),th,k
def fifth(gx,gy,w=32768):
    """the fixed fifth of the world kept for tests: 10 degree blocks, by a fixed rule. gx, gy: cells of 360/w degrees"""
    bx=(np.asarray(gx)*36//w).astype('u8');by=(np.asarray(gy)*36//w).astype('u8');u=np.uint64;h=(bx*u(2654435761)+by*u(2654475111)+u(12345))&u(0xffffffff);h=((h^(h>>u(15)))*u(2246822519))&u(0xffffffff);return (h>>u(13))%u(5)==0
