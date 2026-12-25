// Procedural surfaces. Each is a tileable 512px map: rgb = colour variation (0.5 = unchanged), a = height.
// They are projected from three sides in object space, so nothing needs UVs, and drive colour, bump and gloss.
import * as THREE from 'three';
const S = 512;
function rng(s){return()=>((s=(s*16807)%2147483647)-1)/2147483646}
/** tileable value noise, `cx` x `cy` cells across the tile */
function noise(cx,cy,seed){
  const r=rng(seed+1),g=new Float32Array(cx*cy).map(()=>r()),o=new Float32Array(S*S);
  for(let y=0;y<S;y++){const v=y/S*cy,y0=v|0,fy=v-y0,sy=fy*fy*(3-2*fy),a=(y0%cy)*cx,b=((y0+1)%cy)*cx;
    for(let x=0;x<S;x++){const u=x/S*cx,x0=u|0,fx=u-x0,sx=fx*fx*(3-2*fx),p=x0%cx,q=(x0+1)%cx;
      const t=g[a+p]+(g[a+q]-g[a+p])*sx,w=g[b+p]+(g[b+q]-g[b+p])*sx;o[y*S+x]=t+(w-t)*sy;}}
  return o;}
function fbm(cx,cy,oct,seed,gain=.5){const o=new Float32Array(S*S);let a=1,sum=0;
  for(let k=0;k<oct;k++){const n=noise(Math.min(cx<<k,S),Math.min(cy<<k,S),seed+k*13);for(let i=0;i<o.length;i++)o[i]+=n[i]*a;sum+=a;a*=gain;}
  for(let i=0;i<o.length;i++)o[i]/=sum;return o;}
const st=(a,b,x)=>{x=Math.max(0,Math.min(1,(x-a)/(b-a)));return x*x*(3-2*x)};
const mix=(a,b,t)=>a+(b-a)*t;
/** fn(x01,y01,index) -> [r,g,b,height] around 0.5 */
function make(fn){const d=new Uint8Array(S*S*4);
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){const i=y*S+x,c=fn(x/S,y/S,i);for(let k=0;k<4;k++)d[i*4+k]=Math.max(0,Math.min(255,c[k]*255));}
  const t=new THREE.DataTexture(d,S,S,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=2;t.needsUpdate=true;t.userData={d};return t;}
/** normal map as slopes (dh/du, dh/dv) */
function slopes(d){const o=new Uint16Array(S*S*2),H=THREE.DataUtils.toHalfFloat,h=(x,y)=>d[(((y+S)%S)*S+(x+S)%S)*4+3]/255;
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){const i=(y*S+x)*2;o[i]=H((h(x+1,y)-h(x-1,y))*S/2);o[i+1]=H((h(x,y+1)-h(x,y-1))*S/2);}
  const t=new THREE.DataTexture(o,S,S,THREE.RGFormat,THREE.HalfFloatType);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t;}
const g=(v,h)=>[v,v,v,h];
// tile: world units one repeat covers | bump: strength | rough: how much height changes gloss
export const SURF={
  soft:{tile:1.6,bump:.012,rough:.15,f(){const a=fbm(5,5,5,1);return(x,y,i)=>g(.44+a[i]*.12,a[i]);}},
  plaster:{tile:2.4,bump:.03,rough:.1,f(){const a=fbm(4,4,6,21,.6),b=fbm(3,2,3,22);return(x,y,i)=>g(.40+a[i]*.1+b[i]*.12,a[i]);}},
  iron:{tile:1.5,bump:.035,rough:.5,f(){const a=fbm(6,6,6,31,.62),b=fbm(3,3,5,32),s=fbm(24,2,3,33);
    return(x,y,i)=>{const r=st(.5,.66,b[i]*.75+a[i]*.25),v=.40+a[i]*.14+s[i]*.1;return[mix(v,.60,r*.75),mix(v,.43,r*.75),mix(v,.30,r*.75),a[i]*.6+r*.25*a[i]];};}},
  steel:{tile:1.2,bump:.012,rough:.35,f(){const a=fbm(2,90,3,41),b=fbm(5,5,4,42);return(x,y,i)=>g(.40+a[i]*.13+b[i]*.08,a[i]*.5+b[i]*.4);}},
  stone:{tile:2.6,bump:.07,rough:.2,f(){const a=fbm(7,7,6,51,.62),b=noise(3,4,52),c=noise(6,4,53);
    return(x,y,i)=>{const row=Math.floor(y*4),u=(x*2+(row%2)*.5)%1,v=(y*4)%1,e=Math.min(u*.65,(1-u)*.65,v*.5,(1-v)*.5),j=st(.006,.03,e),id=Math.sin((Math.floor(x*2+(row%2)*.5)%2)*7.7+row*3.1)*.03;
      const p=.42+a[i]*.13+id;return[mix(.28,p+.005,j),mix(.27,p,j),mix(.25,p-.01,j),j*.7+a[i]*.3];};}},
  brick:{tile:2.0,bump:.06,rough:.15,f(){const a=fbm(9,9,5,57,.62),q=rng(33),id=[...Array(128)].map(()=>q());
    return(x,y,i)=>{const row=Math.floor(y*16),u=x*6+(row%2)*.5,c=Math.floor(u)%6,fu=u-Math.floor(u),fv=y*16-row,e=Math.min(fu*.33,(1-fu)*.33,fv*.125,(1-fv)*.125),j=st(.006,.018,e),t=id[(row*6+c)%128],v=.34+t*.18+a[i]*.12;
      return[mix(.62,v+.02,j),mix(.78,v,j),mix(.82,v-.02,j),j*.7+a[i]*.3];};}},
  rock:{tile:2.2,bump:.12,rough:.15,f(){const a=fbm(5,5,7,55,.62);return(x,y,i)=>g(.3+a[i]*.38,a[i]);}},
  concrete:{tile:2.5,bump:.03,rough:.15,f(){const a=fbm(4,4,7,61,.65),b=noise(70,70,62);return(x,y,i)=>{const h=b[i]>.93?.0:1;return g(.36+a[i]*.24-(1-h)*.1,a[i]*.5+h*.4);};}},
  slate:{tile:1.5,bump:.07,rough:.3,f(){const a=fbm(8,8,5,71),q=rng(9),id=[...Array(64)].map(()=>q());
    return(x,y,i)=>{const row=Math.floor(y*8),u=(x*8+(row%2)*.5)%8,c=Math.floor(u),fu=u-c,fv=(y*8)%1,e=Math.min(fu,1-fu),j=st(.02,.08,e)*st(.0,.1,1-fv);
      return g(mix(.22,.38+id[row*8+c%8]*.16+a[i]*.08,j),j*(.35+(1-fv)*.5)+a[i]*.1);};}},
  tile:{tile:1.6,bump:.09,rough:.2,f(){const a=fbm(8,8,5,75),q=rng(19),id=[...Array(64)].map(()=>q());
    return(x,y,i)=>{const c=Math.floor(x*8),fu=x*8-c,row=Math.floor(y*8),fv=y*8-row,h=Math.sin(fu*Math.PI);const v=.33+id[row*8+c]*.2+a[i]*.08;return[v+.02,v,v-.02,h*.6+(1-fv)*.35];};}},
  wood:{tile:2.0,bump:.03,rough:.3,f(){const w=fbm(2,3,3,81),a=fbm(3,90,3,82),b=fbm(2,6,4,83); // grain runs along x
    return(x,y,i)=>{const ring=.5+.5*Math.sin((y*9+w[i]*5.5)*6.283),v=.36+Math.pow(ring,1.6)*.13+a[i]*.13+b[i]*.08;return[v+.01,v-.005,v-.03,ring*.35+a[i]*.6];};}},
  planks:{tile:2.4,bump:.08,rough:.3,f(){const w=fbm(2,3,3,85),a=fbm(3,90,3,86),q=rng(5),id=[...Array(8)].map(()=>q());
    return(x,y,i)=>{const r=Math.floor(y*6),v0=y*6-r,e=Math.min(v0,1-v0),j=st(.01,.06,e),ring=.5+.5*Math.sin((y*9+w[i]*5+id[r]*3)*6.283),v=mix(.16,.32+id[r]*.12+ring*.09+a[i]*.12,j);return[v+.01,v,v-.02,j*.7+ring*.12+a[i]*.18];};}},
  bark:{tile:1.6,bump:.16,rough:.1,f(){const a=fbm(14,3,5,91,.6),b=fbm(5,2,4,92);return(x,y,i)=>{const r=Math.abs(a[i]*2-1),v=.24+r*.42+b[i]*.1;return[v+.02,v,v-.02,r];};}},
  grass:{tile:3.2,bump:.10,rough:0,f(){const a=fbm(40,40,4,101,.7),b=fbm(5,5,4,102),c=fbm(120,30,2,103);
    return(x,y,i)=>{const v=.24+a[i]*.26+b[i]*.16+c[i]*.10;return[v+(b[i]-.5)*.14,v,v-.05,a[i]*.6+c[i]*.4];};}},
  leaf:{tile:1.5,bump:.20,rough:.1,f(){const a=fbm(18,18,4,111,.6),b=fbm(5,5,3,112);return(x,y,i)=>{const h=st(.3,.7,a[i]),v=.2+h*.36+b[i]*.12;return[v+h*.05,v,v-.06,h];};}},
  gravel:{tile:2.4,bump:.05,rough:.05,f(){const a=fbm(60,60,3,121,.7),b=fbm(4,4,5,122);return(x,y,i)=>{const v=.33+a[i]*.2+b[i]*.15;return[v+.01,v,v-.02,a[i]];};}},
  dirt:{tile:2.6,bump:.13,rough:.05,f(){const a=fbm(8,8,6,131,.62),b=fbm(2,7,4,132);return(x,y,i)=>{const v=.2+a[i]*.36+b[i]*.22;return[v+.02,v,v-.02,a[i]*.8+b[i]*.2];};}},
  cloth:{tile:.42,bump:.006,rough:.1,f(){const a=fbm(6,6,4,141);return(x,y,i)=>{const w=.5+.25*Math.sin(x*6.283*30)*Math.sin(y*6.283*30)+.25*Math.sin((x+y)*6.283*30);return g(.42+w*.045+a[i]*.12,w*.7+a[i]*.3);};}},
  knit:{tile:.5,bump:.02,rough:.05,f(){const a=fbm(6,6,3,145);return(x,y,i)=>{const w=Math.abs(Math.sin(x*6.283*8)),z=.5+.5*Math.sin((y*16+w*.6)*6.283);return g(.34+w*.09+z*.08+a[i]*.06,w*.6+z*.4);};}},
  skin:{tile:1.1,bump:.0025,rough:.2,f(){const a=fbm(4,4,5,151),b=fbm(50,50,2,152);return(x,y,i)=>[.475+a[i]*.06,.465+a[i]*.06,.46+a[i]*.06,a[i]*.5+b[i]*.5];}},
  hair:{tile:1.0,bump:.03,rough:.3,f(){const a=fbm(60,3,3,161),b=fbm(10,2,3,162);return(x,y,i)=>{const v=.28+a[i]*.26+b[i]*.18;return g(v,a[i]*.6+b[i]*.4);};}},
  water:{tile:5,bump:.35,rough:0,f(){const a=fbm(7,9,4,171,.5);return(x,y,i)=>g(.42+a[i]*.16,a[i]);}},
  paper:{tile:1.4,bump:.006,rough:0,f(){const a=fbm(5,5,6,181,.6);return(x,y,i)=>[.45+a[i]*.09,.445+a[i]*.09,.42+a[i]*.1,a[i]];}},
};
const cache=new Map();
export function surface(name){if(!cache.has(name)){const s=SURF[name];if(!s)throw new Error(`unknown surface "${name}"; have ${Object.keys(SURF)}`);{const map=make(s.f());cache.set(name,{...s,map,nrm:slopes(map.userData.d)});}}return cache.get(name);}

const V4=(...a)=>new THREE.Vector4(...a),BLACK=new THREE.DataTexture(new Uint8Array([0,0,0,255]),1,1);BLACK.needsUpdate=true;
/** effects shared by every material: set per shot by the engine */
export const FX={sTime:{value:0},fRim:{value:new THREE.Color(0)},fCau:{value:V4(-1e6,0,0,0)},fBox:{value:V4(-1e6,1e6,-1e6,1e6)},fMir:{value:BLACK},fMat:{value:new THREE.Matrix4()},fMOn:{value:V4(0,0,0,0)}};
export const setTime=t=>FX.sTime.value=t;
export const mirrorOff=()=>{FX.fMir.value=BLACK;FX.fMOn.value.x=0;};
// light that soaks in and glows back (per colour channel), and edge light, by material
const SSS={skin:[.52,.24,.14],leaf:[.22,.34,.06],grass:[.12,.22,.04],paper:[.18,.16,.12],cloth:[.08,.08,.08],knit:[.1,.1,.1],hair:[.18,.1,.06]},RIM={skin:.5,cloth:.6,knit:.55,hair:.5,leaf:.12,soft:.2,iron:.16,steel:.3,bark:.12};
const DIRECT=THREE.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;','vec3 irradiance = saturate((dot(geometryNormal,directLight.direction)+fSSS)/(1.+fSSS)) * directLight.color;');
if(!DIRECT.includes('fSSS'))console.error('three.js changed: subsurface patch not applied');
/** patch a MeshStandardMaterial so it wears the surface. axis: which object axis the grain (texture x) follows
    reflect 0..1: mirrors the scene on the plane set with W.mirror(y) or W.water() */
export function dress(m,name,{scale=1,bump=1,axis='x',amount=1,sss=SSS[name]??[0,0,0],rim=RIM[name]??0,reflect=name==='water'?1:0}={}){
  const s=surface(name);m.userData.surf=name;
  m.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms,FX,{sTex:{value:s.map},sNrm:{value:s.nrm},sK:{value:V4(scale/s.tile,s.bump*bump/scale,s.rough,amount)},fSSS:{value:new THREE.Vector3(...[sss].flat().length===3?sss:[sss,sss,sss])},fR:{value:rim},fRef:{value:reflect}});
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vSP;varying vec3 vSN;varying vec3 vWP;')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vSP=position;vSN=normal;vec4 wq=vec4(position,1.);
        #ifdef USE_INSTANCING
          vec3 isc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
          vSP=vSP*isc+fract(instanceMatrix[3].yzx*vec3(.37,.73,.53))*3.;wq=instanceMatrix*wq;
        #endif
        vWP=(modelMatrix*wq).xyz;`);
    const pr=axis==='y'?['yz','zx','yx']:axis==='z'?['zy','zx','xy']:['zy','xz','xy'],flow=name==='water'?'+vec2(sTime*.05,sTime*.11)':'',E={x:'vec3(1.,0.,0.)',y:'vec3(0.,1.,0.)',z:'vec3(0.,0.,1.)'};
    const uv=[`p.${pr[0]}`,`p.${pr[1]}${flow}`,`p.${pr[2]}+vec2(0.,.37)`];
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 vSP;varying vec3 vSN;varying vec3 vWP;uniform sampler2D sTex,sNrm,fMir;uniform vec4 sK,fCau,fBox,fMOn;uniform vec3 fSSS,fRim;uniform float sTime,fR,fRef;uniform mat4 fMat;uniform mat3 normalMatrix;vec4 sT;
      vec3 triW(){vec3 w=pow(abs(normalize(vSN)),vec3(5.));return w/(w.x+w.y+w.z);}
      vec4 surf3(vec3 q){vec3 p=q*sK.x,w=triW();return texture2D(sTex,${uv[0]})*w.x+texture2D(sTex,${uv[1]})*w.y+texture2D(sTex,${uv[2]})*w.z;}
      vec3 slope3(){vec3 p=vSP*sK.x,w=triW();vec2 a=texture2D(sNrm,${uv[0]}).rg*w.x,b=texture2D(sNrm,${uv[1]}).rg*w.y,c=texture2D(sNrm,${uv[2]}).rg*w.z;
        return a.x*${E[pr[0][0]]}+a.y*${E[pr[0][1]]}+b.x*${E[pr[1][0]]}+b.y*${E[pr[1][1]]}+c.x*${E[pr[2][0]]}+c.y*${E[pr[2][1]]};}
      float caustic(vec2 q,float t){vec2 p=mod(q*2.9,6.28318)-250.,i=p;float c=1.;
        for(int n=0;n<4;n++){float k=t*(1.-3.5/float(n+1));i=p+vec2(cos(k-i.x)+sin(k+i.y),sin(k-i.y)+cos(k+i.x));c+=1./length(vec2(p.x/(sin(i.x+k)/.005),p.y/(cos(i.y+k)/.005)));}
        c=1.17-pow(c/4.,1.4);return clamp(pow(abs(c),6.),0.,2.5);}`)
     .replace('#include <lights_physical_pars_fragment>',DIRECT)
     .replace('#include <color_fragment>',`#include <color_fragment>
      sT=surf3(vSP);
      ${name==='grass'||name==='gravel'?'{vec4 far=surf3(vSP*.13);sT.rgb*=mix(.72,1.28,smoothstep(.25,.6,far.g));}':''}
      diffuseColor.rgb*=mix(vec3(1.),sT.rgb*2.,sK.w);`)
     .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+(.5-sT.a)*sK.z,.06,1.);`)
     .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      #ifdef USE_INSTANCING
      {vec3 vp=-vViewPosition;vec3 dx=dFdx(vp),dy=dFdy(vp);float fade=1./(1.+dot(dx,dx)*900.);
       vec2 dh=vec2(dFdx(sT.a),dFdy(sT.a))*sK.y*fade;vec3 r1=cross(dy,normal),r2=cross(normal,dx);float det=dot(dx,r1)*faceDirection;
       normal=normalize(abs(det)*normal-sign(det)*(dh.x*r1+dh.y*r2)+1e-9*normal);}
      #else
      {vec3 g=slope3()*sK.x*sK.y,on=normalize(vSN);g-=on*dot(on,g);g*=min(1.,.8/(length(g)+1e-4));
       normal=normalize(normal-normalMatrix*g/max(1e-4,length(normalMatrix*on))*faceDirection);
       vec3 vd=normalize(vViewPosition);float bk=dot(normal,vd);if(bk<.06)normal=normalize(normal+vd*(.06-bk));}
      #endif`)
     .replace('#include <opaque_fragment>',`{
        vec3 V=normalize(vViewPosition),wn=inverseTransformDirection(normal,viewMatrix);float ndv=saturate(dot(normal,V));
        if(fR>0.){float gv=saturate(dot(normalize(vNormal)*faceDirection,V)),lt=saturate(dot(outgoingLight,vec3(.33))/(dot(diffuseColor.rgb,vec3(.33))*.9+.03));outgoingLight+=fRim*fR*pow(1.-gv,3.)*(.3+.7*saturate(wn.y*.6+.5))*lt;}
        if(fCau.y>0.&&vWP.x>fBox.x&&vWP.x<fBox.y&&vWP.z>fBox.z&&vWP.z<fBox.w){float dep=fCau.x-vWP.y;vec2 cp=(vWP.xz+vWP.y*vec2(.55,.8))*fCau.z;
          float a=dep>.02?exp(-dep*.13)*2.6:dep>-2.6&&dep<-.02?(1.+dep/2.6)*.4*smoothstep(.45,-.1,wn.y):0.;
          a*=smoothstep(0.,1.4,min(min(vWP.x-fBox.x,fBox.y-vWP.x),min(vWP.z-fBox.z,fBox.w-vWP.z)*3.))*smoothstep(fCau.w,fCau.w*.8,dep);
          if(a>.01)outgoingLight+=diffuseColor.rgb*vec3(.75,1.,1.)*caustic(cp,sTime*.9+23.)*a*fCau.y;}
        ${reflect>0?`if(fMOn.x>.5&&abs(vWP.y-fMOn.y)<.12&&wn.y>.35){vec4 mq=fMat*vec4(vWP,1.);
          vec2 j=fract(sin(vec2(dot(gl_FragCoord.xy+fMOn.z,vec2(12.9898,78.233)),dot(gl_FragCoord.yx+fMOn.z,vec2(39.346,11.135))))*43758.5453)-.5;
          vec2 u=mq.xy/mq.w+wn.xz*${name==='water'?'vec2(.05,.09)':'vec2(.02,.03)'}+j*${name==='water'?'.002':'roughnessFactor*.035'};
          float F=${name==='water'?'(.05+.95*pow(1.-ndv,4.))':'(.25+.75*pow(1.-ndv,3.))'}*fRef;outgoingLight=mix(outgoingLight,min(texture2D(fMir,u).rgb,vec3(6.)),saturate(F));}`:''}
      }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey=()=>'surf3:'+(name==='water'?'w':name==='grass'||name==='gravel'?'g':'n')+axis+(reflect>0?'r':'');
  return m;
}

/** painted sky with lit cumulus, baked once per palette: equirect texture used as backdrop and as light */
const skies=new Map();
export function bakeSky(renderer,{top,horizon,sun=[9,16,10],cover=.5,cloud='#ffffff',shade='#8c9bb5'}){
  const key=JSON.stringify([top,horizon,sun,cover,cloud,shade]);if(skies.has(key))return skies.get(key);
  const c=x=>{const k=new THREE.Color(x);return k;};
  const rt=new THREE.WebGLRenderTarget(2048,1024,{type:THREE.HalfFloatType,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,wrapS:THREE.RepeatWrapping,depthBuffer:false});
  const m=new THREE.ShaderMaterial({depthTest:false,uniforms:{A:{value:c(top)},B:{value:c(horizon)},C:{value:c(cloud)},D:{value:c(shade)},L:{value:new THREE.Vector3(...sun).normalize()},cov:{value:cover}},
    vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`varying vec2 u;uniform vec3 A,B,C,D,L;uniform float cov;
      float h(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      float n(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
      float fb(vec3 p){float a=.5,s=0.;for(int k=0;k<5;k++){s+=a*n(p);p=p*2.07+vec3(1.7,9.2,3.1);a*=.5;}return s/.97;}
      // cumulus layer between heights 1 and 1.9: flat bases, billowing tops
      float dens(vec3 p){float H=(p.y-1.)/.9;if(H<0.||H>1.)return 0.;float c=n(p*vec3(.95,.0,.95)+vec3(3.3,0.,7.7))*.62+n(p*vec3(2.3,0.,2.3)+2.)*.38;
        float shape=c-(1.-cov)-H*H*.34;float e=fb(p*2.7);return clamp((shape*1.9+(e-.5)*1.25)*smoothstep(0.,.10,H),0.,1.);}
      void main(){float th=(u.y-.5)*3.14159265,ph=(u.x-.5)*6.2831853;vec3 d=vec3(cos(th)*cos(ph),sin(th),cos(th)*sin(ph));
        float y=max(d.y,0.);vec3 s=mix(B,A,pow(smoothstep(0.,.7,y),.62));s=mix(s,B*.75,smoothstep(0.,-.25,d.y));
        float g=max(dot(d,L),0.);s+=vec3(1.,.85,.6)*(pow(g,60.)*.35+pow(g,8.)*.08);
        if(d.y>.03){float t0=1./d.y,t1=1.9/d.y,T=1.;vec3 col=vec3(0.);const int N=36;float dt=min(t1-t0,5.)/float(N);float t=t0+dt*h(d*91.7);
          for(int i=0;i<N;i++){vec3 p=d*t;float a=dens(p);
            if(a>.01){float o=0.;for(int k=1;k<=4;k++)o+=dens(p+L*float(k)*.10)*.10;float lit=exp(-o*7.5);float H=(p.y-1.)/.9;
              vec3 c=mix(D*(.75+.5*H),C*1.55,lit*(.35+.65*smoothstep(0.,.5,H+.15)));float al=1.-exp(-a*dt*13.);col+=T*al*c;T*=1.-al;if(T<.02)break;}
            t+=dt;}
          float fade=smoothstep(.03,.15,d.y);s=mix(s,col+s*T,fade*.98);}
        gl_FragColor=vec4(s,1.);}`});
  const sc=new THREE.Scene(),q=new THREE.Mesh(new THREE.PlaneGeometry(2,2),m);q.frustumCulled=false;sc.add(q);
  const old=renderer.getRenderTarget();renderer.setRenderTarget(rt);renderer.render(sc,new THREE.Camera());renderer.setRenderTarget(old);
  rt.texture.mapping=THREE.EquirectangularReflectionMapping;
  const pm=new THREE.PMREMGenerator(renderer),env=pm.fromEquirectangular(rt.texture).texture;
  const out={tex:rt.texture,env};skies.set(key,out);return out;
}
