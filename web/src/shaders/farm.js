// The field plan of farm.js, evaluated per pixel. Integer hashes and byte parameters are shared, so paint and plants agree.
import { ROW0, SLOT0, SLOTN, M, TRACT, TOWN } from '../farm.js';
const fl = v => Number.isInteger(v) ? v + '.' : '' + v;
export const FARM = `
uint hs(int a,int b,int c,int d){uint h=uint(a)*73856093u^uint(b)*19349663u^uint(c)*83492791u^uint(d)*1640531513u;h=(h^(h>>15))*0x2c1b3c6du;h=(h^(h>>12))*0x297a2d39u;return h^(h>>15);}
float hu(uint h,int k){return float(hs(int(h),k,0,0)&65535u)/65536.;}
vec3 pf(int s,int i){return texelFetch(uTemp,ivec2(i,${ROW0}+s),0).gba;}
vec3 soilRGB(float Y,float s){float a=min(1.,s*2.),b=max(0.,s*2.-1.);return Y*mix(mix(vec3(1),vec3(1.5,.918,.34),a),vec3(2.15,.71,.22),b);}
struct Field{uint id,ph,bh;int sys,slot;vec2 f,sz,h;vec2 ax;float ed,bd,yard,rr,need;bool pv,off;};
float gEW,gTW,gTram,gTerr,gGap,gTWat,gHr;int gEdge,gPlan;vec3 gEC,gTC; // the system's numbers, unpacked
bool field(vec2 d,vec4 an,out float cr,out Field F){
 float N=an.z+an.w+d.y,b=floor(N/${fl(TRACT)});cr=cos((b+.5)*${fl(TRACT / (M * 180 / Math.PI))});float W=floor(${fl(TRACT / 64)}/cr+.5)*64.,a=floor((an.x+an.y+d.x)/W);
 vec2 p=vec2(((an.x-a*W)+an.y+d.x)*cr,(an.z-b*${fl(TRACT)})+an.w+d.y);vec2 t=min(floor(p/${fl(TOWN)}),3.);
 uint h=hs(int(a),int(b),int(t.x*4.+t.y),501);float lo=(a*W+(t.x+.5)*${fl(TOWN)}/cr)/${fl(M)}+(hu(h,1)-.5)*.5,la=(b*${fl(TRACT)}+(t.y+.5)*${fl(TOWN)})/${fl(M)}+(hu(h,2)-.5)*.5;
 int s=int(texelFetch(uTemp,ivec2(int(mod(floor((lo+180.)*2.),720.)),clamp(int(floor((90.-la)*2.)),0,${ROW0 - 1})),0).g*255.+.5)-1;if(s<0)return false;F.sys=s;
 vec3 q0=floor(pf(s,0)*255.+.5),q1=floor(pf(s,1)*255.+.5),q2=floor(pf(s,2)*255.+.5),q3=floor(pf(s,3)*255.+.5),q4=floor(pf(s,4)*255.+.5),q5=floor(pf(s,5)*255.+.5),q6=floor(pf(s,6)*255.+.5),q7=floor(pf(s,7)*255.+.5);
 gEdge=int(q0.x);float par=q0.y>0.?exp2(q0.y/16.):0.;vec2 B=exp2(vec2(q0.z,q1.x)/16.);float stag=q1.y/255.,area=exp2(q1.z/11.),spread=q2.x/32.,asp=exp2((q2.y-64.)/24.),jit=q2.z/510.,wob=q3.x*.5,wl=exp2(q3.y/16.),turn=q3.z/255.*PI,turnS=q4.x/255.*PI,piv=q4.y/255.;
 gTerr=q4.z/32.;gEW=q5.x/16.;gTW=q5.y/8.;gTWat=q5.z/255.;gTram=q6.x*.25;gPlan=int(q6.y);gHr=q6.z*4.;float hsr=q7.x/255.;gGap=q7.y*2.;gEC=pf(s,8);gEC*=gEC;gTC=pf(s,9);gTC*=gTC;
 if(par==0.)B=${fl(TRACT)}/floor(${fl(TRACT)}/B+.5);
 uint tk=hs(int(a),int(b),77,0),ph=tk;float th=0.,pd=1e9;
 if(par>0.){vec2 o=floor(p/par);float d1=1e18,d2=1e18;vec2 c1=vec2(0),c2=vec2(1);for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ivec2 k=ivec2(o)+ivec2(i,j);uint g=hs(int(tk),k.x,k.y,9);vec2 c=(vec2(k)+.15+.7*vec2(hu(g,1),hu(g,2)))*par,e=p-c;float q=dot(e,e);if(q<d1){d2=d1;c2=c1;d1=q;c1=c;ph=g;}else if(q<d2){d2=q;c2=c;}}
  pd=abs(dot((c1+c2)*.5-p,normalize(c2-c1)));th=turn+turnS*(hu(ph,3)-.5);p-=c1;}
 float c=cos(th),sn=sin(th),k=2.*PI/wl,s0=hu(ph,4)*6.2832,s1=hu(ph,5)*6.2832;vec2 l=vec2(p.x*c-p.y*sn,p.x*sn+p.y*c);F.ax=vec2(c,sn);
 vec2 q=l+wob*vec2(sin(k*l.y+.7*sin(k*.6*l.x+s1)+s0),sin(k*l.x+.7*sin(k*.6*l.y+s0)+s1));F.h=l;
 float J=floor(q.y/B.y),xo=stag*B.x*hu(hs(int(ph),int(J),0,3),1),I=floor((q.x+xo)/B.x);uint bh=hs(int(ph),int(I),int(J),4);vec2 o=vec2(I*B.x-xo,J*B.y),z=B,bq=q-o;vec2 bd=min(bq,B-bq);h=bh;
 for(int n=0;n<9;n++){if(z.x*z.y<area*exp2((hu(h,5)-.5)*2.*spread)*1.42)break;float cut=.5+jit*(hu(h,6)-.5);if(z.x*asp>z.y){float m=z.x*cut,k=clamp(m+jit*.7*(hu(h,16)-.5)*z.x*((q.y-o.y)/z.y-.5),z.x*.12,z.x*.88),v=q.x-o.x;q.x=o.x+(v<k?v*m/k:z.x-(z.x-v)*(z.x-m)/(z.x-k));if(q.x-o.x>m){o.x+=m;z.x-=m;h=hs(int(h),2,0,0);}else{z.x=m;h=hs(int(h),1,0,0);}}else{float m=z.y*cut,k=clamp(m+jit*.7*(hu(h,16)-.5)*z.y*((q.x-o.x)/z.x-.5),z.y*.12,z.y*.88),v=q.y-o.y;q.y=o.y+(v<k?v*m/k:z.y-(z.y-v)*(z.y-m)/(z.y-k));if(q.y-o.y>m){o.y+=m;z.y-=m;h=hs(int(h),2,0,0);}else{z.y=m;h=hs(int(h),1,0,0);}}}
 vec2 f=q-o,e=min(f,z-f);F.id=h;F.ph=ph;F.bh=bh;F.f=f;F.sz=z;F.ed=min(e.x,e.y);F.bd=min(min(bd.x,bd.y),pd);F.slot=int((h>>4)&15u);F.need=.30+.12*hu(h,7);F.yard=0.;F.pv=false;F.off=false;F.rr=0.;
 if(hu(h,8)<piv&&max(z.x,z.y)<1.3*min(z.x,z.y)){F.pv=true;F.rr=length(f-z*.5);F.off=F.rr>min(z.x,z.y)*.5-8.;}
 if(gPlan==2){if(hu(ph,10)<hsr){float R=gHr*(.55+.9*hu(ph,11)),dd=length(l)+26.*sin(l.x*.021+s0)*sin(l.y*.017+s1);F.yard=sat((R-dd)/(R*.25)+.5);}}
 else if(gPlan==1&&hu(bh,10)<hsr){vec2 hp=vec2(bq.x-B.x*(hu(bh,12)<.5?.27:.73),bq.y-gHr-gTW);if(max(abs(hp.x),abs(hp.y))<gHr){F.yard=1.;F.h=hp;}}
 return true;}
float cover1(float d,float w,float fp){return sat((.5*max(w,fp)-d)/fp+.5)*min(1.,w/fp);} // share of a pixel fp wide covered by a band of width w whose centre is d away
`;
