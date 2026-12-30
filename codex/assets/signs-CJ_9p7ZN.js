import{ak as b,Q as M,p as v,L as w,P as C,D as k}from"./main-RS3z1MiU.js";import{bK as A,bs as z,D as g,an as y,av as S,cg as B,S as F,a1 as P,a6 as I,cp as W,ck as m,cq as T,cr as D,ak as u,I as E,Z as R,bp as O,cG as q,bC as H,M as _,cj as K,bE as G,a as d}from"./three-core-CMaMEVPu.js";let h=null;function U(){if(h)return h;const c=64,a=64,r=document.createElement("canvas");r.width=c,r.height=a;const n=r.getContext("2d"),i=n.createImageData(c,a);for(let s=0;s<c;s++){const t=.25+.75*Math.abs(Math.sin(s*12.9898)*43758.5453%1)**2;for(let e=0;e<a;e++){const l=t*(.55+.45*Math.sin(e/a*Math.PI*4+s*1.7)),o=(e*c+s)*4;i.data[o]=255*l,i.data[o+1]=168*l,i.data[o+2]=78*l,i.data[o+3]=255}}return n.putImageData(i,0,0),h=new B(r),h.colorSpace=F,h.wrapS=h.wrapT=P,h.magFilter=h.minFilter=I,h.generateMipmaps=!1,h}class Q{constructor(a,r,n,i,s,t){this.z=i,this.w=s,this.h=t,this.map=U().clone(),this.map.repeat.set(s/5,t/9),this.map.needsUpdate=!0;const e=new A({map:this.map,transparent:!0,opacity:0,depthWrite:!1,side:g,blending:z,fog:!1});this.mesh=new y(new S(s,t),e),this.mesh.position.set(r,n,i),this.mesh.renderOrder=4,this.mesh.visible=!1,a.add(this.mesh)}mesh;k=0;shut=!1;map;update(a,r,n,i){this.k=b(this.k,this.shut?1:0,2,a);const s=this.mesh;if(s.visible=this.k>.001,!s.visible)return;this.map.offset.y=(this.map.offset.y+a*.12)%1;const t=1-Math.min(1,Math.abs(i-this.z)/9);s.scale.y=M(this.k),s.material.opacity=this.k*(.3+.35*t),t>.7&&v.room(.6)&&Math.random()<a*14&&v.ember(r+(Math.random()-.5)*4,n+Math.random()*2,this.z,.4)}dispose(a){a.remove(this.mesh),this.mesh.geometry.dispose(),this.mesh.material.dispose(),this.map.dispose()}}function j(c,a,r,n,i,s,t=1){if(!v.room(.6)||Math.random()>i*s)return;const e=Math.random()*6.28,l=Math.sqrt(Math.random())*n;v.add({kind:C.DOT,x:c+Math.cos(e)*l,y:a+Math.random()*1.5*t,z:r+Math.sin(e)*l,vx:0,vy:(.4+Math.random()*.8)*t,vz:0,life:1.1,size:.14,grow:.03,r:1,g:.75,b:.35,a:.8,add:!0,lit:w.SELF,swirl:.5,inT:.2,outT:.5})}const V={DISC:0,STRIP:1,SAFE:2,SHADOW:3},f=24,p=40;class X{constructor(a){this.scene=a;for(let t=0;t<f;t++)this.all.push({on:!1,kind:0,x:0,y:0,z:0,up:1,rx:1,rz:1,yaw:0,k:0,a:1});for(let t=0;t<p;t++)this.tiles.push({on:!1,x:0,y:0,z:0,vy:0,turn:0,end:0,up:1});const r=[-1,0,-1,1,0,-1,1,0,1,-1,0,1],n=[0,2,1,0,3,2],i=36;for(let t=0;t<=i;t++){const e=t/i*Math.PI*2;r.push(Math.cos(e),0,Math.sin(e),Math.cos(e),1,Math.sin(e))}for(let t=0;t<i;t++){const e=4+t*2;n.push(e,e+1,e+2,e+2,e+1,e+3)}const s=new W;s.setAttribute("position",new m(r,3)),s.setAttribute("aWall",new m(r.map((t,e)=>e).filter(t=>t%3===0).map(t=>t<12?0:1),1)),s.setIndex(n);for(const[t,e,l]of[["iA",this.A,4],["iB",this.B,4],["iC",this.C,3]]){const o=new T(e,l);o.setUsage(D),s.setAttribute(t,o)}s.instanceCount=0,this.mesh=new y(s,new u({uniforms:{uT:this.time},transparent:!0,depthWrite:!1,side:g,forceSinglePass:!0,blending:O,blendSrc:R,blendDst:E,polygonOffset:!0,polygonOffsetFactor:-2,polygonOffsetUnits:-4,vertexShader:`
attribute vec4 iA; attribute vec4 iB; attribute vec3 iC; attribute float aWall;
varying vec2 vP; varying vec2 vR; varying vec3 vK; varying float vWall; varying float vH;
void main() {
  vec3 p = position;
  bool strip = iC.x > 0.5 && iC.x < 1.5;
  if (aWall > 0.5 && strip) p.xz /= max(abs(p.x), abs(p.z)); // the wall follows the outline
  vP = p.xz; vR = iB.xy; vK = iC; vWall = aWall; vH = p.y;
  float c = cos(iB.z), s = sin(iB.z);
  vec2 q = p.xz * iB.xy;
  float high = iC.x > 2.5 ? 0.0 : iC.x > 1.5 ? 1.1 : 0.85;
  vec3 wp = iA.xyz + vec3(c * q.x + s * q.y, (0.05 + p.y * high) * iA.w, -s * q.x + c * q.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`,fragmentShader:`
varying vec2 vP; varying vec2 vR; varying vec3 vK; varying float vWall; varying float vH;
uniform float uT;
void main() {
  float kind = vK.x, k = vK.y, a = vK.z, r = length(vP);
  if (kind > 2.5) { // a shadow
    if (vWall > 0.5) discard;
    float s = smoothstep(1.0, 0.25, r) * a;
    gl_FragColor = vec4(0.0, 0.0, 0.0, s);
    return;
  }
  bool safe = kind > 1.5;
  vec3 hot = safe ? vec3(1.0, 0.72, 0.25) : vec3(1.0, 0.3, 0.07);
  float beat = safe ? 0.75 + 0.25 * sin(uT * 13.2) : 0.75 + 0.25 * sin(uT * (10.0 + 14.0 * k)), v;
  if (vWall > 0.5) v = (1.0 - vH) * (0.3 + 0.45 * k) * beat;
  else if (kind > 0.5 && !safe) { // a way through: edges, and arrows running along it
    vec2 e = (1.0 - abs(vP)) * vR;
    float line = smoothstep(0.16, 0.08, min(e.x, e.y));
    float run = fract((vP.y * vR.y + abs(vP.x * vR.x) * 0.7) / 3.0 - uT * 2.2);
    v = line * 0.9 + 0.13 + 0.2 * k + step(0.62, run) * (0.12 + 0.3 * k);
  } else {
    if (r > 1.0) discard;
    float line = smoothstep(0.16, 0.08, (1.0 - r) * vR.x);
    v = line * beat + (safe ? 0.1 + 0.12 * step(abs(r - k), 0.06) * 3.0 : 0.13 + step(r, k) * (0.16 + 0.22 * k));
  }
  gl_FragColor = vec4(hot * v * a, v * a * 0.25);
  #include <colorspace_fragment>
}`})),this.mesh.frustumCulled=!1,this.mesh.renderOrder=5,a.add(this.mesh),this.fall=new q(new H(.8,.2,1.05),new u({uniforms:k,vertexShader:`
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
}`}),p),this.fall.frustumCulled=!1,this.fall.visible=!1,a.add(this.fall)}all=[];tiles=[];mesh;A=new Float32Array(f*4);B=new Float32Array(f*4);C=new Float32Array(f*3);fall;time={value:0};M=new _;Q=new K;E=new G;P=new d;one=new d(1,1,1);get(a,r,n,i,s,t,e=t,l=0){const o=this.all.find(x=>!x.on);return o?(o.on=!0,o.kind=a,o.x=r,o.y=n,o.z=i,o.up=s,o.rx=t,o.rz=e,o.yaw=l,o.k=0,o.a=1,o):null}drop(a,r,n,i,s,t){const e=this.tiles.find(l=>!l.on);e&&(e.on=!0,e.x=a,e.y=r,e.z=n,e.end=i,e.up=t,e.turn=Math.random()*6,e.vy=(i-r)/s)}update(a,r){this.time.value+=r;let n=0;for(const t of this.all)!t.on||t.a<=.01||(this.A.set([t.x,t.y,t.z,t.up],n*4),this.B.set([t.rx,t.rz,t.yaw,0],n*4),this.C.set([t.kind,t.k,t.a],n*3),n++);const i=this.mesh.geometry;if(i.instanceCount=n,this.mesh.visible=n>0,n)for(const t of["iA","iB","iC"])i.attributes[t].needsUpdate=!0;let s=0;for(const t of this.tiles)if(t.on){if(t.y+=t.vy*a,t.turn+=a*9,(t.end-t.y)*t.vy<=0){t.on=!1;continue}this.M.compose(this.P.set(t.x,t.y,t.z),this.Q.setFromEuler(this.E.set(t.turn,t.turn*.7,.3)),this.one),this.fall.setMatrixAt(s++,this.M)}this.fall.count=s,this.fall.visible=s>0,s&&(this.fall.instanceMatrix.needsUpdate=!0)}clear(){for(const a of this.all)a.on=!1;for(const a of this.tiles)a.on=!1}dispose(){for(const a of[this.mesh,this.fall])this.scene.remove(a),a.geometry.dispose(),a.material.dispose();this.fall.dispose()}}export{Q as C,V as S,X as a,j as s};
