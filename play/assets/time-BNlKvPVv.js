import{aN as _,aL as D,aU as L,aW as O,ev as R,b9 as $,bQ as G}from"./Problem-Ci-sgNAU.js";import{ak as A,bs as C}from"./main-MjLv7ycL.js";import{ak as B,bC as j,cw as H,ce as M,cx as k,cy as I,an as V,bs as q,cd as K,S as W,a6 as Y,cv as Q,a as F,al as J}from"./three-core-C5ccs-7M.js";const P=Object.keys(R),ot=Object.fromEntries(P.map((u,t)=>[u.slice(3),t])),y=8;let b=null;function X(){if(b)return b;const u=document.createElement("canvas");u.width=u.height=y*16;const t=u.getContext("2d");return P.forEach((i,a)=>R[i]().put(t,a%y*16,Math.floor(a/y)*16)),b=new K(u),b.colorSpace=W,b.flipY=!1,b.magFilter=b.minFilter=Y,b.generateMipmaps=!1,b}function rt(u){const t=Math.abs(((u-1.1)/C+.5)%1-.5)*C;return .3+.7*Math.exp(-t*t/26)}const Z=`
attribute vec4 iA; attribute vec3 iC;
varying vec3 vN; varying vec2 vUv; varying vec4 vFog; varying vec4 vA; varying vec3 vC; varying float vIn;
${D}
${L}
void main() {
  vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)), a = abs(normal), p = position * size;
  vN = normalize(mat3(instanceMatrix) * (normal / (size * size)));
  vUv = a.z >= a.x && a.z >= a.y ? vec2(p.x, -p.y) : a.x >= a.y ? vec2(p.z, -p.y) : p.xz;
  vec4 wp = instanceMatrix * vec4(position, 1.0);
  vIn = dot(vN.xz, -normalize(wp.xz));
  vFog = envFog(wp.xyz); vA = iA; vC = iC;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,z=`
uniform sampler2D uTiles;
uniform vec3 uAmbient; uniform vec3 uFillHigh; uniform vec3 uTorchCol;
varying vec3 vN; varying vec2 vUv; varying vec4 vFog; varying vec4 vA; varying vec3 vC; varying float vIn;
${_}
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
}`;class T{constructor(t,i,a){this.cap=a,this.mesh=new Q(t,i,a),this.m=this.mesh.instanceMatrix.array,this.a=new Float32Array(a*4),this.c=new Float32Array(a*3),t.setAttribute("iA",this.A=new k(this.a,4)),t.setAttribute("iC",this.C=new k(this.c,3));for(const n of[this.mesh.instanceMatrix,this.A,this.C])n.setUsage(I);this.mesh.frustumCulled=!1}n=0;mesh;m;a;c;A;C;flush(){const t=this.n;if(this.mesh.count=t,this.mesh.visible=t>0,!!t)for(const[i,a]of[[this.mesh.instanceMatrix,16],[this.A,4],[this.C,3]])i.clearUpdateRanges(),i.addUpdateRange(0,t*a),i.needsUpdate=!0}}function tt(){const u=[],t=[],a=new F,n=new F,o=s=>{a.set(s[1][0]-s[0][0],s[1][1]-s[0][1],s[1][2]-s[0][2]),n.set(s[2][0]-s[0][0],s[2][1]-s[0][1],s[2][2]-s[0][2]),a.cross(n).normalize();for(const e of[0,1,2,0,2,3])u.push(...s[e]),t.push(a.x,a.y,a.z)},v=(s,e,h,m)=>{for(let c=0;c<m;c++){const r=c/m*6.2832,p=(c+1)/m*6.2832,d=Math.cos(r),g=Math.sin(r),w=Math.cos(p),x=Math.sin(p);o([[d*s,g*s,h],[d*e,g*e,h],[w*e,x*e,h],[w*s,x*s,h]]),o([[d*e,g*e,h],[d*e,g*e,-h],[w*e,x*e,-h],[w*e,x*e,h]]),s>0&&o([[w*s,x*s,h],[w*s,x*s,-h],[d*s,g*s,-h],[d*s,g*s,h]])}};v(.64,.86,.36,24),v(0,.22,.5,8);const f=(s,e,h,m,c,r)=>{const p=Math.cos(s),d=Math.sin(s),g=(w,x,E)=>[p*w-d*x,d*w+p*x,E];o([g(e,-m,r),g(h,-c,r),g(h,c,r),g(e,m,r)]),o([g(h,-c,r),g(h,-c,-r),g(h,c,-r),g(h,c,r)]),o([g(e,m,r),g(h,c,r),g(h,c,-r),g(e,m,-r)]),o([g(h,-c,r),g(e,-m,r),g(e,-m,-r),g(h,-c,-r)])};for(let s=0;s<12;s++)f(s/12*6.2832,.84,1,.125,.085,.36);for(let s=0;s<6;s++)f(s/6*6.2832+.26,.18,.68,.06,.05,.24);const l=new J;return l.setAttribute("position",new M(u,3)),l.setAttribute("normal",new M(t,3)),l}class ct{constructor(t){this.scene=t,this.mat=new B({uniforms:{...O,uTiles:{value:X()}},vertexShader:Z,fragmentShader:z}),this.boxes=new T(new j(1,1,1),this.mat,1100),this.gears=new T(tt(),this.mat,90);const i=new H;i.setAttribute("position",new M([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3)),i.setIndex([0,1,2,0,2,3]);for(const[a,n]of[["iA",this.gA],["iB",this.gB]]){const o=new k(n,4);o.setUsage(I),i.setAttribute(a,o)}this.glows=new V(i,new B({uniforms:{uT:this.time},transparent:!0,depthWrite:!1,blending:q,vertexShader:`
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
varying vec2 vP; varying vec4 vB;
void main() {
  float k = vB.w, r = length(vP), a;
  if (k > 0.5 && k < 1.5) { float w = 0.62 * (1.0 - smoothstep(-0.5, 1.0, vP.y)) * smoothstep(-1.0, -0.55, vP.y); a = smoothstep(w, w * 0.35, abs(vP.x)) * step(0.01, w) * 1.3 + 0.16 * smoothstep(1.0, 0.0, r); }
  else if (k > 1.5) a = smoothstep(1.0, 0.0, r) * 0.25 + 0.9 * smoothstep(0.09, 0.0, min(abs(vP.x), abs(vP.y))) * smoothstep(1.0, 0.2, r);
  else a = pow(max(0.0, 1.0 - r), 2.0);
  gl_FragColor = vec4(vB.rgb * a, 1.0);
  #include <colorspace_fragment>
}`})),this.glows.frustumCulled=!1,this.glows.renderOrder=6,t.add(this.boxes.mesh,this.gears.mesh,this.glows)}boxes;gears;mat;glows;gA=new Float32Array(800);gB=new Float32Array(800);gn=0;time={value:0};light=.6;tr=1;tg=1;tb=1;glowing=0;add=0;begin(t){this.time.value+=t,this.boxes.n=this.gears.n=0,this.gn=0,this.plain()}end(){this.boxes.flush(),this.gears.flush();const t=this.glows.geometry,i=this.gn;if(t.instanceCount=i,this.glows.visible=i>0,i)for(const a of["iA","iB"]){const n=t.attributes[a];n.clearUpdateRanges(),n.addUpdateRange(0,i*4),n.needsUpdate=!0}}plain(){return this.tr=this.tg=this.tb=1,this.glowing=this.add=0,this}tint(t,i,a){return this.tr=t,this.tg=i,this.tb=a,this}box(t,i,a,n,o,v,f,l=0){const s=i/A,e=Math.sin(s),h=Math.cos(s);this.put(this.boxes,t,e*n,a,-h*n,h,e,o,v,f,l)}at(t,i,a,n,o,v,f,l,s,e=0){this.put(this.boxes,t,i,a,n,o,v,f,l,s,e)}gear(t,i,a,n,o,v,f){const l=i/A,s=Math.sin(l),e=Math.cos(l);this.put(this.gears,t,s*n,a,-e*n,e,s,o,o,v,-f)}wheel(t,i,a,n,o,v,f,l,s){this.put(this.gears,t,i,a,n,o,v,f,f,l,-s)}flat(t,i,a,n,o,v,f){const l=this.gears,s=l.n;if(s>=l.cap)return;const e=l.m,h=s*16,m=Math.cos(f),c=Math.sin(f);e[h]=m*o,e[h+1]=0,e[h+2]=c*o,e[h+3]=0,e[h+4]=c*o,e[h+5]=0,e[h+6]=-m*o,e[h+7]=0,e[h+8]=0,e[h+9]=v,e[h+10]=0,e[h+11]=0,e[h+12]=i,e[h+13]=a,e[h+14]=n,e[h+15]=1,this.skin(l,s,t),l.n++}put(t,i,a,n,o,v,f,l,s,e,h){const m=t.n;if(m>=t.cap)return;const c=t.m,r=m*16,p=Math.cos(h),d=Math.sin(h);c[r]=p*v*l,c[r+1]=d*l,c[r+2]=p*f*l,c[r+3]=0,c[r+4]=-d*v*s,c[r+5]=p*s,c[r+6]=-d*f*s,c[r+7]=0,c[r+8]=-f*e,c[r+9]=0,c[r+10]=v*e,c[r+11]=0,c[r+12]=a,c[r+13]=n,c[r+14]=o,c[r+15]=1,this.skin(t,m,i),t.n++}skin(t,i,a){const n=t.a,o=t.c;n[i*4]=a,n[i*4+1]=this.light,n[i*4+2]=this.glowing,n[i*4+3]=this.add,o[i*3]=this.tr,o[i*3+1]=this.tg,o[i*3+2]=this.tb}glow(t,i,a,n,o,v,f,l=0){const s=this.gn;s>=200||(this.gA[s*4]=t,this.gA[s*4+1]=i,this.gA[s*4+2]=a,this.gA[s*4+3]=n,this.gB[s*4]=o,this.gB[s*4+1]=v,this.gB[s*4+2]=f,this.gB[s*4+3]=l,this.gn++)}glowAt(t,i,a,n,o,v,f,l=0){this.glow(Math.sin(t/A)*a,i,-Math.cos(t/A)*a,n,o,v,f,l)}get counts(){return[this.boxes.n,this.gears.n,this.gn]}dispose(){for(const t of[this.boxes,this.gears])this.scene.remove(t.mesh),t.mesh.geometry.dispose(),t.mesh.dispose();this.scene.remove(this.glows),this.glows.geometry.dispose(),this.glows.material.dispose(),this.mat.dispose()}}const S=1.7,U=4,st=1/3,N=7,it=2.4,et=.32;class lt{h=3;flow=1;way=1;step=0;w=0;dh=0;sand=U;max=U;back=!1;since=9;far=0;uses=0;spent=0;dry=!1;wait=0;run(t,i,a,n=1){const o=this.sift(t,i,a),v=this.back?-S:1;return this.flow=$(this.flow,v,this.back?26:7,t),Math.abs(this.flow-v)<.01&&(this.flow=v),this.step=this.flow*t*(this.flow>0?n:1),this.w+=this.step,this.step<0&&(this.far-=this.step),this.dh=this.step*.22,this.h+=this.dh,this.way=this.flow<-.1?-1:1,o}sift(t,i,a){const n=this.back;return i||(this.dry=!1),this.since+=t,this.back=i&&!this.dry&&this.sand>0,this.back?(n||(this.since=0,this.far=0,this.uses++),this.sand-=t,this.spent+=t,this.wait=a?.5:.25,this.sand<=0&&(this.sand=0,this.dry=!0,this.back=!1)):(this.wait-=t)<=0&&(this.sand=Math.min(this.max,this.sand+t*(a?et:it))),n&&!this.back&&(this.since=0),this.back&&!n}give(t){this.sand=Math.min(this.max,this.sand+t)}grain(){return this.max>=N-.01?!1:(this.max=Math.min(N,this.max+st),this.sand=this.max,!0)}stop(){this.back=!1,this.flow=1,this.step=0,this.since=9,this.sand=this.max,this.dry=!1}get cold(){return G(-this.flow/S)}}class vt{constructor(t,i,a,n=!1,o=!1){this.lo=t,this.hi=i,this.start=a,this.wakes=n,this.loop=o,this.t=a,this.awake=!n}t;awake;run(t){if(this.awake)if(this.t+=t,this.loop){const i=this.hi-this.lo;for(;this.t>=this.hi;)this.t-=i;for(;this.t<this.lo;)this.t+=i}else this.t=Math.max(this.lo,Math.min(this.hi,this.t))}go(){this.t=this.lo,this.awake=!0}k(t,i){return G((this.t-t)/(i-t))}reset(){this.t=this.start,this.awake=!this.wakes}}export{vt as D,S as R,ot as T,lt as a,ct as b,rt as l};
