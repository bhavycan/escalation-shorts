// A story = sets (reusable places) + shots. A shot starts at a spoken word and lasts until the next one.
import {THREE, mat, surfaces, lerp, ease, back, clamp} from 'engine';

// what each colour is made of; every part drawn in that colour then wears the texture
surfaces({0x8a6446:'dirt', 0x3f9fd8:'water', 0x7a5230:'wood', 0xd2402f:'steel', 0x3c3f4a:'steel', 0x55586a:'steel', 0x9a9aa2:'stone'});

const DECK = 0.35;                       // walking height on the bridge
const MILO = {shirt:0x1d9a96, hat:0xf5c518, cap:'beanie', outfit:'hoodie'};

/** river runs along z; banks start at |x| = 4.5; bridge runs along x */
function river(W, {bridge='plank', gap=false, sag=0} = {}) {
  W.outdoors({ground:false, houses:false});
  for (const s of [-1,1]) {
    W.box([40,3,60], 0x8a6446, [s*24.5,-1.55,-8]);
    W.lawn(40, [s*24.5, 0, -8], {tufts:900, clear:(x,z)=>Math.abs(x)>19.5});
    for (let i=0;i<5;i++) { W.house([s*(7.5+i*3.4), 0, -14-i*3.5-W.r()*3], -s*.5); W.tree([s*(6+W.r()*3), 0, -3-i*4.2], .8+W.r()*.5); }
  }
  W.water([9.4,80], [0,-1.5,-10]);          // reflects the bridge and throws moving light under it
  for (let i=0;i<22;i++) W.box([.5+W.r(),.02,.07], 0xd9f1ff, [(W.r()-.5)*7.5, -1.47, 7-W.r()*30]);
  fences(W); W.hills();
  const parts = {};
  if (bridge === 'plank') {
    if (gap) parts.halves = [-1,1].map(s => { const g = W.group([s*5,DECK-.1,0]); W.wood([5,.2,1.2], [-s*2.5,0,0], g); return g; });
    else parts.plank = W.wood([10,.2,1.2], [0,DECK-.1,0]);
  }
  if (bridge === 'beam' || bridge === 'susp') {
    const y = x => DECK - sag*(1-(x/5)**2);
    parts.planks = [...Array(26)].map((_,i) => { const x=-5+i*.4; return W.wood([.37,.16,2], [x,y(x)-.08,0]); });
    for (const z of [-.8,.8]) for (let i=0;i<10;i++) W.rod([-5+i,y(-5+i)-.3,z], [-4+i,y(-4+i)-.3,z], .13, 0x7a5230);
  }
  if (bridge === 'beam') W.box([.9,1.9,2.3], 0x9a9aa2, [0,-.9,0]);
  if (bridge === 'susp') {
    parts.towers = W.group();
    for (const x of [-3.6,3.6]) { for (const z of [-1.15,1.15]) W.box([.34,7,.34], 0xd2402f, [x,2,z], parts.towers);
      for (const h of [2.6,4,5.3]) W.box([.26,.26,2.3], 0xd2402f, [x,h,0], parts.towers); }
    const cy = x => Math.abs(x)<=3.6 ? 1.3+4.1*(x/3.6)**2 : lerp(5.4,.35,(Math.abs(x)-3.6)/1.6);
    for (const z of [-1.15,1.15]) { for (let x=-5.2;x<5.19;x+=.4) W.rod([x,cy(x),z],[x+.4,cy(x+.4),z],.055,0x3c3f4a, parts.towers);
      for (let x=-3.2;x<3.3;x+=.5) W.rod([x,cy(x),z],[x,DECK,z],.022,0x55586a, parts.towers); }
  }
  return parts;
}
function fences(W) { W.fence(-22,-6,-11); W.fence(6,22,-11); }
function truck(W, pos) {
  const g = W.group(pos);
  W.box([2.1,1.2,1.3], 0xf2f2ee, [-.35,.95,0], g, .12); W.box([.9,1,1.3], 0x2f6fd0, [1.2,.85,0], g, .2); W.box([.06,.4,1.1], 0x9fd0ff, [1.66,1.05,0], g);
  for (const x of [-1,.1,1.25]) for (const z of [-.68,.68]) { const w=W.cyl(.3,.3,.22,0x24242a,[x,.3,z],g); w.rotation.x=Math.PI/2; }
  return g;
}
function booth(W, pos) {
  const g = W.group(pos); W.wood([1.3,1,.9],[0,.5,0],g); for (const x of [-.6,.6]) W.box([.1,1.5,.1],0xffffff,[x,1.7,0],g);
  const r = W.cyl(0,1.2,.7,0xd2402f,[0,2.8,0],g,4); r.rotation.y = Math.PI/4; W.sign('TOLL $5',[0,.55,.49],{w:1.1,h:.42,parent:g}); return g;
}

const wide = [[-12,7,19],[0,1.2,0]];

export default {
  meta:{width:720, height:1280, fps:30}, tail:.9,
  shots:[
    // --- hook: show the flimsy thing immediately
    {cue:'hook', fov:46, cam:[[-6,3.6,10],[-1.6,1.2,0]], scene(W){ river(W); const m=W.person({...MILO,pos:[-2.4,DECK,0]}); m.root.rotation.y=.45;
      return t=>{m.root.position.x=-2.4+t*.7; m.face('happy').pose('walk',t);}; }},
    {cue:'hook:and', cam:[[-.5,2.6,8],[-2,1.3,0]], scene(W){ river(W); const m=W.person({...MILO,pos:[-3,DECK,0]}); m.root.rotation.y=.5;
      return t=>{m.root.position.x=-3+t*.6; m.face('happy').pose('walk',t);}; }},
    {cue:'brag', cam:[[1.5,3,7.5],[0,1.5,0]], scene(W){ river(W); const m=W.person({...MILO,pos:[0,DECK,0]});
      return t=>{m.face('happy').pose('wave',t);}; }},
    {cue:'brag:bridge', cam:[[10,8,15],[0,0,-1]], scene(W){ river(W); const m=W.person({...MILO,pos:[0,DECK,0]}); return t=>m.pose('idle',t); }},
    {cue:'brag:confidence', fov:34, cam:[[2.5,.6,6.5],[0,1.2,0]], sfx:[['boing',0]], scene(W){ const b=river(W); const m=W.person({...MILO,pos:[0,DECK,0]});
      return t=>{const d=Math.sin(t*9)*.14; b.plank.position.y=DECK-.1+d; m.root.position.y=DECK+d; m.face('neutral').pose('idle',t);}; }},
    {cue:'brag:soggy', fov:34, cam:[[0,2.9,5.8],[0,2.9,0]], callout:{text:'soggy cracker',color:'red',cue:'brag:soggy'}, scene(W){ river(W); const m=W.person({...MILO,pos:[0,DECK,0]});
      return t=>m.face('shock').pose('idle',t); }},
    // --- failure 1
    {cue:'snap', fov:36, cam:[[2,1.6,7],[0,.8,0]], shake:[.35,.22], callout:{text:'snap!',color:'red',cue:'snap:snaps'}, sfx:[['snap','snap:snaps'],['fall','snap:snaps+0.15']], scene(W,at){
      const b=river(W,{gap:true}); const m=W.person({...MILO,pos:[0,DECK,0]}); const k=at('snap:snaps')-at('snap'); W.burst('debris',[0,DECK,0],{t0:k});
      return t=>{const q=Math.max(0,t-k); b.halves[0].rotation.z=-Math.min(q*2.4,.85); b.halves[1].rotation.z=Math.min(q*2.4,.85);
        m.root.position.y=DECK-4*q*q; m.face(q>0?'shock':'happy').pose(q>0?'fall':'idle',t);}; }},
    {cue:'snap:milo', fov:40, cam:[[1,4.5,8],[0,-1,0]], shake:[0,.2], sfx:[['splash',0]], scene(W){ river(W,{gap:true}).halves.forEach((h,i)=>h.rotation.z=(i?1:-1)*.85);
      const m=W.person({...MILO,pos:[0,-2.7,0]}); W.burst('splash',[0,-1.4,0],{n:50}); return t=>{m.root.position.y=-2.75+Math.sin(t*5)*.08; m.face('dizzy').pose('panic',t*.4);}; }},
    {cue:'snap:soup', fov:30, cam:[[.4,1.2,6],[0,-.5,0]], scene(W){ river(W,{gap:true}).halves.forEach((h,i)=>h.rotation.z=(i?1:-1)*.85);
      const m=W.person({...MILO,pos:[0,-2.55,0]}); return t=>{m.root.position.y=-2.55+Math.sin(t*5)*.06; m.face('dizzy').pose('idle',t);}; }},
    // --- fix 1: parts fly in one after another
    {cue:'beams', cam:[[-10,6,11],[0,0,0]], callout:{text:'2 beams',cue:'beams:beams'}, sfx:[['boing','beams:beams']], scene(W,at){
      const b=river(W,{bridge:'beam'}); const d=W.r; W.burst('dust',[0,DECK,0],{t0:.5,spread:2.5});
      return t=>b.planks.forEach((p,i)=>{const k=back(clamp((t-.1-i*.025)/.3)); p.scale.setScalar(Math.max(k,.001));}); }},
    {cue:'beams:and', cam:[[5,1,10],[0,-.3,0]], callout:{text:'stone pier',cue:'beams:stone'}, scene(W){ river(W,{bridge:'beam'}); W.burst('dust',[0,-1.3,1],{t0:.3}); return ()=>{}; }},
    {cue:'beams:middle', fov:36, cam:[[-6,3.2,8],[0,1.4,0]], sfx:[['ding',0]], scene(W){ river(W,{bridge:'beam'}); const m=W.person({...MILO,pos:[0,DECK,0]}); W.burst('sparkle',[0,2,0]);
      return t=>m.face('happy').pose('cheer',t); }},
    // --- failure 2
    {cue:'truck', cam:[[-11,5,13],[-1,1,0]], callout:{text:'10 tonnes',color:'red',cue:'truck:truck'}, sfx:[['honk','truck:truck']], scene(W){ river(W,{bridge:'beam'}); const k=truck(W,[-9,DECK,0]);
      const m=W.person({...MILO,pos:[2.6,DECK,0]}); m.root.rotation.y=-Math.PI/2; return t=>{k.position.x=-5.6+t*2.4; m.face('shock').pose('idle',t);}; }},
    {cue:'truck:and', cam:[[3,2.4,12],[0,.4,0]], shake:[.1,.12], callout:{text:'sag',color:'red',cue:'truck:sags'}, sfx:[['crash','truck:sags']], scene(W,at){
      river(W,{bridge:'beam',sag:.75}); const k=truck(W,[0,DECK-.75,0]); W.burst('debris',[0,-.4,1],{t0:at('truck:sags')-at('truck:and'),n:20});
      return t=>{k.position.y=DECK-.75+Math.sin(t*14)*.04; k.rotation.z=Math.sin(t*9)*.03;}; }},
    {cue:'truck:like', fov:34, cam:[[5,2.6,6.5],[3.2,1.7,0]], scene(W){ river(W,{bridge:'beam',sag:.75}); const m=W.person({...MILO,pos:[3.2,DECK-.45,0]}); truck(W,[0,DECK-.75,0]);
      return t=>m.face('shock').pose('panic',t); }},
    // --- fix 2: the big upgrade gets a rising reveal
    {cue:'cables', fov:52, cam:[[-13,3,13],[0,1,0]], to:[[-13,6,13],[0,2.6,0]], callout:{text:'tall towers',cue:'cables:towers'}, sfx:[['boing','cables:towers']], scene(W,at){
      const b=river(W,{bridge:'susp'}); W.burst('dust',[-3.6,0,0],{t0:.3}); W.burst('dust',[3.6,0,0],{t0:.45});
      return t=>{const k=back(clamp(t/.9)); b.towers.scale.y=Math.max(.02,k); b.towers.position.y=-1.5*(1-k);}; }},
    {cue:'cables:hang', fov:36, cam:[[-7,5.5,7],[-2,2.2,0]], to:[[-4,4.5,7],[0,2,0]], scene(W){ river(W,{bridge:'susp'}); return ()=>{}; }},
    {cue:'cables:steel', fov:28, cam:[[1,3.4,9],[1.8,3,-1]], callout:{text:'steel cables',cue:'cables:steel'}, sfx:[['ding','cables:cables']], scene(W){ river(W,{bridge:'susp'}); W.burst('sparkle',[2,3,1.2],{t0:.4}); return ()=>{}; }},
    {cue:'done', fov:50, cam:[[11,4,18],[0,2.2,0]], sfx:[['sparkle',0]], scene(W){ river(W,{bridge:'susp'}); for(let i=0;i<4;i++) W.burst('confetti',[-3+i*2,6,0],{t0:i*.12});
      return ()=>{}; }},
    {cue:'done:suspension', fov:46, cam:wide, to:[[-15,10,24],[0,1,0]], callout:{text:'suspension bridge',cue:'done:suspension'}, scene(W){ river(W,{bridge:'susp'}); W.burst('sparkle',[0,6,0],{n:40,spread:3}); return ()=>{}; }},
    // --- twist
    {cue:'goose', fov:30, cam:[[9,2.3,6],[5.6,1.3,0]], sfx:[['honk','goose:goose']], callout:{text:'goose',color:'red',cue:'goose:goose'}, scene(W){ river(W,{bridge:'susp'}); const g=W.goose({pos:[5.7,0,.2]}); g.root.rotation.y=.9;
      return t=>{g.root.position.y=Math.abs(Math.sin(t*7))*.1; g.head.rotation.z=Math.sin(t*5)*.12;}; }},
    {cue:'goose:sets', fov:36, cam:[[10.5,3.5,9],[6.4,1.3,0]], sfx:[['boing',0]], scene(W){ river(W,{bridge:'susp'}); const b=booth(W,[7,0,-.4]); b.rotation.y=.5; const g=W.goose({pos:[5.8,0,.9]}); g.root.rotation.y=.8; W.burst('dust',[7,.2,0]);
      return t=>b.scale.setScalar(Math.max(.01,back(t/.35))); }},
    {cue:'pay', fov:40, cam:[[6.6,3,11],[6.4,1.4,0]], sfx:[['ding','pay:dollars']], callout:{text:'$5 toll',color:'red',cue:'pay:five'}, scene(W){ river(W,{bridge:'susp'}); booth(W,[7.5,0,-.9]);
      const g=W.goose({pos:[7,0,.8]}); g.root.rotation.y=-1.2; const m=W.person({...MILO,pos:[5.4,0,.8]}); m.root.rotation.y=1; W.burst('money',[6.1,1.5,1],{t0:.8,n:14,spread:.35});
      return t=>{m.face('angry').pose('point',t); g.head.rotation.x=Math.sin(t*6)*.15;}; }},
    {cue:'pay:cross', fov:30, cam:[[7,3,7.4],[5.4,1.55,.8]], scene(W){ river(W,{bridge:'susp'}); const m=W.person({...MILO,pos:[5.4,0,.8]}); m.root.rotation.y=.35; return t=>m.face('angry').pose('idle',t); }},
    {cue:'pay:own', fov:50, cam:[[12,5,17],[1,2,0]], to:[[18,10,27],[0,1,0]], linear:true, callout:{text:'goose bridge',cue:'pay:bridge'}, scene(W){ river(W,{bridge:'susp'}); const b=booth(W,[5.9,0,0]); b.rotation.y=.8; return ()=>{}; }},
  ]
};
