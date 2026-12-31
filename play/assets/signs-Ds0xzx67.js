import{aW as w}from"./Problem-DHnplMnc.js";import{cw as M,ce as d,cx as k,cy as C,an as A,ak as p,I as z,Z as S,bp as F,D as B,cv as m,bC as y,M as P,ch as W,bE as E,a as x}from"./three-core-C5ccs-7M.js";const Q={DISC:0,STRIP:1,SAFE:2,SHADOW:3,FALL:4},f=24,g=40,c=34,v=7;class _{constructor(s,r=.8){this.scene=s;for(let e=0;e<f;e++)this.all.push({on:!1,kind:0,x:0,y:0,z:0,up:1,rx:1,rz:1,yaw:0,k:0,a:1});for(let e=0;e<g;e++)this.tiles.push({on:!1,x:0,y:0,z:0,vy:0,turn:0,end:0,up:1});const o=[-1,0,-1,1,0,-1,1,0,1,-1,0,1],l=[0,2,1,0,3,2],n=36;for(let e=0;e<=n;e++){const i=e/n*Math.PI*2;o.push(Math.cos(i),0,Math.sin(i),Math.cos(i),1,Math.sin(i))}for(let e=0;e<n;e++){const i=4+e*2;l.push(i,i+1,i+2,i+2,i+1,i+3)}const t=new M;t.setAttribute("position",new d(o,3)),t.setAttribute("aWall",new d(o.map((e,i)=>i).filter(e=>e%3===0).map(e=>e<12?0:1),1)),t.setIndex(l);for(const[e,i,a]of[["iA",this.A,4],["iB",this.B,4],["iC",this.C,3]]){const h=new k(i,a);h.setUsage(C),t.setAttribute(e,h)}t.instanceCount=0,this.mesh=new A(t,new p({uniforms:{uT:this.time},transparent:!0,depthWrite:!1,side:B,forceSinglePass:!0,blending:F,blendSrc:S,blendDst:z,polygonOffset:!0,polygonOffsetFactor:-2,polygonOffsetUnits:-4,vertexShader:`
attribute vec4 iA; attribute vec4 iB; attribute vec3 iC; attribute float aWall;
varying vec2 vQ; varying vec2 vR; varying vec3 vK; varying float vWall; varying float vH;
void main() {
  vec3 p = position;
  bool strip = iC.x > 0.5 && iC.x < 1.5;
  if (aWall > 0.5 && strip) p.xz /= max(abs(p.x), abs(p.z)); // the wall follows the outline
  vQ = p.xz; vR = iB.xy; vK = iC; vWall = aWall; vH = p.y;
  float c = cos(iB.z), s = sin(iB.z);
  vec2 q = p.xz * iB.xy;
  float high = iC.x > 2.5 && iC.x < 3.5 ? 0.0 : iC.x > 1.5 ? 1.1 : 0.85;
  vec3 wp = iA.xyz + vec3(c * q.x + s * q.y, (0.05 + p.y * high) * iA.w, -s * q.x + c * q.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`,fragmentShader:`
varying vec2 vQ; varying vec2 vR; varying vec3 vK; varying float vWall; varying float vH;
uniform float uT;
void main() {
  // painted on the pixels of the paving (eight to a block), in chalk and lacquer rather than light
  vec2 vP = vWall > 0.5 ? vQ : (floor(vQ * vR * 8.0) + 0.5) / 8.0 / vR;
  float kind = vK.x, k = vK.y, a = vK.z, r = length(vP);
  bool trick = a > 1.5;
  if (trick) a -= 2.0;
  bool loose = kind > 3.5; // (blue, like all that falls with you)
  if (loose) kind = 0.0;
  if (kind > 2.5) { // a shadow
    if (vWall > 0.5) discard;
    float s = smoothstep(1.0, 0.25, r) * a;
    gl_FragColor = vec4(0.0, 0.0, 0.0, s);
    return;
  }
  bool safe = kind > 1.5;
  vec3 hot = safe ? vec3(0.80, 0.50, 0.14) : trick ? vec3(0.42, 0.2, 0.72) : loose ? vec3(0.1, 0.42, 0.72) : vec3(0.78, 0.13, 0.04);
  float beat = safe ? 0.75 + 0.25 * sin(uT * 13.2) : 0.75 + 0.25 * sin(uT * (10.0 + 14.0 * k)), v;
  if (vWall > 0.5) v = (1.0 - vH) * (safe ? 0.1 : 0.16 + 0.3 * k) * beat;
  else if (kind > 0.5 && !safe) { // a way through: edges, and arrows running along it
    vec2 e = (1.0 - abs(vP)) * vR;
    float line = step(min(e.x, e.y), 0.2);
    float run = fract((vP.y * vR.y + abs(vP.x * vR.x) * 0.7) / 3.0 - uT * 2.2);
    v = line * 0.9 + 0.13 + 0.2 * k + step(0.62, run) * (0.12 + 0.3 * k);
  } else {
    if (r > 1.0) discard;
    float line = step((1.0 - r) * vR.x, 0.2);
    v = line * beat + (safe ? 0.1 + 0.12 * step(abs(r - k), 0.06) * 3.0 : 0.13 + step(r, k) * (0.16 + 0.22 * k));
  }
  float c = min(1.0, v * 1.15) * min(a, 1.0) * 0.92;
  gl_FragColor = vec4(hot * c, c * (vWall > 0.5 ? 0.35 : ${r.toFixed(2)}));
  #include <colorspace_fragment>
}`})),this.mesh.frustumCulled=!1,this.mesh.renderOrder=5,s.add(this.mesh),this.fall=new m(new y(.8,.2,1.05),new p({uniforms:w,vertexShader:`
uniform vec3 uAmbient; uniform vec3 uFillHigh;
varying vec3 vCol;
void main() {
  vec3 n = normalize(mat3(instanceMatrix) * normal);
  vCol = mix(vec3(0.035, 0.05, 0.085), vec3(0.07, 0.1, 0.16), step(0.5, abs(normal.y))) * (uAmbient * 2.5 + uFillHigh * (1.0 + 0.5 * n.y) + vec3(0.25, 0.14, 0.08));
  gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0);
}`,fragmentShader:`
varying vec3 vCol;
void main() { gl_FragColor = vec4(vCol, 1.0);
  #include <colorspace_fragment>
}`}),g),this.fall.frustumCulled=!1,this.fall.visible=!1,s.add(this.fall),this.sea=new m(new y(1.35,.26,1.3),this.fall.material,c*v),this.sea.frustumCulled=!1,this.sea.visible=!1,s.add(this.sea)}all=[];tiles=[];mesh;A=new Float32Array(f*4);B=new Float32Array(f*4);C=new Float32Array(f*3);fall;tide={on:!1,x:0,z:0,dx:0,dz:1,y:0,up:1,k:0};sea;time={value:0};M=new P;Q=new W;E=new E;P=new x;one=new x(1,1,1);roll(){const s=this.tide,r=this.time.value;if(this.sea.visible=s.on&&s.k>.02,!this.sea.visible)return;const o=Math.atan2(s.dx,s.dz);let l=0;for(let n=0;n<c;n++){const t=(n-(c-1)/2)*1.16,e=Math.sin(n*.9+r*7)*.28;for(let i=0;i<v;i++){const a=i/(v-1),h=(.2+5.6*a*(1-.16*a))*s.k+e*a,u=-3.4+4.6*a*a+e*.6,b=1.35*(1-a)-1.5*a*a+Math.sin(r*16+n*1.7+i)*.16;this.P.set(s.x+s.dx*u-s.dz*t,s.y+h*s.up,s.z+s.dz*u+s.dx*t),this.M.compose(this.P,this.Q.setFromEuler(this.E.set(-b*s.up,o,Math.sin(n*2.3+i)*.12,"YXZ")),this.one),this.sea.setMatrixAt(l++,this.M)}}this.E.order="XYZ",this.sea.instanceMatrix.needsUpdate=!0}get(s,r,o,l,n,t,e=t,i=0){const a=this.all.find(h=>!h.on);return a?(a.on=!0,a.kind=s,a.x=r,a.y=o,a.z=l,a.up=n,a.rx=t,a.rz=e,a.yaw=i,a.k=0,a.a=1,a):null}drop(s,r,o,l,n,t){const e=this.tiles.find(i=>!i.on);e&&(e.on=!0,e.x=s,e.y=r,e.z=o,e.end=l,e.up=t,e.turn=Math.random()*6,e.vy=(l-r)/n)}update(s,r){this.time.value+=r;let o=0;for(const t of this.all)!t.on||t.a<=.01||(this.A.set([t.x,t.y,t.z,t.up],o*4),this.B.set([t.rx,t.rz,t.yaw,0],o*4),this.C.set([t.kind,t.k,t.a],o*3),o++);const l=this.mesh.geometry;if(l.instanceCount=o,this.mesh.visible=o>0,o)for(const t of["iA","iB","iC"])l.attributes[t].needsUpdate=!0;let n=0;for(const t of this.tiles)if(t.on){if(t.y+=t.vy*s,t.turn+=s*9,(t.end-t.y)*t.vy<=0){t.on=!1;continue}this.M.compose(this.P.set(t.x,t.y,t.z),this.Q.setFromEuler(this.E.set(t.turn,t.turn*.7,.3)),this.one),this.fall.setMatrixAt(n++,this.M)}this.fall.count=n,this.fall.visible=n>0,n&&(this.fall.instanceMatrix.needsUpdate=!0),this.roll()}clear(){this.tide.on=!1;for(const s of this.all)s.on=!1;for(const s of this.tiles)s.on=!1}dispose(){for(const s of[this.mesh,this.fall])this.scene.remove(s),s.geometry.dispose(),s.material.dispose();this.fall.dispose(),this.scene.remove(this.sea),this.sea.geometry.dispose(),this.sea.dispose()}}export{Q as S,_ as a};
