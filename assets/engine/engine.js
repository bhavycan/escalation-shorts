// Toy-cartoon world + shot player. Everything is deterministic in t, so any frame can be rendered alone.
// Each frame is the average of several sub-frames with a moved sun, sky light, lens and clock: that gives
// soft shadows, contact shading, smooth edges and motion blur without a GPU or Blender.
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {dress,bakeSky,setTime,mirrorOff,FX,SURF} from './surfaces.js';

export {THREE,SURF};
export const ease = p => p<0?0:p>1?1:p*p*(3-2*p);
export const back = p => p<=0?0:p>=1?1:1+2.7*Math.pow(p-1,3)+1.7*Math.pow(p-1,2);
export const lerp = (a,b,p)=>a+(b-a)*p;
export const clamp = (v,a=0,b=1)=>Math.max(a,Math.min(b,v));
export function rng(seed){return()=>((seed=(seed*16807)%2147483647)-1)/2147483646}

// ---------- materials ----------
const mats = new Map(), byColor = new Map();
/** tell the engine what a colour is made of: surfaces({0x9d5637:'iron'}); every mat(0x9d5637) then wears it */
export function surfaces(map){for(const [k,v] of Object.entries(map)) byColor.set(+k,v);}
const GLOSS={iron:[.62,.35],steel:[.38,.75],water:[.08,0],slate:[.55,0],skin:[.55,0],leaf:[.8,0],soft:[.6,0],hair:[.6,0]};
/** mat(colour, {tex:'iron'|'wood'|..., texScale, bump, axis, ...any MeshStandardMaterial option}). tex:null = bare */
export function mat(color, opt={}){
  const k = color+JSON.stringify(opt,(k,v)=>k==='map'?v.uuid:v);
  if(!mats.has(k)){
    const {tex=opt.map||opt.emissive!==undefined&&!opt.tex?null:byColor.get(color)??'soft',texScale=1,bump=1,axis='x',sss,rim,reflect,...rest}=opt;
    const [roughness,metalness]=GLOSS[tex]??[.85,0];
    const m=new THREE.MeshStandardMaterial({color,roughness,metalness,...rest});
    if(tex)dress(m,tex,{scale:texScale,bump,axis,sss,rim,reflect}); mats.set(k,m);
  }
  return mats.get(k);
}
function canvasTex(w,h,draw){
  const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;
}
let LAWN;
const lum=c=>{const k=new THREE.Color(c);return k.r*.3+k.g*.59+k.b*.11;};
const shared=new Map();   // geometry kept between shots: props(), trees

/** lumpy ball for leaves, hair, bushes and smoke */
export function blob(seed=1,detail=3,rough=.2){const key=`blob${seed}|${detail}|${rough}`;if(shared.has(key))return shared.get(key);
  const g=new THREE.IcosahedronGeometry(1,detail*2+1),p=g.attributes.position,v=new THREE.Vector3(),s=seed*1.37;
  for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).normalize();const n=Math.sin(v.x*3.1+s)*Math.sin(v.y*3.7+s*2.1)*Math.sin(v.z*3.3+s*.7)+.55*Math.sin(v.x*7.3+s*3)*Math.sin(v.y*6.7-s)*Math.sin(v.z*7.9+s*1.9);v.multiplyScalar(1+n*rough);p.setXYZ(i,v.x,v.y,v.z);}
  g.computeVertexNormals();const nn=g.attributes.normal; // smooth: same position -> average normal
  const acc=new Map();for(let i=0;i<p.count;i++){const k=[p.getX(i),p.getY(i),p.getZ(i)].map(q=>q.toFixed(3)).join();if(!acc.has(k))acc.set(k,new THREE.Vector3());acc.get(k).add(v.fromBufferAttribute(nn,i));}
  for(let i=0;i<p.count;i++){const q=acc.get([p.getX(i),p.getY(i),p.getZ(i)].map(q=>q.toFixed(3)).join()).clone().normalize();nn.setXYZ(i,q.x,q.y,q.z);}
  g.deleteAttribute('uv');g.userData.keep=true;shared.set(key,g);return g;}

// ---------- faces ----------
const faces = new Map();
function faceTex(kind,brow='#3a2416',look=0){
  const key=kind+brow+look;if(faces.has(key)) return faces.get(key);
  const t=canvasTex(512,400,(g)=>{
    g.scale(2,2);g.lineCap='round';g.lineJoin='round';const ink='#23150e';g.strokeStyle=g.fillStyle=ink;
    const lid='rgba(120,60,40,.35)';
    const eye=(x,r=29,pr=12,cut=0)=>{g.save();g.fillStyle='#fdfbf6';g.beginPath();g.ellipse(x,82,r,r*1.14,0,0,7);g.fill();g.clip();
      g.fillStyle='rgba(60,40,60,.18)';g.beginPath();g.ellipse(x,82-r*1.05,r*1.2,r*.62,0,0,7);g.fill();
      const px=x+look*9;g.fillStyle='#5a3a22';g.beginPath();g.arc(px,86,pr*1.45,0,7);g.fill();g.fillStyle='#160d09';g.beginPath();g.arc(px,86,pr,0,7);g.fill();
      g.fillStyle='#fff';g.beginPath();g.arc(px+5,80,pr*.36,0,7);g.fill();g.beginPath();g.arc(px-4,91,pr*.17,0,7);g.fill();
      if(cut){g.fillStyle='#d9a583';g.fillRect(x-r,82-r*1.3,r*2,cut);}g.restore();
      g.strokeStyle=ink;g.lineWidth=3;g.beginPath();g.ellipse(x,82,r,r*1.14,0,0,7);g.stroke();
      g.lineWidth=6;g.beginPath();if(cut){g.moveTo(x-r*.98,82-r*1.3+cut);g.lineTo(x+r*.98,82-r*1.3+cut);}else g.ellipse(x,82,r,r*1.14,0,Math.PI*1.12,Math.PI*1.88);g.stroke();};
    const browL=(a,b,c,d,e=6)=>{g.strokeStyle=brow;g.lineWidth=11;g.beginPath();g.moveTo(a,b);g.quadraticCurveTo((a+c)/2,(b+d)/2-e,c,d);g.stroke();g.strokeStyle=ink;};
    const mouth=(path,teeth,ty=128)=>{g.fillStyle='#5b1a1c';g.beginPath();path();g.closePath();g.fill();g.save();g.clip();if(teeth){g.fillStyle='#fff';g.fillRect(80,ty,96,11);}g.fillStyle='#d9605e';g.beginPath();g.ellipse(128,teeth?176:186,24,17,0,0,7);g.fill();g.restore();g.lineWidth=5;g.stroke();};
    if(kind==='dizzy'){for(const x of[78,178]){g.fillStyle='#fdfbf6';g.beginPath();g.ellipse(x,82,30,33,0,0,7);g.fill();g.lineWidth=3;g.stroke();g.lineWidth=5;g.beginPath();for(let a=0;a<17;a+=.15){const r=a*1.55;g.lineTo(x+Math.cos(a)*r,82+Math.sin(a)*r);}g.stroke();}browL(52,40,100,30);browL(156,30,204,40);
      g.lineWidth=7;g.beginPath();g.moveTo(92,160);g.bezierCurveTo(104,140,116,140,128,158);g.bezierCurveTo(140,176,152,172,164,152);g.stroke();}
    else if(kind==='blink'){g.lineWidth=7;for(const x of[78,178]){g.beginPath();g.arc(x,74,25,Math.PI*.12,Math.PI*.88);g.stroke();}browL(52,40,100,36);browL(156,36,204,40);g.lineWidth=7;g.beginPath();g.arc(128,126,30,.2*Math.PI,.8*Math.PI);g.stroke();}
    else if(kind==='happy'){g.lineWidth=8;for(const x of[78,178]){g.beginPath();g.arc(x,96,25,Math.PI*1.08,Math.PI*1.92);g.stroke();}browL(50,46,102,40,12);browL(154,40,206,46,12);
      mouth(()=>{g.moveTo(86,128);g.quadraticCurveTo(128,140,170,128);g.quadraticCurveTo(166,186,128,186);g.quadraticCurveTo(90,186,86,128);},true,126);}
    else if(kind==='shock'){eye(78,34,8);eye(178,34,8);browL(46,26,102,16,10);browL(154,16,210,26,10);mouth(()=>g.ellipse(128,160,21,29,0,0,7),false);}
    else if(kind==='angry'){eye(78,28,11,20);eye(178,28,11,20);browL(42,40,112,66,-4);browL(214,40,144,66,-4);g.lineWidth=8;g.beginPath();g.moveTo(94,166);g.quadraticCurveTo(128,136,162,166);g.stroke();}
    else {eye(78);eye(178);browL(50,38,102,34);browL(154,34,206,38);g.lineWidth=7;g.beginPath();g.arc(128,126,30,.2*Math.PI,.8*Math.PI);g.stroke();}
    for(const x of[38,218]){const r=g.createRadialGradient(x,130,2,x,130,24);r.addColorStop(0,'rgba(226,92,84,.42)');r.addColorStop(1,'rgba(226,92,84,0)');g.fillStyle=r;g.beginPath();g.arc(x,130,24,0,7);g.fill();}
  });
  faces.set(key,t);return t;
}

// ---------- world builder handed to every shot ----------
export class World{
  constructor(seed){this.scene=new THREE.Scene();this.r=rng(seed+3);this.fx=[];this.skySpec=null;}
  add(o,parent=this.scene){parent.add(o);return o;}
  group(pos=[0,0,0],parent){const g=new THREE.Group();g.position.set(...pos);return this.add(g,parent);}
  mesh(geo,m,pos=[0,0,0],parent,shadow=true){const o=new THREE.Mesh(geo,m);o.position.set(...pos);o.castShadow=o.receiveShadow=shadow;return this.add(o,parent);}
  /** radius 0 = plain sharp box (cheap; use inside props) */
  box(size,color,pos,parent,radius=.04){return this.mesh(radius?new RoundedBoxGeometry(...size,2,Math.min(radius,...size.map(s=>s/2.2))):new THREE.BoxGeometry(...size),typeof color==='object'?color:mat(color),pos,parent);}
  wood(size,pos,parent,color=0xc99a63){const axis='xyz'[size.indexOf(Math.max(...size))];return this.box(size,mat(color,{tex:'wood',axis}),pos,parent);}
  cyl(r0,r1,h,color,pos,parent,seg=24){return this.mesh(new THREE.CylinderGeometry(r0,r1,h,seg),typeof color==='object'?color:mat(color),pos,parent);}
  ball(r,color,pos,parent,seg=24){return this.mesh(new THREE.SphereGeometry(r,seg,seg*3/4|0),typeof color==='object'?color:mat(color),pos,parent);}
  /** turned shape: [[radius,height],...] from bottom to top */
  lathe(pts,color,pos,parent,seg=28){return this.mesh(new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(...p)),seg),typeof color==='object'?color:mat(color,{side:THREE.DoubleSide}),pos,parent);}
  /** stick between two points: cables, handles */
  rod(a,b,r,color,parent){const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),d=B.clone().sub(A);
    const o=this.cyl(r,r,d.length(),color,[0,0,0],parent,10);o.position.copy(A).addScaledVector(d,.5);o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());return o;}
  /** many square-section beams in one draw call. list: [[from],[to],halfWidth]; returns mesh with upTo(height) */
  girders(list,color,parent){
    list=list.slice().sort((a,b)=>(a[0][1]+a[1][1])-(b[0][1]+b[1][1]));
    const m=new THREE.InstancedMesh(new THREE.BoxGeometry(2,1,1.5),typeof color==='object'?color:mat(color),list.length),X=new THREE.Vector3(),Y=new THREE.Vector3(),Z=new THREE.Vector3(),M=new THREE.Matrix4(),A=new THREE.Vector3(),B=new THREE.Vector3();
    list.forEach(([a,b,r],i)=>{A.set(...a);B.set(...b);Y.copy(B).sub(A);const len=Y.length();Y.normalize();
      X.set(A.x+B.x,0,A.z+B.z);if(X.lengthSq()<1e-6)X.set(1,0,0);X.normalize();X.addScaledVector(Y,-X.dot(Y));if(X.lengthSq()<1e-4)X.set(Y.y,Y.z,Y.x).addScaledVector(Y,-(Y.y*Y.x+Y.z*Y.y+Y.x*Y.z));X.normalize();Z.crossVectors(X,Y);
      M.makeBasis(X.multiplyScalar(r),Y.multiplyScalar(len),Z.multiplyScalar(r)).setPosition((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);m.setMatrixAt(i,M);});
    m.castShadow=m.receiveShadow=true;m.frustumCulled=false;const mids=list.map(([a,b])=>(a[1]+b[1])/2);
    m.upTo=h=>{let n=0;while(n<mids.length&&mids[n]<=h)n++;m.count=n;};return this.add(m,parent);}
  /** build a detailed prop once, reuse it everywhere: props('house1', (w,g)=>{w.box(...,g,0)...}, pos, rot, scale).
      Everything is merged per material, so 200 parts cost a handful of draw calls. No signs or groups that move. */
  props(key,build,pos=[0,0,0],rot=0,scale=1,parent){
    if(!shared.has(key)){const w=new World([...key].reduce((a,c)=>a*31+c.charCodeAt(0)|0,7)&0xffffff),g=w.group();build(w,g);g.updateMatrixWorld(true);const by=new Map();
      g.traverse(o=>{if(!o.isMesh)return;let q=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();for(const n of Object.keys(q.attributes))if(n!=='position'&&n!=='normal')q.deleteAttribute(n);q.applyMatrix4(o.matrixWorld);
        if(!by.has(o.material))by.set(o.material,[]);by.get(o.material).push(q);});
      shared.set(key,[...by].map(([m,l])=>{const q=mergeGeometries(l);q.userData.keep=true;return[q,m];}));}
    const g=this.group(pos,parent);g.rotation.y=rot;g.scale.setScalar(scale);for(const[q,m]of shared.get(key))this.mesh(q,m,[0,0,0],g);return g;}

  /** cover = how cloudy 0..1. Dark colours give night, greys give storm light, automatically */
  sky(top='#5d8fcb',horizon='#d5e2ee',{cover}={}){
    const l=lum(horizon),c=new THREE.Color(horizon),hsl={};c.getHSL(hsl);const night=lum(top)<.05,storm=!night&&hsl.s<.32&&l<.7;
    this.mood={night,storm};
    const mixc=(a,b,t)=>'#'+new THREE.Color(a).lerp(new THREE.Color(b),t).getHexString();
    this.skySpec={top,horizon,cover:cover??(storm?.64:night?.36:.40),cloud:night?'#5b5f8c':storm?mixc(horizon,'#ffffff',.35):mixc(horizon,'#ffffff',.85),shade:night?'#23264a':storm?mixc(top,'#1c2230',.35):mixc(top,'#a3b0c2',.7)};
    this.scene.fog=new THREE.Fog(horizon,55,210);if(this.haze===undefined)this.haze={density:storm?.0045:night?.004:.0022,height:night?7:10,base:0,shafts:1,color:horizon,auto:true};
  }
  lights(sun=[9,16,10]){
    const {night,storm}=this.mood??{};
    this.hemi=this.add(new THREE.HemisphereLight(night?0x4a5490:0xbfd6ff,night?0x4a3a38:0xa58d62,night?1.3:.55));   // unshadowed bounce
    const L=(c,i,s)=>{const d=new THREE.DirectionalLight(c,i);d.castShadow=true;d.shadow.mapSize.set(s,s);d.shadow.bias=-.0006;d.shadow.normalBias=.035;this.add(d);this.add(d.target);return d;};
    this.sun=L(night?0xb9c6ff:storm?0xf2ecdf:0xfff0d2,night?2.6:storm?2.0:3.3,1536);
    this.dome=L(night?0x5a68b8:storm?0xc6d0de:0xcfe0ff,night?2.2:storm?2.4:2.0,1024);
    this.sunDir=new THREE.Vector3(...sun).normalize();
  }
  /** plane that reflects the scene at height y: water, or any material with {reflect:0..1} lying on it */
  mirror(y){this.mirrorY=y;return this;}
  /** horizontal water: reflects, ripples, and throws moving light (caustics) under and just above the surface */
  water([w,d],pos,{color=0x2f7fae,caustics=1}={}){const o=this.mesh(new THREE.PlaneGeometry(w,d).rotateX(-Math.PI/2),mat(color,{tex:'water',metalness:.1}),pos);o.castShadow=false;this.mirror(pos[1]);
    if(caustics)this.caustics({y:pos[1],x:[pos[0]-w/2-1.5,pos[0]+w/2+1.5],z:[pos[2]-d/2-1.5,pos[2]+d/2+1.5],strength:caustics});return o;}
  /** moving light patterns below height y (and faintly just above it) inside a box */
  caustics({y=0,x=[-1e6,1e6],z=[-1e6,1e6],strength=1,scale=1,depth=30}={}){this.cau={y,x,z,strength,scale,depth};return this;}
  /** haze you can see light beams in. density .004 clear day ... .05 thick; height = how far up it reaches; shafts = beam strength. fog(null) = none */
  fog(o){this.haze=o&&{density:.012,height:9,base:0,shafts:1,...o};return this;}
  /** mown grass with stripes; tufts = number of 3D grass blades clumps near the centre; clear(x,z) => true keeps a spot bare */
  lawn(size=160,pos=[0,0,0],{tufts=0,clear=()=>false,radius=15}={}){LAWN??=canvasTex(256,256,(g,w,h)=>{g.fillStyle='#5da53c';g.fillRect(0,0,w,h);g.fillStyle='#4a9130';g.fillRect(0,0,w/2,h);});
    const t=LAWN.clone();t.needsUpdate=true;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(size/3,size/3);
    const o=this.mesh(new THREE.PlaneGeometry(size,size).rotateX(-Math.PI/2),mat(0xffffff,{map:t,tex:'grass',roughness:.95}),pos);o.castShadow=false;
    if(tufts){const p=[];for(let k=0;k<5;k++){const a=k*1.26,x=Math.cos(a)*.05,z=Math.sin(a)*.05,lx=Math.cos(a+.6)*.07,lz=Math.sin(a+.6)*.07;p.push(x-.012,0,z,x+.012,0,z,x+lx,.13+.03*(k%3),z+lz);}
      const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geo.setAttribute('normal',new THREE.Float32BufferAttribute(p.map((_,i)=>i%3===1?1:0),3));
      const m=new THREE.InstancedMesh(geo,mat(0x5aa53a,{tex:null,side:THREE.DoubleSide,roughness:.9}),tufts),M=new THREE.Object3D();let n=0;
      for(let i=0;i<tufts*3&&n<tufts;i++){const x=(this.r()-.5)*2*radius,z=(this.r()-.5)*2*radius;if(clear(x,z))continue;M.position.set(pos[0]+x,pos[1],pos[2]+z);M.rotation.y=this.r()*6;M.scale.setScalar(.7+this.r()*.9);M.updateMatrix();m.setMatrixAt(n++,M.matrix);}
      m.count=n;m.receiveShadow=true;m.frustumCulled=false;this.add(m);}
    return o;}
  house(pos,rot=0){const v=Math.floor(this.r()*3);return this.props('house'+v,(w,g)=>{const wall=[0xf4efe2,0xe9dcc3,0xdfe6ea][v],trim=0xfdfcf8,sh=[0x3b74b8,0x4c8a5c,0xb4553f][v];
      w.box([3,2.2,2.4],mat(wall,{tex:'plaster'}),[0,1.1,0],g,0);w.box([3.06,.25,2.46],mat(0x9a938a,{tex:'stone'}),[0,.12,0],g,0);
      for(const s of[-1,1]){const r=w.box([3.5,.1,1.75],mat(0xc2543c,{tex:'tile'}),[0,2.72,s*.72],g,0);r.rotation.x=s*.66;}
      const tri=new THREE.Shape([[-1.2,0],[1.2,0],[0,.98]].map(p=>new THREE.Vector2(...p)));for(const s of[-1,1])w.mesh(new THREE.ExtrudeGeometry(tri,{depth:.02,bevelEnabled:false}).rotateY(Math.PI/2),mat(wall,{tex:'plaster'}),[s*1.48-.01,2.2,0],g);
      w.box([.4,1,.4],mat(0xa9583f,{tex:'stone',texScale:2}),[.85,3.1,-.4],g,0);
      for(const f of[1,-1])for(const x of[-.95,0,.95]){if(f>0&&x===0){w.box([.62,1.3,.08],mat(sh,{tex:'planks',axis:'y'}),[0,.65,1.22],g,0);w.box([.78,1.4,.05],trim,[0,.7,1.205],g,0);continue;}
        w.box([.56,.76,.06],trim,[x,1.3,f*1.21],g,0);w.box([.44,.64,.08],mat(0x3d5c78,{tex:null,roughness:.12,metalness:.4}),[x,1.3,f*1.21],g,0);w.box([.04,.64,.1],trim,[x,1.3,f*1.21],g,0);w.box([.44,.04,.1],trim,[x,1.3,f*1.21],g,0);w.box([.66,.06,.16],trim,[x,.9,f*1.25],g,0);
        for(const s of[-1,1])w.box([.16,.74,.05],mat(sh,{tex:'planks'}),[x+s*.37,1.3,f*1.225],g,0);}},pos,rot);}
  tree(pos,s=1){const v=Math.floor(this.r()*3);return this.props('tree'+v,(w,g)=>{const bark=mat(0x7b5a40,{tex:'bark',axis:'x'});
      w.lathe([[.62,0],[.42,.18],[.31,.6],[.25,1.4],[.2,2.3]],mat(0x7b5a40,{tex:'bark',side:THREE.DoubleSide}),[0,0,0],g,14);
      for(let i=0;i<4;i++){const a=i*1.6+v;w.rod([0,1.6+i*.15,0],[Math.cos(a)*.85,2.6+i*.12,Math.sin(a)*.85],.075,bark,g);}
      for(let i=0;i<9;i++){const a=i*2.4+v,up=i/8,R=(1-up*.8)*1.02,k=.98-up*.3+w.r()*.15;w.mesh(blob(i*7+v*31,3),mat([0x4f9a35,0x438a2e,0x5fa83c][i%3],{tex:'leaf'}),[Math.cos(a)*R,2.55+up*1.55,Math.sin(a)*R],g).scale.setScalar(k);}},pos,this.r()*6,s);}
  bush(pos,s=1){const v=Math.floor(this.r()*3);return this.props('bush'+v,(w,g)=>{for(let i=0;i<4;i++)w.mesh(blob(i*5+v*17,3),mat([0x4c9634,0x3f862c][i%2],{tex:'leaf'}),[(i-1.5)*.42,.34+(i%2)*.14,(w.r()-.5)*.3],g).scale.setScalar(.48+w.r()*.12);},pos,this.r()*6,s);}
  fence(x0,x1,z){const m=mat(0xf5f3ec,{tex:'planks',axis:'y'});for(let x=x0;x<=x1;x+=.36){this.box([.2,.86,.06],m,[x,.43,z],undefined,.02);const c=this.cyl(0,.14,.16,m,[x,.93,z],undefined,4);c.rotation.y=Math.PI/4;c.scale.z=.3;}for(const y of[.3,.66])this.box([x1-x0+.2,.09,.05],m,[(x0+x1)/2,y,z-.055],undefined,0);}
  hills(color=0x7fae62,dist=95){for(let i=0;i<7;i++){const a=(i-3)*.42+this.r()*.2,o=this.mesh(new THREE.SphereGeometry(1,24,10),mat(color,{tex:'grass',texScale:.2}),[Math.sin(a)*dist,-6,-Math.cos(a)*dist],undefined,false);o.scale.set(26+this.r()*18,10+this.r()*9,16);}}
  /** standard outdoor set */
  outdoors({houses=true,ground=true}={}){this.sky();this.lights();if(ground)this.lawn(260,[0,0,0],{tufts:2500});this.hills();
    if(houses){this.fence(-14,14,-9);for(let i=0;i<9;i++){const x=(i-4)*5.2+this.r()*1.5;this.house([x,0,-17-this.r()*7],(this.r()-.5)*.5);if(i%2)this.tree([x+2.6,0,-14-this.r()*4],.9+this.r()*.4);else this.bush([x+1.8,0,-9.8],1);}}}
  /** standard indoor set: floor, back wall, side wall, window */
  room({wall=0xe9e4da,floor=0xc99a63,wallTex='plaster',floorTex='planks',shine=0}={}){if(shine)this.mirror(0);this.skySpec={top:'#5d8fcb',horizon:'#d5e2ee',cover:.4,cloud:'#ffffff',shade:'#8e97a8'};this.lights([5,8,7]);this.hemi.intensity=1.0;this.sun.intensity=2.2;
    const wm=mat(wall,{tex:wallTex});this.box([30,.2,40],mat(floor,{tex:floorTex,...(shine?{reflect:shine,roughness:.45}:{})}),[0,-.1,14],undefined,0);this.box([30,12,.2],wm,[0,5.9,-3.2],undefined,0);this.box([.2,12,10],wm,[-6.2,5.9,0],undefined,0);
    this.box([30,.22,.08],0xf3efe6,[0,.11,-3.06],undefined,.02);
    this.box([2.6,2,.06],mat(0xbfdcf2,{tex:null,emissive:0x9cc4e6,emissiveIntensity:.8,roughness:.1}),[1,3.1,-3.07]);for(const y of[2.05,4.12])this.box([2.9,.14,.18],0xf5f2ea,[1,y,-3.02]);for(const x of[-.35,1,2.35])this.box([.12,2.1,.14],0xf5f2ea,[x,3.1,-3.02]);}
  sign(text,pos,{w=1.6,h=.8,color='#c22',bg='#fbf6e9',parent}={}){const t=canvasTex(1024,1024*h/w|0,(g,W,H)=>{g.fillStyle=bg;g.fillRect(0,0,W,H);g.strokeStyle=color;g.globalAlpha=.55;g.lineWidth=W*.008;g.strokeRect(W*.025,W*.025,W*.95,H-W*.05);g.globalAlpha=1;g.fillStyle=color;g.textAlign='center';g.textBaseline='middle';
      let s=H*.6;do{g.font=`${s}px Call`;s-=6;}while(g.measureText(text).width>W*.86);g.fillText(text,W/2,H/2);});
    return this.mesh(new THREE.BoxGeometry(w,h,.06),[0,1,2,3,4,5].map(i=>i===4?mat(0xffffff,{map:t,tex:'paper'}):mat(0xd8d2c4)),pos,parent);}

  /** toy person, ~2.4 units tall, feet at origin, faces +z. outfit: hoodie | vest | coat | suit | uniform
      hairStyle: short | curls | spikes | bald ; cap: null | flat | beanie | bowler | kepi | helmet ; moustache: true
      Returns joints: arms[], elbows[], hands[] (attach tools here), legs[], knees[], head, body */
  person({shirt=0x1d9a96,pants=0x45464f,skin=0xf0c4a0,hair=0x3a2416,hairStyle='short',outfit='hoodie',accent=0xf4efe2,shoes=0xf2f0ea,cap=null,hat=null,moustache=false,pos=[0,0,0],parent}={}){
    if(hat!==null&&!cap)cap='beanie';if(cap&&hairStyle==='spikes')hairStyle='short';   // spikes would poke through
    const root=this.group(pos,parent),body=this.group([0,0,0],root),SK=mat(skin,{tex:'skin'}),SH=mat(shirt,{tex:outfit==='suit'||outfit==='uniform'?'cloth':outfit==='hoodie'?'knit':'cloth'}),PA=mat(pants,{tex:'cloth'}),AC=mat(accent,{tex:'cloth'}),HR=mat(hair,{tex:'hair'}),BR=mat(0xd9a93a,{tex:'steel',metalness:.8,roughness:.3});
    const cap3=(r,l,m,p,par)=>this.mesh(new THREE.CapsuleGeometry(r,l,8,18),m,p,par);
    const knees=[],elbows=[],hands=[];
    const legs=[-1,1].map(s=>{const g=this.group([s*.2,.95,0],body);cap3(.165,.26,PA,[0,-.18,0],g);const k=this.group([0,-.42,0],g);knees.push(k);cap3(.15,.22,PA,[0,-.15,0],k);
      this.cyl(.175,.175,.09,PA,[0,-.31,0],k);                                                   // cuff
      const S=mat(shoes,{tex:'soft'}),sh=this.ball(.17,S,[0,-.43,.1],k);sh.scale.set(.95,.62,1.55);this.ball(.14,S,[0,-.39,-.03],k);this.box([.29,.07,.5],outfit==='hoodie'?0xfaf8f2:mat(new THREE.Color(shoes).multiplyScalar(.45).getHex()),[0,-.5,.09],k,.035).scale.set(1,1,1);
      for(const z of[.14,.21])this.box([.17,.025,.03],0xffffff,[0,-.335+(.14-z)*.45,z],k,.01);return g;});
    this.ball(.33,PA,[0,1.0,0],body).scale.set(1.08,.62,.95);
    const torso=this.lathe([[.0,.0],[.37,.0],[.4,.06],[.405,.22],[.385,.42],[.33,.6],[.24,.72],[.14,.78],[0,.79]],SH,[0,.97,0],body,32);torso.scale.z=.88;
    if(outfit==='hoodie'){const h=this.mesh(new THREE.TorusGeometry(.2,.085,12,28),SH,[0,1.72,-.03],body);h.rotation.x=Math.PI/2-.25;const k=this.box([.4,.2,.06],SH,[0,1.2,.33],body,.03);k.rotation.x=-.06;for(const s of[-1,1])cap3(.016,.1,AC,[s*.07,1.55,.29],body);this.cyl(.41,.4,.08,SH,[0,1.0,0],body,32).scale.z=.88;}
    if(outfit==='vest'||outfit==='suit'){const front=this.lathe([[.375,.0],[.345,.2],[.25,.33],[.15,.385]],AC,[0,1.365,.012],body,40);front.geometry=new THREE.LatheGeometry([[.4,.0],[.352,.2],[.256,.32],[.155,.378]].map(p=>new THREE.Vector2(...p)),20,-.34,.68);front.scale.z=.9;front.position.y=1.375;
      for(const s of[-1,1]){const l=this.box([.1,.44,.035],SH,[s*.135,1.52,.285],body,.016);l.rotation.set(-.42,s*.3,s*.3);}
      for(const y of[1.12,1.24])this.ball(.028,outfit==='suit'?mat(0x222226):BR,[0,y,.37],body,10);
      if(outfit==='suit'){const t=this.box([.07,.26,.03],0x8e2430,[0,1.47,.335],body,.012);t.rotation.x=-.2;}else{const n=this.mesh(new THREE.TorusGeometry(.16,.055,10,24),mat(0xc23b2e,{tex:'cloth'}),[0,1.71,.0],body);n.rotation.x=Math.PI/2-.2;const kn=this.ball(.06,mat(0xc23b2e,{tex:'cloth'}),[.03,1.63,.21],body,12);kn.scale.y=1.3;}}
    if(outfit==='coat'){this.lathe([[.56,-.3],[.53,-.22],[.42,.02],[.405,.1]],mat(shirt,{tex:'cloth',side:THREE.DoubleSide}),[0,1.0,0],body,32).scale.z=.88;const c=this.lathe([[.31,-.04],[.27,.03],[.15,.09]],mat(accent,{tex:'cloth',side:THREE.DoubleSide}),[0,1.66,0],body);c.scale.z=.95;for(const y of[1.06,1.24,1.42])this.ball(.034,BR,[0,y,.37-(y-1.06)*.12],body,12);this.cyl(.408,.412,.07,mat(new THREE.Color(shirt).multiplyScalar(.45).getHex(),{tex:'cloth'}),[0,1.1,0],body,32).scale.z=.89;}
    if(outfit==='uniform'){for(const s of[-1,1]){for(const y of[1.16,1.3,1.44])this.ball(.028,BR,[s*.12,y,.36-(y-1.16)*.14],body,10);const e=this.cyl(.13,.13,.04,BR,[s*.32,1.62,0],body);e.rotation.z=-s*.55;}this.cyl(.41,.41,.08,0x2a211b,[0,1.07,0],body,32).scale.z=.89;this.box([.11,.1,.04],BR,[0,1.07,.37],body,.01);this.cyl(.17,.2,.1,mat(accent,{tex:'cloth'}),[0,1.71,0],body);}
    const sleeve=outfit==='vest'?AC:SH;
    const arms=[-1,1].map(s=>{const g=this.group([s*.41,1.57,0],body);cap3(.125,.2,sleeve,[0,-.14,0],g);const e=this.group([0,-.35,0],g);elbows.push(e);
      if(outfit==='vest'){this.cyl(.135,.135,.09,AC,[0,-.05,0],e);cap3(.095,.2,SK,[0,-.16,0],e);}else{cap3(.112,.18,sleeve,[0,-.12,0],e);this.cyl(.122,.122,.07,outfit==='coat'||outfit==='suit'?AC:sleeve,[0,-.27,0],e);}
      const h=this.group([0,-.38,0],e);hands.push(h);const b=this.ball(.12,SK,[0,0,0],h);b.scale.set(.85,1.05,1);this.ball(.05,SK,[-s*.03,.02,.11],h,10).scale.y=1.5;for(let f=0;f<3;f++)this.ball(.045,SK,[0,-.09,(f-1)*.062],h,10).scale.y=1.4;return g;});
    this.cyl(.13,.15,.2,SK,[0,1.76,0],body);
    const head=this.group([0,2.13,0],body);const sk=this.ball(.46,SK,[0,0,0],head,40);sk.scale.set(1,.98,.97);
    const nose=this.ball(.088,mat(new THREE.Color(skin).lerp(new THREE.Color(0xe07a5f),.28).getHex(),{tex:'skin'}),[0,-.05,.465],head,18);nose.scale.set(1,.92,1);
    for(const s of[-1,1]){const e=this.ball(.105,SK,[s*.455,-.03,-.02],head,18);e.scale.set(.45,1,.8);this.ball(.06,mat(new THREE.Color(skin).multiplyScalar(.75).getHex(),{tex:'skin'}),[s*.49,-.03,.0],head,12).scale.set(.3,.95,.8);}
    if(hairStyle!=='bald'){const hm=this.mesh(new THREE.SphereGeometry(.485,36,20,0,Math.PI*2,0,Math.PI*.42),HR,[0,.0,-.03],head);hm.rotation.x=-.36;
      const lump=(x,y,z,r,sy=1)=>{const o=this.mesh(blob(x*90+z*37+500|0,2,.16),HR,[x,y,z],head);o.scale.set(r,r*sy,r);return o;};
      if(hairStyle==='short'){if(cap!=='beanie')for(let i=0;i<7;i++){const a=(i-3)*.33;lump(Math.sin(a)*.4,.31-Math.abs(a)*.06,Math.cos(a)*.31,.1);}for(const s of[-1,1])lump(s*.43,.1,.06,.09,1.5);}
      if(hairStyle==='spikes'){for(let i=0;i<13;i++){const a=i*2.4,r=.12+.27*Math.sqrt(i/13),c=this.cyl(0,.13,.34,HR,[Math.cos(a)*r,.5-r*.35,Math.sin(a)*r-.05],head,9);c.rotation.set(Math.sin(a)*r*1.9,0,-Math.cos(a)*r*1.9);}}
      if(hairStyle==='curls'){for(let i=0;i<17;i++){const a=.95+i*(Math.PI*2-1.9)/16;for(let j=0;j<3;j++)lump(Math.sin(a)*(.45+(j%2)*.03),.12-j*.2,Math.cos(a)*.43-.03,.135-(j===2?.02:0));}for(let i=0;i<5;i++)lump((i-2)*.15,.3-Math.abs(i-2)*.03,.35-Math.abs(i-2)*.035,.105);}}
    if(moustache){for(const s of[-1,1]){const m=this.mesh(new THREE.CapsuleGeometry(.045,.15,6,12),HR,[s*.095,-.155,.45],head);m.rotation.z=s*(Math.PI/2-.32);m.rotation.y=s*.3;}}
    const HC=mat(hat??0x6a4a30,{tex:'cloth'});
    if(cap==='beanie'){const c=this.mesh(new THREE.SphereGeometry(.505,36,18,0,Math.PI*2,0,Math.PI*.38),mat(hat??0xc23b2e,{tex:'knit'}),[0,.03,-.01],head);c.rotation.x=-.2;const b=this.mesh(new THREE.TorusGeometry(.475,.06,10,36),mat(hat??0xc23b2e,{tex:'knit'}),[0,.2,-.035],head);b.rotation.x=Math.PI/2-.2;this.ball(.11,mat(hat??0xc23b2e,{tex:'knit'}),[0,.55,-.11],head);}
    if(cap==='flat'){const c=this.ball(.53,HC,[0,.27,-.02],head,32);c.scale.set(1.02,.42,1.06);const b=this.cyl(.3,.34,.05,HC,[0,.21,.36],head,28);b.scale.set(1.15,1,.75);b.rotation.x=.16;this.ball(.04,HC,[0,.5,-.02],head,10);}
    if(cap==='bowler'){const M=mat(hat??0x1b1b20,{tex:'cloth'});const c=this.mesh(new THREE.SphereGeometry(.42,36,18,0,Math.PI*2,0,Math.PI*.5),M,[0,.27,-.03],head);c.scale.y=1.05;this.cyl(.432,.436,.09,0x3a3034,[0,.31,-.03],head,36);const b=this.mesh(new THREE.TorusGeometry(.5,.06,10,40),M,[0,.27,-.03],head);b.rotation.x=Math.PI/2;b.scale.z=.55;this.cyl(.52,.5,.05,M,[0,.26,-.03],head,36);}
    if(cap==='kepi'){const M=mat(hat??0x26365e,{tex:'cloth'});this.cyl(.37,.455,.34,M,[0,.36,-.05],head,32).rotation.x=-.08;this.cyl(.46,.46,.09,mat(0xb0322b,{tex:'cloth'}),[0,.22,-.035],head,32);const b=this.cyl(.3,.32,.035,0x18181c,[0,.2,.38],head,24);b.scale.z=.7;b.rotation.x=.25;this.ball(.045,BR,[0,.36,.36],head,12);}
    if(cap==='helmet'){const M=mat(hat??0xf5c21b,{tex:'soft',roughness:.35});const c=this.mesh(new THREE.SphereGeometry(.53,36,18,0,Math.PI*2,0,Math.PI*.46),M,[0,.1,-.02],head);c.rotation.x=-.12;this.cyl(.6,.6,.045,M,[0,.17,.04],head,36);this.box([.12,.07,.95],M,[0,.63,-.05],head,.03);}
    const brow='#'+new THREE.Color(hair).getHexString();const fm=new THREE.MeshStandardMaterial({map:faceTex('neutral',brow),transparent:true,roughness:.6,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
    this.mesh(new THREE.SphereGeometry(.4665,40,30,Math.PI/2-.85,1.7,Math.PI/2-.55,1.3),fm,[0,0,0],head,false).scale.set(1,.98,.97);
    const offs=this.r()*3;
    const p={root,body,head,arms,legs,elbows,knees,hands,
      face(k,look=0){p.kind=k;p.look=look;fm.map=faceTex(k,brow,look);return p;},
      /** pose(name,t): idle | walk | wave | cheer | panic | sit | fall | point | work */
      pose(n,t=0){const s=Math.sin;arms[0].rotation.set(-.08,0,-.2);arms[1].rotation.set(-.08,0,.2);elbows.forEach((e,i)=>e.rotation.set(-.28,0,(i?-1:1)*.1));legs.forEach(l=>l.rotation.set(0,0,0));knees.forEach(k=>k.rotation.set(0,0,0));
        body.position.y=Math.abs(s(t*3))*.03;body.rotation.set(0,0,s(t*1.6)*.015);torso.scale.set(1+s(t*3)*.008,1,.88+s(t*3)*.012);head.rotation.set(s(t*1.3)*.03,s(t*.9+offs)*.1,s(t*2.1)*.04);
        if((p.kind==='neutral'||!p.kind)&&(t+offs)%1.9<.11)fm.map=faceTex('blink',brow);else fm.map=faceTex(p.kind??'neutral',brow,p.look??0);
        if(n==='walk'){legs[0].rotation.x=s(t*9)*.65;legs[1].rotation.x=-s(t*9)*.65;knees[0].rotation.x=Math.max(0,-Math.cos(t*9))*.9;knees[1].rotation.x=Math.max(0,Math.cos(t*9))*.9;arms[0].rotation.x=-s(t*9)*.6;arms[1].rotation.x=s(t*9)*.6;elbows.forEach(e=>e.rotation.x=-.7);body.position.y=Math.abs(Math.cos(t*9))*.07;body.rotation.x=.06;}
        if(n==='wave'){arms[1].rotation.set(-.1,0,2.15);elbows[1].rotation.set(0,0,.45+s(t*11)*.45);}
        if(n==='cheer'){arms[0].rotation.set(0,0,-2.5-s(t*10)*.2);arms[1].rotation.set(0,0,2.5+s(t*10)*.2);elbows[0].rotation.set(0,0,-.35);elbows[1].rotation.set(0,0,.35);body.position.y=Math.abs(s(t*8))*.2;const k=Math.max(0,.35-Math.abs(s(t*8)))*1.2;legs.forEach(l=>l.rotation.x=-k*.6);knees.forEach(q=>q.rotation.x=k*1.2);}
        if(n==='panic'){arms[0].rotation.set(0,0,-2.1+s(t*19)*.5);arms[1].rotation.set(0,0,2.1+s(t*17)*.5);elbows[0].rotation.set(0,0,-.5+s(t*23)*.5);elbows[1].rotation.set(0,0,.5+s(t*21)*.5);head.rotation.y=s(t*13)*.25;}
        if(n==='sit'){legs.forEach(l=>l.rotation.x=-1.5);knees.forEach(k=>k.rotation.x=1.45);body.position.y=-.36;arms.forEach(a=>a.rotation.x=-.5);elbows.forEach(e=>e.rotation.x=-.75);}
        if(n==='fall'){arms[0].rotation.set(0,0,-2.3+s(t*22)*.4);arms[1].rotation.set(0,0,2.3-s(t*22)*.4);elbows[0].rotation.set(0,0,-.6);elbows[1].rotation.set(0,0,.6);legs[0].rotation.x=-.9+s(t*18)*.4;legs[1].rotation.x=.5-s(t*18)*.4;knees[0].rotation.x=1.1;knees[1].rotation.x=.7;}
        if(n==='point'){arms[1].rotation.set(-1.5,0,.1);elbows[1].rotation.set(-.08,0,0);}
        if(n==='work'){const w=s(t*10);arms.forEach((a,i)=>a.rotation.set(-1.0+w*.35,0,(i?-1:1)*.12));elbows.forEach(e=>e.rotation.x=-.7-w*.3);body.rotation.x=.12+w*.05;}
        return p;}};
    return p.pose('idle',0);
  }
  /** example non-human antagonist; write your own the same way */
  goose({pos=[0,0,0],tie=0xc22b2b,parent}={}){const g=this.group(pos,parent),w=0xfafafa,o=0xf08a24;
    const b=this.ball(.5,w,[0,.75,-.05],g);b.scale.set(.85,.8,1.15);this.rod([0,.9,.3],[0,1.6,.5],.14,w,g);
    const h=this.group([0,1.68,.54],g);this.ball(.23,w,[0,0,0],h);const k=this.cyl(0,.11,.36,o,[0,-.04,.34],h,8);k.rotation.x=Math.PI/2;
    for(const s of[-1,1]){this.ball(.045,0x111111,[s*.13,.06,.18],h,8);this.box([.34,.06,.1],0x222222,[s*.11,.15,.18],h).rotation.z=s*.35;
      this.cyl(.05,.05,.4,o,[s*.18,.22,0],g);this.box([.24,.07,.34],o,[s*.18,.03,.1],g);}
    this.box([.13,.42,.05],tie,[0,.98,.46],g).rotation.x=-.25;return {root:g,head:h};}

  /** particle burst: kind = dust | debris | sparkle | confetti | splash | money */
  burst(kind,pos,{t0=0,n=34,spread=1}={}){
    const P={dust:[0xf1ead9,.2,1.2,-.3,1.6],debris:[0xb98a55,.12,3.4,-9,1.4],sparkle:[0xfff6b0,.045,3.2,0,1],confetti:[0,.09,3.6,-4,2.2],splash:[0xbfe3ff,.075,3.8,-10,1.3],money:[0x8fce86,.16,3,-4,2.4]}[kind];
    const [col,size,speed,grav,life]=P,geo=kind==='debris'?new THREE.BoxGeometry(size*2.4,size*.5,size):kind==='money'||kind==='confetti'?new THREE.BoxGeometry(size*1.8,size*.1,size):new THREE.IcosahedronGeometry(size,kind==='dust'?3:1);
    const items=[...Array(n)].map((_,i)=>{const c=kind==='confetti'?[0xff5a5a,0xffd23f,0x4ec9ff,0x7ee07a][i%4]:col;
      const m=this.mesh(geo,mat(c,kind==='sparkle'?{emissive:0xffe9a0,emissiveIntensity:2.2}:kind==='debris'?{tex:'dirt'}:kind==='splash'?{tex:null,roughness:.05}:{}),pos,undefined,false);
      const a=this.r()*6.283,u=this.r()*spread;return{m,v:[Math.cos(a)*u*speed,(.3+this.r())*speed*(kind==='dust'?.5:.9),Math.sin(a)*u*speed*.6],k:.6+this.r()*.8,s:this.r()*9};});
    this.fx.push(t=>{const q=t-t0;for(const it of items){const on=q>=0&&q<life;it.m.visible=on;if(!on)continue;
      const d=kind==='dust'||kind==='sparkle'?(1-Math.exp(-3*q))/3*1.6:q;
      it.m.position.set(pos[0]+it.v[0]*d,pos[1]+it.v[1]*d+grav*q*q/2,pos[2]+it.v[2]*d);
      it.m.rotation.set(it.s*q,it.s*q*.7,it.s);const k=it.k*(kind==='dust'?back(q*6)*(1-q/life):1-q/life*.5);it.m.scale.setScalar(Math.max(k,.001));}});
  }
}

// ---------- light fitting, sub-frame averaging, film look ----------
const frac=x=>x-Math.floor(x);
function fit(l,dir,aim,R){l.target.position.copy(aim);l.position.copy(aim).addScaledVector(dir,90);const c=l.shadow.camera;c.left=c.bottom=-R;c.right=c.top=R;c.near=1;c.far=180;c.updateProjectionMatrix();l.shadow.normalBias=.012+R*.0035;}
class Post{
  constructor(r,W,H){this.r=r;const o={type:THREE.HalfFloatType,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,depthBuffer:false};
    this.one=new THREE.WebGLRenderTarget(W,H,{...o,depthBuffer:true});this.one.depthTexture=new THREE.DepthTexture(W,H,THREE.UnsignedIntType);this.mir=new THREE.WebGLRenderTarget(W>>1,H>>1,{...o,depthBuffer:true});this.vc=new THREE.PerspectiveCamera();this.sum=new THREE.WebGLRenderTarget(W,H,{...o,type:THREE.FloatType,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});this.b1=new THREE.WebGLRenderTarget(W>>3,H>>3,o);this.b2=new THREE.WebGLRenderTarget(W>>3,H>>3,o);
    const v='varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',M=(f,un,x={})=>new THREE.ShaderMaterial({vertexShader:v,fragmentShader:'varying vec2 u;'+f,uniforms:un,depthTest:false,depthWrite:false,...x});
    this.mAdd=M('uniform sampler2D a;uniform float w;void main(){gl_FragColor=vec4(min(texture2D(a,u).rgb,vec3(12.))*w,1.);}',{a:{value:null},w:{value:1}},{blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,blendEquation:THREE.AddEquation});
    // light shafts: walk from the lens to each pixel through the haze, asking the sun's shadow map at every step
    this.mFog=M(`uniform sampler2D a,dp;uniform highp sampler2DShadow sm;uniform mat4 inv,smat;uniform vec3 eye,sun,amb,L;uniform float w,k;uniform vec4 fg;
      void main(){vec3 c=min(texture2D(a,u).rgb,vec3(12.));float z=texture2D(dp,u).r;vec4 q=inv*vec4(u*2.-1.,z*2.-1.,1.);vec3 P=q.xyz/q.w,d=P-eye;float len=min(length(d),90.);d=normalize(d);
        float j=fract(52.9829189*fract(dot(gl_FragCoord.xy+k*5.588238,vec2(.06711056,.00583715))));const int N=10;float T=1.;vec3 I=vec3(0.);
        float g=.42,mu=dot(d,L),ph=(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5)*.5;float s0=0.;
        for(int i=0;i<N;i++){float s1=len*pow((float(i)+1.)/float(N),1.6),s=mix(s0,s1,j);vec3 p=eye+d*s;float dn=fg.x*exp(-max(p.y-fg.z,0.)/fg.y);
          vec4 m=smat*vec4(p,1.);vec3 mc=m.xyz/m.w;float lit=1.;if(all(greaterThan(mc,vec3(0.)))&&all(lessThan(mc,vec3(1.))))lit=texture(sm,mc);
          float st=exp(-dn*(s1-s0));I+=T*(1.-st)*(amb+sun*lit*ph*fg.w);T*=st;s0=s1;}
        gl_FragColor=vec4((c*T+I)*w,1.);}`,{a:{value:null},dp:{value:null},sm:{value:null},inv:{value:new THREE.Matrix4()},smat:{value:new THREE.Matrix4()},eye:{value:new THREE.Vector3()},sun:{value:new THREE.Color()},amb:{value:new THREE.Color()},L:{value:new THREE.Vector3()},w:{value:1},k:{value:0},fg:{value:new THREE.Vector4()}},{blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,blendEquation:THREE.AddEquation});
    this.mBright=M('uniform sampler2D a;uniform vec2 px;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++)for(int j=0;j<4;j++)c+=texture2D(a,u+(vec2(float(i),float(j))-1.5)*2.*px).rgb;c/=16.;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(1.,2.2,l),1.);}',{a:{value:null},px:{value:new THREE.Vector2(1/W,1/H)}});
    this.mBlur=M('uniform sampler2D a;uniform vec2 d;void main(){vec3 c=vec3(0.);float s=0.;for(int i=-6;i<=6;i++){float w=exp(-float(i*i)/14.);c+=texture2D(a,u+d*float(i)).rgb*w;s+=w;}gl_FragColor=vec4(c/s,1.);}',{a:{value:null},d:{value:new THREE.Vector2()}});
    this.mOut=M(`uniform sampler2D a,b;uniform float ex,sat;vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
      void main(){vec3 c=texture2D(a,u).rgb+texture2D(b,u).rgb*.55;c*=ex;vec2 q=u-.5;c*=1.-dot(q,q)*.42;c=aces(c*.62);float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,sat);
        c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));gl_FragColor=vec4(c,1.);}`,{a:{value:null},b:{value:null},ex:{value:1},sat:{value:1.1}});
    this.q=new THREE.Mesh(new THREE.PlaneGeometry(2,2),this.mAdd);this.q.frustumCulled=false;this.s=new THREE.Scene();this.s.add(this.q);this.c=new THREE.Camera();r.autoClear=false;r.setClearColor(0,0);}
  draw(m,to){this.q.material=m;this.r.setRenderTarget(to);this.r.render(this.s,this.c);}
  begin(){this.r.setRenderTarget(this.sum);this.r.clear();}
  /** the scene as seen from below the mirror plane, clipped at the plane */
  reflect(world,cam,k){const r=this.r,y=world.mirrorY,v=this.vc;cam.updateMatrixWorld();if(cam.position.y<=y+.02)return mirrorOff();
    const f=new THREE.Vector3(0,0,-1).applyQuaternion(cam.quaternion),up=new THREE.Vector3(0,1,0).applyQuaternion(cam.quaternion);
    v.position.set(cam.position.x,2*y-cam.position.y,cam.position.z);v.up.set(up.x,-up.y,up.z).negate();v.lookAt(v.position.x+f.x,v.position.y-f.y,v.position.z+f.z);
    v.near=cam.near;v.far=cam.far;v.updateMatrixWorld();v.projectionMatrix.copy(cam.projectionMatrix);
    FX.fMat.value.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    const pl=new THREE.Plane(new THREE.Vector3(0,1,0),-y-.01).applyMatrix4(v.matrixWorldInverse),c=new THREE.Vector4(pl.normal.x,pl.normal.y,pl.normal.z,pl.constant),e=v.projectionMatrix.elements,q=new THREE.Vector4((Math.sign(c.x)+e[8])/e[0],(Math.sign(c.y)+e[9])/e[5],-1,(1+e[10])/e[14]);
    c.multiplyScalar(2/c.dot(q));e[2]=c.x;e[6]=c.y;e[10]=c.z+1;e[14]=c.w;v.projectionMatrixInverse.copy(v.projectionMatrix).invert();
    mirrorOff();r.setRenderTarget(this.mir);r.clear();r.render(world.scene,v);r.shadowMap.autoUpdate=false;FX.fMir.value=this.mir.texture;FX.fMOn.value.set(1,y,k*17.3,0);}
  add(world,cam,w,k,fx){const r=this.r,scene=world.scene;
    if(world.mirrorY!==undefined&&fx.mirror!==0)this.reflect(world,cam,k);
    r.setRenderTarget(this.one);r.clear();r.render(scene,cam);r.shadowMap.autoUpdate=true;mirrorOff();
    const h=world.haze,sun=world.sun;
    if(h&&sun?.shadow.map&&fx.fog!==0){const u=this.mFog.uniforms;u.a.value=this.one.texture;u.dp.value=this.one.depthTexture;u.sm.value=sun.shadow.map.depthTexture;u.inv.value.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse).invert();u.smat.value.copy(sun.shadow.matrix);
      u.eye.value.copy(cam.position);u.sun.value.copy(sun.color).multiplyScalar(sun.intensity*.42);u.amb.value.set(h.color??world.skySpec?.horizon??'#cfd8e6').multiplyScalar(.16);u.L.value.copy(world.sunDir);u.w.value=w;u.k.value=k;u.fg.value.set(h.density,h.height,h.base,h.shafts);this.draw(this.mFog,this.sum);return;}
    this.mAdd.uniforms.a.value=this.one.texture;this.mAdd.uniforms.w.value=w;this.draw(this.mAdd,this.sum);}
  finish({exposure=1.18,sat=1.1}={}){const {b1,b2,sum}=this;this.mBright.uniforms.a.value=sum.texture;this.draw(this.mBright,b1);
    this.mBlur.uniforms.a.value=b1.texture;this.mBlur.uniforms.d.value.set(1/b1.width,0);this.draw(this.mBlur,b2);this.mBlur.uniforms.a.value=b2.texture;this.mBlur.uniforms.d.value.set(0,1/b1.height);this.draw(this.mBlur,b1);
    const u=this.mOut.uniforms;u.a.value=sum.texture;u.b.value=b1.texture;u.ex.value=exposure;u.sat.value=sat;this.draw(this.mOut,null);this.r.setRenderTarget(null);}
}

// ---------- cue resolution, camera, overlay ----------
const norm=s=>s.toLowerCase().replace(/[^a-z0-9$]/g,'');
export class Player{
  constructor(story,words){
    this.story=story;this.words=words.words;this.duration=words.duration+(story.tail??.8);
    const {width:W=720,height:H=1280,fps=30}=story.meta??{};this.W=W;this.H=H;this.fps=fps;
    this.renderer=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
    this.renderer.setPixelRatio(1);this.renderer.setSize(W,H,false);this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFShadowMap;
    this.renderer.toneMapping=THREE.NoToneMapping;this.samples=story.meta?.samples??8;this.post=new Post(this.renderer,W,H);
    this.camera=new THREE.PerspectiveCamera(42,W/H,.1,400);
    this.out=document.createElement('canvas');this.out.width=W;this.out.height=H;this.g=this.out.getContext('2d');
    this.shots=story.shots.map((s,i)=>({...s,i,t0:this.time(s.cue)}));
    this.shots[0].t0=0;
    this.shots.forEach((s,i)=>{s.t1=i+1<this.shots.length?this.shots[i+1].t0:this.duration;
      if(s.t1<=s.t0)throw new Error(`shot ${i} (${s.cue}) has no length: cues must be in spoken order`);});
    this.callouts=[];this.sfx=[];
    for(const s of this.shots){
      for(const c of [s.callout??[]].flat()){const t0=c.cue?this.time(c.cue):s.t0;this.callouts.push({...c,t0,t1:t0+(c.dur??Math.max(.8,s.t1-t0))});}
      for(const [name,at=0] of s.sfx??[]) this.sfx.push([name,+(typeof at==='string'?this.time(at):s.t0+at).toFixed(3)]);
    }
    for(const c of this.callouts) this.sfx.push(['pop',+c.t0.toFixed(3)]);
    this.callouts.forEach((c,i)=>{const n=this.callouts[i+1];if(n&&n.t0<c.t1)c.t1=n.t0;});
  }
  /** "line" = start of that line; "line:word" (or "line:word#2") = start of that word; "+0.4" may be appended */
  time(cue){if(typeof cue==='number')return cue;
    const [,ref,off]=cue.match(/^(.*?)([+-][\d.]+)?$/);const [line,w]=ref.split(':');const [word,nth]=(w??'').split('#');
    const hits=this.words.filter(x=>x.line===line&&(!word||norm(x.w)===norm(word)));
    const h=hits[(+nth||1)-1];if(!h)throw new Error(`cue "${cue}" matches nothing in words.json`);return Math.max(0,h.t0+(+off||0));}
  info(){return{fps:this.fps,duration:this.duration,frames:Math.round(this.duration*this.fps),sfx:this.sfx,
    shots:this.shots.map(s=>({i:s.i,cue:s.cue,t0:s.t0,t1:s.t1,f0:Math.round(s.t0*this.fps),f1:Math.round(s.t1*this.fps)})),callouts:this.callouts.map(c=>({text:c.text,t0:c.t0}))};}
  build(shot){
    if(this.cur?.shot===shot)return this.cur;
    this.cur?.world.scene.traverse(o=>{if(o.geometry&&!o.geometry.userData.keep)o.geometry.dispose();});
    const world=new World(shot.i*101+(this.story.seed??1));const update=shot.scene(world,this.time.bind(this));
    const fx={normal:1,sss:1,mirror:1,caustics:1,rim:1,fog:1,...this.story.meta?.fx};
    FX.fRim.value.set(world.skySpec?.horizon??'#cfe0ff').multiplyScalar(fx.rim?(world.mood?.night?2.2:world.mood?.storm?.75:.85):0);
    const cu=fx.caustics&&world.cau;FX.fCau.value.set(cu?cu.y:-1e6,cu?cu.strength*(world.mood?.night?.4:1):0,cu?cu.scale:1,cu?cu.depth:1);if(cu)FX.fBox.value.set(...cu.x,...cu.z);
    const sk=world.skySpec;
    if(sk){const b=bakeSky(this.renderer,{...sk,sun:world.sunDir?.toArray()});world.scene.background??=b.tex;world.scene.environment=b.env;world.scene.environmentIntensity=.42;}
    return this.cur={shot,world,update};
  }
  /** place everything for time t; k of n picks the light, lens and sun offset of this sub-frame */
  pass(t,k,n){
    const s=this.shot,{world,update}=this.cur,q=t-s.t0,len=s.t1-s.t0,p=clamp(q/len);
    update?.(q,p,t);world.fx.forEach(f=>f(q));setTime(t);
    const [from,at]=s.cam,[to,at2]=s.to??[from.map((v,i)=>v+(at[i]-v)*.1),at];
    const e=s.linear?p:1-Math.pow(1-p,1.8);
    const P=from.map((v,i)=>lerp(v,to[i],e)),L=at.map((v,i)=>lerp(v,(at2??at)[i],e));
    const sh=s.shake?.[1]??0,st=s.shake?.[0]??0,kk=q>=st?sh*Math.exp(-5*(q-st)):0,c=this.camera;
    c.fov=s.fov??42;c.updateProjectionMatrix();
    c.position.set(P[0]+Math.sin(t*1.7)*.02+Math.sin(q*61)*kk,P[1]+Math.sin(t*2.3)*.015+Math.sin(q*47)*kk,P[2]);
    c.lookAt(...L);if(s.roll)c.rotateZ(s.roll);
    c.setViewOffset(this.W,this.H,frac(k*.7548777+.5)-.5,frac(k*.5698403+.5)-.5,this.W,this.H);
    if(world.sun){ // lights follow the framing, so shadows are sharp in close-ups and complete in wides
      const dist=Math.hypot(...P.map((v,i)=>v-L[i])),R=clamp(dist*.62,4.5,46),aim=new THREE.Vector3(...L),D=world.sunDir,a=k*2.39996,r=Math.sqrt((k+.5)/n)*.045;
      const u=new THREE.Vector3(-D.z,0,D.x).normalize(),v=new THREE.Vector3().crossVectors(D,u);
      fit(world.sun,D.clone().addScaledVector(u,Math.cos(a)*r).addScaledVector(v,Math.sin(a)*r).normalize(),aim,R);
      const y=.16+.84*frac((k+.5)/n*1+0),ph=frac(k*.618034+.21)*6.28318,h=Math.sqrt(1-y*y);
      fit(world.dome,new THREE.Vector3(Math.cos(ph)*h,y,Math.sin(ph)*h),aim,R);
    }
  }
  render(t){
    this.shot=this.shots.findLast(s=>s.t0<=t+1e-6)??this.shots[0];this.build(this.shot);
    mirrorOff();const n=this.samples,sh=.55/this.fps;this.post.begin();
    for(let k=0;k<n;k++){this.pass(clamp(t+((k+.5)/n-.5)*sh,this.shot.t0,this.shot.t1-1e-4),k,n);this.post.add(this.cur.world,this.camera,1/n,k,this.story.meta?.fx??{});}
    this.post.finish(this.shot.grade);
    const g=this.g;g.drawImage(this.renderer.domElement,0,0);this.overlay(t);
  }
  text(txt,x,y,size,font,fill,{rot=0,scale=1,maxW=this.W*.9}={}){
    const g=this.g;g.save();g.font=`${size}px ${font}`;const w=g.measureText(txt).width;
    g.translate(x,y);g.rotate(rot);g.scale(scale*Math.min(1,maxW/w),scale*Math.min(1,maxW/w));
    g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';g.lineWidth=size*.2;g.strokeStyle='#15110f';
    g.shadowColor='rgba(0,0,0,.45)';g.shadowOffsetY=size*.08;g.shadowBlur=size*.08;g.strokeText(txt,0,0);g.shadowColor='transparent';
    g.fillStyle=fill;g.fillText(txt,0,0);g.restore();
  }
  overlay(t){
    const {W,H}=this,u=W/720;
    this.callouts.forEach((c,i)=>{if(t>=c.t0&&t<c.t1)this.text(c.text.toUpperCase(),W/2,H*(c.y??.25),66*u,'Call',c.color==='red'?'#e8262b':'#f7e75a',
      {rot:(i%2?1:-1)*.05,scale:back((t-c.t0)/.22)});});
    let w;for(const x of this.words){if(x.t0<=t)w=x;else break;}
    if(w&&t<w.t1+.25)this.text(w.show,W/2,H*.525,52*u,'Cap',w.hi?'#ffd91f':'#fff',{scale:.85+.15*back((t-w.t0)/.1)});
  }
  frame(i,quality=.92){this.render(i/this.fps);return this.out.toDataURL('image/jpeg',quality).split(',')[1];}
}
