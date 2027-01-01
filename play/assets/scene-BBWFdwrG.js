import{aQ as F,bu as $,aN as E,fa as k,bs as L,bt as ht,b3 as et,aS as A,b1 as C,aV as it}from"./Problem-BaooCEji.js";import{C as dt}from"./Level-DVmNPi6_.js";import{C as P,a as N,ak as st,D as T,an as nt,al as O,ce as z,cw as at,cx as rt,ct as ut,e as pt,bC as gt,c8 as mt,Z as I,_ as yt,bp as B,cs as wt,cq as xt,bs as bt,I as zt,av as At}from"./three-core-C5ccs-7M.js";import{bX as m,a0 as ct,$ as D}from"./main-BpOJULlF.js";const _=6253688,V=4542297,X=13205304,K=5606304,W=24,d=(x,t)=>x+Math.random()*(t-x);class Lt extends dt{hold=.045;constructor(t,i=12890772){super(t,{cut:_,charged:X,counter:K,bits:[4147539,5661294,7108740],dust:i})}get away(){return this.run.view.away}bits(t,i,e,o,n,s,r=1){for(let l=0,f=F.amount(o);l<f;l++){const v=Math.random()*6.28,a=this.c.bits[l%this.c.bits.length],c=n*d(.3,.8),h=u=>((a>>u&255)/255)**2;F.add({kind:$.PIXEL,x:t,y:i,z:e,vx:Math.cos(v)*c+(s?.x??0)*c,vy:d(-.5,.25)*n*r,vz:Math.sin(v)*c+(s?.z??0)*c,life:d(.7,1.05),size:d(.06,.12),grow:.02,r:h(16),g:h(8),b:h(0),grav:-11*r,drag:.7,spin:d(-6,6),outT:.25})}}snow(t,i,e,o,n,s){for(let r=0,l=F.amount(o);r<l;r++){const f=Math.random()*6.28,v=n*d(.3,1);F.add({kind:$.DOT,x:t+Math.cos(f)*.2,y:i+d(-.2,.3),z:e+Math.sin(f)*.2,vx:Math.cos(f)*v,vy:d(-.2,.9)*s,vz:Math.sin(f)*v,life:d(.6,1.1),size:d(.035,.065),grow:0,r:.9,g:.94,b:1,a:.9,drag:3,outT:.35})}}tile(t,i,e,o,n,s){if(E())return;const r=this.near(t,i,e,.35),l=this.run.host.renderer.camera.position,f=Math.random()*6.28,v=d(.4,1.4);Math.hypot(r.x-l.x,r.y-l.y,r.z-l.z)<1.5||this.toss({kind:L.PIECE,of:k.TILE,size:o,color:Math.random()<.5?_:V,spin:d(-7,7),life:d(.7,.95)},r.x,r.y,r.z,{x:(n?.x??0)*2+Math.cos(f)*v,y:d(-1,1.2)*s,z:(n?.z??0)*2+Math.sin(f)*v},{g:-13,floor:r.y-50*s,up:s})}row(t,i,e,o,n,s,r,l,f,v,a=1){const c=s===1?-1:1,h=this.away?{x:n.x,z:n.z}:{x:-n.z*c,z:n.x*c};this.marks.add({kind:L.BOW,x:i,y:e,z:o,dx:h.x,dy:s===2?.06:.42*c,dz:h.z,w:r,h:l,bend:(s===2?.7:.5)*this.face(n),life:v,color:f,a,grid:W,dry:t})}crack(t,i,e,o,n,s,r=.42,l=0){const f=this.near(t,i,e,this.away?.55:.3);this.marks.add({kind:L.BREAK,...f,dx:0,dy:s,dz:0,w:o,h:o,life:r,color:n,a:1,grid:W,dry:k.TILE,wait:l})}swing(t,i,e,o,n,s){if(E())return;const r=this.away?1:.8;this.row(k.TILE,t+o.x*s,i+o.y*s-.1,e+o.z*s,o,n,s*(n===2?1.9:1.45)*r,s*.55*r,_,.3,.85)}heave(t,i,e,o,n,s){const r=!this.away,l=r?.8:.5;E()||this.row(k.CHAIN,t+o.x*s*l,i+o.y*s*l-(r?.2:0),e+o.z*s*l,o,2,s*(r?1.25:1.1)*(1+.2*n),s*.45,X,.36),this.dust(t+o.x,i-1,e+o.z,4,2.6,.7),this.snow(t+o.x,i-.8,e+o.z,8,3,1)}blow(t){const{x:i,y:e,z:o,d:n,big:s,how:r,a:l,far:f}=t,v=this.away?1:.72,a=l.up;if(this.crack(i,e+(this.away?0:.12*a),o,(r?1.6:s?1.35:1)*v*f,r==="counter"?K:_,a,r?.46:s?.4:.3),t.first&&r==="counter"&&!E()&&this.row(k.TILE,i,e,o,n,1,2.3*f*(.4+.6*v),.7*f*v,K,.34),this.bits(i,e,o,r?8:s?6:3,s?4.2:3,n,a),this.snow(i,e,o,r?9:s?6:3,2.4,a),s&&t.first)for(let c=0;c<(r?2:1);c++)this.tile(i,e,o,r?.42:.34,n,a);r&&this.dust(l.pos.x,l.soles+.15*a,l.pos.z,6,2.6,.75,a)}slam(t,i,e,o,n){this.marks.add({kind:L.BREAK,x:t,y:i+.07*o,z:e,dx:0,dy:0,dz:-1,w:3.4,h:3.4,life:.55,color:n?_:V,a:n?.95:.8,grid:W,dry:k.TILE,flat:!0}),this.dust(t,i+.15*o,e,10,5,.75,o),this.snow(t,i+.2*o,e,14,5,o),this.bits(t,i+.2*o,e,n?10:6,4,null,o);for(let s=0;s<(n?4:2);s++)this.tile(t+Math.cos(s*1.7+t)*1.7,i+.2*o,e+Math.sin(s*1.7+t)*1.7,d(.28,.4),null,o)}gone(t){const i=t.kind.box.w,e=t.kind.box.h,o=t.kind.burst,n=s=>((o>>s&255)/255)**2;this.dust(t.pos.x,t.my-e*.2,t.pos.z,7,1.1,Math.min(1.1,.5+i*.4),t.up);for(let s=0,r=F.amount(16);s<r;s++){const l=Math.random()*6.28,f=d(.6,2.2);F.add({kind:$.PIXEL,x:t.pos.x+d(-.4,.4)*i,y:t.pos.y+Math.random()*e,z:t.pos.z+d(-.4,.4)*i,vx:Math.cos(l)*f,vy:d(-1.4,.4)*t.up,vz:Math.sin(l)*f,life:d(.8,1.25),size:d(.08,.15),grow:.04,r:n(16),g:n(8),b:n(0),grav:-d(8,12)*t.up,drag:.8,spin:d(-6,6),outT:.3})}for(let s=0,r=i>1.5?7:3;s<r;s++)this.tile(t.pos.x+d(-.4,.4)*i,t.my+d(-.3,.3)*e,t.pos.z+d(-.4,.4)*i,d(.3,.42)*Math.min(1.5,.7+i*.3),null,t.up);this.bits(t.pos.x,t.my,t.pos.z,7,3,null,t.up),this.snow(t.pos.x,t.my,t.pos.z,10,2,t.up)}step(t,i,e,o,n){super.step(t,i,e,o,n),this.snow(t,i+.2*n,e,9,2.6,n)}blink(t,i,e){super.blink(t,i,e),this.snow(t,i+.8,e,12,1.6,1)}gather(t,i,e,o,n){if(super.gather(t,i,e,o,n),n){const s=this.run.player.aimDir(),r=!this.away;for(let l=0,f=F.amount(5);l<f;l++)F.add({kind:$.PIXEL,x:t+(r?s.x*1.6:0),y:i+(r?s.y*1.6:0),z:e+(r?s.z*1.6:0),vx:d(-1.6,1.6),vy:d(-.4,1.6),vz:d(-1.6,1.6),life:d(.2,.34),size:.03,grow:0,r:1,g:.62,b:.22,lit:ht.SELF,outT:.1})}}line(t,i,e,o,n,s){this.marks.add({kind:L.BOW,x:t+o.x*n/2,y:i+o.y*n/2,z:e+o.z*n/2,dx:o.x,dy:o.y,dz:o.z,w:n,h:Math.max(.4,s),bend:.06,life:.32,color:11122370,a:1,grid:W,dry:k.CHAIN})}}const Y={fog:new P(.42,.17,.13),top:new P(.075,.045,.15),low:new P(.085,.045,.14),ambient:new P(.13,.095,.14),sky:new P(.4,.27,.38),key:new P(1,.42,.18),dir:new N(-.42,.16,-.89).normalize(),near:46,far:128},Z=.3,Ft=4.5,Q=`
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }`;class Mt{constructor(t,i,e){this.root=t,this.time=e,this.sheets(i),this.falls(i),this.wheels(i)}mats=[];geos=[];mesh(t,i,e,o,n=0){const s=new st({uniforms:{...et,uT:this.time},vertexShader:i,fragmentShader:e,side:T,...o}),r=new nt(t,s);r.renderOrder=n,this.mats.push(s),this.geos.push(t),this.root.add(r)}sheets(t){const i=t.all("water"),e=[],o=[],n=[],s=[];for(let l=0;l+1<i.length;l+=2){const f=i[l],v=i[l+1],a=f.yaw??1,c=Math.max(1,Math.round((v.z-f.z)/6)),h=e.length/3;for(let u=0;u<=c;u++)for(const g of[0,1])e.push(g?v.x:f.x,f.y+Z*a,f.z+(v.z-f.z)*u/c),o.push(a,g*(v.x-f.x),v.x-f.x),n.push(f.z,v.z);for(let u=0;u<c;u++){const g=h+u*2;s.push(g,g+2,g+1,g+1,g+2,g+3)}}if(!i.length)return;const r=new O;r.setAttribute("position",new z(e,3)),r.setAttribute("aOwn",new z(o,3)),r.setAttribute("aEnds",new z(n,2)),r.setIndex(s),this.mesh(r,`
attribute vec3 aOwn; attribute vec2 aEnds; varying vec2 vEnds;
varying vec3 vW; varying vec3 vOwn; varying vec4 vFog;
${A}
${C}
void main() { vW = position; vOwn = aOwn; vEnds = aEnds; vFog = envFog(position); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,`
varying vec2 vEnds;
varying vec3 vW; varying vec3 vOwn; varying vec4 vFog;
uniform float uT;
${A}
${it}
${Q}
void main() {
  vec2 q = floor(vec2(vW.x, vW.z - uT * ${Ft.toFixed(1)}) * 8.0 + 0.5) / 8.0; // (as coarse as everything else here is painted)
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
}`,{})}falls(t){const i=[],e=[],o=[],n=t.all("fall"),s=t.all("veil"),r=17,l=(v,a,c,h,u)=>{const g=i.length/3;for(let w=0;w<=v;w++)for(const y of[0,1])i.push(...a(w/v,y)),e.push(y*c,w/v*h,u,c);for(let w=0;w<v;w++){const y=g+w*2;o.push(y,y+2,y+1,y+1,y+2,y+3)}};for(let v=0;v+1<n.length;v+=2){const a=n[v],c=n[v+1],h=a.yaw??1;l(7,(u,g)=>[g?c.x:a.x,a.y+h*(Z-u*u*r),a.z+1.9*u*(2-u)],c.x-a.x,r,0)}for(let v=0;v+1<s.length;v+=2){const a=s[v],c=s[v+1];l(3,(h,u)=>[a.x+.35*Math.sqrt(h),a.y+(c.y-a.y)*h,u?c.z:a.z],Math.abs(c.z-a.z),Math.abs(c.y-a.y),1)}if(!o.length)return;const f=new O;f.setAttribute("position",new z(i,3)),f.setAttribute("aOwn",new z(e,4)),f.setIndex(o),this.mesh(f,`
attribute vec4 aOwn;
varying vec4 vOwn; varying vec4 vFog;
${A}
${C}
void main() { vOwn = aOwn; vFog = envFog(position); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,`
varying vec4 vOwn; varying vec4 vFog;
uniform float uT;
${Q}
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
}`,{transparent:!0,depthWrite:!1},2)}wheels(t){const i=t.all("wheel");if(!i.length)return;const e=[],o=[],n=[],s=4.6,r=(a,c,h,u,g,w,y)=>{const p=new gt(a,c,h).toNonIndexed();p.translate(g,u,0),p.rotateX(w),e.push(...p.attributes.position.array),o.push(...p.attributes.normal.array);for(let b=0;b<p.attributes.position.count;b++)n.push(y);p.dispose()},l=12;for(let a=0;a<l;a++){const c=a/l*Math.PI*2;r(2,.9,.14,s+.1,0,c,.8);for(const h of[-.95,.95])r(.16,.34,2*Math.PI*s/l+.1,s-.35,h,c,.6),a%2===0&&r(.18,s,.26,s/2,h,c,.7)}r(2.9,.7,.7,0,0,0,.5);const f=new O,v=new at;f.setAttribute("position",new z(e,3)),v.setAttribute("position",f.attributes.position),v.setAttribute("normal",new z(o,3)),v.setAttribute("aTone",new z(n,1)),v.setAttribute("iAt",new rt(new Float32Array(i.flatMap(a=>[a.x,a.y,a.z,a.yaw??1])),4)),v.instanceCount=i.length,v.boundingSphere=new ut(new N(i[0].x+11,57,i[0].z),24),this.mesh(v,`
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
}`,{side:pt})}dispose(){for(const t of this.mats)t.dispose();for(const t of this.geos)t.dispose()}}const H=(D+ct)/2,U=667,G=new N(Y.dir.x,.045,Y.dir.z).normalize().multiplyScalar(700),J=`
uniform float uRoll;
vec3 rolled(vec3 w) { float c = cos(uRoll), s = sin(uRoll); vec2 q = w.xy - vec2(48.5, ${H.toFixed(1)}); return vec3(vec2(48.5, ${H.toFixed(1)}) + vec2(q.x * c - q.y * s, q.x * s + q.y * c), w.z); }`,kt=x=>({...et,...x}),tt=`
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
}`;function ot(){const x=[],t=[],i=[[-.5,.16],[-.42,.24],[0,.4],[.42,.24],[.5,.16]];i.forEach(([o,n])=>{for(let s=0;s<6;s++){const r=s/6*Math.PI*2;x.push(Math.cos(r)*n,o,Math.sin(r)*n)}});for(let o=0;o<i.length-1;o++)for(let n=0;n<6;n++){const s=o*6+n,r=o*6+(n+1)%6;t.push(s,s+6,r,r,s+6,r+6)}const e=new O;return e.setAttribute("position",new z(x,3)),e.setIndex(t),e}function q(x,t,i){const e=new at;e.index=x.index;for(const o of Object.keys(x.attributes))e.setAttribute(o,x.attributes[o]);for(const[o,[n,s]]of Object.entries(i))e.setAttribute(o,new rt(n,s));return e.instanceCount=t,e}const S=(x=1,t=1)=>new At(x,t);class _t{constructor(t,i=!1){if(this.run=t,this.eye=t.host.renderer.camera.position,t.scene.add(this.root),i||(this.sun=this.sunset(),this.sun.rotation.y=Math.atan2(-G.x,-G.z)),this.quarters(),i){this.adrift(),this.embers();return}this.ropes(),this.adrift(),this.petals(),this.embers(),this.gates(),this.water=new Mt(this.root,t.map,this.time)}root=new mt;time={value:0};sun=null;roll={value:0};eye;mats=[];water=null;out=null;way(t){this.out&&(this.out.visible=t)}update(t){this.time.value+=t,this.sun?.position.copy(this.eye).add(G)}dispose(){this.water?.dispose(),this.root.removeFromParent(),this.root.traverse(t=>{t.geometry?.dispose()});for(const t of this.mats)t.dispose()}mat(t,i,e={},o={}){const n=new st({uniforms:kt({uT:this.time,...o}),vertexShader:t,fragmentShader:i,...e});return this.mats.push(n),n}add(t,i,e=0){const o=new nt(t,i);return o.frustumCulled=!1,o.renderOrder=e,this.root.add(o),o}sunset(){return this.add(S(1500,760),this.mat(`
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
}`,{transparent:!0,depthWrite:!1,blending:B,blendSrc:I,blendDst:I,blendSrcAlpha:yt,blendDstAlpha:I}),-2)}quarters(){const t=[],i=[];let e=0;const o=this.run.home?58:0,n=(a,c,h,u)=>{e++;const g=m(e,4)<.16,w=g?8+m(e,1)*4:14+m(e,1)*16,y=g?w:14+m(e,2)*16,p=20+m(e,5)*12-u*7-(a<50?5:0),b=g?18+m(e,3)*5:9+m(e,3)*7;t.push(a,h>0?p-40:2*H-p+40,c,h*(s?2:1)),i.push(w,b,y,e)};let s=!1;for(const a of[1,-1]){for(let c=0;c<U;c+=23)for(const h of[-1,1])n(50+h*(52+o+m(c,h+a,5)*14),c+m(c,h+a,6)*10,a,1),n(50+h*(82+o+m(c,h+a,7)*20),c+m(c,h+a,8)*14,a,0),n(50+h*(124+o+m(c,h+a,10)*60),c+m(c,h+a,9)*14,a,0);s=!0;for(let c=-30;c<=130;c+=21)n(c,-372-o-m(c,a,11)*50,a,0),n(c+9,440+o+m(c,a,12)*40,a,0);s=!1}const r=[],l=[],f=(a,c,h,u,g)=>{const w=[[-1,-1],[1,-1],[1,1],[-1,1]];for(let y=0;y<4;y++){const[p,b]=w[y],[M,R]=w[(y+1)%4];for(const[vt,lt,ft,j]of[[p,b,a,h],[p,b,c,u],[M,R,c,u],[p,b,a,h],[M,R,c,u],[M,R,a,h]])r.push(vt*j,ft,lt*j),l.push(g+(y&1)*.25)}};f(-1,0,.42,.56,0);for(let a=0;a<3;a++){const c=.46-a*.12,h=a/3;f(h,h+.24,c,c,1),f(h+.22,h+.36,c+.13,a===2?.02:c-.14,2)}const v=new O;v.setAttribute("position",new z(r,3)),v.setAttribute("aKind",new z(l,1)),this.add(q(v,t.length/4,{iAt:[new Float32Array(t),4],iSize:[new Float32Array(i),4]}),this.mat(`
attribute vec4 iAt; attribute vec4 iSize; attribute float aKind;
${J}
varying vec3 vL; varying vec3 vW; varying float vKind; varying float vSeed;
void main() {
  vec3 q = vec3(position.x * iSize.x, position.y < 0.0 ? 0.0 : 40.0 + position.y * iSize.y, position.z * iSize.z);
  vL = vec3(q.x, position.y * 3.0, q.z); vKind = aKind; vSeed = iSize.w;
  float row = step(abs(iAt.w), 1.5), z = mix(iAt.z, cameraPosition.z - 330.0 + mod(iAt.z - cameraPosition.z + 330.0, ${U.toFixed(1)}), row);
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
}`,{side:T},{uRoll:this.roll}))}ropes(){const t=this.run.map.all("rope"),i=[],e=[],o=[],n=[[1.25,.2,.06],[1.3,.42,.08],[1.25,.2,.06],[1.3,.75,.25]],s=[[1.2,.62,.16],[.75,.24,.9],[1.2,.62,.16],[.2,.55,1.1]];for(let v=0;v+1<t.length;v+=2){const a=t[v],c=t[v+1],h=a.yaw??1,u=Math.hypot(c.x-a.x,c.z-a.z),g=Math.round(u/2.9),w=p=>a.y+(c.y-a.y)*p-h*u*.055*4*p*(1-p),y=g*2;for(let p=0;p<y;p++)for(const b of[p/y,(p+1)/y])i.push(a.x+.5+(c.x-a.x)*b,w(b),a.z+.5+(c.z-a.z)*b);for(let p=1;p<g;p++){const b=p/g,M=(h>0?n:s)[(p+v)%4];e.push(a.x+.5+(c.x-a.x)*b,w(b),a.z+.5+(c.z-a.z)*b,h),o.push(M[0],M[1],M[2])}}if(!e.length)return;this.add(q(ot(),e.length/4,{iAt:[new Float32Array(e),4],iCol:[new Float32Array(o),3]}),this.mat(`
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
}`,tt,{side:T}));const r=new O;r.setAttribute("position",new z(i,3));const l=new wt({color:1839126});this.mats.push(l);const f=new xt(r,l);this.root.add(f)}adrift(){const i=new Float32Array(256),e=new Float32Array(192);for(let o=0;o<64;o++){const n=o&1?1:-1;i.set([50+n*(24+m(o,1,20)*42),m(o,2,20),m(o,3,20)*300,o%4<2?1:-1],o*4),e.set(o%4<2?[1.3,.45,.12]:[1.2,.7,.3],o*3)}this.add(q(ot(),64,{iAt:[i,4],iCol:[e,3]}),this.mat(`
attribute vec4 iAt; attribute vec3 iCol;
uniform float uT;
${J}
varying vec3 vCol; varying float vH; varying float vRib; varying vec4 vFog;
${A}
${C}
void main() {
  float k = fract(iAt.y + uT * (0.006 + 0.004 * fract(iAt.y * 7.3)));
  float ph = iAt.y * 40.0, grow = smoothstep(0.0, 0.1, k) * smoothstep(1.0, 0.86, k);
  vec3 c = vec3(iAt.x + sin(uT * 0.21 + ph) * 2.0, ${H.toFixed(1)} + iAt.w * (k * 62.0 - 40.0), cameraPosition.z - 150.0 + mod(iAt.z - cameraPosition.z + 150.0, 300.0) + cos(uT * 0.17 + ph) * 2.0);
  grow *= smoothstep(150.0, 130.0, abs(c.z - cameraPosition.z));
  vec3 wp = rolled(c + position * vec3(1.5, 1.7 * iAt.w, 1.5) * grow);
  vCol = iCol * (0.9 + 0.1 * sin(uT * 3.0 + ph)); vH = position.y; vRib = 0.5; vFog = envFog(wp);
  vFog.a *= 0.55; // (lights carry further than walls)
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`,tt,{side:T},{uRoll:this.roll}))}petals(){const i=new Float32Array(440);for(let e=0;e<110;e++)i.set([m(e,1,30),m(e,2,30),m(e,3,30),e%2?1:-1],e*4);this.add(q(S(.13,.1),110,{iAt:[i,4]}),this.mat(`
attribute vec4 iAt;
uniform float uT;
varying vec3 vCol; varying float vA;
void main() {
  vec3 box = vec3(30.0, ${(ct-D).toFixed(1)}, 30.0);
  float ph = iAt.x * 50.0;
  vec3 p = iAt.xyz * box + vec3(uT * 0.5 + sin(uT * 0.6 + ph) * 0.8, -iAt.w * uT * (0.55 + 0.3 * iAt.z), uT * 0.28 + cos(uT * 0.5 + ph) * 0.7);
  vec3 org = vec3(cameraPosition.x - 15.0, ${D.toFixed(1)}, cameraPosition.z - 15.0);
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
}`,{side:T}))}embers(){const t=this.run.map.all("fire"),i=18,e=i*t.length,o=new Float32Array(e*4),n=new Float32Array(e*3);if(e){for(let s=0;s<e;s++){const r=t[Math.floor(s/i)];o.set([m(s,1,40),m(s,2,40),m(s,3,40),0],s*4),n.set([r.x,r.y,r.z],s*3)}this.add(q(S(.055,.055),e,{iAt:[o,4],iFire:[n,3]}),this.mat(`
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
}`,{transparent:!0,depthWrite:!1,blending:bt}))}}gates(){const t=this.run.map.all("gate");if(!t.length)return;const i=this.mat(`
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
}`,{transparent:!0,depthWrite:!1,side:T,forceSinglePass:!0,blending:B,blendSrc:I,blendDst:zt});for(const o of t)this.add(S(8,10),i,3).position.set(o.x,o.y+2.5,o.z);const e=this.run.map.all("gate:out")[0];e&&(this.out=this.add(S(8,10),i,3),this.out.position.set(e.x,e.y+2.5,e.z),this.out.visible=!1)}}export{Y as C,tt as L,Lt as T,_t as a,q as i,ot as l};
