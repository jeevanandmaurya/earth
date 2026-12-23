// Ground. Units: metres relative to the camera; air and clouds in km from Earth's centre.
import { COMMON } from './common.js';
import { LIGHT } from './air.js';
export const TERRAIN_VS = COMMON + `
layout(location=0)in vec3 aGrid;layout(location=1)in vec4 iC;layout(location=2)in vec4 iI;layout(location=3)in vec3 iO;layout(location=4)in vec3 iB; // centre+layer, cell/morph/axis/hi, origin mod 1024, origin mod 262144
uniform sampler2DArray uPos;uniform mat4 uVP;uniform float uLog;uniform float uSea;uniform sampler2D uWave;uniform float uWaveH;
out vec3 vP;out vec3 vO;out vec3 vB;out vec3 vT;out float vW;flat out vec4 vI;
void main(){ivec2 g=ivec2(aGrid.xy);int L=int(iC.w+.5);vec4 p=texelFetch(uPos,ivec3(g,L),0);
 if(iI.y<1.){ivec2 o=g&1;if(o.x+o.y>0){vec4 q=.5*(texelFetch(uPos,ivec3(g-o,L),0)+texelFetch(uPos,ivec3(g+o,L),0));p=mix(q,p,iI.y);}}
 vec3 r=iC.xyz+p.xyz,up=normalize(uCam+r);vW=p.w;r-=up*(uSea>.5?p.w:0.);
 vO=iO+p.xyz-up*(uSea>.5?p.w:0.);vB=iB+p.xyz;int ax=int(iI.z);
 if(uSea>.5&&uWaveH>0.){float dd=length(r),k=smoothstep(900.,60.,dd)*smoothstep(.2,4.,-p.w);if(k>0.){vec2 q=ax==0?vO.yz:ax==1?vO.xz:vO.xy;float l=max(1.,log2(iI.x*8.));float h=textureLod(uWave,q/128.+uTime*vec2(.016,.011),l).b+.6*textureLod(uWave,q.yx/64.-uTime*vec2(.021,.017),l+1.).b-.8;r+=up*h*uWaveH*2.2*k;}}
 r-=up*aGrid.z*iI.x*7.;
 vP=r;vT=vec3((aGrid.xy*2.+.5)/129.,float(L));vI=iI;gl_Position=uVP*vec4(r,1.);if(uLog>.5)gl_Position=logz(gl_Position);}`;
export const TERRAIN_FS = COMMON + LIGHT + `
in vec3 vP;in vec3 vO;in vec3 vB;in vec3 vT;in float vW;flat in vec4 vI;out vec4 o;
uniform sampler2DArray uT0;uniform sampler2DArray uT1;uniform sampler2DArray uT2;uniform sampler2DArray uMatC;uniform sampler2DArray uMatN;
uniform sampler2D uSeaA;uniform sampler2D uSeaB;uniform sampler2D uJuly;uniform float uSeaMix;uniform sampler2D uNight;uniform sampler2D uTemp;uniform sampler2D uNoise;
uniform vec3 uAlb[8];uniform vec4 uSnow;uniform float uLapse;uniform float uDT;uniform float uPeople;uniform vec3 uCrop[4];uniform float uTreeFar;uniform vec2 uFall;uniform vec3 uRivS;
vec3 oct(vec2 e){vec3 v=vec3(e,1.-abs(e.x)-abs(e.y));if(v.z<0.)v.xy=(1.-abs(v.yx))*vec2(v.x>=0.?1.:-1.,v.y>=0.?1.:-1.);return normalize(v);}
vec2 pl(vec3 p,int a){return a==0?p.yz:a==1?p.xz:p.xy;}
vec3 un(vec2 d,int a,vec3 n){vec3 t=a==0?vec3(0,d):a==1?vec3(d.x,0,d.y):vec3(d,0);return t-n*dot(t,n);}
void mat(int l,vec2 q,float w,float fade,inout vec4 c,inout vec2 d){if(w<.02)return;float L=float(l);
 vec4 a=texture(uMatC,vec3(q/3.,L)),b=texture(uMatC,vec3(q.yx/29.+.37,L));vec3 m=uAlb[l];vec3 k=mix(vec3(1),lin(a.rgb)/m,fade)*mix(vec3(1),lin(b.rgb)/m,.55);
 float hw=w*(.35+a.a*1.3);c+=vec4(k*m,1.)*hw;d+=((texture(uMatN,vec3(q/3.,L)).rg-.5)*2.*fade+(texture(uMatN,vec3(q.yx/29.+.37,L)).gr-.5)*1.1)*hw;}
void main(){
 vec4 t0=texture(uT0,vT),t1=texture(uT1,vec3(((vT.xy*129.-.5)*2.+.5)/257.,vT.z)),t2=texture(uT2,vT);vec3 pe=uCam+vP,up=normalize(pe),n=oct(t0.xy*2.-1.),geo=n;float dist=length(vP);vec3 V=-vP/dist;
 vec2 g=geoUV(up);float lod=max(0.,log2(max(dist*uPix,vI.x)/9800.));
 vec3 sea=mix(textureLod(uSeaA,g,lod).rgb,textureLod(uSeaB,g,lod).rgb,uSeaMix),mac=sea;float urb0=t2.a;
 float hi=step(.2,t1.a),live=step(1.5,vI.w),paved=smoothstep(.40,.58,t1.a)*(1.-smoothstep(.72,.88,t1.a));if(hi>.5){vec3 J=textureLod(uJuly,g,1.2).rgb,h=lin(t1.rgb);vec3 S2=h;if(live>.5){vec3 rt=clamp((sea+.01)/(J+.01),.55,1.7);mac=pow(S2,vec3(1.06))*.80*mix(vec3(1),rt,.7*(1.-paved));}else mac=paved>.5?sea:mix(sea,sea*pow(clamp((h+.012)/(J+.012),.3,2.8),vec3(1.3)),smoothstep(60000.,6000.,vI.x));}
 mac=live>.5?mac:pow(mac,vec3(.93))*mix(1.45,1.2,smoothstep(3e5,3e6,dist));int ax=int(vI.z);vec2 q=pl(vO,ax),Q=pl(vB,ax);float px=dist*uPix;
 float sinl=up.z,alt=length(pe)-6378137.*(1.-.00335281*sinl*sinl),slope=1.-dot(n,up);
 float T=textureLod(uTemp,g,0.).r*128.-64.+uDT-uLapse*max(alt,0.)*.001;
 vec4 nz=texture(uNoise,q/512.),nb=texture(uNoise,Q/4096.),nc=texture(uNoise,Q/23000.);
 float fine=smoothstep(2600.,500.,dist),near=smoothstep(140.,18.,dist);
 // what is on the ground here
 float tree=t2.r,dry=t2.g,sand=t2.b,urb=t2.a,crop=t0.a,hold=.10*sat((T+2.)*.2)*(1.-dry*.7),rock=smoothstep(.11+hold,.27+hold,slope+(nz.r-.5)*.10+(nb.g-.5)*.05);
 float cold=smoothstep(3.,-6.,T+uSnow.z*0.),gravel=sat(cold*.0+smoothstep(.05,.12,slope)*.5+(nz.g-.55)*.8*dry);
 vec4 c=vec4(0);vec2 dn=vec2(0);vec3 col=mac;
 if(dist<30000.){
  float gr=(1.-dry)*(1.-sand),dg=dry*(1.-sand),li=tree*tree*.8;
  float lushy=sat(.5-(t0.z-.5)*-2.2);gr*=1.-li*.7;
  mat(0,q,gr*(.5+nz.b),near,c,dn);mat(1,q,dg*(.5+nz.r),near,c,dn);mat(2,q,li*(.4+nz.g),near,c,dn);mat(3,q,(.18+.5*dg)*smoothstep(.45,.75,nz.a),near,c,dn);
  mat(4,q,sand*1.4,near,c,dn);mat(6,q,gravel*(1.-sand),near,c,dn);
  vec4 cr=vec4(0);vec2 dr=vec2(0);if(rock>.02){vec3 aw=pow(abs(n),vec3(4.));aw/=aw.x+aw.y+aw.z;mat(5,vO.yz/2.5,aw.x,fine,cr,dr);mat(5,vO.xz/2.5,aw.y,fine,cr,dr);mat(5,vO.xy/2.5,aw.z,fine,cr,dr);cr/=max(cr.a,1e-3);cr.rgb*=mix(vec3(1),clamp(mac/max(dot(mac,vec3(.333)),.01),.5,1.8),.75);dr*=1.4;}
  c/=max(c.a,1e-3);dn=mix(dn,dr,rock);vec3 mc=mix(c.rgb,cr.rgb,rock),mean=mix(uAlb[0]*gr+uAlb[1]*dg+uAlb[2]*li+uAlb[4]*sand+uAlb[3]*.1,uAlb[5],rock)/max(mix(gr+dg+li+sand+.1,1.,rock),.05);
  float ml=dot(mac,vec3(.3,.6,.1)),k=live>.5?mix(.0,.5,smoothstep(1100.,120.,dist))*(1.-paved):mix(.18,.62,fine)*(1.-.35*sand);if(live>.5)rock*=smoothstep(2600.,600.,dist);vec3 tint=mac*mix(vec3(1),clamp(mc/max(mean,vec3(.01)),.3,2.4),smoothstep(live>.5?2500.:30000.,live>.5?300.:6000.,dist)*(1.-paved*.8));
  col=mix(tint,mc*mix(1.,clamp(ml/max(dot(mean,vec3(.3,.6,.1)),.02),.8,1.5),.6),k);
  if(live<.5)col*=mix(1.,.72+.56*nb.r,.55)*mix(1.,.86+.28*nc.g,.8);else if(paved>.01){col=mix(col,mac*(.86+.28*nz.a)*(.92+.16*texture(uMatC,vec3(q/2.,6.)).a),paved);dn*=1.-.85*paved;}
  if(live<.5)col=mix(col,mix(col,vec3(.23,.215,.2)*(.7+.6*nz.r),.55),rock*(1.-fine)*.7);
  col*=1.-(1.-smoothstep(.2,.5,t0.z))*.25; // hollows hold moisture
 }
 if(live<.5&&dist<600000.){float md=smoothstep(600000.,150000.,dist)*smoothstep(2500.,9000.,dist+3000.);vec4 nd=texture(uNoise,Q.yx/11000.+.2);float pa=smoothstep(.35,.65,nb.r*.5+nd.g*.5);float veg=sat((mac.g-mac.r)*12.+.5)*(1.-sand);col*=mix(1.,mix(.86+.28*nd.r,mix(1.28,.66,pa),.35+.5*veg),md);col=mix(col,col*mix(vec3(1.12,1.,.86),vec3(.88,1.04,.92),nb.g),md*.8);}
 // farmland patchwork
 float cf=crop*smoothstep(220000.,40000.,dist)*(1.-rock)*1.;if(cf>.02){vec2 r=mat2(.921,.390,-.390,.921)*Q+(nb.ba-.5)*60.;float row=floor(r.y/310.);float off=hash1(vec2(row,3.))*900.,wd=mix(210.,680.,hash1(vec2(row,7.)));vec2 id=vec2(floor((r.x+off)/wd),row),f=vec2(fract((r.x+off)/wd)*wd,fract(r.y/310.)*310.);vec2 h=hash2(id);
  float gS=sin((uSeaMix+h.y)*6.28);int k=int(h.x*3.99);vec3 fc=uCrop[k]*(.75+.5*h.y);float ed=min(min(f.x,wd-f.x),min(f.y,310.-f.y)),ln=smoothstep(4.+px,1.5,ed);
  float rows=h.y>.5?f.x:f.y;fc*=1.+.22*sin(rows*2.2)*smoothstep(.8,.15,px);fc=mix(fc,vec3(.05,.075,.025),ln*.75*smoothstep(12.,3.,px));float on=smoothstep(.28,.42,cf+h.x*.18);on*=1.-.9*smoothstep(.25,.6,tree);col=mix(col,fc*mix(vec3(1),clamp(mac/max(vec3(.09,.10,.04),mac*.4),.5,1.6),.5),on*.88);dn*=1.-on*.5;}
 // canopy seen from above, once single trees are too small to draw
 float cw=tree*smoothstep(uTreeFar*.45,uTreeFar*.9,dist)*(1.-rock*.8)*(1.-live);if(cw>.02&&dist<60000.){vec4 cn=texture(uMatN,vec3((q+(nb.rg-.5)*28.)/64.,3.)),c2=texture(uMatC,vec3((q+(nb.rg-.5)*28.)/64.,3.));float cover=smoothstep(.62-cw*.75,.74-cw*.7,c2.a*.6+nz.g*.4);vec4 c3=texture(uMatC,vec3((Q.yx+(nc.rg-.5)*900.)/341.,3.));vec3 cc=mix(mac*1.25,vec3(.034,.060,.018),.4)*(.35+.75*c2.a+.7*smoothstep(.2,.8,c3.a))*(.75+.5*nb.g)*mix(vec3(1),vec3(1.25,1.1,.8),nb.r*nz.b);float fl=(up.z>0.?uFall.x:uFall.y)*smoothstep(.40,.60,abs(up.z))*smoothstep(-6.,3.,T)*smoothstep(20.,13.,T)*.8;cc=mix(cc,cc.g*mix(vec3(2.6,1.25,.25),vec3(3.2,.85,.2),smoothstep(.4,.6,nz.g+(c2.a-.5)*.4)),fl);col=mix(col,cc,cover*smoothstep(60000.,20000.,dist)*.9);dn=mix(dn,(cn.rg-.5)*3.2+(texture(uMatN,vec3(q.yx/256.+.3,3.)).gr-.5)*2.6,cover*smoothstep(14000.,3000.,dist));}
 // towns
 if(urb>.02&&dist<500000.){{float ur=texture(uNoise,Q/2300.).a;vec3 tc=mix(col,vec3(.17,.16,.148),.30+.35*ur)*(.72+.3*nz.a+.35*ur);col=mix(col,tc,smoothstep(.15,.7,urb)*mix(.8,.45,smoothstep(15000.,90000.,dist))*smoothstep(500000.,200000.,dist));}}
 if(live<.5&&paved>.01){col=mix(col,lin(t1.rgb)*(.86+.28*nz.r),paved);dn*=1.-.8*paved;rock*=1.-paved;}
 // rivers too thin for their own geometry
 float riv=hi*smoothstep(.76,.94,t1.a);
 // season: snow line follows the month's temperature at this height
 float sn=smoothstep(uSnow.y,uSnow.x,T+(nb.r-.5)*3.+(nz.r-.5)*1.5+(t0.z-.5)*-5.)*smoothstep(uSnow.w,uSnow.w*.55,slope*1.6+(nz.b-.5)*.25);
 float bright=dot(mac,vec3(.33));sn=max(sn,smoothstep(.5,.8,bright)*smoothstep(4.,-2.,T));sn*=1.-.45*tree*(1.-near);
 if(sn>.01){vec3 sc=uAlb[7]*(.86+.14*texture(uMatC,vec3(q/40.,7.)).a);col=mix(col,sc,sn);dn=mix(dn,(texture(uMatN,vec3(q/9.,7.)).rg-.5)*.8,sn*.8);}
 float wet=riv*(1.-sn);col=mix(col,uRivS*.5+min(mac,vec3(.09))*.45,wet);
 // sea floor shows through shallow water only
 n=normalize(n+un(dn,ax,n)*mix(.9,.35,smoothstep(0.,4000.,dist))*(1.-wet));
 float mu=dot(up,uSun),r=RE+max(alt,0.)*.001;vec3 L=sunLight(r,mu)*cloudShade(up,mu);float nl=dot(n,uSun),sh=nl>0.&&mu>-.05?shadow(vP,geo):0.;
 float ao=sat(.62+.38*smoothstep(.15,.55,t0.z)+0.)*(.8+.2*dot(n,up));
 vec3 lit=L*max(nl,0.)*sh*3.1+skyAmbient(mu)*ao*3.1*(.75+.25*dot(n,up))+L*.10*max(mu,0.)*(1.-dot(n,up)); // sun + sky + bounce
 float ml=max(dot(n,uMoon),0.)*uMoonLit*smoothstep(.02,-.1,mu);lit+=vec3(.006,.0075,.010)*ml;
 vec3 res=col*lit;
 if(wet>.01){float wf=smoothstep(3.,.1,px);vec2 rp=((textureLod(uNoise,q/19.+uTime*.004,log2(max(px*26.,1.))).rg-.5)+(textureLod(uNoise,q.yx/7.-uTime*.007,log2(max(px*70.,1.))).ba-.5)*.6)*wf;vec3 wn=normalize(up+un(rp*.16,ax,up)),H=normalize(V+uSun);float F=.02+.98*pow(1.-max(dot(V,wn),0.),5.);vec3 sky=skyAmbient(mu)*vec3(1.5,1.75,2.05);res=mix(res,res*(1.-F)+sky*F*mix(1.,.55,cloudShade(up,mu)<.7?1.:0.)+L*pow(max(dot(wn,H),0.),mix(900.,140.,wf))*mix(2.,6.,1.-wf)*sh,wet);}
 // people at night
 float nt=smoothstep(.03,-.12,mu);if(nt>0.){vec3 nl2=textureLod(uNight,g,max(0.,lod)).rgb;float li=max(nl2.r-.02,0.);float pat=1.;if(dist<200000.){if(vI.x<30.){float as=paved;vec2 lp=mod(Q,34.)-17.;pat=.012+as*(.05+.55*exp(-dot(lp,lp)*.010));}else pat=mix(.35+1.6*nb.g*nc.r*2.,1.,smoothstep(40000.,200000.,dist));}res+=vec3(1.,.62,.28)*pow(li,1.35)*1.5*pat*nt*uPeople*(1.-wet);}
 o=vec4(res,1.);}`;
