import{em as A,bN as S,aI as v,bk as F,bl as B,aU as P}from"./Problem-CfJmmLEV.js";import{bK as I,bs as W,D as k,an as C,av as E,cd as R,S as T,a1 as H,a6 as q,cw as D,ce as y,cx as O,cy as Q,ak as g,I as _,Z as U,bp as K,cv as x,bC as b,M as G,ch as L,bE as N,a as M}from"./three-core-CxfzH091.js";let h=null;function X(){if(h)return h;const c=64,e=64,r=document.createElement("canvas");r.width=c,r.height=e;const o=r.getContext("2d"),n=o.createImageData(c,e);for(let a=0;a<c;a++){const t=.25+.75*Math.abs(Math.sin(a*12.9898)*43758.5453%1)**2;for(let s=0;s<e;s++){const l=t*(.55+.45*Math.sin(s/e*Math.PI*4+a*1.7)),i=(s*c+a)*4;n.data[i]=255*l,n.data[i+1]=168*l,n.data[i+2]=78*l,n.data[i+3]=255}}return o.putImageData(n,0,0),h=new R(r),h.colorSpace=T,h.wrapS=h.wrapT=H,h.magFilter=h.minFilter=q,h.generateMipmaps=!1,h}class V{constructor(e,r,o,n,a,t){this.z=n,this.w=a,this.h=t,this.map=X().clone(),this.map.repeat.set(a/5,t/9),this.map.needsUpdate=!0;const s=new I({map:this.map,transparent:!0,opacity:0,depthWrite:!1,side:k,blending:W,fog:!1});this.mesh=new C(new E(a,t),s),this.mesh.position.set(r,o,n),this.mesh.renderOrder=4,this.mesh.visible=!1,e.add(this.mesh)}mesh;k=0;shut=!1;map;update(e,r,o,n){this.k=A(this.k,this.shut?1:0,2,e);const a=this.mesh;if(a.visible=this.k>.001,!a.visible)return;this.map.offset.y=(this.map.offset.y+e*.12)%1;const t=1-Math.min(1,Math.abs(n-this.z)/9);a.scale.y=S(this.k),a.material.opacity=this.k*(.3+.35*t),t>.7&&v.room(.6)&&Math.random()<e*14&&v.ember(r+(Math.random()-.5)*4,o+Math.random()*2,this.z,.4)}dispose(e){e.remove(this.mesh),this.mesh.geometry.dispose(),this.mesh.material.dispose(),this.map.dispose()}}function Y(c,e,r,o,n,a,t=1){if(!v.room(.6)||Math.random()>n*a)return;const s=Math.random()*6.28,l=Math.sqrt(Math.random())*o;v.add({kind:B.PIXEL,x:c+Math.cos(s)*l,y:e+Math.random()*1.5*t,z:r+Math.sin(s)*l,vx:0,vy:(.4+Math.random()*.8)*t,vz:0,life:1.1,size:.056,grow:.02,r:.9,g:.675,b:.28,a:.8,lit:F.SELF,swirl:.5,inT:.2,outT:.5})}const J={DISC:0,STRIP:1,SAFE:2,SHADOW:3,FALL:4},f=24,w=40,u=34,m=7;class ${constructor(e){this.scene=e;for(let t=0;t<f;t++)this.all.push({on:!1,kind:0,x:0,y:0,z:0,up:1,rx:1,rz:1,yaw:0,k:0,a:1});for(let t=0;t<w;t++)this.tiles.push({on:!1,x:0,y:0,z:0,vy:0,turn:0,end:0,up:1});const r=[-1,0,-1,1,0,-1,1,0,1,-1,0,1],o=[0,2,1,0,3,2],n=36;for(let t=0;t<=n;t++){const s=t/n*Math.PI*2;r.push(Math.cos(s),0,Math.sin(s),Math.cos(s),1,Math.sin(s))}for(let t=0;t<n;t++){const s=4+t*2;o.push(s,s+1,s+2,s+2,s+1,s+3)}const a=new D;a.setAttribute("position",new y(r,3)),a.setAttribute("aWall",new y(r.map((t,s)=>s).filter(t=>t%3===0).map(t=>t<12?0:1),1)),a.setIndex(o);for(const[t,s,l]of[["iA",this.A,4],["iB",this.B,4],["iC",this.C,3]]){const i=new O(s,l);i.setUsage(Q),a.setAttribute(t,i)}a.instanceCount=0,this.mesh=new C(a,new g({uniforms:{uT:this.time},transparent:!0,depthWrite:!1,side:k,forceSinglePass:!0,blending:K,blendSrc:U,blendDst:_,polygonOffset:!0,polygonOffsetFactor:-2,polygonOffsetUnits:-4,vertexShader:`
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
  gl_FragColor = vec4(hot * c, c * (vWall > 0.5 ? 0.35 : 0.8));
  #include <colorspace_fragment>
}`})),this.mesh.frustumCulled=!1,this.mesh.renderOrder=5,e.add(this.mesh),this.fall=new x(new b(.8,.2,1.05),new g({uniforms:P,vertexShader:`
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
}`}),w),this.fall.frustumCulled=!1,this.fall.visible=!1,e.add(this.fall),this.sea=new x(new b(1.35,.26,1.3),this.fall.material,u*m),this.sea.frustumCulled=!1,this.sea.visible=!1,e.add(this.sea)}all=[];tiles=[];mesh;A=new Float32Array(f*4);B=new Float32Array(f*4);C=new Float32Array(f*3);fall;tide={on:!1,x:0,z:0,dx:0,dz:1,y:0,up:1,k:0};sea;time={value:0};M=new G;Q=new L;E=new N;P=new M;one=new M(1,1,1);roll(){const e=this.tide,r=this.time.value;if(this.sea.visible=e.on&&e.k>.02,!this.sea.visible)return;const o=Math.atan2(e.dx,e.dz);let n=0;for(let a=0;a<u;a++){const t=(a-(u-1)/2)*1.16,s=Math.sin(a*.9+r*7)*.28;for(let l=0;l<m;l++){const i=l/(m-1),d=(.2+5.6*i*(1-.16*i))*e.k+s*i,p=-3.4+4.6*i*i+s*.6,z=1.35*(1-i)-1.5*i*i+Math.sin(r*16+a*1.7+l)*.16;this.P.set(e.x+e.dx*p-e.dz*t,e.y+d*e.up,e.z+e.dz*p+e.dx*t),this.M.compose(this.P,this.Q.setFromEuler(this.E.set(-z*e.up,o,Math.sin(a*2.3+l)*.12,"YXZ")),this.one),this.sea.setMatrixAt(n++,this.M)}}this.E.order="XYZ",this.sea.instanceMatrix.needsUpdate=!0}get(e,r,o,n,a,t,s=t,l=0){const i=this.all.find(d=>!d.on);return i?(i.on=!0,i.kind=e,i.x=r,i.y=o,i.z=n,i.up=a,i.rx=t,i.rz=s,i.yaw=l,i.k=0,i.a=1,i):null}drop(e,r,o,n,a,t){const s=this.tiles.find(l=>!l.on);s&&(s.on=!0,s.x=e,s.y=r,s.z=o,s.end=n,s.up=t,s.turn=Math.random()*6,s.vy=(n-r)/a)}update(e,r){this.time.value+=r;let o=0;for(const t of this.all)!t.on||t.a<=.01||(this.A.set([t.x,t.y,t.z,t.up],o*4),this.B.set([t.rx,t.rz,t.yaw,0],o*4),this.C.set([t.kind,t.k,t.a],o*3),o++);const n=this.mesh.geometry;if(n.instanceCount=o,this.mesh.visible=o>0,o)for(const t of["iA","iB","iC"])n.attributes[t].needsUpdate=!0;let a=0;for(const t of this.tiles)if(t.on){if(t.y+=t.vy*e,t.turn+=e*9,(t.end-t.y)*t.vy<=0){t.on=!1;continue}this.M.compose(this.P.set(t.x,t.y,t.z),this.Q.setFromEuler(this.E.set(t.turn,t.turn*.7,.3)),this.one),this.fall.setMatrixAt(a++,this.M)}this.fall.count=a,this.fall.visible=a>0,a&&(this.fall.instanceMatrix.needsUpdate=!0),this.roll()}clear(){this.tide.on=!1;for(const e of this.all)e.on=!1;for(const e of this.tiles)e.on=!1}dispose(){for(const e of[this.mesh,this.fall])this.scene.remove(e),e.geometry.dispose(),e.material.dispose();this.fall.dispose(),this.scene.remove(this.sea),this.sea.geometry.dispose(),this.sea.dispose()}}export{V as C,J as S,$ as a,Y as s};
