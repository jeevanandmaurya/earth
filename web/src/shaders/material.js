// Every wall, roof and road from a few numbers, on the graphics card: the formulas of web/src/rules/material.js, line by line. A change here belongs there too;
// tests/rules.material.test.mjs reads this text and compares both. Whole-number hashing, so both give the same bricks.
export const MATERIAL_GLSL = `
struct Mat{vec4 a,b,c,d,e,f,g;};/* a: colour, roughness | b: way from the dark to the light end of the material, spread from unit to unit | c: joint, wet share | d: length, height, joint, bond | e: profile, relief, grain size, grain contrast | f: reflectance straight on, metal, soot, moss | g: fading, rust, streaks, - */
struct Surf{vec3 c;float r;vec2 s;float j;};/* colour, roughness, slopes of the relief along u and v, share of joint */
uint mBits(uint x){x^=x>>15;x*=0x2C1B3C6Du;x^=x>>12;x*=0x297A2D39u;return x^(x>>15);}
float mCell(float i,float j,float s){return float(mBits(uint(int(i))*0x9E3779B1u^uint(int(j))*0x85EBCA77u^uint(int(s))*0xC2B2AE3Du)>>8)/16777216.-.5;}
vec3 mNoise(float x,float y,float s){float i=floor(x),j=floor(y),f=x-i,g=y-j,u=f*f*(3.-2.*f),v=g*g*(3.-2.*g),a=mCell(i,j,s),b=mCell(i+1.,j,s),c=mCell(i,j+1.,s),d=mCell(i+1.,j+1.,s),k=a-b-c+d;return vec3(a+(b-a)*u+(c-a)*v+k*u*v,6.*f*(1.-f)*(b-a+k*v),6.*g*(1.-g)*(c-a+k*u));}
float mEven(float x,float y,float s){float t=2.*(.65*mNoise(x,y,s).x+.35*mNoise(x*2.7+3.1,y*2.7+5.7,s+1.).x),q=t*t;return clamp(.5+t*(1.151978+q*(-1.216135+q*(.475405+q*(.475033-.414104*q)))),0.,1.);}
float mStain(float u,float s,float e){e=min(e,min(s,1.-s))+1e-5;return clamp((s+e-u)/(2.*e),0.,1.);}
float mNear(float t){return 1.-smoothstep(.35,.8,t);}
float mLap(float d,float w,float a){return clamp((.5*(w+a)-d)/a,0.,min(1.,w/a));}
float mBetween(float x,float P,float w,float a){return min(1.,mLap(abs(x),w,a)+mLap(abs(P-x),w,a));}
Surf mPattern(Mat m,float u,float v,float a,float b,float seed){
 float L=m.d.x,H=m.d.y,w=m.d.z,bond=m.d.w,kind=m.e.x,relief=m.e.y,rough=m.a.w,su=0.,sv=0.,j=0.,vary=m.b.w;vec3 c=m.a.rgb;
 if(H>0.){
  float kv=mNear(b/H),ku=min(kv,mNear(a/L)),x=u,y=v;bool odd=bond<0.;
  if(odd&&kv>0.){x+=H*.7*mNoise(u/(H*2.3),v/(H*2.3),seed+5.).x;y+=H*.7*mNoise(u/(H*1.9),v/(H*1.9),seed+6.).x;}
  y/=H;float r=floor(y),e0=0.,e1=1.;
  if(odd){if(y<r+.5*mCell(r,0.,seed+1.))r-=1.;else if(y>=r+1.+.5*mCell(r+1.,0.,seed+1.))r+=1.;e0=.5*mCell(r,0.,seed+1.);e1=1.+.5*mCell(r+1.,0.,seed+1.);}
  float y0=(y-r-e0)*H,hh=(e1-e0)*H;x=x/L+(odd?mCell(r,7.,seed+1.):fract(r*bond));float i=floor(x),d0=0.,d1=1.;
  if(odd){if(x<i+.6*mCell(i,r,seed+2.))i-=1.;else if(x>=i+1.+.6*mCell(i+1.,r,seed+2.))i+=1.;d0=.6*mCell(i,r,seed+2.);d1=1.+.6*mCell(i+1.,r,seed+2.);}
  float x0=(x-i-d0)*L,ww=(d1-d0)*L,wu=kind==1.?0.:w,ju=mix(min(1.,wu/L),mBetween(x0,ww,wu,a),ku),jv=mix(min(1.,w/H),mBetween(y0,hh,w,b),kv);j=1.-(1.-ju)*(1.-jv);
  float t1=3.4641*vary*mCell(i,r,seed+3.)*ku,t2=2.*vary*mCell(i,r,seed+4.)*ku;c=max(vec3(0),c*(1.+t1)+m.b.rgb*t2);
  if(kind==1.){float q=PI*min(a/L,1.),S=q>.001?sin(q)/q:1.,f=2.*PI*(x0/ww),g=relief*PI/L;su-=g*sin(f)*S;c*=1.+min(.35,1.2*relief/L)*cos(f)*S;rough=sqrt(sqrt(rough*rough*rough*rough+g*g*(1.-S*S)));}
  else if(kind==2.){float p=2.*x0/ww-1.,q=2.*y0/hh-1.,A=min(.3,2.*relief/H)*ku;su-=8.*relief/L*p*p*p*ku;sv-=8.*relief/H*q*q*q*ku;float iu=1.-wu/ww,iv=1.-w/hh;iu*=iu;iv*=iv;c*=(1.+A*(.2*iu*iu-p*p*p*p))*(1.+A*(.2*iv*iv-q*q*q*q));}
  if(relief!=0.){su-=relief*(mBetween(x0+a*.5,ww,wu,a)-mBetween(x0-a*.5,ww,wu,a))/a*ku;sv-=relief*(mBetween(y0+b*.5,hh,w,b)-mBetween(y0-b*.5,hh,w,b))/b*kv;}
 }
 float big=mNear(max(a,b)/1.7);if(big>0.)c*=1.+1.2*vary*mNoise(u/1.7,v/1.7,seed+8.).x*big;
 float gs=m.e.z;if(gs>0.){float k=mNear(max(a,b)/gs)*m.e.w;if(k>0.){vec3 g=mNoise(u/gs,v/gs,seed+9.);c*=1.+2.*k*g.x;su+=.3*k*g.y;sv+=.3*k*g.z;}}
 return Surf(mix(c,m.c.rgb,j),rough,vec2(su,sv),j);}
struct Env{vec4 a,b;};/* a: soot, moss, streaks, fading | b: rust, dust, splash height, wet: the amounts of ageing() */
float mAt(float p,float x,float y,float share,float size,float s){return share<=0.?0.:mix(share,mStain(mEven(x,y,s),share,.12),mNear(p/size));}
Surf mWeather(Mat m,Surf s,Env E,vec3 soil,float u,float v,float a,float b,float seed){
 vec3 c=s.c;float rough=s.r,p=max(a,b);
 float fade=E.a.w*m.g.x,grey=dot(c,vec3(.2126,.7152,.0722));c=mix(c,mix(c,vec3(grey),.5)*1.12,fade);
 float soot=E.a.x*m.f.z;c=mix(c,vec3(.06,.058,.055),.75*mAt(p,u/1.3,v/2.1,soot,1.3,seed+11.));
 float run=E.a.z*m.g.z;c=mix(c,c*vec3(.5,.48,.45),mAt(p,u/.14,v/2.2,run,.14,seed+13.));
 float moss=E.a.y*m.f.w,green=mAt(p,u/.35,v/.35,moss,.35,seed+15.);c=mix(c,vec3(.055,.07,.025),.85*green);rough=mix(rough,1.,green);
 float rust=E.b.x*m.g.y;c=mix(c,vec3(.16,.06,.03),mAt(p,u/.5,v/1.4,rust,.5,seed+17.));
 c=mix(c,soil,E.b.y);
 if(E.b.z>0.){float k=clamp(1.-v/E.b.z,0.,1.);c=mix(c,soil*.7,.6*k*k);}
 float wet=E.b.w;c*=mix(1.,m.c.w,wet);rough=mix(rough,rough*.4,wet);
 return Surf(c,rough,s.s,s.j);}
`;
