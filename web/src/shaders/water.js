// Sea and inland water. Units: metres relative to the camera; air and clouds in km from Earth's centre.
import { COMMON } from './common.js';
import { LIGHT } from './air.js'; import { MIRROR } from './mirror.js';
export const WATER_FS = COMMON + LIGHT + MIRROR + `
in vec3 vP;in vec3 vO;in vec3 vB;in vec3 vT;in float vW;in float vK;flat in vec4 vI;out vec4 o;
uniform sampler2DArray uT1;uniform sampler2D uWave;uniform sampler2D uTemp;uniform sampler2D uNoise;uniform sampler2D uSky;uniform sampler2D uLocS;uniform vec3 uKd[7];uniform vec3 uGlow[7];uniform vec3 uLakeA;uniform vec3 uLakeS;uniform vec3 uRivA;uniform vec3 uRivS;uniform vec3 uCoral;uniform vec3 uBed;uniform vec2 uBedT;uniform vec3 uCap;uniform vec4 uIce;uniform vec3 uIceC;uniform float uDT;uniform vec3 uCU;uniform vec3 uCS;uniform vec3 uCR;uniform float uAltK;uniform vec3 uMoonC;
vec2 pl(vec3 p,int a){return a==0?p.yz:a==1?p.xz:p.xy;}
vec3 un(vec2 d,int a,vec3 n){vec3 t=a==0?vec3(0,d):a==1?vec3(d.x,0,d.y):vec3(d,0);return t-n*dot(t,n);}
// Waves of the open sea. Sixteen lengths from the swell down to a hand, each as steep as wind waves of its length are (the short ones are saturated, the longest is set by the height of the sea), each at the
// speed water gives it (deep: sqrt(g/k), slower over shallows), most of them within 60 degrees of the wind. Crests are sharp and troughs wide, and long waves gather the short ones on their fronts.
// What is finer than a pixel is not drawn: its slope is handed back and roughens the mirror instead. x,y: slope, z: height in parts of the sea's, w: slope variance left out
vec4 seas(vec2 q,vec2 w,float Hs,float U,float px,float dep){vec2 g=vec2(0),at=q;float z=0.,zs=0.,left=0.,peak=clamp(26.*Hs,1.5,260.),a=atan(w.y,w.x);
 for(int i=0;i<16;i++){float f=float(i),l=190.*exp2(-f*.62)*(1.+.13*sin(f*7.3)),on=smoothstep(peak*1.6,peak*.9,l);if(on<=0.)continue;float th=a+sin(f*2.4+1.)*(.35+f*.055),k=6.2832/l,sp=sqrt(9.81/k*tanh(k*max(dep,.3)));
  float st=(l>peak*.35?.090:.072)*sqrt(clamp(U/9.,.15,1.9))*on,seen=smoothstep(l*.42,l*.13,px);left+=st*st*.5*(1.-seen*seen);if(seen<=0.)continue;vec2 d=vec2(cos(th),sin(th));float ph=k*(dot(d,at)-sp*uTime)+f*1.7,s=sin(ph),e=exp(s*1.15-1.15),amp=st/k*seen;
  g+=d*cos(ph)*e*1.9*st*seen;z+=(e-.45)*amp;zs+=amp;at-=d*cos(ph)*e*amp*1.1;}
 return vec4(g,z/max(zs,.02),left);}
void main(){float dep=-vW;if(dep<=0.)discard;vec3 face=cross(dFdx(vP),dFdy(vP));float lie=abs(dot(face,normalize(uCam+vP)))/max(length(face),1e-9);if(vK>.001)discard;lie=max(lie,.05); /* the skirts that close cracks in the ground are walls, and water has none */ vec3 pe=uCam+vP,up=normalize(pe);float dist=length(vP);vec3 V=-vP/dist;int ax=int(vI.z);vec2 q=pl(vO,ax),Q=pl(vB,ax),g=geoUV(up);float px=dist*uPix;dep+=fwidth(vW)*1.5*smoothstep(15.,150.,px); /* a point hundreds of metres wide holds the sea bed further out too, not only the shallows at the very edge: those would frame every coast in cyan */
 float mu=dot(up,uSun);vec4 w=texture(uWeather,g),loc=textureLod(uLocS,g,0.);vec4 t1=texture(uT1,vec3(((vT.xy*129.-.5)*2.+.5)/257.,vT.z));float hi=step(.5,vI.w),rv=hi*smoothstep(.72,.9,t1.a);
 // state of the sea here: mean wave height of the month, raised under storms; the wind that goes with it
 float open=smoothstep(3.,25.,dep)*(1.-rv),Hs=loc.g*8.*mix(.75,1.5,w.r*w.b+w.b*.6)*mix(.25,1.,open),U=sqrt(Hs/.0246),wind=U/9.;
 vec2 d1=texture(uWave,q/128.+uTime*vec2(.016,.011)).rg-.5,d2=texture(uWave,vec2(q.x+2.*q.y,2.*q.x-q.y)/128.-uTime*vec2(.021,.017)).gr-.5,d3=texture(uWave,vec2(2.*q.x-q.y,q.x+2.*q.y)/32.+uTime*vec2(-.06,.045)).rg-.5,d4=texture(uWave,Q/1024.+uTime*vec2(.010,.006)).rg-.5;
 float f1=smoothstep(22.,2.,px),f3=smoothstep(.5,.05,px),f4=smoothstep(260.,25.,px);float gust=.7+.6*texture(uNoise,Q/5200.+uTime*.0004).r;vec2 dd=(d1*1.0+d2*.8)*f1*wind*gust+d3*.75*f3*mix(.5,1.,gust)*min(wind*1.5,1.1)+d4*.9*f4*min(Hs/2.2,2.4);float amp=.40*smoothstep(0.,3.,dep)*(1.-.75*rv);
 vec4 sw=vec4(0);float real=(1.-rv)*smoothstep(22.,6.,px)*smoothstep(.15,1.5,dep);if(real>0.){float la=asin(clamp(up.z,-1.,1.)),eas=smoothstep(.42,.62,abs(la))*2.-1.;vec3 E_=normalize(vec3(-up.y,up.x,1e-9)),Nn=cross(up,E_),wd=normalize(E_*(eas+.12)+Nn*(eas>0.?.35:-.55)*sign(la)*(eas>0.?1.:1.));sw=seas(q,normalize(pl(wd,ax)+1e-5),max(Hs,.10),max(U*gust,1.2),px,dep);dd=mix(dd,dd*.22-sw.xy/max(amp,.05),real);}
 vec3 n=normalize(up+un(dd*amp,ax,up));float cm=mix(.003+.00512*U*gust,.0025+sw.w*.8+.0006*U,real);float sl0=texture(uNoise,Q/21000.+(texture(uNoise,Q/83000.).rg-.5)*1.4).g,film=smoothstep(.55,.66,sl0)*smoothstep(8.,120.,px);cm*=mix(1.,.45,film); /* films of oil and calm lanes: they show as swirls in the glitter of the sun, as from orbit */float rough=clamp(cm*2.*(.12+.88*max(1.-f3,(1.-f1))),.002,.2); // Cox and Munk slope variance, for the waves too small to draw
 float csh=cloudShade(up,mu);vec3 L=sunLight(RE+.001,mu)*csh*(dist<40000.?shadow(vP,up):1.);
 float nv=max(dot(n,V),.02),F=.02+.98*pow(1.-nv,5.);F*=mix(mix(1.,.72,smoothstep(.0,.05,cm)),.5,smoothstep(1000.,60000.,dist));
 vec3 R=reflect(-V,n);R=normalize(R+up*max(0.,.06+cm-dot(R,up)));vec3 sky;
 if(uAltK<60.){float el=dot(R,uCU),az=atan(dot(R,uCR),dot(R,uCS));sky=textureLod(uSky,vec2(abs(az)/PI,sqrt(sat(el))),0.).rgb;}else sky=skyAmbient(mu)*1.6;
 sky=mix(sky,skyAmbient(mu)*2.1*(w.r*.5+.75),smoothstep(.2,.95,w.r)*.7*uCloudOn);
 if(F>.028&&uMirOn>.5){vec4 m_=mirror(vP,R,up,min(cm*4.,.25));sky=mix(sky,m_.rgb,m_.a);} /* the far bank, houses, trees, bridges, lamps: whatever stands there */
 vec3 H=normalize(V+uSun);float nh=max(dot(n,H),0.),a2=rough,D=a2/(PI*pow(nh*nh*(a2-1.)+1.,2.));vec3 spec=L*D*.25*F*7.*step(0.,mu+.02)/max(.3,nv+max(dot(n,uSun),0.));spec=min(spec,vec3(30.));
 // what is in the water: optical type of this sea, greener and murkier towards the shore
 float ty=loc.r*6.,near=smoothstep(45.,2.,dep);ty=max(ty,min(4.8,ty+near*smoothstep(1.2,4.5,ty)*1.4));int k0=int(min(ty,5.));float kf=ty-float(k0);vec3 kd=mix(uKd[k0],uKd[k0+1],kf),glow=mix(uGlow[k0],uGlow[k0+1],kf);
 kd=mix(kd,uRivA,rv);glow=mix(glow,uRivS*1.1,rv);
 vec2 T2=textureLod(uTemp,g,0.).ra*128.-64.+uDT;float T=T2.x;vec3 sand=mix(uBed,uCoral,smoothstep(uBedT.x,uBedT.y,T2.y)); /* coral sand lies where the coldest month is warm, not wherever it is summer */float pat=texture(uNoise,q/90.).r*.6+texture(uNoise,Q/900.).g*.5;float inl=max(rv,smoothstep(2.,9.,length(pe)-6378137.*(1.-.00335281*up.z*up.z)));sand=mix(sand,uRivS*1.6,inl);sand*=mix(1.,.28,smoothstep(.50,.66,pat)*smoothstep(1.,5.,dep)*.8); // weed, coral heads
 vec3 bot=hi>.5?lin(t1.rgb):sand;bot=mix(sand,bot*1.1,.35)*(.8+.4*texture(uNoise,q/23.).r);
 float path=dep*(1.+.85/max(.4,nv));vec3 tr=exp(-kd*path);float cau=1.+(texture(uWave,q/9.+uTime*.05).b-.5)*1.1*smoothstep(8.,1.,dep)*f3;
 vec3 irr=L*max(mu,0.)*3.1+skyE(up,up,mu)*3.1;vec3 body=glow*(1.-exp(-kd*path))+bot*tr*cau;
 // whitecaps: share of sea covered follows the wind; far away it is only a paler sea
 float W=min(.12,uCap.x*pow(U*gust,uCap.y)),cr=texture(uWave,q/128.+uTime*vec2(.016,.011)).b*.55+texture(uWave,q.yx/64.-uTime*vec2(.021,.017)).b*.45,fo=texture(uNoise,q/7.).r*.5+texture(uNoise,q/27.+uTime*.01).b*.5;
 float lim=mix(.80,.50,sat(W*14.)),fc=smoothstep(3.,.8,px);vec2 qg=mat2(.83,.56,-.56,.83)*q;lim+=(.5-texture(uNoise,qg/611.+uTime*.0007).r)*.5+(.5-texture(uNoise,qg.yx/173.).g)*.3; /* they come in groups where gusts pass; without this the tile of the waves shows as a grid of dots */if(real>0.)cr=mix(cr,cr*.45+sat(.42+sw.z*.42)*.62,real); /* it breaks on the crests */float foam=mix(W*1.6,smoothstep(lim,lim+.10,cr)*smoothstep(.42,.62,fo)*sat(W*90.),fc)*open;
 // breaking waves: they break where the water is about as deep as they are high, in lines that run up the shore
 {float hb=clamp(loc.g*8.*.75,.25,2.4),br=smoothstep(hb*1.6,hb*.7,dep)*(1.-rv)*smoothstep(.0015,.008,length(vec2(dFdx(dep),dFdy(dep)))/max(length(vec2(length(dFdx(vP)),length(dFdy(vP)))),1e-4));if(br>0.){vec2 qr=mat2(.8,.6,-.6,.8)*q;float big=texture(uNoise,Q/730.).r,ph=5.2*sqrt(max(dep,0.)/hb)+uTime*.55+(big-.5)*5.+(texture(uNoise,qr/190.).g-.5)*2.,cs=.5+.5*sin(ph),front=pow(cs,12.),wash=pow(.5+.5*sin(ph-.9),3.);
  float lace=smoothstep(.46,.66,texture(uNoise,qr/53.+uTime*.004).r*.5+texture(uNoise,q.yx/31.-uTime*.006).b*.5),set=smoothstep(.36,.58,texture(uNoise,qr/420.).b);float s=(front*.95+wash*lace*.55)*set;s=max(s,smoothstep(.4,.05,dep+.15*sin(ph))*mix(.35,.9,lace));foam=max(foam,sat(s)*br*smoothstep(60.,8.,px));}}
 // rapids and falls: water that runs downhill breaks up, and comes down in white streaks
 {float run=sqrt(max(0.,1.-lie*lie))/lie,fall=max(smoothstep(.45,1.1,run),rv*smoothstep(.05,.40,run)*.8);if(fall>.01){vec3 N=normalize(face);N*=sign(dot(N,up));vec3 down=normalize(N*dot(N,up)-up),sd=cross(N,down);vec2 s=vec2(dot(vO,sd),dot(vO,down));float st=texture(uNoise,vec2(s.x/5.3,s.y/37.-uTime*.16)).r*.6+texture(uNoise,vec2(s.x/1.7+.3,s.y/13.-uTime*.42)).g*.4;st=mix(st,.5,smoothstep(.4,3.,px));float s2=smoothstep(.30,.68,st);foam=max(foam,fall*mix(.16,.74,s2));}}
 {float cre=mix(texture(uWave,Q/1024.+uTime*vec2(.010,.006)).b*.6+texture(uWave,q/128.+uTime*vec2(.016,.011)).b*.4,sat(.5+sw.z*.55),real),thru=pow(sat(dot(-V,uSun)*.5+.5),3.)*pow(1.-nv,1.5)*smoothstep(.42,.75,cre)*f1*open;body+=glow*vec3(.9,1.5,1.25)*thru*min(Hs*.55,1.6);} /* the sun shines through the crests of the waves */
 body=mix(body,vec3(uCap.z*1.25),sat(foam));vec3 c=body*irr*(1.-F*.9)+sky*F+spec*(1.-sat(foam));
 float ic=smoothstep(uIce.y,uIce.x,T);if(ic>.0){vec4 nz=texture(uNoise,Q/(uIce.z*9.)),nb=texture(uNoise,Q/90000.);float fl=texture(uNoise,Q/uIce.z).a;float m=smoothstep(1.02-ic*1.1,1.10-ic*1.1,nz.g*.45+nb.r*.4+fl*.15);float crack=smoothstep(.02,.06,abs(nz.b-.5)+(ic-.75)*.12);m*=mix(crack,1.,smoothstep(300.,3000.,px)*.6);c=mix(c,uIceC*(.85+.3*nz.r)*irr*.95,m);}
 float mz=smoothstep(.02,-.1,mu);vec3 HM=normalize(V+uMoon);float mr=rough+.01,mn=max(dot(n,HM),0.),mD=mr/(PI*pow(mn*mn*(mr-1.)+1.,2.));c+=uMoonC*mz*(min(mD,30.)*.10*step(0.,dot(up,uMoon))+max(dot(up,uMoon),0.)*body*1.);
 o=vec4(c,mix(1.,smoothstep(.0,.55,dep),smoothstep(3000.,500.,dist)));}`;
