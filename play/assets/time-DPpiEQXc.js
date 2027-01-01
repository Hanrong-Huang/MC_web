import{aV as E,aS as D,b1 as O,b3 as C,fd as $,fe as I,bi as j,b_ as N}from"./Problem-BaooCEji.js";import{al as A,bt as B}from"./main-BpOJULlF.js";import{ak as S,bC as q,cw as H,ce as M,cx as k,cy as L,an as V,bs as K,cd as Y,S as W,a6 as J,cv as Q,a as F,al as X}from"./three-core-C5ccs-7M.js";const P=Object.keys(I),lt=Object.fromEntries(P.map((u,t)=>[u.slice(3),t])),y=8;let x=null;function Z(){if(x)return x;const u=document.createElement("canvas");u.width=u.height=y*16;const t=u.getContext("2d");return P.forEach((i,e)=>I[i]().put(t,e%y*16,Math.floor(e/y)*16)),x=new Y(u),x.colorSpace=W,x.flipY=!1,x.magFilter=x.minFilter=J,x.generateMipmaps=!1,x}function rt(u){const t=Math.abs(((u-1.1)/B+.5)%1-.5)*B;return .3+.7*Math.exp(-t*t/26)}const z=`
attribute vec4 iA; attribute vec3 iC;
varying vec3 vN; varying vec2 vUv; varying vec4 vFog; varying vec4 vA; varying vec3 vC; varying float vIn;
${D}
${O}
void main() {
  vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)), a = abs(normal), p = position * size;
  vN = normalize(mat3(instanceMatrix) * (normal / (size * size)));
  vUv = a.z >= a.x && a.z >= a.y ? vec2(p.x, -p.y) : a.x >= a.y ? vec2(p.z, -p.y) : p.xz;
  vec4 wp = instanceMatrix * vec4(position, 1.0);
  vIn = dot(vN.xz, -normalize(wp.xz));
  vFog = envFog(wp.xyz); vA = iA; vC = iC;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,tt=`
uniform sampler2D uTiles;
uniform vec3 uAmbient; uniform vec3 uFillHigh; uniform vec3 uTorchCol;
varying vec3 vN; varying vec2 vUv; varying vec4 vFog; varying vec4 vA; varying vec3 vC; varying float vIn;
${E}
void main() {
  vec2 t = floor(fract(vUv + 0.5) * 16.0) + 0.5, at = vec2(mod(vA.x + 0.5, ${y}.0) - 0.5, floor((vA.x + 0.5) / ${y}.0));
  vec3 c = texture2D(uTiles, (at * 16.0 + t) / ${y*16}.0).rgb * vC;
  // what comes from the middle of the tower lights the side you see; tops catch the lamps
  float up = vN.y * 0.5 + 0.5;
  vec3 l = max(uAmbient, uFillHigh * (0.35 + 0.35 * up)) + uTorchCol * vA.y * (0.3 + 0.4 * up + 0.25 * max(vIn, 0.0));
  c *= mix(l, vec3(1.0), vA.z);
  c += vC * vA.w;
  #ifndef POST
  c = shoulder(c);
  #endif
  gl_FragColor = vec4(mix(c, vFog.rgb, vFog.a * (1.0 - 0.6 * vA.z)), 1.0);
  #include <colorspace_fragment>
}`;class T{constructor(t,i,e){this.cap=e,this.mesh=new Q(t,i,e),this.m=this.mesh.instanceMatrix.array,this.a=new Float32Array(e*4),this.c=new Float32Array(e*3),t.setAttribute("iA",this.A=new k(this.a,4)),t.setAttribute("iC",this.C=new k(this.c,3));for(const h of[this.mesh.instanceMatrix,this.A,this.C])h.setUsage(L);this.mesh.frustumCulled=!1}n=0;mesh;m;a;c;A;C;flush(){const t=this.n;if(this.mesh.count=t,this.mesh.visible=t>0,!!t)for(const[i,e]of[[this.mesh.instanceMatrix,16],[this.A,4],[this.C,3]])i.clearUpdateRanges(),i.addUpdateRange(0,t*e),i.needsUpdate=!0}}function st(){const u=[],t=[],e=new F,h=new F,o=s=>{e.set(s[1][0]-s[0][0],s[1][1]-s[0][1],s[1][2]-s[0][2]),h.set(s[2][0]-s[0][0],s[2][1]-s[0][1],s[2][2]-s[0][2]),e.cross(h).normalize();for(const a of[0,1,2,0,2,3])u.push(...s[a]),t.push(e.x,e.y,e.z)},v=(s,a,n,m)=>{for(let r=0;r<m;r++){const l=r/m*6.2832,d=(r+1)/m*6.2832,p=Math.cos(l),g=Math.sin(l),w=Math.cos(d),b=Math.sin(d);o([[p*s,g*s,n],[p*a,g*a,n],[w*a,b*a,n],[w*s,b*s,n]]),o([[p*a,g*a,n],[p*a,g*a,-n],[w*a,b*a,-n],[w*a,b*a,n]]),s>0&&o([[w*s,b*s,n],[w*s,b*s,-n],[p*s,g*s,-n],[p*s,g*s,n]])}};v(.64,.86,.36,24),v(0,.22,.5,8);const c=(s,a,n,m,r,l)=>{const d=Math.cos(s),p=Math.sin(s),g=(w,b,_)=>[d*w-p*b,p*w+d*b,_];o([g(a,-m,l),g(n,-r,l),g(n,r,l),g(a,m,l)]),o([g(n,-r,l),g(n,-r,-l),g(n,r,-l),g(n,r,l)]),o([g(a,m,l),g(n,r,l),g(n,r,-l),g(a,m,-l)]),o([g(n,-r,l),g(a,-m,l),g(a,-m,-l),g(n,-r,-l)])};for(let s=0;s<12;s++)c(s/12*6.2832,.84,1,.125,.085,.36);for(let s=0;s<6;s++)c(s/6*6.2832+.26,.18,.68,.06,.05,.24);const f=new X;return f.setAttribute("position",new M(u,3)),f.setAttribute("normal",new M(t,3)),f}class ct{constructor(t){this.scene=t,this.mat=new S({uniforms:{...C,uTiles:{value:Z()}},vertexShader:z,fragmentShader:tt}),this.boxes=new T(new q(1,1,1),this.mat,1100),this.gears=new T(st(),this.mat,90);const i=new H;i.setAttribute("position",new M([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3)),i.setIndex([0,1,2,0,2,3]);for(const[e,h]of[["iA",this.gA],["iB",this.gB]]){const o=new k(h,4);o.setUsage(L),i.setAttribute(e,o)}this.glows=new V(i,new S({uniforms:{uT:this.time,uStill:C.uStill},transparent:!0,depthWrite:!1,blending:K,vertexShader:`
attribute vec4 iA; attribute vec4 iB;
uniform float uT;
varying vec2 vP; varying vec4 vB;
void main() {
  vP = position.xy; vB = iB;
  // kind 0: round; 1: a flame, taller than wide, that trembles; 2: a star of light
  float k = iB.w, tall = k > 0.5 && k < 1.5 ? 1.7 : 1.0, f = 0.92 + 0.08 * sin(uT * 11.0 + iA.x * 5.0 + iA.z * 3.0);
  vec4 v = viewMatrix * vec4(iA.xyz, 1.0);
  v.xy += position.xy * vec2(1.0, tall) * iA.w * f;
  if (tall > 1.1) v.x += sin(uT * 6.0 + iA.x * 9.0) * 0.05 * iA.w * (position.y + 1.0);
  gl_Position = projectionMatrix * v;
}`,fragmentShader:`
${$}
varying vec2 vP; varying vec4 vB;
void main() {
  float k = vB.w, r = length(vP), a;
  if (k > 0.5 && k < 1.5) { float w = 0.62 * (1.0 - smoothstep(-0.5, 1.0, vP.y)) * smoothstep(-1.0, -0.55, vP.y); a = smoothstep(w, w * 0.35, abs(vP.x)) * step(0.01, w) * 1.3 + 0.16 * smoothstep(1.0, 0.0, r); }
  else if (k > 1.5) a = smoothstep(1.0, 0.0, r) * 0.25 + 0.9 * smoothstep(0.09, 0.0, min(abs(vP.x), abs(vP.y))) * smoothstep(1.0, 0.2, r);
  else a = pow(max(0.0, 1.0 - r), 2.0);
  gl_FragColor = vec4(still(vB.rgb * a), 1.0);
  #include <colorspace_fragment>
}`})),this.glows.frustumCulled=!1,this.glows.renderOrder=6,t.add(this.boxes.mesh,this.gears.mesh,this.glows)}boxes;gears;mat;glows;gA=new Float32Array(800);gB=new Float32Array(800);gn=0;time={value:0};light=.6;tr=1;tg=1;tb=1;glowing=0;add=0;begin(t){this.time.value+=t,this.boxes.n=this.gears.n=0,this.gn=0,this.plain()}end(){this.boxes.flush(),this.gears.flush();const t=this.glows.geometry,i=this.gn;if(t.instanceCount=i,this.glows.visible=i>0,i)for(const e of["iA","iB"]){const h=t.attributes[e];h.clearUpdateRanges(),h.addUpdateRange(0,i*4),h.needsUpdate=!0}}plain(){return this.tr=this.tg=this.tb=1,this.glowing=this.add=0,this}tint(t,i,e){return this.tr=t,this.tg=i,this.tb=e,this}box(t,i,e,h,o,v,c,f=0){const s=i/A,a=Math.sin(s),n=Math.cos(s);this.put(this.boxes,t,a*h,e,-n*h,n,a,o,v,c,f)}at(t,i,e,h,o,v,c,f,s,a=0){this.put(this.boxes,t,i,e,h,o,v,c,f,s,a)}gear(t,i,e,h,o,v,c){const f=i/A,s=Math.sin(f),a=Math.cos(f);this.put(this.gears,t,s*h,e,-a*h,a,s,o,o,v,-c)}wheel(t,i,e,h,o,v,c,f,s){this.put(this.gears,t,i,e,h,o,v,c,c,f,-s)}flat(t,i,e,h,o,v,c){const f=this.gears,s=f.n;if(s>=f.cap)return;const a=f.m,n=s*16,m=Math.cos(c),r=Math.sin(c);a[n]=m*o,a[n+1]=0,a[n+2]=r*o,a[n+3]=0,a[n+4]=r*o,a[n+5]=0,a[n+6]=-m*o,a[n+7]=0,a[n+8]=0,a[n+9]=v,a[n+10]=0,a[n+11]=0,a[n+12]=i,a[n+13]=e,a[n+14]=h,a[n+15]=1,this.skin(f,s,t),f.n++}put(t,i,e,h,o,v,c,f,s,a,n){const m=t.n;if(m>=t.cap)return;const r=t.m,l=m*16,d=Math.cos(n),p=Math.sin(n);r[l]=d*v*f,r[l+1]=p*f,r[l+2]=d*c*f,r[l+3]=0,r[l+4]=-p*v*s,r[l+5]=d*s,r[l+6]=-p*c*s,r[l+7]=0,r[l+8]=-c*a,r[l+9]=0,r[l+10]=v*a,r[l+11]=0,r[l+12]=e,r[l+13]=h,r[l+14]=o,r[l+15]=1,this.skin(t,m,i),t.n++}skin(t,i,e){const h=t.a,o=t.c;h[i*4]=e,h[i*4+1]=this.light,h[i*4+2]=this.glowing,h[i*4+3]=this.add,o[i*3]=this.tr,o[i*3+1]=this.tg,o[i*3+2]=this.tb}glow(t,i,e,h,o,v,c,f=0){const s=this.gn;s>=200||(this.gA[s*4]=t,this.gA[s*4+1]=i,this.gA[s*4+2]=e,this.gA[s*4+3]=h,this.gB[s*4]=o,this.gB[s*4+1]=v,this.gB[s*4+2]=c,this.gB[s*4+3]=f,this.gn++)}glowAt(t,i,e,h,o,v,c,f=0){this.glow(Math.sin(t/A)*e,i,-Math.cos(t/A)*e,h,o,v,c,f)}get counts(){return[this.boxes.n,this.gears.n,this.gn]}dispose(){for(const t of[this.boxes,this.gears])this.scene.remove(t.mesh),t.mesh.geometry.dispose(),t.mesh.dispose();this.scene.remove(this.glows),this.glows.geometry.dispose(),this.glows.material.dispose(),this.mat.dispose()}}const G=1.7,R=4,it=1/3,U=7,et=2.4,at=.32;class ft{h=3;flow=1;way=1;step=0;w=0;dh=0;sand=R;max=R;back=!1;since=9;far=0;uses=0;spent=0;own=!1;friend=!1;still=0;slip=0;dry=!1;wait=0;run(t,i,e,h=1){const o=this.sift(t,i,e),v=this.back?-G:1;if(this.flow=j(this.flow,v,this.back?26:7,t),Math.abs(this.flow-v)<.01&&(this.flow=v),this.step=this.still>0?0:this.flow*t*(this.flow>0?h:1),this.w+=this.step,this.still=Math.max(0,this.still-t),this.slip){const c=this.slip*Math.min(1,t*9);this.slip=Math.abs(this.slip)<.002?0:this.slip-c,this.w+=c,this.h+=c*.22}return this.step<0&&(this.far-=this.step),this.dh=this.step*.22,this.h+=this.dh,this.way=this.flow<-.1?-1:1,o}sift(t,i,e){const h=this.back;return i||(this.dry=!1),this.since+=t,this.own=i&&!this.dry&&this.sand>0&&(this.own||!this.friend),this.own?(this.sand-=t,this.spent+=t,this.wait=e?.5:.25,this.sand<=0&&(this.sand=0,this.dry=!0,this.own=!1)):(this.wait-=t)<=0&&(this.sand=Math.min(this.max,this.sand+t*(e?at:et))),this.back=this.own||this.friend,this.back&&!h&&(this.since=0,this.far=0,this.uses++),h&&!this.back&&(this.since=0),this.back&&!h}give(t){this.sand=Math.min(this.max,this.sand+t)}grain(){return this.max>=U-.01?!1:(this.max=Math.min(U,this.max+it),this.sand=this.max,!0)}heed(t){this.slip=Math.abs(t-this.w)<.015?0:t-this.w}stop(){this.back=this.own=!1,this.still=this.slip=0,this.flow=1,this.step=0,this.since=9,this.sand=this.max,this.dry=!1}get cold(){return N(-this.flow/G)}}class vt{constructor(t,i,e,h=!1,o=!1){this.lo=t,this.hi=i,this.start=e,this.wakes=h,this.loop=o,this.t=e,this.awake=!h}t;awake;slip=0;run(t){if(this.awake){if(this.slip){const i=this.slip*.14;this.slip=Math.abs(this.slip)<.004?0:this.slip-i,t+=i}if(this.t+=t,this.loop){const i=this.hi-this.lo;for(;this.t>=this.hi;)this.t-=i;for(;this.t<this.lo;)this.t+=i}else this.t=Math.max(this.lo,Math.min(this.hi,this.t))}}heed(t,i){if(i&&(this.awake=!0),!this.awake)return;let e=t-this.t;const h=this.hi-this.lo;this.loop&&(e>h/2?e-=h:e<-h/2&&(e+=h)),this.slip=Math.abs(e)<.02?0:e}go(){this.t=this.lo,this.awake=!0,this.slip=0}k(t,i){return N((this.t-t)/(i-t))}reset(){this.t=this.start,this.awake=!this.wakes,this.slip=0}}export{vt as D,G as R,lt as T,ft as a,ct as b,rt as l};
