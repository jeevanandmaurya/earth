// All GLSL. Units: terrain and plants in metres relative to the camera, air and clouds in km from Earth's centre.
export const COMMON = `
const float PI=3.14159265;const float RE=6371.0;const float FC=${(2 / Math.log2(1e9 + 1)).toFixed(9)};
uniform vec3 uCam;      // camera, metres, Earth-centred (float is enough for directions)
uniform vec3 uSun;uniform vec3 uMoon;uniform float uMoonLit;uniform float uTime;uniform float uPix;
float sat(float x){return clamp(x,0.,1.);} vec3 sat3(vec3 x){return clamp(x,0.,1.);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float hash1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 hash2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec2 geoUV(vec3 d){return vec2(atan(d.y,d.x)/(2.*PI)+.5,acos(clamp(d.z,-1.,1.))/PI);}
vec4 logz(vec4 p){p.z=(log2(max(1e-6,1.+p.w))*FC-1.)*p.w;return p;}
float unlogz(float d){return exp2(d*2./FC)-1.;}
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
`;
export const AIR = `
uniform sampler2D uTrans;uniform vec3 uRay;uniform vec2 uMie;uniform vec3 uOzone;uniform vec4 uAirH; // rayleigh H, mie H, ozone centre, ozone half width
const float RT=6471.0;
vec2 ray2(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c;if(h<0.)return vec2(1e9,-1e9);h=sqrt(h);return vec2(-b-h,-b+h);}
vec3 airDensity(float h){return vec3(exp(-h/uAirH.x),exp(-h/uAirH.y),max(0.,1.-abs(h-uAirH.z)/uAirH.w));}
vec3 extinct(vec3 k){return uRay*k.x+vec3(uMie.x+uMie.y)*k.y+uOzone*k.z;}
vec3 sunLight(float r,float mu){float h=sat((r-RE)/(RT-RE)),hor=-sqrt(max(0.,1.-(RE*RE)/(r*r)));return texture(uTrans,vec2(sat((mu-hor)/(1.-hor)),sqrt(h))).rgb*smoothstep(-.012,.004,mu-hor);}
float phaseR(float c){return .0596831*(1.+c*c);} float phaseM(float c,float g){float k=1.-g*g;return .0795775*k*(1.+c*c)*1.5/((2.+g*g)*pow(max(1.+g*g-2.*g*c,1e-4),1.5));}
vec3 skyAmbient(float mu){float d=smoothstep(-.14,.35,mu);return mix(vec3(.0009,.0013,.0022),vec3(.128,.160,.212),d*d)+vec3(.05,.022,.012)*smoothstep(-.12,.02,mu)*smoothstep(.3,.02,mu);}
`;
export const FULL = `out vec2 vUV;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vUV=p;gl_Position=vec4(p*2.-1.,0.,1.);}`;
export const TRANS_FS = COMMON + AIR + `in vec2 vUV;out vec4 o;void main(){float r=RE+vUV.y*vUV.y*(RT-RE),hor=-sqrt(max(0.,1.-(RE*RE)/(r*r))),mu=mix(hor,1.,vUV.x);vec3 p=vec3(0,0,r),d=vec3(sqrt(max(0.,1.-mu*mu)),0,mu);float t=ray2(p,d,RT).y/40.;vec3 s=vec3(0);for(int i=0;i<40;i++)s+=extinct(airDensity(max(0.,length(p+d*(float(i)+.5)*t)-RE)))*t;o=vec4(exp(-s),1);}`;

// ---------------------------------------------------------------- weather: a pure function of place and time
export const WEATHER_FS = COMMON + `
in vec2 vUV;out vec4 o;uniform float uDay;uniform float uDec;uniform vec4 uBelt[5];uniform vec3 uWind;uniform vec4 uCyc[18];uniform vec4 uCyc2[18];uniform float uTwist;uniform sampler2D uTemp;uniform sampler2D uDry;
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.07+7.3;a*=.52;}return s/.97;}
vec3 rot(vec3 d,float a){float c=cos(a),s=sin(a);return vec3(d.x*c-d.y*s,d.x*s+d.y*c,d.z);}
vec3 rotAx(vec3 v,vec3 k,float a){float c=cos(a),s=sin(a);return v*c+cross(k,v)*s+k*dot(k,v)*(1.-c);}
vec2 field(vec3 d,float seed){ // x cover, y streaks
 vec3 q=d*3.1+seed*3.7;vec3 w=vec3(fbm(q+vec3(0,3,1)),fbm(q+vec3(5,1,2)),fbm(q+vec3(2,7,4)))-.5;
 vec3 r=d*vec3(5.2,5.2,7.6)+w*2.4+seed*11.;float a=fbm(r),b=fbm(r*3.1+w*4.);return vec2(a*.66+b*.34,fbm(d*vec3(4.,4.,15.)+w*3.5+seed*5.));}
void main(){
 float lon=(vUV.x-.5)*2.*PI,colat=vUV.y*PI,lat=90.-degrees(colat);vec3 d=vec3(sin(colat)*cos(lon),sin(colat)*sin(lon),cos(colat));
 float al=abs(lat),u=mix(uWind.x,uWind.y,smoothstep(22.,42.,al));u=mix(u,uWind.z,smoothstep(62.,74.,al)); // m/s, eastward
 vec3 e=d;float storm=0.,arms=0.;
 for(int i=0;i<18;i++){vec4 c=uCyc[i];float x=acos(clamp(dot(d,c.xyz),-1.,1.))/c.w;if(x<1.){float s=uCyc2[i].x,k=(1.-x)*(1.-x);e=rotAx(e,c.xyz,-uCyc2[i].y*uTwist*k*s);
   vec3 t=normalize(cross(vec3(0,0,1),c.xyz)),b=cross(c.xyz,t);float an=atan(dot(d,b),dot(d,t))*uCyc2[i].y,sp=an+log(x+.06)*2.4+uCyc2[i].z;float arm=pow(.5+.5*cos(sp),2.2)*smoothstep(1.,.55,x)*smoothstep(.02,.16,x);arms=max(arms,arm*s);storm=max(storm,s*smoothstep(.34,.0,x)*.8);}}
 float per=5.,ph=uDay/per,ang=u*86400.*per/(6.371e6*max(.28,cos(radians(lat))));
 float f0=fract(ph),f1=fract(ph+.5),k0=floor(ph),k1=floor(ph+.5);vec2 a=field(rot(e,-ang*(f0-.5)),mod(k0,97.)),b=field(rot(e,-ang*(f1-.5)),mod(k1,97.)+41.);
 float w=abs(f0*2.-1.);vec2 f=mix(a,b,w);f.x=(f.x-.5)/sqrt(w*w+(1.-w)*(1.-w))+.5; // keep contrast while cross-fading
 float bias=0.;for(int i=0;i<5;i++){float c=uBelt[i].x+uBelt[i].w*uDec/23.44,z=(lat-c)/uBelt[i].y;bias+=uBelt[i].z*exp(-z*z);}
 vec2 dr=texture(uDry,vUV).rg; // r dryness over land, g land
 float conv=dr.g*(1.-dr.r)*.05;bias+=-.16*dr.r*dr.g+conv;
 float cov=smoothstep(.34,.86,f.x+bias*.55+arms*.30+storm*.28);
 float tall=sat(smoothstep(12.,0.,abs(lat-uDec*.35))*.75+storm*.6+arms*.35+f.x*.4-.1);
 float cir=smoothstep(.5,.85,f.y+bias*.25+arms*.12)*.7;
 float rain=smoothstep(.72,1.,cov)*smoothstep(.62,.86,f.x+arms*.3+storm*.3);
 o=vec4(cov,tall,rain,cir);}`;

// ---------------------------------------------------------------- terrain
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
export const LIGHT = AIR + `
uniform sampler2D uWeather;uniform highp sampler2DShadow uSh0;uniform highp sampler2DShadow uSh1;uniform highp sampler2DShadow uSh2;uniform mat4 uShM[3];uniform float uShOn;uniform float uCloudOn;
float sh1(highp sampler2DShadow s,vec3 q){float t=1./float(textureSize(s,0).x),a=0.;a+=texture(s,q+vec3(-.6,-.6,0)*t);a+=texture(s,q+vec3(.6,-.6,0)*t);a+=texture(s,q+vec3(-.6,.6,0)*t);a+=texture(s,q+vec3(.6,.6,0)*t);return a*.25;}
float shadow(vec3 P,vec3 n){if(uShOn<.5)return 1.;for(int i=0;i<3;i++){float sc=1./length(vec3(uShM[i][0][0],uShM[i][1][0],uShM[i][2][0]));vec3 q=(uShM[i]*vec4(P+n*sc*.0035,1.)).xyz*.5+.5;vec2 m=abs(q.xy-.5);if(max(m.x,m.y)<.485&&q.z<1.&&q.z>0.){q.z-=.0006;float s=i==0?sh1(uSh0,q):i==1?sh1(uSh1,q):sh1(uSh2,q);return i==2?mix(s,1.,smoothstep(.4,.485,max(m.x,m.y))):s;}}return 1.;}
float cloudShade(vec3 up,float mu){if(uCloudOn<.5)return 1.;vec3 d=normalize(up+uSun*(.0005/max(mu,.12)));vec4 w=textureLod(uWeather,geoUV(d),0.);return mix(1.,.35,smoothstep(.25,.85,w.r));}
`;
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

// ---------------------------------------------------------------- water
export const WATER_FS = COMMON + LIGHT + `
in vec3 vP;in vec3 vO;in vec3 vB;in vec3 vT;in float vW;flat in vec4 vI;out vec4 o;
uniform sampler2DArray uT1;uniform sampler2D uWave;uniform sampler2D uTemp;uniform sampler2D uNoise;uniform sampler2D uSky;uniform vec3 uAbs;uniform vec3 uScat;uniform vec3 uRivA;uniform vec3 uRivS;uniform vec4 uIce;uniform vec3 uIceC;uniform float uDT;uniform float uWaveH;uniform sampler2D uNight;uniform vec3 uCU;uniform vec3 uCS;uniform vec3 uCR;uniform float uAltK;
vec2 pl(vec3 p,int a){return a==0?p.yz:a==1?p.xz:p.xy;}
vec3 un(vec2 d,int a,vec3 n){vec3 t=a==0?vec3(0,d):a==1?vec3(d.x,0,d.y):vec3(d,0);return t-n*dot(t,n);}
void main(){float dep=-vW;if(dep<=0.)discard;vec3 pe=uCam+vP,up=normalize(pe);float dist=length(vP);vec3 V=-vP/dist;int ax=int(vI.z);vec2 q=pl(vO,ax),Q=pl(vB,ax),g=geoUV(up);float px=dist*uPix;
 float mu=dot(up,uSun);vec4 w=texture(uWeather,g);float wind=.45+.9*w.r+.5*w.b;
 vec2 d1=texture(uWave,q/128.+uTime*vec2(.016,.011)).rg-.5,d2=texture(uWave,vec2(q.x+2.*q.y,2.*q.x-q.y)/128.-uTime*vec2(.021,.017)).gr-.5,d3=texture(uWave,vec2(2.*q.x-q.y,q.x+2.*q.y)/32.+uTime*vec2(-.06,.045)).rg-.5,d4=texture(uWave,Q/1024.+uTime*vec2(.004,.003)).rg-.5;
 float f1=smoothstep(22.,2.,px),f3=smoothstep(.5,.05,px);vec2 dd=(d1*1.0+d2*.8)*f1+d3*.75*f3+d4*.5*smoothstep(400.,30.,px);float amp=.42*wind*smoothstep(0.,3.,dep)*(1.-.7*step(.5,vI.w)*step(.75,texture(uT1,vT).a));
 vec3 n=normalize(up+un(dd*amp,ax,up));float rough=.0025+.010*wind*(1.-f3)+.030*wind*(1.-f1);
 vec3 L=sunLight(RE+.001,mu)*cloudShade(up,mu)*(dist<40000.?shadow(vP,up):1.);
 float nv=max(dot(n,V),.02),F=.02+.98*pow(1.-nv,5.);F*=mix(1.,.55,smoothstep(1000.,60000.,dist));
 vec3 R=reflect(-V,n);R=normalize(R+up*max(0.,.04-dot(R,up)));vec3 sky;
 if(uAltK<60.){float el=dot(R,uCU),az=atan(dot(R,uCR),dot(R,uCS));sky=textureLod(uSky,vec2(abs(az)/PI,sqrt(sat(el))),0.).rgb;}else sky=skyAmbient(mu)*1.6;
 sky=mix(sky,skyAmbient(mu)*2.2*(w.r*.6+.7),smoothstep(.2,.8,w.r)*.6*uCloudOn);
 vec3 H=normalize(V+uSun);float nh=max(dot(n,H),0.),a2=rough,D=a2/(PI*pow(nh*nh*(a2-1.)+1.,2.));vec3 spec=L*D*.25*F*8.*step(0.,mu+.02)/max(.25,nv+max(dot(n,uSun),0.));spec=min(spec,vec3(40.));
 vec3 bot=vI.w>.5?lin(texture(uT1,vec3(((vT.xy*129.-.5)*2.+.5)/257.,vT.z)).rgb):vec3(.2,.2,.15);bot=mix(mix(vec3(.07,.075,.06),vec3(.36,.31,.22),smoothstep(17.,26.,textureLod(uTemp,g,0.).r*128.-64.)),bot*1.2,.55)*(.75+.5*texture(uNoise,q/90.).r);
 vec4 t1=texture(uT1,vec3(((vT.xy*129.-.5)*2.+.5)/257.,vT.z));float rv=step(.5,vI.w)*smoothstep(.72,.9,t1.a);float path=dep*(1.+1./max(.35,nv));vec3 tr=exp(-mix(uAbs,uRivA,rv)*path);float cau=1.+.5*(texture(uWave,q/9.+uTime*.05).b-.5)*2.*smoothstep(8.,1.,dep)*f3;
 vec3 turb=mix(mix(uScat,vec3(.022,.048,.042),.55*smoothstep(35.,2.,dep)),uRivS*.75,rv);vec3 irr=L*max(mu,0.)*3.1+skyAmbient(mu)*3.1;vec3 body=turb*(1.-tr)*1.5+bot*tr*cau;
 float crest=max(0.,(texture(uWave,q/128.+uTime*vec2(.016,.011)).b*.6+texture(uWave,q.yx/64.-uTime*vec2(.021,.017)).b*.4)-.64);float foam=(1.-rv)*smoothstep(.02,.16,crest*wind)*f1*.6*texture(uNoise,q/7.).r*smoothstep(4.,30.,dep);
 float sw=dep+1.1*sin(uTime*.55+texture(uNoise,q/240.).r*9.)*.35;foam=max(foam,smoothstep(.55,.08,sw)*smoothstep(.35,.6,texture(uNoise,q/11.+uTime*.012).g)*.85*smoothstep(8.,1.,px)*(1.-rv));
 body=mix(body,vec3(.72),foam);vec3 c=body*irr*(1.-F*.9)+sky*F+spec*(1.-foam);
 float T=textureLod(uTemp,g,0.).r*128.-64.+uDT;float ic=smoothstep(uIce.y,uIce.x,T);if(ic>.0){vec4 nz=texture(uNoise,Q/(uIce.z*9.)),nb=texture(uNoise,Q/90000.);float fl=texture(uNoise,Q/uIce.z).a;float m=smoothstep(1.02-ic*1.1,1.10-ic*1.1,nz.g*.45+nb.r*.4+fl*.15);float crack=smoothstep(.02,.06,abs(nz.b-.5)+(ic-.75)*.12);m*=mix(crack,1.,smoothstep(300.,3000.,px)*.6);c=mix(c,uIceC*(.85+.3*nz.r)*irr*.95,m);}
 float ml=pow(max(dot(n,normalize(V+uMoon)),0.),90.)*uMoonLit*smoothstep(.02,-.1,mu);c+=vec3(.006,.0075,.01)*(ml*2.+.05);
 o=vec4(c,mix(1.,smoothstep(.0,.55,dep),smoothstep(3000.,500.,dist)));}`;

// ---------------------------------------------------------------- plants, buildings
export const PLANT_VS = COMMON + `
layout(location=0)in vec3 aPos;layout(location=1)in vec3 aNor;layout(location=2)in vec3 aUV;layout(location=3)in vec4 iP;layout(location=4)in vec4 iR; // pos+scale, yaw, tint, material rnd, fade
uniform mat4 uVP;uniform float uLog;uniform vec3 uUp;uniform vec3 uEast;uniform vec3 uNorth;uniform float uWindK;uniform vec3 uBase;
out vec3 vP;out vec3 vN;out vec3 vUV;flat out vec4 vR;out float vH;
void main(){float c=cos(iR.x),s=sin(iR.x);vec3 p=vec3(aPos.x*c-aPos.y*s,aPos.x*s+aPos.y*c,aPos.z)*iP.w;vec3 n=vec3(aNor.x*c-aNor.y*s,aNor.x*s+aNor.y*c,aNor.z);
 float sw=(sin(uTime*1.3+iP.x*.13+iP.y*.17)+.5*sin(uTime*3.1+iP.y*.4+p.z))*uWindK*(aUV.z>.5?1.:.25)*aPos.z*aPos.z*iP.w*.018;p.x+=sw;p.y+=sw*.5;
 vec3 r=uBase+iP.xyz+uEast*p.x+uNorth*p.y+uUp*p.z;vP=r;vN=normalize(uEast*n.x+uNorth*n.y+uUp*n.z);vUV=aUV;vR=iR;vH=aPos.z;gl_Position=uVP*vec4(r,1.);if(uLog>.5)gl_Position=logz(gl_Position);}`;
export const PLANT_FS = COMMON + LIGHT + `
in vec3 vP;in vec3 vN;in vec3 vUV;flat in vec4 vR;in float vH;out vec4 o;uniform sampler2D uLeaf;uniform sampler2D uBark;uniform vec3 uLeafC;uniform vec3 uBarkC;uniform float uBare;uniform float uDepthOnly;uniform vec3 uUp;uniform float uSnowT;uniform float uBake;uniform vec2 uRange;uniform vec3 uDryC;
void main(){vec3 n=normalize(vN);bool leaf=vUV.z>.5;vec3 c;float dist=length(vP);
 if(uBake<.5){float k=hash1(gl_FragCoord.xy+vR.z*97.);if(smoothstep(uRange.x,uRange.y,dist)>k||(leaf&&smoothstep(6.,2.5,dist)>k&&uRange.y>40.))discard;}
 if(leaf){vec4 t=texture(uLeaf,vUV.xy);if(t.a<.45||fract(vUV.z*7.13+vR.z)<uBare)discard;c=mix(uLeafC,uDryC,vR.w)*lin(t.rgb)*7.6*(.75+.5*vR.y);}
 else{vec4 t=texture(uBark,vUV.xy);c=uBarkC*lin(t.rgb)*4.6;n=normalize(n+(t.a-.5)*.7*vec3(1,-1,1));}
 if(uDepthOnly>.5){o=vec4(1);return;}
 if(uBake>.5){o=vec4(pow(c,vec3(1./2.2)),1.);return;}
 if(!gl_FrontFacing)n=-n;float mu=dot(uUp,uSun);float sn=uSnowT*smoothstep(.1,.6,n.z*0.+dot(n,uUp))*.85;c=mix(c,vec3(.8,.84,.9),sn);
 vec3 L=sunLight(RE+.05,mu)*cloudShade(uUp,mu)*shadow(vP,n);vec3 V=normalize(-vP);float nl=dot(n,uSun),wrap=leaf?sat(nl*.6+.4):max(nl,0.);
 float tr=leaf?pow(sat(dot(-V,uSun)),3.)*.9*sat(.6-nl*.4):0.;float ao=leaf?mix(.68,1.,sat(vH*1.1)):.85;
 o=vec4(c*(L*(wrap+0.)*3.1*mix(.55,1.,ao)+skyAmbient(mu)*3.1*1.7*ao*(.7+.3*dot(n,uUp)))+c*vec3(1.3,1.35,.6)*(tr*1.5+.12*wrap)*L+c*vec3(.006,.0075,.01)*uMoonLit*smoothstep(.02,-.1,mu),1.);}`;
export const IMP_VS = COMMON + `
layout(location=0)in vec2 aQ;layout(location=3)in vec4 iP;layout(location=4)in vec4 iR;uniform mat4 uVP;uniform float uLog;uniform vec3 uUp;uniform vec3 uEast;uniform vec3 uNorth;uniform vec3 uBase;uniform vec3 uFace;uniform float uShadowPass;
out vec2 vQ;out vec3 vP;flat out vec4 vR;flat out float vS;out vec3 vRt;
void main(){vec3 b=uBase+iP.xyz;vec3 to=uShadowPass>.5?uSun:normalize(-b);vec3 rt=normalize(cross(uUp,to));vec3 r=b+rt*aQ.x*iP.w*.62+uUp*(aQ.y*1.10-.04)*iP.w;
 float az=atan(dot(to,uNorth),dot(to,uEast))-iR.x;vS=floor(fract(az/(2.*PI))*8.);vQ=vec2(aQ.x*.5+.5,aQ.y);vP=r;vR=iR;vRt=rt;gl_Position=uVP*vec4(r,1.);if(uLog>.5)gl_Position=logz(gl_Position);}`;
export const IMP_FS = COMMON + LIGHT + `
in vec2 vQ;in vec3 vP;flat in vec4 vR;flat in float vS;in vec3 vRt;out vec4 o;uniform sampler2D uAtlas;uniform float uRow;uniform float uRows;uniform vec3 uUp;uniform float uDepthOnly;uniform float uSnowT;uniform vec4 uRange;uniform vec3 uTint;uniform float uBare;
void main(){float dist=length(vP);float k=hash1(gl_FragCoord.xy+vR.z*97.);if(uDepthOnly<.5&&(smoothstep(uRange.x,uRange.y,dist)<k||smoothstep(uRange.z,uRange.w,dist)>k))discard;
 vec2 u=vec2((vS+clamp(vQ.x,.01,.99))/8.,(uRow+clamp(vQ.y,.01,.99))/uRows);vec4 t=texture(uAtlas,u);if(t.a<.38)discard;bool lf=t.g>t.r*1.04;if(lf&&hash1(floor(vQ*vec2(40.,48.))+vR.z*51.)<uBare*.93)discard;if(uDepthOnly>.5){o=vec4(1);return;}
 vec3 c=lin(t.rgb/max(t.a,.3))*(.6+.4*vR.y);if(lf)c*=uTint;c=mix(c,vec3(.75,.8,.86),uSnowT*smoothstep(.3,.9,vQ.y)*.6);vec3 V=normalize(-vP);vec3 n=normalize(vRt*(vQ.x-.5)*1.7+uUp*(vQ.y*1.3-.35)+V*.7);
 float mu=dot(uUp,uSun);vec3 L=sunLight(RE+.05,mu)*cloudShade(uUp,mu)*shadow(vP,uUp);o=vec4(c*(L*sat(dot(n,uSun)*.6+.4)*3.1*mix(.6,1.,vQ.y)+skyAmbient(mu)*3.1*mix(.35,1.,vQ.y)),1.);}`;
export const BOX_FS = COMMON + LIGHT + `
in vec3 vP;in vec3 vN;in vec3 vUV;flat in vec4 vR;in float vH;out vec4 o;uniform vec3 uWall[5];uniform vec3 uRoof[3];uniform float uDepthOnly;uniform vec3 uUp;uniform float uSnowT;uniform vec2 uRange;uniform float uStorey;
void main(){if(uDepthOnly>.5){o=vec4(1);return;}if(uRange.y<length(vP))discard;vec3 n=normalize(vN);float top=dot(n,uUp),px=length(vP)*uPix;vec3 c;float glow=0.;float mu=dot(uUp,uSun);
 if(top>.3){c=uRoof[int(vR.z*2.99)]*(.8+.4*hash1(floor(vUV.xy)));c=mix(c,vec3(.8,.84,.9),uSnowT);}
 else{c=uWall[int(vR.z*4.99)]*(.85+.3*vR.y);vec2 w=vec2(vUV.x/2.6,vUV.y/uStorey),f=fract(w),id=floor(w);float win=step(.3,f.x)*step(f.x,.7)*step(.3,f.y)*step(f.y,.74);float fr=step(.26,f.x)*step(f.x,.74)*step(.26,f.y)*step(f.y,.78)-win;c*=1.+.35*fr*smoothstep(.3,.05,px);win=mix(win,.18,smoothstep(.4,1.6,px));float h=hash1(id+vR.z*311.);c=mix(c,vec3(.03,.04,.05),win*.85);glow=win*step(.52,h)*(.4+h);glow=mix(glow,.12,smoothstep(.6,2.5,px));}
 vec3 L=sunLight(RE+.05,mu)*cloudShade(uUp,mu)*shadow(vP,n);float nt=smoothstep(.04,-.06,mu);o=vec4(c*(L*max(dot(n,uSun),0.)*3.1+skyAmbient(mu)*3.1*(.7+.3*top))+vec3(1.,.66,.32)*glow*nt*.09,1.);}`;

// ---------------------------------------------------------------- clouds (half resolution)
export const CLOUD_FS = COMMON + AIR + `
in vec2 vUV;layout(location=0)out vec4 o;layout(location=1)out vec4 o2;uniform sampler2D uDepth;uniform sampler2D uWeather;uniform sampler3D uN3;uniform mat4 uInv;uniform vec3 uCK;uniform vec4 uLayer;uniform float uSteps;uniform float uFrame;uniform vec3 uViewZ;uniform float uDay;
float gFoot;float lodK(float per){return max(0.,log2(gFoot*64./per));}
float dens(vec3 p,float det,out float h){float r=length(p);h=(r-RE-uLayer.x)/(uLayer.y-uLayer.x);if(h<0.||h>1.)return 0.;vec4 w=textureLod(uWeather,geoUV(p/r),0.);if(w.r<.02)return 0.;
 vec3 m=p+vec3(uDay*160.,uDay*70.,0.);float big=textureLod(uN3,m/420.,lodK(420.)).r,mid=textureLod(uN3,m/74.,lodK(74.)).r;float top=mix(.22,1.,w.g*w.g)*mix(.6,1.,big),prof=smoothstep(0.,.08,h)*smoothstep(top,top*.45,h);
 float s=textureLod(uN3,m/17.,lodK(17.)).r,n=big*.38+mid*.37+s*.25,c=w.r*.86;float d=sat((n*mix(.55,1.,prof)*prof-(1.-c))/max(c,.05));float far=smoothstep(2.5,14.,gFoot);if(far>0.)d=mix(d,pow(smoothstep(.10,1.,w.r),2.)*prof*(.25+.75*smoothstep(.25,.75,mix(big,mid,.5)))*.22,far);if(d>0.&&det>0.){float e=textureLod(uN3,m/3.1,0.).g;d=sat((d-(1.-e)*.32*det)/(1.-.32*det));}return mix(min(1.,d*2.4)*(.3+.7*c),d,far);}
void main(){vec4 v=uInv*vec4(vUV*2.-1.,-1.,1.);vec3 d=normalize(v.xyz);float z=unlogz(textureLod(uDepth,vUV,0.).r),tg=z>5e8?1e9:z*.001/max(.05,dot(d,uViewZ));
 float r0=length(uCK);if(r0>RE+90.)tg=1e9;vec2 a=ray2(uCK,d,RE+uLayer.x),b=ray2(uCK,d,RE+uLayer.y);o=vec4(0,0,0,1);o2=vec4(65000.);if(b.y<0.)return;float t0,t1;
 if(r0>RE+uLayer.y){t0=b.x;t1=a.x<1e8?a.x:b.y;}else if(r0<RE+uLayer.x){t0=a.y;t1=b.y;}else{t0=0.;t1=a.x>0.&&a.x<1e8?a.x:b.y;}
 t0=max(t0,0.);t1=min(min(t1,tg),t0+260.);if(t1<=t0||t0>9000.&&r0<RE+80.)return;
 float N=uSteps;float ln=t1-t0;float dt=ln/N;float j=mix(ign(gl_FragCoord.xy+mod(uFrame,8.)*5.588),.5,smoothstep(150.,900.,t0));float det=smoothstep(160.,25.,t0),T=1.,h,tc=0.,ts=0.;vec3 C=vec3(0);
 float cs=dot(d,uSun);float ph=mix(phaseM(cs,.55)*.75+phaseM(cs,-.25)*.35+.02,.0795,.35);vec3 um=normalize(uCK+d*(t0+ln*.5));float mu=dot(um,uSun);vec3 sl=sunLight(RE+uLayer.y*.6,mu),am=skyAmbient(mu);
 for(float i=0.;i<N;i++){float t=t0+(i+j)*dt;gFoot=max(t*uPix*2.5,min(dt*.35,2.));vec3 p=uCK+d*t;float x=dens(p,det,h);if(x>.004){float od=0.,hh;od+=dens(p+uSun*.35,0.,hh)*.5;od+=dens(p+uSun*1.1,0.,hh)*1.0;od+=dens(p+uSun*2.6,0.,hh)*1.8;od*=uLayer.z*.55;
   float ext=x*uLayer.z*dt*.62,st=1.-exp(-ext);float ms=exp(-od)+.42*exp(-od*.22)+.16*exp(-od*.05);vec3 S=sl*ms*(ph*7.+.42)*(1.-.35*exp(-x*7.))+am*(.9+1.1*h);C+=T*st*S;ts+=T*st*t;tc+=T*st;T*=1.-st;if(T<.02)break;}}
 // high ice cloud, one thin sheet
 vec2 c=ray2(uCK,d,RE+10.5);float tt=r0>RE+10.5?c.x:c.y;if(tt>0.&&tt<1e8&&tt<tg){vec3 p=uCK+d*tt;vec4 w=textureLod(uWeather,geoUV(normalize(p)),0.);float s=textureLod(uN3,(p+vec3(uDay*300.,0,0))/vec3(90.,130.,60.),max(0.,log2(tt*uPix*2.5))).r,s2=textureLod(uN3,p/vec3(16.,26.,12.),max(0.,log2(tt*uPix*13.))).r;float k=w.a*smoothstep(.35,.85,s*.7+s2*.4)*.42/max(.3,abs(dot(d,normalize(p)))+.2);k=sat(k)*.8;float q=r0>RE+10.5?1.:T;C=mix(C,vec3(0),r0>RE+10.5?k:0.)+q*k*(sl*(ph*6.+.5)+am*1.4);T*=1.-k;ts+=k*tt*q;tc+=k*q;}
 T=T<.02?0.:T;o=vec4(C,T);o2=vec4(tc>0.?ts/tc:65000.);}`;

// ---------------------------------------------------------------- sky + aerial perspective + stars
export const SKYFN = `
vec3 scatter(vec3 o,vec3 d,float t0,float t1,int N,float tc,float ct,out vec3 T){float cs=dot(d,uSun),pr=phaseR(cs),pm=phaseM(cs,.8);vec3 S=vec3(0);T=vec3(1);float ln=t1-t0;float prev=t0;
 for(int i=0;i<N;i++){float x=(float(i)+1.)/float(N);float t=t0+ln*x*x;float dt=t-prev,m=prev+dt*.5;prev=t;vec3 p=o+d*m;float r=length(p);vec3 k=airDensity(max(0.,r-RE)),e=extinct(k);float mu=dot(p,uSun)/r;vec3 sl=sunLight(r,mu);
  vec3 ms=skyAmbient(mu)*.62;vec3 s=(uRay*k.x*pr+uMie.x*k.y*pm)*sl*1.0+(uRay*k.x+uMie.x*k.y)*ms*.4;vec3 a=exp(-e*dt);S+=mix(1.,ct,sat((t-tc)/max(dt,1e-4)))*T*s*(1.-a)/max(e,vec3(1e-7));T*=a;}return S*10.;}`;
export const SKYLUT_FS = COMMON + AIR + SKYFN + `in vec2 vUV;out vec4 o;uniform vec3 uCK;uniform vec3 uCU;uniform vec3 uCS;uniform vec3 uCR;void main(){float el=vUV.y*vUV.y,az=vUV.x*PI,c=sqrt(1.-el*el);vec3 d=uCU*el+(uCS*cos(az)+uCR*sin(az))*c,T;o=vec4(scatter(uCK,d,0.,ray2(uCK,d,RT).y,16,1e9,1.,T),1.);}`;
export const COMPOSE_FS = COMMON + AIR + SKYFN + `
in vec2 vUV;out vec4 o;uniform sampler2D uColor;uniform sampler2D uDepth;uniform sampler2D uCloud;uniform sampler2D uCloudT;uniform mat4 uInv;uniform vec3 uCK;uniform vec3 uViewZ;uniform int uSkyN;uniform sampler2D uStars;uniform float uExpo;uniform float uCloudOn;uniform vec2 uRes;uniform mat4 uSid;
void main(){vec4 v=uInv*vec4(vUV*2.-1.,-1.,1.);vec3 d=normalize(v.xyz);float z=unlogz(texelFetch(uDepth,ivec2(gl_FragCoord.xy),0).r);bool sky=z>5e8;float tg=sky?1e9:z*.001/max(.05,dot(d,uViewZ));
 vec3 c=sky?vec3(0):texelFetch(uColor,ivec2(gl_FragCoord.xy),0).rgb;vec4 cl=vec4(0,0,0,1);float tc=1e9;if(uCloudOn>.5){vec2 px=1./vec2(textureSize(uCloud,0));cl=vec4(0);for(int i=0;i<4;i++)for(int j=0;j<4;j++)cl+=texture(uCloud,vUV+px*(vec2(i,j)-1.5))*(i==0||i==3?.125:.375)*(j==0||j==3?.125:.375);tc=texture(uCloudT,vUV).r;if(tc>6e4)tc=1e9;}
 vec2 g=ray2(uCK,d,RE-.2);bool hitG=g.x>0.&&g.x<1e8;if(hitG&&!sky&&length(uCK)>RE+90.)tg=g.x;
 if(sky&&!hitG){float cs=dot(d,uSun);float disc=smoothstep(.999982,.9999895,cs);vec3 s3=(uSid*vec4(d,0.)).xyz;vec3 st=texture(uStars,geoUV(s3)).rgb;c+=st*st*.055;c+=disc*vec3(120.);
  float cm=dot(d,uMoon);if(cm>.99998){float x=acos(min(cm,1.))/.00452;if(x<1.){vec3 n=normalize(-uMoon*sqrt(1.-x*x)+(d-uMoon*cm)/.00452);float l=max(dot(n,uSun),0.);c=vec3(.55,.54,.51)*(l*1.1+.004)*(.75+.25*hash1(floor(n.xy*9.)));}}}
 vec2 a=ray2(uCK,d,RT);vec3 T=vec3(1),S=vec3(0);if(a.y>0.){float t0=max(a.x,0.),t1=min(a.y,tg);if(hitG&&sky)t1=min(t1,g.x);if(t1>t0){S=scatter(uCK,d,t0,t1,uSkyN,tc,cl.a,T);if(!sky)S*=mix(.42,.9,smoothstep(300.,3000.,length(uCK)-RE));}}
 vec3 Tc=vec3(1);if(tc<1e8&&cl.a<.999){float e=0.;float t0=max(a.x,0.);vec3 p0=uCK+d*mix(t0,tc,.5);float h=max(0.,length(p0)-RE);Tc=exp(-extinct(airDensity(h))*(tc-t0)*.8);}
 c=c*T*cl.a+cl.rgb*Tc+S;
 float cg=max(dot(d,uSun),0.);float vis=sky?1.:smoothstep(200.,2000.,tg)*0.;c+=vis*(hitG?0.:1.)*T*cl.a*(pow(cg,2600.)*3.+pow(cg,320.)*.16);
 o=vec4(c*uExpo,1.);}`;
export const FINAL_FS = COMMON + `in vec2 vUV;out vec4 o;uniform sampler2D uColor;uniform sampler2D uBloom;uniform vec2 uRes;
vec3 tone(vec3 x){x*=.92;mat3 A=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=A*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081);x=B*x;return pow(sat3(x),vec3(1./2.2));}
vec3 s(vec2 u){return tone(texture(uColor,u).rgb+texture(uBloom,u).rgb*.07);}
float lu(vec3 c){return dot(c,vec3(.299,.587,.114));}
void main(){vec2 p=1./uRes;vec3 M=s(vUV);float m=lu(M),a=lu(s(vUV+vec2(-p.x,-p.y))),b=lu(s(vUV+vec2(p.x,-p.y))),c=lu(s(vUV+vec2(-p.x,p.y))),d=lu(s(vUV+vec2(p.x,p.y)));float mn=min(m,min(min(a,b),min(c,d))),mx=max(m,max(max(a,b),max(c,d)));vec3 r=M;
 if(mx-mn>max(.03,mx*.09)){vec2 g=vec2(-((a+b)-(c+d)),(a+c)-(b+d));float k=max((a+b+c+d)*.03125,.0078);g=clamp(g/(min(abs(g.x),abs(g.y))+k),-6.,6.)*p;vec3 A=.5*(s(vUV+g*(-.1667))+s(vUV+g*.1667)),B=A*.5+.25*(s(vUV-g*.5)+s(vUV+g*.5));float l=lu(B);r=l<mn||l>mx?A:B;}
 r+=(hash1(gl_FragCoord.xy)-.5)/255.;o=vec4(r,1.);}`;
export const BLOOM_FS = COMMON + `in vec2 vUV;out vec4 o;uniform sampler2D uColor;uniform vec2 uDir;uniform float uCut;void main(){vec3 s=vec3(0);float w=0.;for(int i=-6;i<=6;i++){float k=exp(-float(i*i)*.07);vec3 c=min(texture(uColor,vUV+uDir*float(i)).rgb,vec3(30.));s+=max(c-uCut,0.)*k;w+=k;}o=vec4(s/w,1.);}`;
export const BOX_VS = COMMON + `
layout(location=0)in vec3 aPos;layout(location=1)in vec3 aNor;layout(location=2)in vec2 aUV;layout(location=3)in vec4 iP;layout(location=4)in vec4 iR; // pos+height, yaw+width+rnd+depth
uniform mat4 uVP;uniform float uLog;uniform vec3 uUp;uniform vec3 uEast;uniform vec3 uNorth;uniform vec3 uBase;out vec3 vP;out vec3 vN;out vec3 vUV;flat out vec4 vR;out float vH;
void main(){float c=cos(iR.x),s=sin(iR.x);vec3 e=vec3(iR.y,iR.w,iP.w);vec3 q=aPos*e;if(aPos.z<.01)q.z=-6.;vec3 p=vec3(q.x*c-q.y*s,q.x*s+q.y*c,q.z);vec3 n=vec3(aNor.x*c-aNor.y*s,aNor.x*s+aNor.y*c,aNor.z);
 vP=uBase+iP.xyz+uEast*p.x+uNorth*p.y+uUp*p.z;vN=uEast*n.x+uNorth*n.y+uUp*n.z;vUV=vec3(abs(aNor.z)>.5?q.xy:vec2((abs(aNor.x)>.5?q.y:q.x)+40.,q.z),0.);vR=vec4(iR.x,fract(iR.z*7.7),iR.z,0.);vH=aPos.z;gl_Position=uVP*vec4(vP,1.);if(uLog>.5)gl_Position=logz(gl_Position);}`;
export const BLD_VS = COMMON + `
layout(location=0)in vec3 aPos;layout(location=1)in vec3 aNor;layout(location=2)in vec4 aCol;layout(location=3)in vec2 aUV;uniform mat4 uVP;uniform float uLog;uniform vec3 uBase;out vec3 vP;out vec3 vN;out vec4 vC;out vec2 vUV;
void main(){vP=uBase+aPos;vN=aNor;vC=aCol;vUV=aUV;gl_Position=uVP*vec4(vP,1.);if(uLog>.5)gl_Position=logz(gl_Position);}`;
export const BLD_FS = COMMON + LIGHT + `
in vec3 vP;in vec3 vN;in vec4 vC;in vec2 vUV;out vec4 o;uniform float uDepthOnly;uniform vec3 uUp;uniform float uSnowT;uniform float uStorey;uniform sampler2D uNoise;
void main(){if(uDepthOnly>.5){o=vec4(1);return;}vec3 n=normalize(vN);float dist=length(vP),px=dist*uPix,mu=dot(uUp,uSun);vec3 c=lin(vC.rgb);float glow=0.,sp=0.;float seed=fract(dot(vC.rgb,vec3(91.7,57.3,33.1)));
 if(vC.a>.5){float t=texture(uNoise,vUV/9.).r;c*=.82+.36*t;if(n.z*0.+dot(n,uUp)<.97)c*=1.-.22*smoothstep(.35,.5,abs(fract(vUV.y*2.6)-.5))*smoothstep(.16,.03,px);c=mix(c,vec3(.8,.84,.9),uSnowT*.9);}
 else{c*=.88+.24*texture(uNoise,vUV/7.).g;float w0=mix(2.4,3.6,seed),st=vUV.y/uStorey;vec2 w=vec2(vUV.x/w0,st),f=fract(w),id=floor(w);bool ok=st>0.&&vUV.y<90.;float gw=mix(.20,.31,fract(seed*7.)),aa=px/w0*.7+.004,ab=px/uStorey*.7+.004;
  float win=smoothstep(gw-aa,gw+aa,f.x)*smoothstep(1.-gw+aa,1.-gw-aa,f.x)*smoothstep(.26-ab,.26+ab,f.y)*smoothstep(.80+ab,.80-ab,f.y);win=mix(win,(1.-2.*gw)*.54,smoothstep(.5,1.6,px));if(!ok)win=0.;float h=hash1(id+seed*311.);
  float led=smoothstep(.06,.02,abs(f.y-.03))*smoothstep(.12,.03,px);c*=1.-.14*led;c*=mix(.72,1.,smoothstep(-.2,2.4,vUV.y));vec3 V=normalize(-vP),R=reflect(-V,n);float F=.05+.6*pow(1.-max(dot(n,V),0.),4.);vec3 gl=mix(vec3(.018,.024,.03),vec3(.10,.095,.085),step(.62,h)*.8);c=mix(c,gl,win*.92);sp=win*F*(.5+.5*dot(R,uUp));glow=win*step(.55,h)*(.4+h);glow=mix(glow,.14*float(ok),smoothstep(.6,2.5,px));}
 vec3 L=sunLight(RE+.05,mu)*cloudShade(uUp,mu)*shadow(vP,n);float nt=smoothstep(.04,-.06,mu),au=dot(n,uUp);o=vec4(c*(L*max(dot(n,uSun),0.)*3.1+skyAmbient(mu)*3.1*(.62+.38*au)+sunLight(RE+.05,mu)*cloudShade(uUp,mu)*.16*max(mu,0.)*(1.-au))+skyAmbient(mu)*2.2*max(sp,0.)+vec3(1.,.70,.38)*glow*nt*.34,1.);}`;
