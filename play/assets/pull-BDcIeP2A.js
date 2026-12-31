import{aW as et,aL as A,aU as P,aN as it,bQ as K,aJ as L,bm as D,bn as B,eo as ht}from"./Problem-Ci-sgNAU.js";import{C as M,a as j,ak as st,D as F,an as nt,al as T,ce as b,cw as rt,cx as at,ct as pt,e as dt,bC as ft,c8 as ut,Z as S,_ as mt,bp as V,cs as gt,cq as xt,bs as yt,I as wt,av as bt}from"./three-core-C5ccs-7M.js";import{bW as g,$,_}from"./main-MjLv7ycL.js";import{t as zt,d as R}from"./foes-VlWAnppR.js";const X={fog:new M(.42,.17,.13),top:new M(.075,.045,.15),low:new M(.085,.045,.14),ambient:new M(.13,.095,.14),sky:new M(.4,.27,.38),key:new M(1,.42,.18),dir:new j(-.42,.16,-.89).normalize(),near:46,far:128},U=.3,At=4.5,Y=`
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }`;class kt{constructor(t,e,o){this.root=t,this.time=o,this.sheets(e),this.falls(e),this.wheels(e)}mats=[];geos=[];mesh(t,e,o,r,n=0){const a=new st({uniforms:{...et,uT:this.time},vertexShader:e,fragmentShader:o,side:F,...r}),c=new nt(t,a);c.renderOrder=n,this.mats.push(a),this.geos.push(t),this.root.add(c)}sheets(t){const e=t.all("water"),o=[],r=[],n=[],a=[];for(let p=0;p+1<e.length;p+=2){const d=e[p],v=e[p+1],i=d.yaw??1,l=Math.max(1,Math.round((v.z-d.z)/6)),h=o.length/3;for(let f=0;f<=l;f++)for(const m of[0,1])o.push(m?v.x:d.x,d.y+U*i,d.z+(v.z-d.z)*f/l),r.push(i,m*(v.x-d.x),v.x-d.x),n.push(d.z,v.z);for(let f=0;f<l;f++){const m=h+f*2;a.push(m,m+2,m+1,m+1,m+2,m+3)}}if(!e.length)return;const c=new T;c.setAttribute("position",new b(o,3)),c.setAttribute("aOwn",new b(r,3)),c.setAttribute("aEnds",new b(n,2)),c.setIndex(a),this.mesh(c,`
attribute vec3 aOwn; attribute vec2 aEnds; varying vec2 vEnds;
varying vec3 vW; varying vec3 vOwn; varying vec4 vFog;
${A}
${P}
void main() { vW = position; vOwn = aOwn; vEnds = aEnds; vFog = envFog(position); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,`
varying vec2 vEnds;
varying vec3 vW; varying vec3 vOwn; varying vec4 vFog;
uniform float uT;
${A}
${it}
${Y}
void main() {
  vec2 q = floor(vec2(vW.x, vW.z - uT * ${At.toFixed(1)}) * 8.0 + 0.5) / 8.0; // (as coarse as everything else here is painted)
  float a = n2(q * vec2(1.7, 0.5)), b = n2(q * vec2(4.3, 1.3) + 7.0), c = n2(q * vec2(0.8, 0.22) - vec2(3.0, uT * 0.4));
  vec3 to = vW - cameraPosition, V = normalize(to);
  float far = smoothstep(50.0, 8.0, length(to));
  vec3 N = normalize(vec3((a - 0.5) * 0.5 + (b - 0.5) * 0.35, vOwn.x, (b - 0.5) * 0.3 * far));
  vec3 sky = skyColor(reflect(V, N));
  float fres = 0.1 + 0.72 * pow(1.0 - abs(dot(V, N)), 3.0);
  vec3 col = mix(vec3(0.012, 0.04, 0.06), sky * 0.85 + vec3(0.01, 0.02, 0.04), fres);
  // long threads of foam, and froth along the walls
  float edge = min(vOwn.y, vOwn.z - vOwn.y);
  float foam = smoothstep(0.7, 0.84, a * 0.62 + c * 0.5) * (0.3 + 0.7 * step(0.45, b)) + step(edge + (b - 0.5) * 0.7, 0.3) * 0.6;
  col += vec3(0.36, 0.3, 0.33) * foam * (0.35 + 0.65 * far);
  // where it ends it breaks white: here you would go over
  float brink = min(vW.z - vEnds.x, vEnds.y - vW.z);
  col += vec3(0.62, 0.56, 0.6) * (step(brink + (b - 0.5) * 0.35, 0.42) * 0.9 + step(abs(brink - 0.85 + (a - 0.5) * 0.5), 0.12) * 0.4);
  // lamplight broken up on it
  col += vec3(1.1, 0.45, 0.13) * smoothstep(0.8, 0.97, b) * smoothstep(0.45, 0.8, c) * 0.8 * far;
  #ifndef POST
  col = shoulder(col);
  #endif
  gl_FragColor = vec4(mix(col, vFog.rgb, vFog.a), 1.0);
  #include <colorspace_fragment>
}`,{})}falls(t){const e=[],o=[],r=[],n=t.all("fall"),a=t.all("veil"),c=17,p=(v,i,l,h,f)=>{const m=e.length/3;for(let y=0;y<=v;y++)for(const x of[0,1])e.push(...i(y/v,x)),o.push(x*l,y/v*h,f,l);for(let y=0;y<v;y++){const x=m+y*2;r.push(x,x+2,x+1,x+1,x+2,x+3)}};for(let v=0;v+1<n.length;v+=2){const i=n[v],l=n[v+1],h=i.yaw??1;p(7,(f,m)=>[m?l.x:i.x,i.y+h*(U-f*f*c),i.z+1.9*f*(2-f)],l.x-i.x,c,0)}for(let v=0;v+1<a.length;v+=2){const i=a[v],l=a[v+1];p(3,(h,f)=>[i.x+.35*Math.sqrt(h),i.y+(l.y-i.y)*h,f?l.z:i.z],Math.abs(l.z-i.z),Math.abs(l.y-i.y),1)}if(!r.length)return;const d=new T;d.setAttribute("position",new b(e,3)),d.setAttribute("aOwn",new b(o,4)),d.setIndex(r),this.mesh(d,`
attribute vec4 aOwn;
varying vec4 vOwn; varying vec4 vFog;
${A}
${P}
void main() { vOwn = aOwn; vFog = envFog(position); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,`
varying vec4 vOwn; varying vec4 vFog;
uniform float uT;
${Y}
void main() {
  float wall = vOwn.z, v = vOwn.y, run = uT * mix(7.0, 3.4, wall);
  vec2 q = floor(vec2(vOwn.x, v) * 8.0 + 0.5) / 8.0;
  float a = n2(vec2(q.x * 3.1, v * 0.35 - run * 0.35)), b = n2(vec2(vOwn.x * 8.0 + 3.0, v * 1.1 - run * 1.1));
  float s = a * 0.65 + b * 0.35;
  vec3 c = mix(vec3(0.16, 0.13, 0.2), vec3(0.95, 0.72, 0.68), smoothstep(0.35, 0.85, s));
  float edge = smoothstep(0.0, 0.3, min(vOwn.x, vOwn.w - vOwn.x) + b * 0.12);
  float thin = mix(smoothstep(17.0, 3.0, v + b * 5.0), 0.86, wall);
  float k = (0.35 + 0.6 * smoothstep(0.25, 0.7, s)) * edge * thin * (1.0 - vFog.a);
  gl_FragColor = vec4(c, k);
  #include <colorspace_fragment>
}`,{transparent:!0,depthWrite:!1},2)}wheels(t){const e=t.all("wheel");if(!e.length)return;const o=[],r=[],n=[],a=4.6,c=(i,l,h,f,m,y,x)=>{const u=new ft(i,l,h).toNonIndexed();u.translate(m,f,0),u.rotateX(y),o.push(...u.attributes.position.array),r.push(...u.attributes.normal.array);for(let w=0;w<u.attributes.position.count;w++)n.push(x);u.dispose()},p=12;for(let i=0;i<p;i++){const l=i/p*Math.PI*2;c(2,.9,.14,a+.1,0,l,.8);for(const h of[-.95,.95])c(.16,.34,2*Math.PI*a/p+.1,a-.35,h,l,.6),i%2===0&&c(.18,a,.26,a/2,h,l,.7)}c(2.9,.7,.7,0,0,0,.5);const d=new T,v=new rt;d.setAttribute("position",new b(o,3)),v.setAttribute("position",d.attributes.position),v.setAttribute("normal",new b(r,3)),v.setAttribute("aTone",new b(n,1)),v.setAttribute("iAt",new at(new Float32Array(e.flatMap(i=>[i.x,i.y,i.z,i.yaw??1])),4)),v.instanceCount=e.length,v.boundingSphere=new pt(new j(e[0].x+11,57,e[0].z),24),this.mesh(v,`
attribute vec4 iAt; attribute float aTone;
uniform float uT; uniform vec3 uAmbient; uniform vec3 uFillHigh; uniform vec3 uKeyCol; uniform vec3 uKeyDir;
varying vec3 vCol; varying vec4 vFog;
${A}
${P}
void main() {
  float t = uT * 0.55 * iAt.w, s = sin(t), c = cos(t);
  mat2 r = mat2(c, -s, s, c);
  vec3 p = position, n = normal;
  p.yz = r * p.yz; n.yz = r * n.yz;
  vec3 wp = p + iAt.xyz;
  vec3 light = uAmbient * 1.6 + uFillHigh * (0.45 + 0.3 * n.y) + uKeyCol * max(dot(n, uKeyDir), 0.0) * 0.5 + vec3(0.3, 0.16, 0.07);
  vCol = vec3(0.17, 0.085, 0.045) * aTone * light * (abs(normal.x) > 0.5 ? 1.25 : 0.95); vFog = envFog(wp);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`,`
varying vec3 vCol; varying vec4 vFog;
void main() { gl_FragColor = vec4(mix(vCol, vFog.rgb, vFog.a), 1.0);
  #include <colorspace_fragment>
}`,{side:dt})}dispose(){for(const t of this.mats)t.dispose();for(const t of this.geos)t.dispose()}}const W=(_+$)/2,Z=667,E=new j(X.dir.x,.045,X.dir.z).normalize().multiplyScalar(700),J=`
uniform float uRoll;
vec3 rolled(vec3 w) { float c = cos(uRoll), s = sin(uRoll); vec2 q = w.xy - vec2(48.5, ${W.toFixed(1)}); return vec3(vec2(48.5, ${W.toFixed(1)}) + vec2(q.x * c - q.y * s, q.x * s + q.y * c), w.z); }`,Mt=s=>({...et,...s}),Q=`
${A}
${it}
varying vec3 vCol; varying float vH; varying float vRib; varying vec4 vFog;
void main() {
  // paper lit from inside: brightest round the flame, darker at the hoops and caps
  float cap = step(0.44, abs(vH));
  float k = mix(0.95 - 1.5 * vH * vH, 0.1, cap) * (0.84 + 0.16 * step(0.16, fract(vRib)));
  vec3 c = vCol * k + vec3(1.0, 0.6, 0.2) * 0.14 * (1.0 - cap) * exp(-vH * vH * 14.0);
  #ifndef POST
  c = shoulder(c);
  #endif
  gl_FragColor = vec4(mix(c, vFog.rgb, vFog.a), 1.0);
  #include <colorspace_fragment>
}`;function tt(){const s=[],t=[],e=[[-.5,.16],[-.42,.24],[0,.4],[.42,.24],[.5,.16]];e.forEach(([r,n])=>{for(let a=0;a<6;a++){const c=a/6*Math.PI*2;s.push(Math.cos(c)*n,r,Math.sin(c)*n)}});for(let r=0;r<e.length-1;r++)for(let n=0;n<6;n++){const a=r*6+n,c=r*6+(n+1)%6;t.push(a,a+6,c,c,a+6,c+6)}const o=new T;return o.setAttribute("position",new b(s,3)),o.setIndex(t),o}function C(s,t,e){const o=new rt;o.index=s.index;for(const r of Object.keys(s.attributes))o.setAttribute(r,s.attributes[r]);for(const[r,[n,a]]of Object.entries(e))o.setAttribute(r,new at(n,a));return o.instanceCount=t,o}const O=(s=1,t=1)=>new bt(s,t);class Ht{constructor(t,e=!1){if(this.run=t,this.eye=t.host.renderer.camera.position,t.scene.add(this.root),e||(this.sun=this.sunset(),this.sun.rotation.y=Math.atan2(-E.x,-E.z)),this.quarters(),e){this.adrift(),this.embers();return}this.ropes(),this.adrift(),this.petals(),this.embers(),this.gates(),this.water=new kt(this.root,t.map,this.time)}root=new ut;time={value:0};sun=null;roll={value:0};eye;mats=[];water=null;out=null;way(t){this.out&&(this.out.visible=t)}update(t){this.time.value+=t,this.sun?.position.copy(this.eye).add(E)}dispose(){this.water?.dispose(),this.root.removeFromParent(),this.root.traverse(t=>{t.geometry?.dispose()});for(const t of this.mats)t.dispose()}mat(t,e,o={},r={}){const n=new st({uniforms:Mt({uT:this.time,...r}),vertexShader:t,fragmentShader:e,...o});return this.mats.push(n),n}add(t,e,o=0){const r=new nt(t,e);return r.frustumCulled=!1,r.renderOrder=o,this.root.add(r),r}sunset(){return this.add(O(1500,760),this.mat(`
varying vec2 vP;
void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,`
varying vec2 vP;
uniform float uT;
float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(fract(sin(i * 91.7) * 4375.5), fract(sin((i + 1.0) * 91.7) * 4375.5), f); }
void main() {
  float r = length(vP * vec2(1.0, 1.04));
  // thin clouds, mirrored over the horizon as everything here is
  float y = abs(vP.y), row = floor(y / 11.0);
  float bar = smoothstep(0.42, 0.62, n1(vP.x * 0.011 + row * 17.3 + uT * 0.006 * (1.0 + mod(row, 3.0)))) * smoothstep(0.5, 0.2, abs(fract(y / 11.0) - 0.5)) * smoothstep(4.0, 16.0, y);
  float disc = smoothstep(57.0, 55.0, r) * (1.0 - 0.75 * bar);
  float halo = exp(-r / 85.0) * 0.4 + exp(-length(vP * vec2(0.34, 1.35)) / 95.0) * 0.6;
  float edge = smoothstep(380.0, 180.0, y) * smoothstep(750.0, 380.0, abs(vP.x));
  vec3 c = vec3(0.95, 0.3, 0.07) * disc + vec3(0.8, 0.25, 0.09) * halo * edge * (1.0 - 0.35 * bar) + vec3(0.5, 0.13, 0.1) * bar * edge * exp(-r / 240.0) * 0.5;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  gl_FragColor.a = 0.0;
}`,{transparent:!0,depthWrite:!1,blending:V,blendSrc:S,blendDst:S,blendSrcAlpha:mt,blendDstAlpha:S}),-2)}quarters(){const t=[],e=[];let o=0;const r=this.run.home?58:0,n=(i,l,h,f)=>{o++;const m=g(o,4)<.16,y=m?8+g(o,1)*4:14+g(o,1)*16,x=m?y:14+g(o,2)*16,u=20+g(o,5)*12-f*7-(i<50?5:0),w=m?18+g(o,3)*5:9+g(o,3)*7;t.push(i,h>0?u-40:2*W-u+40,l,h*(a?2:1)),e.push(y,w,x,o)};let a=!1;for(const i of[1,-1]){for(let l=0;l<Z;l+=23)for(const h of[-1,1])n(50+h*(52+r+g(l,h+i,5)*14),l+g(l,h+i,6)*10,i,1),n(50+h*(82+r+g(l,h+i,7)*20),l+g(l,h+i,8)*14,i,0),n(50+h*(124+r+g(l,h+i,10)*60),l+g(l,h+i,9)*14,i,0);a=!0;for(let l=-30;l<=130;l+=21)n(l,-372-r-g(l,i,11)*50,i,0),n(l+9,440+r+g(l,i,12)*40,i,0);a=!1}const c=[],p=[],d=(i,l,h,f,m)=>{const y=[[-1,-1],[1,-1],[1,1],[-1,1]];for(let x=0;x<4;x++){const[u,w]=y[x],[k,H]=y[(x+1)%4];for(const[lt,ct,vt,N]of[[u,w,i,h],[u,w,l,f],[k,H,l,f],[u,w,i,h],[k,H,l,f],[k,H,i,h]])c.push(lt*N,vt,ct*N),p.push(m+(x&1)*.25)}};d(-1,0,.42,.56,0);for(let i=0;i<3;i++){const l=.46-i*.12,h=i/3;d(h,h+.24,l,l,1),d(h+.22,h+.36,l+.13,i===2?.02:l-.14,2)}const v=new T;v.setAttribute("position",new b(c,3)),v.setAttribute("aKind",new b(p,1)),this.add(C(v,t.length/4,{iAt:[new Float32Array(t),4],iSize:[new Float32Array(e),4]}),this.mat(`
attribute vec4 iAt; attribute vec4 iSize; attribute float aKind;
${J}
varying vec3 vL; varying vec3 vW; varying float vKind; varying float vSeed;
void main() {
  vec3 q = vec3(position.x * iSize.x, position.y < 0.0 ? 0.0 : 40.0 + position.y * iSize.y, position.z * iSize.z);
  vL = vec3(q.x, position.y * 3.0, q.z); vKind = aKind; vSeed = iSize.w;
  float row = step(abs(iAt.w), 1.5), z = mix(iAt.z, cameraPosition.z - 330.0 + mod(iAt.z - cameraPosition.z + 330.0, ${Z.toFixed(1)}), row);
  float in1 = mix(1.0, smoothstep(330.0, 270.0, abs(z - cameraPosition.z)), row); // (sunk into the haze where it comes and goes)
  vW = rolled(vec3(iAt.x + q.x, iAt.y + (q.y - (1.0 - in1) * 60.0) * sign(iAt.w), z + q.z));
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`,`
${A}
varying vec3 vL; varying vec3 vW; varying float vKind; varying float vSeed;
float h1(vec3 p) { return fract(sin(dot(p, vec3(12.98, 78.23, 37.71))) * 43758.5); }
void main() {
  vec3 to = vW - cameraPosition;
  float d = length(to.xz), kind = floor(vKind), side = step(0.1, fract(vKind));
  vec3 sky = skyColor(normalize(to));
  // dark against the dusk, paler with distance; walls take a little of the evening
  vec3 c = kind < 0.5 ? vec3(0.045, 0.03, 0.07) : kind < 1.5 ? mix(vec3(0.12, 0.07, 0.1), vec3(0.2, 0.09, 0.08), side) : mix(vec3(0.03, 0.025, 0.055), vec3(0.055, 0.035, 0.06), side);
  float fog = 0.34 + 0.5 * smoothstep(20.0, 220.0, d);
  // a row of windows under each roof
  if (kind == 1.0) {
    vec3 c0 = c;
    float u = (side > 0.5 ? vL.z : vL.x) / 3.3, f = fract(u), y = fract(vL.y);
    float on = step(0.62, h1(vec3(floor(u), floor(vL.y), vSeed + side * 7.0))) * step(0.5, h1(vec3(3.0, floor(vL.y), vSeed + side * 3.0)));
    float in1 = step(0.3, f) * step(f, 0.7) * step(0.16, y) * step(y, 0.56);
    c += vec3(1.0, 0.45, 0.14) * on * in1 * clamp(1.1 - d / 170.0, 0.0, 1.0) * smoothstep(0.45, 0.15, max(fwidth((side > 0.5 ? vL.z : vL.x) / 3.3), fwidth(vL.y)));
    vec3 n = normalize(to);
    c = mix(c0, c, smoothstep(0.08, 0.45, abs(side > 0.5 ? n.x : n.z))); // (edge on, a row of windows would run into a line)
    fog = mix(fog, fog * 0.6, on * in1);
  }
  gl_FragColor = vec4(mix(c, sky, fog), 1.0);
  #include <colorspace_fragment>
}`,{side:F},{uRoll:this.roll}))}ropes(){const t=this.run.map.all("rope"),e=[],o=[],r=[],n=[[1.25,.2,.06],[1.3,.42,.08],[1.25,.2,.06],[1.3,.75,.25]],a=[[1.2,.62,.16],[.75,.24,.9],[1.2,.62,.16],[.2,.55,1.1]];for(let v=0;v+1<t.length;v+=2){const i=t[v],l=t[v+1],h=i.yaw??1,f=Math.hypot(l.x-i.x,l.z-i.z),m=Math.round(f/2.9),y=u=>i.y+(l.y-i.y)*u-h*f*.055*4*u*(1-u),x=m*2;for(let u=0;u<x;u++)for(const w of[u/x,(u+1)/x])e.push(i.x+.5+(l.x-i.x)*w,y(w),i.z+.5+(l.z-i.z)*w);for(let u=1;u<m;u++){const w=u/m,k=(h>0?n:a)[(u+v)%4];o.push(i.x+.5+(l.x-i.x)*w,y(w),i.z+.5+(l.z-i.z)*w,h),r.push(k[0],k[1],k[2])}}if(!o.length)return;this.add(C(tt(),o.length/4,{iAt:[new Float32Array(o),4],iCol:[new Float32Array(r),3]}),this.mat(`
attribute vec4 iAt; attribute vec3 iCol;
uniform float uT;
varying vec3 vCol; varying float vH; varying float vRib; varying vec4 vFog;
${A}
${P}
void main() {
  float ph = iAt.x * 0.7 + iAt.z * 1.3, s = sin(uT * 1.3 + ph) * 0.09 + sin(uT * 0.47 + ph * 2.0) * 0.05;
  float down = 0.62 - position.y * 0.92;
  vec3 wp = vec3(iAt.x + position.x + s * down * 0.4, iAt.y - iAt.w * down, iAt.z + position.z + s * down);
  vCol = iCol * (0.94 + 0.06 * sin(uT * 5.0 + ph * 3.0)); vH = position.y; vRib = position.y * 7.0; vFog = envFog(wp);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`,Q,{side:F}));const c=new T;c.setAttribute("position",new b(e,3));const p=new gt({color:1839126});this.mats.push(p);const d=new xt(c,p);this.root.add(d)}adrift(){const e=new Float32Array(256),o=new Float32Array(192);for(let r=0;r<64;r++){const n=r&1?1:-1;e.set([50+n*(24+g(r,1,20)*42),g(r,2,20),g(r,3,20)*300,r%4<2?1:-1],r*4),o.set(r%4<2?[1.3,.45,.12]:[1.2,.7,.3],r*3)}this.add(C(tt(),64,{iAt:[e,4],iCol:[o,3]}),this.mat(`
attribute vec4 iAt; attribute vec3 iCol;
uniform float uT;
${J}
varying vec3 vCol; varying float vH; varying float vRib; varying vec4 vFog;
${A}
${P}
void main() {
  float k = fract(iAt.y + uT * (0.006 + 0.004 * fract(iAt.y * 7.3)));
  float ph = iAt.y * 40.0, grow = smoothstep(0.0, 0.1, k) * smoothstep(1.0, 0.86, k);
  vec3 c = vec3(iAt.x + sin(uT * 0.21 + ph) * 2.0, ${W.toFixed(1)} + iAt.w * (k * 62.0 - 40.0), cameraPosition.z - 150.0 + mod(iAt.z - cameraPosition.z + 150.0, 300.0) + cos(uT * 0.17 + ph) * 2.0);
  grow *= smoothstep(150.0, 130.0, abs(c.z - cameraPosition.z));
  vec3 wp = rolled(c + position * vec3(1.5, 1.7 * iAt.w, 1.5) * grow);
  vCol = iCol * (0.9 + 0.1 * sin(uT * 3.0 + ph)); vH = position.y; vRib = 0.5; vFog = envFog(wp);
  vFog.a *= 0.55; // (lights carry further than walls)
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`,Q,{side:F},{uRoll:this.roll}))}petals(){const e=new Float32Array(440);for(let o=0;o<110;o++)e.set([g(o,1,30),g(o,2,30),g(o,3,30),o%2?1:-1],o*4);this.add(C(O(.13,.1),110,{iAt:[e,4]}),this.mat(`
attribute vec4 iAt;
uniform float uT;
varying vec3 vCol; varying float vA;
void main() {
  vec3 box = vec3(30.0, ${($-_).toFixed(1)}, 30.0);
  float ph = iAt.x * 50.0;
  vec3 p = iAt.xyz * box + vec3(uT * 0.5 + sin(uT * 0.6 + ph) * 0.8, -iAt.w * uT * (0.55 + 0.3 * iAt.z), uT * 0.28 + cos(uT * 0.5 + ph) * 0.7);
  vec3 org = vec3(cameraPosition.x - 15.0, ${_.toFixed(1)}, cameraPosition.z - 15.0);
  p = org + mod(p - vec3(org.x, 0.0, org.z), box);
  float t = uT * (1.6 + iAt.y) + ph;
  vec3 q = vec3(position.x * cos(t), position.y, position.x * sin(t));
  q.yz = mat2(cos(t * 0.7), -sin(t * 0.7), sin(t * 0.7), cos(t * 0.7)) * q.yz;
  float d = distance(p, cameraPosition);
  vA = smoothstep(15.0, 11.0, d) * smoothstep(0.7, 1.6, d);
  vCol = iAt.w > 0.0 ? mix(vec3(0.75, 0.2, 0.03), vec3(0.85, 0.42, 0.06), iAt.z) : mix(vec3(0.8, 0.38, 0.45), vec3(0.85, 0.6, 0.62), iAt.z);
  gl_Position = projectionMatrix * viewMatrix * vec4(p + q * vA, 1.0);
}`,`
varying vec3 vCol; varying float vA;
void main() {
  if (vA < 0.02) discard;
  gl_FragColor = vec4(vCol * 0.62, 1.0);
  #include <colorspace_fragment>
}`,{side:F}))}embers(){const t=this.run.map.all("fire"),e=18,o=e*t.length,r=new Float32Array(o*4),n=new Float32Array(o*3);if(o){for(let a=0;a<o;a++){const c=t[Math.floor(a/e)];r.set([g(a,1,40),g(a,2,40),g(a,3,40),0],a*4),n.set([c.x,c.y,c.z],a*3)}this.add(C(O(.055,.055),o,{iAt:[r,4],iFire:[n,3]}),this.mat(`
attribute vec4 iAt; attribute vec3 iFire;
uniform float uT;
varying float vA;
void main() {
  float k = fract(iAt.x + uT * (0.22 + 0.2 * iAt.y)), a = iAt.z * 6.28 + uT * 0.8;
  vec3 c = iFire + vec3(cos(a) * (0.15 + k * 0.7), 0.4 + k * 3.4, sin(a * 1.3) * (0.15 + k * 0.7));
  vA = 1.0 - k;
  vec4 v = viewMatrix * vec4(c, 1.0);
  v.xy += position.xy * (0.5 + vA);
  gl_Position = projectionMatrix * v;
}`,`
varying float vA;
void main() { gl_FragColor = vec4(vec3(1.5, 0.55, 0.12) * vA, 1.0); 
  #include <colorspace_fragment>
}`,{transparent:!0,depthWrite:!1,blending:yt}))}}gates(){const t=this.run.map.all("gate");if(!t.length)return;const e=this.mat(`
varying vec2 vP; varying vec4 vFog;
${A}
${P}
void main() { vP = position.xy; vec4 wp = modelMatrix * vec4(position, 1.0); vFog = envFog(wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }`,`
varying vec2 vP; varying vec4 vFog;
uniform float uT;
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  #define H(q) fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5)
  return mix(mix(H(i), H(i + vec2(1, 0)), f.x), mix(H(i + vec2(0, 1)), H(i + vec2(1, 1)), f.x), f.y); }
void main() {
  // the doorway is 3 x 5 about the origin; beyond it only the glow
  vec2 e = max(abs(vP) - vec2(1.5, 2.5), 0.0);
  float inside = step(e.x + e.y, 0.0), r = length(e);
  float s = n2(vec2(vP.x * 3.4, vP.y * 0.35 - uT * 0.5)) * 0.6 + n2(vec2(vP.x * 9.0 + 4.0, vP.y * 0.8 - uT * 1.1)) * 0.4;
  float core = exp(-vP.x * vP.x * 1.4);
  vec3 c = mix(vec3(0.34, 0.12, 0.85), vec3(1.25, 0.95, 1.5), smoothstep(0.35, 0.95, s * 0.55 + core * 0.55));
  float a = inside * (0.55 + 0.4 * s) + (1.0 - inside) * 0.38 * exp(-r * 1.5);
  c = mix(vec3(0.42, 0.18, 0.95), c, inside);
  a *= 1.0 - vFog.a * 0.7;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * inside * 0.8);
}`,{transparent:!0,depthWrite:!1,side:F,forceSinglePass:!0,blending:V,blendSrc:S,blendDst:wt});for(const r of t)this.add(O(8,10),e,3).position.set(r.x,r.y+2.5,r.z);const o=this.run.map.all("gate:out")[0];o&&(this.out=this.add(O(8,10),e,3),this.out.position.set(o.x,o.y+2.5,o.z),this.out.visible=!1)}}const Ft=4.4,Pt=.35,q=[.62,.95,1.7],Tt={base:"#8b8782",alt:"#74706c",rate:.25,noise:.16},ot={base:"#3a3f4a",alt:"#2e323b",rate:.2,top:"#59606e",noise:.1},Ct={a:s=>{if(s.w<12||s.h<12)return;const t=s.w>>1,e=s.h>>1;for(let o=0;o<3;o++)s.glow("#9fe4ff",t-1-o,e-5+o,2+o*2,1,1),s.glow("#9fe4ff",t-1-o,e+4-o,2+o*2,1,1);s.p("#5d5a57",0,0,s.w,1).p("#5d5a57",0,s.h-1,s.w,1)}},Ot=s=>{s.bone("root",null,0,0,0).bone("body","root",0,10,0),s.box("body",0,1,0,20,18,20,Tt,Ct);for(const t of[0,17])s.box("body",0,t,0,21.4,3,21.4,ot,void 0,{key:"band"});for(const t of[-1,1])s.box("body",t*10.6,8,0,1.4,4,6,ot,void 0,{key:"grip"});return{legLen:1}};function _t(s,t,e){const o=t.player,r=o.wish,n=s.pos.x-o.pos.x,a=s.pos.z-o.pos.z,c=(s.kind.box.w+o.box.w)/2+.14;if(!s.onGround||s.n.over||o.dead||o.up!==s.up||!o.onGround||Math.abs((o.up>0?o.pos.y:o.pos.y+o.box.h)-s.soles)>.6||t.combat.darting)return;const p=Math.abs(n)>Math.abs(a),d=Math.abs(p?n:a),v=p?a:n,i=Math.sign(p?n:a),l=(p?r.x:r.z)*i;if(d>c||Math.abs(v)>.85||l<.6*Math.hypot(r.x,r.z)||l<.25)return;const h=2.6;p?(s.vel.x=i*h,s.vel.z*=.5,o.vel.z+=(v*5-o.vel.z)*Math.min(1,e*10)):(s.vel.z=i*h,s.vel.x*=.5,o.vel.x+=(v*5-o.vel.x)*Math.min(1,e*10)),(s.n.slide=(s.n.slide??0)-e)<=0&&(s.n.slide=.32,t.sfx("flipDud",{x:s.pos.x,y:s.my,z:s.pos.z,vol:.35,pitch:-9}),R(s.pos.x-(p?i*.6:0),s.soles,s.pos.z-(p?0:i*.6),s.up,4,1.6))}const G={id:"load",hp:9999,box:{w:1.3,h:1.25},weight:.86,speed:0,model:Ot,burst:9144194,think(s,t,e){s.awake=!1,s.face=s.yaw,s.hp=s.maxHp,s.kind===G&&_t(s,t,e)},guard(s,t,e){const o=s.pos.x-e.x,r=s.pos.z-e.z,n=Math.hypot(o,r)||1,a=e.heavy?12:7;return e.from!=="world"&&(s.vel.x+=o/n*a,s.vel.z+=r/n*a,s.stun=.3,s.n.jolt=1),0},pose(s,t){const e=s.joints,o=ht(12,t);s.n.jolt=Math.max(0,(s.n.jolt??0)-t*4),zt(e.body,o,s.onGround?0:Math.sin(s.age*5)*.16,0,s.n.jolt*Math.sin(s.age*40)*.06+(s.onGround?0:Math.cos(s.age*4)*.13))}},Lt={base:"#46506a",alt:"#39425a",rate:.25,noise:.12},St=s=>{s.bone("root",null,0,0,0).bone("body","root",0,2,0);for(const[t,e,o,r]of[[0,0,0,.1],[5,0,4,.5],[-6,0,2,-.4],[2,3,-4,.9],[-3,3,4,-.8],[0,6,0,.3]])s.box("body",t,e,o,13,3,11,Lt,{f:n=>n.p("#c8973f",1,0,n.w-2,1)},{rot:[0,r,.06],key:"tile"});return{legLen:1}},I={...G,id:"heap",box:{w:1.1,h:.6},model:St,weight:.4,think(s,t,e){G.think(s,t,e),s.onGround&&(s.n.lies=(s.n.lies??0)+e)>9&&(s.dead=!0,R(s.pos.x,s.soles,s.pos.z,s.up,6,2))}},z=s=>s.kind===G||s.kind===I||s.kind.id==="shell";class Et{constructor(t,e){this.run=t,this.pack=e,this.side=t.player.up}medals=0;seen={turns:0,taken:0,crashed:0,crushed:0,home:0,house:0};passed=null;drawn=null;lit=null;landed=null;bump=15;side=1;group=0;get reach(){return Ft+this.medals*Pt}goes(t){const e=t.kind.id;return t.dead||t.up!==this.run.player.up||t.n.over||t.n.hurl?!1:e==="imp"||e==="bearer"||z(t)?!0:e==="guard"?!t.onGround||t.stun>.05||t.reeling>0||t.n.open>0||t.state==="open":e==="house"?t.state==="kneel":e==="doors"?["dizzy","jam","stuck"].includes(t.state)||t.n.open>0:!1}near(t){const e=this.run.player.pos;return Math.hypot(t.pos.x-e.x,t.pos.z-e.z)<this.reach+t.kind.box.w/2&&Math.abs(t.my-e.y-.9)<6}update(t){const e=this.run,o=e.player,r=!o.dead&&e.flip.ready;o.up!==this.side&&(this.side=o.up,e.flip.since<.2&&!o.dead&&this.turned());for(const n of e.actors.list)if(!(n.dead||n.n.hurl))if(n.n.over&&(!e.party||e.party.owns(n)))this.fall(n,t);else{const a=r&&this.near(n)&&this.goes(n),c=n.n.blue=K((n.n.blue??0)+(a?5:-5)*t),p=Math.max(this.lit?.(n)??0,c*(o.onGround?.5:1));n.dye=p>.01?[1+(q[0]-1)*p,1+(q[1]-1)*p,1+(q[2]-1)*p]:null}}turned(){const t=this.run,e=t.player,o=-e.up;this.seen.turns++,this.group++;let r=0;for(const n of t.actors.list){if(n.dead||n.up!==o||n.n.over||!this.near(n))continue;e.up=o;const a=this.goes(n);if(e.up=-o,!a){n.kind.id==="guard"&&(n.n.clang=1,t.sfx("block",{x:n.pos.x,y:n.my,z:n.pos.z,vol:.4,pitch:-5}));continue}this.take(n),r++,n.kind.id==="house"&&this.seen.house++}this.seen.taken+=r,this.seen.home+=this.pack.turned(e.pos.x,e.pos.y+.9,e.pos.z,this.reach+2.6),r&&(t.sfx("sweep",{pitch:-7,vol:.7}),t.punch(0,4))}take(t){this.run.party?.claim(t,!0),t.n.sure=z(t)&&(this.lit?.(t)??0)>0?1:0,t.n.over=1,t.n.group=this.group,t.n.came=0,t.n.lies=0,t.turn(),t.vel.y=2,t.floor=t.up>0?_:$,t.vel.x*=.4,t.vel.z*=.4,t.n.tok&&this.pack.free(t,1),z(t)||t.enter(t.kind.id==="doors"?"dizzy":"idle"),t.stun=2.4,t.dye=q;for(let e=0,o=L.amount(8);e<o;e++){const r=e/o*6.28;L.add({kind:B.PIXEL,x:t.pos.x+Math.cos(r)*.7,y:t.my,z:t.pos.z+Math.sin(r)*.7,vx:0,vy:5*-t.up,vz:0,life:.45,size:.096,grow:.02,r:.36,g:.675,b:.8,lit:D.SELF,outT:.3})}}fall(t,e){t.stun=Math.max(t.stun,.2),t.n.came+=e;const o=t.n.sure&&!t.n.half?this.drawn?.(t):null;if(o){const n=o.x-t.pos.x,a=o.y-t.my,c=o.z-t.pos.z,p=Math.hypot(n,a,c)||1,d=Math.min(p,(6+34*K(t.n.came*1.6))*e);t.pos.x+=n/p*d,t.pos.y+=a/p*d,t.pos.z+=c/p*d,t.vel.x=t.vel.y=t.vel.z=0,t.onGround=!1,(p<3.2||t.n.came>2.5)&&(t.n.half=1,this.passed?.(t))}else!t.n.half&&!o&&Math.abs(t.my-(_+$)/2)<2&&(t.n.half=1,this.passed?.(t));const r=z(t)&&!t.n.sure&&!t.n.half?this.drawn?.(t):null;if(r){const n=Math.hypot(r.x-t.pos.x,r.z-t.pos.z)||1,a=Math.min(15,n*4),c=Math.min(1,e*9);t.vel.x+=((r.x-t.pos.x)/n*a-t.vel.x)*c,t.vel.z+=((r.z-t.pos.z)/n*a-t.vel.z)*c}if(!r&&t.kind!==I&&t.n.came>.35){let n=null,a=z(t)?3.8:4.2;for(const c of this.run.actors.list){if(c===t||c.dead||c.up!==t.up||c.n.over||z(c))continue;const p=Math.hypot(c.pos.x-t.pos.x,c.pos.z-t.pos.z);p<a&&(a=p,n=c)}n&&(t.vel.x+=((n.pos.x-t.pos.x)*2.6-t.vel.x)*Math.min(1,e*7),t.vel.z+=((n.pos.z-t.pos.z)*2.6-t.vel.z)*Math.min(1,e*7))}L.room(.6)&&L.add({kind:B.PIXEL,x:t.pos.x+(Math.random()-.5)*t.kind.box.w,y:t.my,z:t.pos.z+(Math.random()-.5)*t.kind.box.w,vx:0,vy:0,vz:0,life:.4,size:.08,grow:.02,r:.27,g:.54,b:.8,a:.7,lit:D.SELF,outT:.3}),t.onGround&&!o&&t.n.came>.12?this.crash(t):t.n.came>4&&(t.n.over=t.n.half=0,t.dye=null)}crash(t){const e=this.run,o=t.kind.box.w>1.6,r=z(t)||o,n=t.pos.x,a=t.pos.z,c=t.soles,p=o?3.6:r?2.6:2.1,d=o?40:r?24:13;t.n.over=t.n.half=0,t.dye=null,t.vel.x=t.vel.y=t.vel.z=0,t.stun=.7,this.seen.crashed++,e.sfx(r?"slam":"impact",{x:n,y:c,z:a,vol:r?1:.55,pitch:r?-2:5}),e.shake(.25,r?.2:.1),R(n,c,a,t.up,r?22:10,r?6:4);let v=0;for(const i of e.actors.list)if(!(i===t||i.dead||i.up!==t.up||i.n.over||i.n.group===t.n.group&&!z(t)||Math.hypot(i.pos.x-n,i.pos.z-a)>p+i.kind.box.w/2||Math.abs(i.soles-c)>2.4)){if(z(i)){const l=Math.hypot(i.pos.x-n,i.pos.z-a)||1;i.vel.x+=(i.pos.x-n)/l*5,i.vel.z+=(i.pos.z-a)/l*5;continue}e.actors.hit(i,{dmg:d,x:n,z:a,push:7,lift:7,heavy:!0,breaks:!0,stop:.08,from:"world"})&&(v++,this.count())}this.seen.crushed+=v,z(t)||(this.count(),t.stun=0,e.actors.hit(t,{dmg:t.kind.id==="house"?55:t.kind.id==="doors"?38:this.bump,x:n+.1,z:a,push:0,lift:4,heavy:!0,breaks:!0,from:"world"}),t.dead||(t.stun=1.1)),t.kind===I&&(t.n.lies=7),this.landed?.(t)}count(){const t=this.run.combat;t.combo++,t.comboT=2.4,t.tally.hits++,t.tally.best=Math.max(t.tally.best,t.combo)}}export{X as C,Q as L,Et as P,G as a,z as b,Ht as c,I as h,C as i,tt as l};
