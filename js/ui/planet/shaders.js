// The planet is computed on the device: the terrain is baked once into a texture, then every frame lights it.

export const VERTEX = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0, 1); }`;

const NOISE = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
float h3(ivec3 p){uint n=uint(p.x)*374761393u+uint(p.y)*668265263u+uint(p.z)*1274126177u;n=(n^(n>>13))*1274126177u;n^=n>>16;return float(n&0xffffffu)/16777215.;}
float ns(vec3 x){ivec3 i=ivec3(floor(x));vec3 f=fract(x);f=f*f*f*(f*(f*6.-15.)+10.);
return mix(mix(mix(h3(i),h3(i+ivec3(1,0,0)),f.x),mix(h3(i+ivec3(0,1,0)),h3(i+ivec3(1,1,0)),f.x),f.y),mix(mix(h3(i+ivec3(0,0,1)),h3(i+ivec3(1,0,1)),f.x),mix(h3(i+ivec3(0,1,1)),h3(i+ivec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p,int o){float a=.5,s=0.;for(int i=0;i<o;i++){s+=a*ns(p);p=p*2.03+vec3(17.1,3.7,9.2);a*=.5;}return s;}
float rid(vec3 p,int o){float a=.5,s=0.,w=1.;for(int i=0;i<o;i++){float n=1.-abs(ns(p)*2.-1.);n*=n*w;w=clamp(n*1.6,0.,1.);s+=a*n;p=p*2.07+vec3(5.3,11.9,2.1);a*=.5;}return s;}
`;

// height, wetness, clouds and ice of every place; con: the continents (middle, radius)
export const BAKE = `${NOISE}uniform vec2 sz;uniform vec4 con[2];out vec4 o;
void main(){
  vec2 q=gl_FragCoord.xy/sz;float lo=(q.x*2.-1.)*3.14159265,la=(q.y-.5)*3.14159265;
  vec3 v=vec3(cos(la)*sin(lo),sin(la),cos(la)*cos(lo));
vec3 wp=v*2.2+vec3(7,3,5);wp+=.55*(vec3(fbm(v*3.+3.1,4),fbm(v*3.+8.7,4),fbm(v*3.+14.3,4))-.47);
float m=-.35;for(int i=0;i<2;i++)m=max(m,1.-acos(clamp(dot(v,con[i].xyz),-1.,1.))/(con[i].w*1.2));
float h=m*.9+(fbm(wp*1.25,9)-.47)*2.1;h=h>0.?h*.36:h;
h=max(h,(fbm(v*5.+40.,7)-.62)*1.6-.02*step(h,0.));            // islands
float ice=smoothstep(.83,.9,abs(v.y)+.09*(fbm(v*7.,5)-.5));h=mix(h,max(h,.14+.1*fbm(v*9.,5)),ice);
float belt=smoothstep(.46,.62,fbm(v*2.6+21.,4));float mt=rid(v*6.5+wp*.5,7)*belt;h+=smoothstep(.02,.16,h)*mt*.72;
float wet=fbm(v*4.+60.,5)-.25*abs(v.y);
vec3 cp=v*vec3(3.,4.6,3.);cp+=1.1*(vec3(fbm(v*2.4+70.,4),fbm(v*2.4+75.,4),fbm(v*2.4+80.,4))-.47);
  float cl=fbm(cp+30.,8);cl=smoothstep(.535,.8,cl+.1*(rid(cp*1.6,5)-.4));
o=vec4(h,wet,cl,ice);}`;

// lo2, la2: cos and sin of the turn and the tilt; ctr, R: the planet in device pixels; px: device pixels in one CSS pixel
export const SURFACE = `${NOISE}uniform sampler2D T;uniform vec2 lo2,la2,ctr;uniform float R,px;
  out vec4 o;
vec2 uvOf(vec3 p){return vec2(atan(p.x,abs(p.x)+abs(p.z)<1e-6?1e-6:p.z)/6.2831853+.5,asin(clamp(p.y,-1.,1.))/3.14159265+.5);}
vec4 tx(vec3 p){return textureLod(T,uvOf(p),0.);}
vec3 toW(vec3 n){float Y=n.y*la2.x+n.z*la2.y,Z=-n.y*la2.y+n.z*la2.x;return vec3(n.x*lo2.x+Z*lo2.y,Y,-n.x*lo2.y+Z*lo2.x);}
void main(){
  vec2 p=(gl_FragCoord.xy-ctr)/R;float r=length(p);vec3 L=normalize(vec3(-.74,.62,.02));
if(r>1.){vec3 e=vec3(p/r,0);float s=smoothstep(-.5,.75,dot(e,L));float d=(r-1.)*R/px;float g=exp(-d/5.)*.75+exp(-d/17.)*.2;o=vec4(vec3(.36,.62,1.)*g*s,g*s*.55);return;}
vec3 n=vec3(p,sqrt(max(0.,1.-r*r))),w=toW(n),lw=toW(L);
vec4 t=tx(w);float fine=fbm(w*70.,3)-.44;float h=t.x+fine*.035*smoothstep(-.02,.1,t.x);
float land=smoothstep(-.004,.012,h);
vec3 ea=normalize(vec3(w.z,0.,-w.x)+vec3(1e-4,0.,0.)),no=cross(w,ea);float ep=.0032;
float hx=tx(normalize(w+ea*ep)).x-tx(normalize(w-ea*ep)).x,hy=tx(normalize(w+no*ep)).x-tx(normalize(w-no*ep)).x;
vec3 bn=normalize(w-land*(ea*hx+no*hy)*3.4*min(1.,n.z*2.));
float nd=dot(w,lw),day=smoothstep(-.16,.42,nd),df=max(0.,dot(bn,lw));
float rel=clamp(dot(bn-w,lw)*1.3+dot(bn-w,toW(normalize(vec3(-.4,.6,.7)))) ,-.6,.7);
// sea: depth, shallows at the shore
float sh=smoothstep(-.34,.0,h);vec3 sea=mix(vec3(.006,.026,.075),vec3(.018,.10,.19),sh*sh);sea=mix(sea,vec3(.06,.30,.36),smoothstep(-.055,.0,h)*.85);
sea*=.9+.25*(ns(w*18.)-.5);
// land: forests, steppes, mountains, snow
float wet=t.y+fine*.12;vec3 lo=mix(vec3(.33,.265,.155),vec3(.085,.165,.075),smoothstep(.22,.47,wet));lo=mix(lo,vec3(.045,.10,.055),smoothstep(.46,.6,wet));
lo=mix(vec3(.42,.36,.24),lo,smoothstep(.0,.03,h));vec3 hi=mix(vec3(.25,.205,.16),vec3(.40,.37,.34),smoothstep(.5,.85,h));
vec3 ld=mix(lo,hi,smoothstep(.3,.5,h+fine*.2));ld=mix(ld,vec3(.86,.9,.95),max(smoothstep(.66,.8,h+fine*.2),t.w*smoothstep(.1,.2,h)));
  ld*=.86+fine*.9;
vec3 alb=mix(sea,ld,land);
float cs=tx(normalize(w+lw*.016)).z,cl=t.z;
vec3 sunC=mix(vec3(1.,.50,.24),vec3(1.,.95,.88),smoothstep(.0,.42,nd));
vec3 c=alb*(sunC*day*(.18+1.25*mix(max(0.,nd),df,.85))*(1.-.55*cs*day)+vec3(.25,.33,.5)*(.55+rel*1.0));
vec3 hv=normalize(L+vec3(0,0,1));float sp=pow(max(0.,dot(n,hv)),42.)*(1.-land)*(1.-cl);
  c+=sunC*sp*.55*day;
float ch=clamp(.55+(cl-cs)*1.2,.2,1.1);c=mix(c,vec3(.95,.97,1.)*(sunC*day*(.3+1.1*max(0.,nd+.1))*ch+vec3(.035,.05,.085)),cl*(.3+.5*day));
// air: a blue veil to the edge, a warm stripe where the day ends
float fr=pow(max(1.-n.z,0.),2.6);c+=vec3(.20,.44,.98)*fr*(.16+1.15*smoothstep(-.35,.6,nd));float tk=(nd-.02)/.11;c+=vec3(.5,.2,.07)*exp(-tk*tk)*.10;
c=1.-exp(-max(c,0.)*1.55);c=pow(max(c,0.),vec3(.84));float a=clamp((1.-r)*R,0.,1.);
  o=vec4(c*a,a);}`;
