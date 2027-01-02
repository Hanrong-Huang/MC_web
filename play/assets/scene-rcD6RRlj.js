import{aR as k,bu as I,aO as $,gh as A,bK as M,bt as dt,b4 as et,aT as F,b2 as _,aW as it}from"./Problem-DKzfA4yu.js";import{C as ft}from"./Level-y4r_-Z-K.js";import{C as O,a as j,ak as st,D as L,an as nt,al as q,ce as z,cw as at,cx as rt,ct as ut,e as pt,bC as gt,c8 as mt,Z as W,_ as yt,bp as X,cs as wt,cq as xt,bs as bt,I as zt,av as At}from"./three-core-C5ccs-7M.js";import{bW as m,Z as ct,Y as D}from"./main-CAgmF1mT.js";const P=6253688,B=4542297,G=13205304,H=5606304,C=24,f=(x,t)=>x+Math.random()*(t-x);class Lt extends ft{hold=.045;constructor(t,i=12890772){super(t,{cut:P,charged:G,counter:H,bits:[4147539,5661294,7108740],dust:i})}get away(){return this.run.view.away}bits(t,i,e,o,n,s,a=1){for(let v=0,h=k.amount(o);v<h;v++){const l=Math.random()*6.28,r=this.c.bits[v%this.c.bits.length],c=n*f(.3,.8),d=u=>((r>>u&255)/255)**2;k.add({kind:I.PIXEL,x:t,y:i,z:e,vx:Math.cos(l)*c+(s?.x??0)*c,vy:f(-.5,.25)*n*a,vz:Math.sin(l)*c+(s?.z??0)*c,life:f(.7,1.05),size:f(.06,.12),grow:.02,r:d(16),g:d(8),b:d(0),grav:-11*a,drag:.7,spin:f(-6,6),outT:.25})}}snow(t,i,e,o,n,s){for(let a=0,v=k.amount(o);a<v;a++){const h=Math.random()*6.28,l=n*f(.3,1);k.add({kind:I.DOT,x:t+Math.cos(h)*.2,y:i+f(-.2,.3),z:e+Math.sin(h)*.2,vx:Math.cos(h)*l,vy:f(-.2,.9)*s,vz:Math.sin(h)*l,life:f(.6,1.1),size:f(.035,.065),grow:0,r:.9,g:.94,b:1,a:.9,drag:3,outT:.35})}}tile(t,i,e,o,n,s){if($())return;const a=this.near(t,i,e,.35),v=this.run.host.renderer.camera.position,h=Math.random()*6.28,l=f(.4,1.4);Math.hypot(a.x-v.x,a.y-v.y,a.z-v.z)<1.5||this.toss({kind:M.PIECE,of:A.TILE,size:o,color:Math.random()<.5?P:B,spin:f(-7,7),life:f(.7,.95)},a.x,a.y,a.z,{x:(n?.x??0)*2+Math.cos(h)*l,y:f(-1,1.2)*s,z:(n?.z??0)*2+Math.sin(h)*l},{g:-13,floor:a.y-50*s,up:s})}row(t,i,e,o,n,s,a,v,h,l,r=1){const c=s===1?-1:1,d=this.away?{x:n.x,z:n.z}:{x:-n.z*c,z:n.x*c};this.marks.add({kind:M.BOW,x:i,y:e,z:o,dx:d.x,dy:s===2?.06:.42*c,dz:d.z,w:a,h:v,bend:(s===2?.7:.5)*this.face(n),life:l,color:h,a:r,grid:C,dry:t})}crack(t,i,e,o,n,s,a=.42,v=0){const h=this.near(t,i,e,this.away?.55:.3);this.marks.add({kind:M.BREAK,...h,dx:0,dy:s,dz:0,w:o,h:o,life:a,color:n,a:1,grid:C,dry:A.TILE,wait:v})}swing(t,i,e,o,n,s){if($())return;const a=this.away?1:.8;this.row(A.TILE,t+o.x*s,i+o.y*s-.1,e+o.z*s,o,n,s*(n===2?1.9:1.45)*a,s*.55*a,P,.3,.85)}heave(t,i,e,o,n,s){const a=!this.away,v=a?.8:.5;$()||this.row(A.CHAIN,t+o.x*s*v,i+o.y*s*v-(a?.2:0),e+o.z*s*v,o,2,s*(a?1.25:1.1)*(1+.2*n),s*.45,G,.36),this.dust(t+o.x,i-1,e+o.z,4,2.6,.7),this.snow(t+o.x,i-.8,e+o.z,8,3,1)}blow(t){const{x:i,y:e,z:o,d:n,big:s,how:a,a:v,far:h}=t,l=this.away?1:.72,r=v.up;if(this.crack(i,e+(this.away?0:.12*r),o,(a?1.6:s?1.35:1)*l*h,a==="counter"?H:P,r,a?.46:s?.4:.3),t.first&&a==="counter"&&!$()&&this.row(A.TILE,i,e,o,n,1,2.3*h*(.4+.6*l),.7*h*l,H,.34),this.bits(i,e,o,a?8:s?6:3,s?4.2:3,n,r),this.snow(i,e,o,a?9:s?6:3,2.4,r),s&&t.first)for(let c=0;c<(a?2:1);c++)this.tile(i,e,o,a?.42:.34,n,r);a&&this.dust(v.pos.x,v.soles+.15*r,v.pos.z,6,2.6,.75,r)}slam(t,i,e,o,n){this.marks.add({kind:M.BREAK,x:t,y:i+.07*o,z:e,dx:0,dy:0,dz:-1,w:3.4,h:3.4,life:.55,color:n?P:B,a:n?.95:.8,grid:C,dry:A.TILE,flat:!0}),this.dust(t,i+.15*o,e,10,5,.75,o),this.snow(t,i+.2*o,e,14,5,o),this.bits(t,i+.2*o,e,n?10:6,4,null,o);for(let s=0;s<(n?4:2);s++)this.tile(t+Math.cos(s*1.7+t)*1.7,i+.2*o,e+Math.sin(s*1.7+t)*1.7,f(.28,.4),null,o)}gone(t){const i=t.kind.box.w,e=t.kind.box.h,o=t.kind.burst,n=s=>((o>>s&255)/255)**2;this.dust(t.pos.x,t.my-e*.2,t.pos.z,7,1.1,Math.min(1.1,.5+i*.4),t.up);for(let s=0,a=k.amount(16);s<a;s++){const v=Math.random()*6.28,h=f(.6,2.2);k.add({kind:I.PIXEL,x:t.pos.x+f(-.4,.4)*i,y:t.pos.y+Math.random()*e,z:t.pos.z+f(-.4,.4)*i,vx:Math.cos(v)*h,vy:f(-1.4,.4)*t.up,vz:Math.sin(v)*h,life:f(.8,1.25),size:f(.08,.15),grow:.04,r:n(16),g:n(8),b:n(0),grav:-f(8,12)*t.up,drag:.8,spin:f(-6,6),outT:.3})}for(let s=0,a=i>1.5?7:3;s<a;s++)this.tile(t.pos.x+f(-.4,.4)*i,t.my+f(-.3,.3)*e,t.pos.z+f(-.4,.4)*i,f(.3,.42)*Math.min(1.5,.7+i*.3),null,t.up);this.bits(t.pos.x,t.my,t.pos.z,7,3,null,t.up),this.snow(t.pos.x,t.my,t.pos.z,10,2,t.up)}step(t,i,e,o,n){super.step(t,i,e,o,n),this.snow(t,i+.2*n,e,9,2.6,n)}blink(t,i,e){super.blink(t,i,e),this.snow(t,i+.8,e,12,1.6,1)}gather(t,i,e,o,n){if(super.gather(t,i,e,o,n),n){const s=this.run.player.aimDir(),a=!this.away;for(let v=0,h=k.amount(5);v<h;v++)k.add({kind:I.PIXEL,x:t+(a?s.x*1.6:0),y:i+(a?s.y*1.6:0),z:e+(a?s.z*1.6:0),vx:f(-1.6,1.6),vy:f(-.4,1.6),vz:f(-1.6,1.6),life:f(.2,.34),size:.03,grow:0,r:1,g:.62,b:.22,lit:dt.SELF,outT:.1})}}quake(t,i,e,o,n){const s=Math.min(6.5,n*1.3);this.marks.add({kind:M.BREAK,x:t,y:i+.07*o,z:e,dx:0,dy:0,dz:-1,w:s,h:s,life:.65,color:B,a:.95,grid:16,dry:A.TILE,flat:!0});for(let a=0,v=Math.min(6,1+Math.round(n*.9));a<v;a++){const h=a/v*6.28+t;this.tile(t+Math.cos(h)*s*.3,i+.2*o,e+Math.sin(h)*s*.3,f(.3,.5),{x:Math.cos(h),y:0,z:Math.sin(h)},o)}this.bits(t,i+.2*o,e,Math.min(14,4+Math.round(n*2)),3+n*.6,null,o),this.snow(t,i+.2*o,e,8+Math.round(n*2),3+n*.5,o)}split(t,i,e,o,n,s=!1){this.crack(t,i,e,o,s?G:P,n,.55);for(let a=0;a<3;a++)this.tile(t+f(-.3,.3)*o,i,e+f(-.3,.3)*o,f(.34,.5),null,n)}cord(t,i,e,o){[t,i,e]=this.fromHand(t,i,e);const n=Math.hypot(o.x-t,o.y-i,o.z-e)||1;this.marks.add({kind:M.BOW,x:(t+o.x)/2,y:(i+o.y)/2,z:(e+o.z)/2,dx:(o.x-t)/n,dy:(o.y-i)/n,dz:(o.z-e)/n,w:n,h:.4,bend:.04,life:.34,color:9148323,a:1,grid:C,dry:A.CHAIN})}wide(t,i,e,o,n,s,a=!1){this.marks.add({kind:M.BOW,x:t,y:i,z:e,dx:-o.z,dy:a?0:.3,dz:o.x,w:n,h:s,bend:a?.3:.6,life:.36,color:a?H:P,a:.95,grid:C,dry:A.TILE})}line(t,i,e,o,n,s){this.marks.add({kind:M.BOW,x:t+o.x*n/2,y:i+o.y*n/2,z:e+o.z*n/2,dx:o.x,dy:o.y,dz:o.z,w:n,h:Math.max(.4,s),bend:.06,life:.32,color:11122370,a:1,grid:C,dry:A.CHAIN})}trace(t,i,e,o,n,s,a,v){this.marks.add({kind:M.BOW,x:t,y:i,z:e,dx:o.x,dy:o.y,dz:o.z,w:n,h:s,bend:a,life:v+.06,color:9148323,a:1,grid:C,dry:A.CHAIN})}}const Y={fog:new O(.42,.17,.13),top:new O(.075,.045,.15),low:new O(.085,.045,.14),ambient:new O(.13,.095,.14),sky:new O(.4,.27,.38),key:new O(1,.42,.18),dir:new j(-.42,.16,-.89).normalize(),near:46,far:128},Z=.3,Mt=4.5,U=`
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }`;class Ft{constructor(t,i,e){this.root=t,this.time=e,this.sheets(i),this.falls(i),this.wheels(i)}mats=[];geos=[];mesh(t,i,e,o,n=0){const s=new st({uniforms:{...et,uT:this.time},vertexShader:i,fragmentShader:e,side:L,...o}),a=new nt(t,s);a.renderOrder=n,this.mats.push(s),this.geos.push(t),this.root.add(a)}sheets(t){const i=t.all("water"),e=[],o=[],n=[],s=[];for(let v=0;v+1<i.length;v+=2){const h=i[v],l=i[v+1],r=h.yaw??1,c=Math.max(1,Math.round((l.z-h.z)/6)),d=e.length/3;for(let u=0;u<=c;u++)for(const g of[0,1])e.push(g?l.x:h.x,h.y+Z*r,h.z+(l.z-h.z)*u/c),o.push(r,g*(l.x-h.x),l.x-h.x),n.push(h.z,l.z);for(let u=0;u<c;u++){const g=d+u*2;s.push(g,g+2,g+1,g+1,g+2,g+3)}}if(!i.length)return;const a=new q;a.setAttribute("position",new z(e,3)),a.setAttribute("aOwn",new z(o,3)),a.setAttribute("aEnds",new z(n,2)),a.setIndex(s),this.mesh(a,`
attribute vec3 aOwn; attribute vec2 aEnds; varying vec2 vEnds;
varying vec3 vW; varying vec3 vOwn; varying vec4 vFog;
${F}
${_}
void main() { vW = position; vOwn = aOwn; vEnds = aEnds; vFog = envFog(position); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,`
varying vec2 vEnds;
varying vec3 vW; varying vec3 vOwn; varying vec4 vFog;
uniform float uT;
${F}
${it}
${U}
void main() {
  vec2 q = floor(vec2(vW.x, vW.z - uT * ${Mt.toFixed(1)}) * 8.0 + 0.5) / 8.0; // (as coarse as everything else here is painted)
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
}`,{})}falls(t){const i=[],e=[],o=[],n=t.all("fall"),s=t.all("veil"),a=17,v=(l,r,c,d,u)=>{const g=i.length/3;for(let w=0;w<=l;w++)for(const y of[0,1])i.push(...r(w/l,y)),e.push(y*c,w/l*d,u,c);for(let w=0;w<l;w++){const y=g+w*2;o.push(y,y+2,y+1,y+1,y+2,y+3)}};for(let l=0;l+1<n.length;l+=2){const r=n[l],c=n[l+1],d=r.yaw??1;v(7,(u,g)=>[g?c.x:r.x,r.y+d*(Z-u*u*a),r.z+1.9*u*(2-u)],c.x-r.x,a,0)}for(let l=0;l+1<s.length;l+=2){const r=s[l],c=s[l+1];v(3,(d,u)=>[r.x+.35*Math.sqrt(d),r.y+(c.y-r.y)*d,u?c.z:r.z],Math.abs(c.z-r.z),Math.abs(c.y-r.y),1)}if(!o.length)return;const h=new q;h.setAttribute("position",new z(i,3)),h.setAttribute("aOwn",new z(e,4)),h.setIndex(o),this.mesh(h,`
attribute vec4 aOwn;
varying vec4 vOwn; varying vec4 vFog;
${F}
${_}
void main() { vOwn = aOwn; vFog = envFog(position); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,`
varying vec4 vOwn; varying vec4 vFog;
uniform float uT;
${U}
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
}`,{transparent:!0,depthWrite:!1},2)}wheels(t){const i=t.all("wheel");if(!i.length)return;const e=[],o=[],n=[],s=4.6,a=(r,c,d,u,g,w,y)=>{const p=new gt(r,c,d).toNonIndexed();p.translate(g,u,0),p.rotateX(w),e.push(...p.attributes.position.array),o.push(...p.attributes.normal.array);for(let b=0;b<p.attributes.position.count;b++)n.push(y);p.dispose()},v=12;for(let r=0;r<v;r++){const c=r/v*Math.PI*2;a(2,.9,.14,s+.1,0,c,.8);for(const d of[-.95,.95])a(.16,.34,2*Math.PI*s/v+.1,s-.35,d,c,.6),r%2===0&&a(.18,s,.26,s/2,d,c,.7)}a(2.9,.7,.7,0,0,0,.5);const h=new q,l=new at;h.setAttribute("position",new z(e,3)),l.setAttribute("position",h.attributes.position),l.setAttribute("normal",new z(o,3)),l.setAttribute("aTone",new z(n,1)),l.setAttribute("iAt",new rt(new Float32Array(i.flatMap(r=>[r.x,r.y,r.z,r.yaw??1])),4)),l.instanceCount=i.length,l.boundingSphere=new ut(new j(i[0].x+11,57,i[0].z),24),this.mesh(l,`
attribute vec4 iAt; attribute float aTone;
uniform float uT; uniform vec3 uAmbient; uniform vec3 uFillHigh; uniform vec3 uKeyCol; uniform vec3 uKeyDir;
varying vec3 vCol; varying vec4 vFog;
${F}
${_}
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
}`,{side:pt})}dispose(){for(const t of this.mats)t.dispose();for(const t of this.geos)t.dispose()}}const R=(D+ct)/2,J=667,N=new j(Y.dir.x,.045,Y.dir.z).normalize().multiplyScalar(700),Q=`
uniform float uRoll;
vec3 rolled(vec3 w) { float c = cos(uRoll), s = sin(uRoll); vec2 q = w.xy - vec2(48.5, ${R.toFixed(1)}); return vec3(vec2(48.5, ${R.toFixed(1)}) + vec2(q.x * c - q.y * s, q.x * s + q.y * c), w.z); }`,kt=x=>({...et,...x}),tt=`
${F}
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
}`;function ot(){const x=[],t=[],i=[[-.5,.16],[-.42,.24],[0,.4],[.42,.24],[.5,.16]];i.forEach(([o,n])=>{for(let s=0;s<6;s++){const a=s/6*Math.PI*2;x.push(Math.cos(a)*n,o,Math.sin(a)*n)}});for(let o=0;o<i.length-1;o++)for(let n=0;n<6;n++){const s=o*6+n,a=o*6+(n+1)%6;t.push(s,s+6,a,a,s+6,a+6)}const e=new q;return e.setAttribute("position",new z(x,3)),e.setIndex(t),e}function S(x,t,i){const e=new at;e.index=x.index;for(const o of Object.keys(x.attributes))e.setAttribute(o,x.attributes[o]);for(const[o,[n,s]]of Object.entries(i))e.setAttribute(o,new rt(n,s));return e.instanceCount=t,e}const E=(x=1,t=1)=>new At(x,t);class _t{constructor(t,i=!1){if(this.run=t,this.eye=t.host.renderer.camera.position,t.scene.add(this.root),i||(this.sun=this.sunset(),this.sun.rotation.y=Math.atan2(-N.x,-N.z)),this.quarters(),i){this.adrift(),this.embers();return}this.ropes(),this.adrift(),this.petals(),this.embers(),this.gates(),this.water=new Ft(this.root,t.map,this.time)}root=new mt;time={value:0};sun=null;roll={value:0};eye;mats=[];water=null;out=null;way(t){this.out&&(this.out.visible=t)}update(t){this.time.value+=t,this.sun?.position.copy(this.eye).add(N)}dispose(){this.water?.dispose(),this.root.removeFromParent(),this.root.traverse(t=>{t.geometry?.dispose()});for(const t of this.mats)t.dispose()}mat(t,i,e={},o={}){const n=new st({uniforms:kt({uT:this.time,...o}),vertexShader:t,fragmentShader:i,...e});return this.mats.push(n),n}add(t,i,e=0){const o=new nt(t,i);return o.frustumCulled=!1,o.renderOrder=e,this.root.add(o),o}sunset(){return this.add(E(1500,760),this.mat(`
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
}`,{transparent:!0,depthWrite:!1,blending:X,blendSrc:W,blendDst:W,blendSrcAlpha:yt,blendDstAlpha:W}),-2)}quarters(){const t=[],i=[];let e=0;const o=this.run.home?58:0,n=(r,c,d,u)=>{e++;const g=m(e,4)<.16,w=g?8+m(e,1)*4:14+m(e,1)*16,y=g?w:14+m(e,2)*16,p=20+m(e,5)*12-u*7-(r<50?5:0),b=g?18+m(e,3)*5:9+m(e,3)*7;t.push(r,d>0?p-40:2*R-p+40,c,d*(s?2:1)),i.push(w,b,y,e)};let s=!1;for(const r of[1,-1]){for(let c=0;c<J;c+=23)for(const d of[-1,1])n(50+d*(52+o+m(c,d+r,5)*14),c+m(c,d+r,6)*10,r,1),n(50+d*(82+o+m(c,d+r,7)*20),c+m(c,d+r,8)*14,r,0),n(50+d*(124+o+m(c,d+r,10)*60),c+m(c,d+r,9)*14,r,0);s=!0;for(let c=-30;c<=130;c+=21)n(c,-372-o-m(c,r,11)*50,r,0),n(c+9,440+o+m(c,r,12)*40,r,0);s=!1}const a=[],v=[],h=(r,c,d,u,g)=>{const w=[[-1,-1],[1,-1],[1,1],[-1,1]];for(let y=0;y<4;y++){const[p,b]=w[y],[T,K]=w[(y+1)%4];for(const[lt,vt,ht,V]of[[p,b,r,d],[p,b,c,u],[T,K,c,u],[p,b,r,d],[T,K,c,u],[T,K,r,d]])a.push(lt*V,ht,vt*V),v.push(g+(y&1)*.25)}};h(-1,0,.42,.56,0);for(let r=0;r<3;r++){const c=.46-r*.12,d=r/3;h(d,d+.24,c,c,1),h(d+.22,d+.36,c+.13,r===2?.02:c-.14,2)}const l=new q;l.setAttribute("position",new z(a,3)),l.setAttribute("aKind",new z(v,1)),this.add(S(l,t.length/4,{iAt:[new Float32Array(t),4],iSize:[new Float32Array(i),4]}),this.mat(`
attribute vec4 iAt; attribute vec4 iSize; attribute float aKind;
${Q}
varying vec3 vL; varying vec3 vW; varying float vKind; varying float vSeed;
void main() {
  vec3 q = vec3(position.x * iSize.x, position.y < 0.0 ? 0.0 : 40.0 + position.y * iSize.y, position.z * iSize.z);
  vL = vec3(q.x, position.y * 3.0, q.z); vKind = aKind; vSeed = iSize.w;
  float row = step(abs(iAt.w), 1.5), z = mix(iAt.z, cameraPosition.z - 330.0 + mod(iAt.z - cameraPosition.z + 330.0, ${J.toFixed(1)}), row);
  float in1 = mix(1.0, smoothstep(330.0, 270.0, abs(z - cameraPosition.z)), row); // (sunk into the haze where it comes and goes)
  vW = rolled(vec3(iAt.x + q.x, iAt.y + (q.y - (1.0 - in1) * 60.0) * sign(iAt.w), z + q.z));
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`,`
${F}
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
}`,{side:L},{uRoll:this.roll}))}ropes(){const t=this.run.map.all("rope"),i=[],e=[],o=[],n=[[1.25,.2,.06],[1.3,.42,.08],[1.25,.2,.06],[1.3,.75,.25]],s=[[1.2,.62,.16],[.75,.24,.9],[1.2,.62,.16],[.2,.55,1.1]];for(let l=0;l+1<t.length;l+=2){const r=t[l],c=t[l+1],d=r.yaw??1,u=Math.hypot(c.x-r.x,c.z-r.z),g=Math.round(u/2.9),w=p=>r.y+(c.y-r.y)*p-d*u*.055*4*p*(1-p),y=g*2;for(let p=0;p<y;p++)for(const b of[p/y,(p+1)/y])i.push(r.x+.5+(c.x-r.x)*b,w(b),r.z+.5+(c.z-r.z)*b);for(let p=1;p<g;p++){const b=p/g,T=(d>0?n:s)[(p+l)%4];e.push(r.x+.5+(c.x-r.x)*b,w(b),r.z+.5+(c.z-r.z)*b,d),o.push(T[0],T[1],T[2])}}if(!e.length)return;this.add(S(ot(),e.length/4,{iAt:[new Float32Array(e),4],iCol:[new Float32Array(o),3]}),this.mat(`
attribute vec4 iAt; attribute vec3 iCol;
uniform float uT;
varying vec3 vCol; varying float vH; varying float vRib; varying vec4 vFog;
${F}
${_}
void main() {
  float ph = iAt.x * 0.7 + iAt.z * 1.3, s = sin(uT * 1.3 + ph) * 0.09 + sin(uT * 0.47 + ph * 2.0) * 0.05;
  float down = 0.62 - position.y * 0.92;
  vec3 wp = vec3(iAt.x + position.x + s * down * 0.4, iAt.y - iAt.w * down, iAt.z + position.z + s * down);
  vCol = iCol * (0.94 + 0.06 * sin(uT * 5.0 + ph * 3.0)); vH = position.y; vRib = position.y * 7.0; vFog = envFog(wp);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`,tt,{side:L}));const a=new q;a.setAttribute("position",new z(i,3));const v=new wt({color:1839126});this.mats.push(v);const h=new xt(a,v);this.root.add(h)}adrift(){const i=new Float32Array(256),e=new Float32Array(192);for(let o=0;o<64;o++){const n=o&1?1:-1;i.set([50+n*(24+m(o,1,20)*42),m(o,2,20),m(o,3,20)*300,o%4<2?1:-1],o*4),e.set(o%4<2?[1.3,.45,.12]:[1.2,.7,.3],o*3)}this.add(S(ot(),64,{iAt:[i,4],iCol:[e,3]}),this.mat(`
attribute vec4 iAt; attribute vec3 iCol;
uniform float uT;
${Q}
varying vec3 vCol; varying float vH; varying float vRib; varying vec4 vFog;
${F}
${_}
void main() {
  float k = fract(iAt.y + uT * (0.006 + 0.004 * fract(iAt.y * 7.3)));
  float ph = iAt.y * 40.0, grow = smoothstep(0.0, 0.1, k) * smoothstep(1.0, 0.86, k);
  vec3 c = vec3(iAt.x + sin(uT * 0.21 + ph) * 2.0, ${R.toFixed(1)} + iAt.w * (k * 62.0 - 40.0), cameraPosition.z - 150.0 + mod(iAt.z - cameraPosition.z + 150.0, 300.0) + cos(uT * 0.17 + ph) * 2.0);
  grow *= smoothstep(150.0, 130.0, abs(c.z - cameraPosition.z));
  vec3 wp = rolled(c + position * vec3(1.5, 1.7 * iAt.w, 1.5) * grow);
  vCol = iCol * (0.9 + 0.1 * sin(uT * 3.0 + ph)); vH = position.y; vRib = 0.5; vFog = envFog(wp);
  vFog.a *= 0.55; // (lights carry further than walls)
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`,tt,{side:L},{uRoll:this.roll}))}petals(){const i=new Float32Array(440);for(let e=0;e<110;e++)i.set([m(e,1,30),m(e,2,30),m(e,3,30),e%2?1:-1],e*4);this.add(S(E(.13,.1),110,{iAt:[i,4]}),this.mat(`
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
}`,{side:L}))}embers(){const t=this.run.map.all("fire"),i=18,e=i*t.length,o=new Float32Array(e*4),n=new Float32Array(e*3);if(e){for(let s=0;s<e;s++){const a=t[Math.floor(s/i)];o.set([m(s,1,40),m(s,2,40),m(s,3,40),0],s*4),n.set([a.x,a.y,a.z],s*3)}this.add(S(E(.055,.055),e,{iAt:[o,4],iFire:[n,3]}),this.mat(`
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
${F}
${_}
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
}`,{transparent:!0,depthWrite:!1,side:L,forceSinglePass:!0,blending:X,blendSrc:W,blendDst:zt});for(const o of t)this.add(E(8,10),i,3).position.set(o.x,o.y+2.5,o.z);const e=this.run.map.all("gate:out")[0];e&&(this.out=this.add(E(8,10),i,3),this.out.position.set(e.x,e.y+2.5,e.z),this.out.visible=!1)}}export{Y as C,tt as L,Lt as T,_t as a,S as i,ot as l};
