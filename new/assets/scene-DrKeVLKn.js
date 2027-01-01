import{a$ as D,aO as A,aZ as C,aR as B}from"./Problem-BRzm61Hf.js";import{C as F,a as L,ak as V,D as P,an as Z,al as k,ce as b,cw as Y,cx as U,ct as et,e as ot,bC as it,c8 as st,Z as O,_ as nt,bp as H,cs as at,cq as rt,bs as ct,I as vt,av as lt}from"./three-core-C5ccs-7M.js";import{cc as p,ah as X,ag as $}from"./main-D9od04Rn.js";const R={fog:new F(.42,.17,.13),top:new F(.075,.045,.15),low:new F(.085,.045,.14),ambient:new F(.13,.095,.14),sky:new F(.4,.27,.38),key:new F(1,.42,.18),dir:new L(-.42,.16,-.89).normalize(),near:46,far:128},I=.3,ft=4.5,E=`
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }`;class ht{constructor(s,n,e){this.root=s,this.time=e,this.sheets(n),this.falls(n),this.wheels(n)}mats=[];geos=[];mesh(s,n,e,i,v=0){const a=new V({uniforms:{...D,uT:this.time},vertexShader:n,fragmentShader:e,side:P,...i}),l=new Z(s,a);l.renderOrder=v,this.mats.push(a),this.geos.push(s),this.root.add(l)}sheets(s){const n=s.all("water"),e=[],i=[],v=[],a=[];for(let y=0;y+1<n.length;y+=2){const u=n[y],r=n[y+1],t=u.yaw??1,o=Math.max(1,Math.round((r.z-u.z)/6)),c=e.length/3;for(let f=0;f<=o;f++)for(const d of[0,1])e.push(d?r.x:u.x,u.y+I*t,u.z+(r.z-u.z)*f/o),i.push(t,d*(r.x-u.x),r.x-u.x),v.push(u.z,r.z);for(let f=0;f<o;f++){const d=c+f*2;a.push(d,d+2,d+1,d+1,d+2,d+3)}}if(!n.length)return;const l=new k;l.setAttribute("position",new b(e,3)),l.setAttribute("aOwn",new b(i,3)),l.setAttribute("aEnds",new b(v,2)),l.setIndex(a),this.mesh(l,`
attribute vec3 aOwn; attribute vec2 aEnds; varying vec2 vEnds;
varying vec3 vW; varying vec3 vOwn; varying vec4 vFog;
${A}
${C}
void main() { vW = position; vOwn = aOwn; vEnds = aEnds; vFog = envFog(position); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,`
varying vec2 vEnds;
varying vec3 vW; varying vec3 vOwn; varying vec4 vFog;
uniform float uT;
${A}
${B}
${E}
void main() {
  vec2 q = floor(vec2(vW.x, vW.z - uT * ${ft.toFixed(1)}) * 8.0 + 0.5) / 8.0; // (as coarse as everything else here is painted)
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
}`,{})}falls(s){const n=[],e=[],i=[],v=s.all("fall"),a=s.all("veil"),l=17,y=(r,t,o,c,f)=>{const d=n.length/3;for(let m=0;m<=r;m++)for(const g of[0,1])n.push(...t(m/r,g)),e.push(g*o,m/r*c,f,o);for(let m=0;m<r;m++){const g=d+m*2;i.push(g,g+2,g+1,g+1,g+2,g+3)}};for(let r=0;r+1<v.length;r+=2){const t=v[r],o=v[r+1],c=t.yaw??1;y(7,(f,d)=>[d?o.x:t.x,t.y+c*(I-f*f*l),t.z+1.9*f*(2-f)],o.x-t.x,l,0)}for(let r=0;r+1<a.length;r+=2){const t=a[r],o=a[r+1];y(3,(c,f)=>[t.x+.35*Math.sqrt(c),t.y+(o.y-t.y)*c,f?o.z:t.z],Math.abs(o.z-t.z),Math.abs(o.y-t.y),1)}if(!i.length)return;const u=new k;u.setAttribute("position",new b(n,3)),u.setAttribute("aOwn",new b(e,4)),u.setIndex(i),this.mesh(u,`
attribute vec4 aOwn;
varying vec4 vOwn; varying vec4 vFog;
${A}
${C}
void main() { vOwn = aOwn; vFog = envFog(position); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,`
varying vec4 vOwn; varying vec4 vFog;
uniform float uT;
${E}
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
}`,{transparent:!0,depthWrite:!1},2)}wheels(s){const n=s.all("wheel");if(!n.length)return;const e=[],i=[],v=[],a=4.6,l=(t,o,c,f,d,m,g)=>{const h=new it(t,o,c).toNonIndexed();h.translate(d,f,0),h.rotateX(m),e.push(...h.attributes.position.array),i.push(...h.attributes.normal.array);for(let w=0;w<h.attributes.position.count;w++)v.push(g);h.dispose()},y=12;for(let t=0;t<y;t++){const o=t/y*Math.PI*2;l(2,.9,.14,a+.1,0,o,.8);for(const c of[-.95,.95])l(.16,.34,2*Math.PI*a/y+.1,a-.35,c,o,.6),t%2===0&&l(.18,a,.26,a/2,c,o,.7)}l(2.9,.7,.7,0,0,0,.5);const u=new k,r=new Y;u.setAttribute("position",new b(e,3)),r.setAttribute("position",u.attributes.position),r.setAttribute("normal",new b(i,3)),r.setAttribute("aTone",new b(v,1)),r.setAttribute("iAt",new U(new Float32Array(n.flatMap(t=>[t.x,t.y,t.z,t.yaw??1])),4)),r.instanceCount=n.length,r.boundingSphere=new et(new L(n[0].x+11,57,n[0].z),24),this.mesh(r,`
attribute vec4 iAt; attribute float aTone;
uniform float uT; uniform vec3 uAmbient; uniform vec3 uFillHigh; uniform vec3 uKeyCol; uniform vec3 uKeyDir;
varying vec3 vCol; varying vec4 vFog;
${A}
${C}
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
}`,{side:ot})}dispose(){for(const s of this.mats)s.dispose();for(const s of this.geos)s.dispose()}}const _=($+X)/2,G=667,q=new L(R.dir.x,.045,R.dir.z).normalize().multiplyScalar(700),K=`
uniform float uRoll;
vec3 rolled(vec3 w) { float c = cos(uRoll), s = sin(uRoll); vec2 q = w.xy - vec2(48.5, ${_.toFixed(1)}); return vec3(vec2(48.5, ${_.toFixed(1)}) + vec2(q.x * c - q.y * s, q.x * s + q.y * c), w.z); }`,dt=x=>({...D,...x}),j=`
${A}
${B}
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
}`;function N(){const x=[],s=[],n=[[-.5,.16],[-.42,.24],[0,.4],[.42,.24],[.5,.16]];n.forEach(([i,v])=>{for(let a=0;a<6;a++){const l=a/6*Math.PI*2;x.push(Math.cos(l)*v,i,Math.sin(l)*v)}});for(let i=0;i<n.length-1;i++)for(let v=0;v<6;v++){const a=i*6+v,l=i*6+(v+1)%6;s.push(a,a+6,l,l,a+6,l+6)}const e=new k;return e.setAttribute("position",new b(x,3)),e.setIndex(s),e}function M(x,s,n){const e=new Y;e.index=x.index;for(const i of Object.keys(x.attributes))e.setAttribute(i,x.attributes[i]);for(const[i,[v,a]]of Object.entries(n))e.setAttribute(i,new U(v,a));return e.instanceCount=s,e}const T=(x=1,s=1)=>new lt(x,s);class mt{constructor(s,n=!1){if(this.run=s,this.eye=s.host.renderer.camera.position,s.scene.add(this.root),n||(this.sun=this.sunset(),this.sun.rotation.y=Math.atan2(-q.x,-q.z)),this.quarters(),n){this.adrift(),this.embers();return}this.ropes(),this.adrift(),this.petals(),this.embers(),this.gates(),this.water=new ht(this.root,s.map,this.time)}root=new st;time={value:0};sun=null;roll={value:0};eye;mats=[];water=null;out=null;way(s){this.out&&(this.out.visible=s)}update(s){this.time.value+=s,this.sun?.position.copy(this.eye).add(q)}dispose(){this.water?.dispose(),this.root.removeFromParent(),this.root.traverse(s=>{s.geometry?.dispose()});for(const s of this.mats)s.dispose()}mat(s,n,e={},i={}){const v=new V({uniforms:dt({uT:this.time,...i}),vertexShader:s,fragmentShader:n,...e});return this.mats.push(v),v}add(s,n,e=0){const i=new Z(s,n);return i.frustumCulled=!1,i.renderOrder=e,this.root.add(i),i}sunset(){return this.add(T(1500,760),this.mat(`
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
}`,{transparent:!0,depthWrite:!1,blending:H,blendSrc:O,blendDst:O,blendSrcAlpha:nt,blendDstAlpha:O}),-2)}quarters(){const s=[],n=[];let e=0;const i=this.run.home?58:0,v=(t,o,c,f)=>{e++;const d=p(e,4)<.16,m=d?8+p(e,1)*4:14+p(e,1)*16,g=d?m:14+p(e,2)*16,h=20+p(e,5)*12-f*7-(t<50?5:0),w=d?18+p(e,3)*5:9+p(e,3)*7;s.push(t,c>0?h-40:2*_-h+40,o,c*(a?2:1)),n.push(m,w,g,e)};let a=!1;for(const t of[1,-1]){for(let o=0;o<G;o+=23)for(const c of[-1,1])v(50+c*(52+i+p(o,c+t,5)*14),o+p(o,c+t,6)*10,t,1),v(50+c*(82+i+p(o,c+t,7)*20),o+p(o,c+t,8)*14,t,0),v(50+c*(124+i+p(o,c+t,10)*60),o+p(o,c+t,9)*14,t,0);a=!0;for(let o=-30;o<=130;o+=21)v(o,-372-i-p(o,t,11)*50,t,0),v(o+9,440+i+p(o,t,12)*40,t,0);a=!1}const l=[],y=[],u=(t,o,c,f,d)=>{const m=[[-1,-1],[1,-1],[1,1],[-1,1]];for(let g=0;g<4;g++){const[h,w]=m[g],[z,S]=m[(g+1)%4];for(const[J,Q,tt,W]of[[h,w,t,c],[h,w,o,f],[z,S,o,f],[h,w,t,c],[z,S,o,f],[z,S,t,c]])l.push(J*W,tt,Q*W),y.push(d+(g&1)*.25)}};u(-1,0,.42,.56,0);for(let t=0;t<3;t++){const o=.46-t*.12,c=t/3;u(c,c+.24,o,o,1),u(c+.22,c+.36,o+.13,t===2?.02:o-.14,2)}const r=new k;r.setAttribute("position",new b(l,3)),r.setAttribute("aKind",new b(y,1)),this.add(M(r,s.length/4,{iAt:[new Float32Array(s),4],iSize:[new Float32Array(n),4]}),this.mat(`
attribute vec4 iAt; attribute vec4 iSize; attribute float aKind;
${K}
varying vec3 vL; varying vec3 vW; varying float vKind; varying float vSeed;
void main() {
  vec3 q = vec3(position.x * iSize.x, position.y < 0.0 ? 0.0 : 40.0 + position.y * iSize.y, position.z * iSize.z);
  vL = vec3(q.x, position.y * 3.0, q.z); vKind = aKind; vSeed = iSize.w;
  float row = step(abs(iAt.w), 1.5), z = mix(iAt.z, cameraPosition.z - 330.0 + mod(iAt.z - cameraPosition.z + 330.0, ${G.toFixed(1)}), row);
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
}`,{side:P},{uRoll:this.roll}))}ropes(){const s=this.run.map.all("rope"),n=[],e=[],i=[],v=[[1.25,.2,.06],[1.3,.42,.08],[1.25,.2,.06],[1.3,.75,.25]],a=[[1.2,.62,.16],[.75,.24,.9],[1.2,.62,.16],[.2,.55,1.1]];for(let r=0;r+1<s.length;r+=2){const t=s[r],o=s[r+1],c=t.yaw??1,f=Math.hypot(o.x-t.x,o.z-t.z),d=Math.round(f/2.9),m=h=>t.y+(o.y-t.y)*h-c*f*.055*4*h*(1-h),g=d*2;for(let h=0;h<g;h++)for(const w of[h/g,(h+1)/g])n.push(t.x+.5+(o.x-t.x)*w,m(w),t.z+.5+(o.z-t.z)*w);for(let h=1;h<d;h++){const w=h/d,z=(c>0?v:a)[(h+r)%4];e.push(t.x+.5+(o.x-t.x)*w,m(w),t.z+.5+(o.z-t.z)*w,c),i.push(z[0],z[1],z[2])}}if(!e.length)return;this.add(M(N(),e.length/4,{iAt:[new Float32Array(e),4],iCol:[new Float32Array(i),3]}),this.mat(`
attribute vec4 iAt; attribute vec3 iCol;
uniform float uT;
varying vec3 vCol; varying float vH; varying float vRib; varying vec4 vFog;
${A}
${C}
void main() {
  float ph = iAt.x * 0.7 + iAt.z * 1.3, s = sin(uT * 1.3 + ph) * 0.09 + sin(uT * 0.47 + ph * 2.0) * 0.05;
  float down = 0.62 - position.y * 0.92;
  vec3 wp = vec3(iAt.x + position.x + s * down * 0.4, iAt.y - iAt.w * down, iAt.z + position.z + s * down);
  vCol = iCol * (0.94 + 0.06 * sin(uT * 5.0 + ph * 3.0)); vH = position.y; vRib = position.y * 7.0; vFog = envFog(wp);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`,j,{side:P}));const l=new k;l.setAttribute("position",new b(n,3));const y=new at({color:1839126});this.mats.push(y);const u=new rt(l,y);this.root.add(u)}adrift(){const n=new Float32Array(256),e=new Float32Array(192);for(let i=0;i<64;i++){const v=i&1?1:-1;n.set([50+v*(24+p(i,1,20)*42),p(i,2,20),p(i,3,20)*300,i%4<2?1:-1],i*4),e.set(i%4<2?[1.3,.45,.12]:[1.2,.7,.3],i*3)}this.add(M(N(),64,{iAt:[n,4],iCol:[e,3]}),this.mat(`
attribute vec4 iAt; attribute vec3 iCol;
uniform float uT;
${K}
varying vec3 vCol; varying float vH; varying float vRib; varying vec4 vFog;
${A}
${C}
void main() {
  float k = fract(iAt.y + uT * (0.006 + 0.004 * fract(iAt.y * 7.3)));
  float ph = iAt.y * 40.0, grow = smoothstep(0.0, 0.1, k) * smoothstep(1.0, 0.86, k);
  vec3 c = vec3(iAt.x + sin(uT * 0.21 + ph) * 2.0, ${_.toFixed(1)} + iAt.w * (k * 62.0 - 40.0), cameraPosition.z - 150.0 + mod(iAt.z - cameraPosition.z + 150.0, 300.0) + cos(uT * 0.17 + ph) * 2.0);
  grow *= smoothstep(150.0, 130.0, abs(c.z - cameraPosition.z));
  vec3 wp = rolled(c + position * vec3(1.5, 1.7 * iAt.w, 1.5) * grow);
  vCol = iCol * (0.9 + 0.1 * sin(uT * 3.0 + ph)); vH = position.y; vRib = 0.5; vFog = envFog(wp);
  vFog.a *= 0.55; // (lights carry further than walls)
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`,j,{side:P},{uRoll:this.roll}))}petals(){const n=new Float32Array(440);for(let e=0;e<110;e++)n.set([p(e,1,30),p(e,2,30),p(e,3,30),e%2?1:-1],e*4);this.add(M(T(.13,.1),110,{iAt:[n,4]}),this.mat(`
attribute vec4 iAt;
uniform float uT;
varying vec3 vCol; varying float vA;
void main() {
  vec3 box = vec3(30.0, ${(X-$).toFixed(1)}, 30.0);
  float ph = iAt.x * 50.0;
  vec3 p = iAt.xyz * box + vec3(uT * 0.5 + sin(uT * 0.6 + ph) * 0.8, -iAt.w * uT * (0.55 + 0.3 * iAt.z), uT * 0.28 + cos(uT * 0.5 + ph) * 0.7);
  vec3 org = vec3(cameraPosition.x - 15.0, ${$.toFixed(1)}, cameraPosition.z - 15.0);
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
}`,{side:P}))}embers(){const s=this.run.map.all("fire"),n=18,e=n*s.length,i=new Float32Array(e*4),v=new Float32Array(e*3);if(e){for(let a=0;a<e;a++){const l=s[Math.floor(a/n)];i.set([p(a,1,40),p(a,2,40),p(a,3,40),0],a*4),v.set([l.x,l.y,l.z],a*3)}this.add(M(T(.055,.055),e,{iAt:[i,4],iFire:[v,3]}),this.mat(`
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
}`,{transparent:!0,depthWrite:!1,blending:ct}))}}gates(){const s=this.run.map.all("gate");if(!s.length)return;const n=this.mat(`
varying vec2 vP; varying vec4 vFog;
${A}
${C}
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
}`,{transparent:!0,depthWrite:!1,side:P,forceSinglePass:!0,blending:H,blendSrc:O,blendDst:vt});for(const i of s)this.add(T(8,10),n,3).position.set(i.x,i.y+2.5,i.z);const e=this.run.map.all("gate:out")[0];e&&(this.out=this.add(T(8,10),n,3),this.out.position.set(e.x,e.y+2.5,e.z),this.out.visible=!1)}}export{R as C,j as L,mt as a,M as i,N as l};
