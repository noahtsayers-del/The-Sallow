(function(){
const F=window.__fw;const {T,map,idx,MW,MH_W,TS}=F;
const cvs=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
const errors=[];
// deterministic RNG for the duration of a callback
function withSeed(seed,fn){const old=Math.random;let s=seed|0;Math.random=function(){s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};try{return fn()}finally{Math.random=old}}
function copy(c){const o=cvs(c.width,c.height);o.getContext('2d').drawImage(c,0,0);return o}
function trim(c){const w=c.width,h=c.height,d=c.getContext('2d').getImageData(0,0,w,h).data;let x0=w,y0=h,x1=-1,y1=-1;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(d[(y*w+x)*4+3]>0){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
  if(x1<0)return null;const o=cvs(x1-x0+1,y1-y0+1);o.getContext('2d').drawImage(c,-x0,-y0);return{c:o,bx:x0,by:y0}}
function blank(c){const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;for(let i=3;i<d.length;i+=4)if(d[i])return false;return true}

class Sheet{
  constructor(name,W,pad=2){this.name=name;this.W=W;this.pad=pad;this.items=[];this.x=0;this.y=0;this.rowH=0;this.cur='';this.gap=10}
  group(n){if(this.x||this.rowH){this.y+=this.rowH+this.gap;this.x=0;this.rowH=0}this.cur=n}
  add(label,canvas,meta){if(!canvas)return;const w=canvas.width,h=canvas.height;
    if(this.x+w>this.W&&this.x>0){this.y+=this.rowH+this.pad;this.x=0;this.rowH=0}
    this.items.push({group:this.cur,name:label,x:this.x,y:this.y,w,h,canvas,meta:meta||{}});this.x+=w+this.pad;this.rowH=Math.max(this.rowH,h)}
  finish(note){const H=this.y+this.rowH,c=cvs(this.W,Math.max(1,H)),g=c.getContext('2d');g.imageSmoothingEnabled=false;
    for(const it of this.items)g.drawImage(it.canvas,it.x,it.y);
    return{png:c.toDataURL('image/png'),manifest:{sheet:this.name,width:this.W,height:H,note:note||'',sprites:this.items.map(({group,name,x,y,w,h,meta})=>({group,name,x,y,w,h,...meta}))},errors:errors.splice(0)}}
}
// fixed 32px grid (for tiles)
class Grid{
  constructor(name,cols,cell){this.name=name;this.cols=cols;this.cell=cell;this.items=[];this.row=0;this.col=0;this.cur=''}
  group(n){if(this.col){this.row++;this.col=0}this.cur=n}
  add(label,canvas,meta){if(this.col>=this.cols){this.row++;this.col=0}this.items.push({group:this.cur,name:label,x:this.col*this.cell,y:this.row*this.cell,w:canvas.width,h:canvas.height,canvas,meta:meta||{}});this.col++}
  finish(note){const rows=this.row+(this.col?1:0),c=cvs(this.cols*this.cell,rows*this.cell),g=c.getContext('2d');g.imageSmoothingEnabled=false;
    for(const it of this.items)g.drawImage(it.canvas,it.x,it.y);
    return{png:c.toDataURL('image/png'),manifest:{sheet:this.name,width:c.width,height:c.height,note:note||'',sprites:this.items.map(({group,name,x,y,w,h,meta})=>({group,name,x,y,w,h,...meta}))},errors:errors.splice(0)}}
}
const safe=(label,fn)=>{try{return fn()}catch(e){errors.push(label+': '+e.message);return null}};

// ---- difference matting: renders a draw routine onto black and onto white to recover true alpha ----
function matte(w,h,draw,seed=7){
  F.low.width=w;F.low.height=h;const lc=F.lc;
  const run=bg=>{F.setCam(0,0);F.setNow(0);lc.setTransform(1,0,0,1,0,0);lc.globalAlpha=1;lc.globalCompositeOperation='source-over';lc.imageSmoothingEnabled=false;lc.fillStyle=bg;lc.fillRect(0,0,w,h);withSeed(seed,draw);return lc.getImageData(0,0,w,h).data};
  const A=run('#000'),B=run('#fff'),out=new ImageData(w,h),o=out.data;
  for(let i=0;i<A.length;i+=4){let a=0;for(let k=0;k<3;k++)a+=1-(B[i+k]-A[i+k])/255;a/=3;if(a<.02)continue;if(a>1)a=1;for(let k=0;k<3;k++)o[i+k]=Math.min(255,A[i+k]/a);o[i+3]=Math.round(a*255)}
  const c=cvs(w,h);c.getContext('2d').putImageData(out,0,0);return c}
// matte then trim; anchor = where (ax,ay) of the draw ended up inside the trimmed image
function matteTrim(w,h,ax,ay,draw,seed){const c=matte(w,h,draw,seed),t=trim(c);if(!t)return null;t.c.anchor=[ax-t.bx,ay-t.by];return t.c}

// ---- world pixels (painted floor chunks) ----
function chunkCanvas(ci){let ch=F.FCH[ci];if(!ch.g||!ch.c)F.paintChunk(ci);ch=F.FCH[ci];return ch.c}
function grabWorld(x,y,w,h){const o=cvs(w,h),g=o.getContext('2d');const a0=Math.floor(x/F.FCS),a1=Math.floor((x+w-1)/F.FCS),b0=Math.floor(y/F.FCS),b1=Math.floor((y+h-1)/F.FCS);
  for(let by=b0;by<=b1;by++)for(let bx=a0;bx<=a1;bx++){const ci=by*F.FCX+bx;if(ci<0||ci>=F.FCH.length)continue;const c=chunkCanvas(ci);if(!c)continue;g.drawImage(c,bx*F.FCS-x,by*F.FCS-y)}return o}
const rngS=(seed)=>{let s=seed|0;return()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}};
const shuffle=(a,r)=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};

const B={};

// ===================== 01 floor tiles =====================
B.floor=()=>{
  const S=new Grid('01_floor_tiles',16,32),cat={};const names=Object.keys(T);
  const baseName=(x,y)=>{const i=idx(x,y),t=map[i];if(F.COB[i])return'cobble';let b;
    if(t===T.WALL&&F.bIdx[i]>=0)b=(y>=MH_W&&!(map[idx(x,y+1)]===T.FLOOR&&map[idx(x,y-1)]===T.FLOOR))?T.VOID:T.FLOOR;else b=F.floorBase(t);
    if(b===T.RAIL){const h=map[idx(x-1,y)]===T.RAIL||map[idx(x+1,y)]===T.RAIL;return h?'rail_horizontal':'rail_vertical'}
    return({[T.GROUND]:'ground_grass',[T.ROAD]:'road_asphalt',[T.DIRT]:'dirt_road',[T.FIELD]:'field_furrows',[T.FLOOR]:'floor_wood_planks',[T.OUT]:'outdoor_packed_earth',[T.VOID]:'void_black'})[b]||null};
  for(let y=1;y<MH_W-1;y++)for(let x=1;x<MW-1;x++){const n=baseName(x,y);if(!n)continue;(cat[n]=cat[n]||[]).push([x,y])}
  const want={ground_grass:32,road_asphalt:16,cobble:16,dirt_road:16,field_furrows:16,rail_horizontal:8,rail_vertical:8,floor_wood_planks:32,outdoor_packed_earth:8,void_black:1};
  const r=rngS(99);
  for(const k of Object.keys(want)){const list=cat[k];if(!list)continue;S.group(k);
    // spread picks across the world so lush/bare/cracked/puddled variants all appear
    const pick=shuffle(list,r).slice(0,want[k]);
    pick.forEach(([x,y],n)=>safe(k+n,()=>{const ci=Math.floor(y*32/F.FCS)*F.FCX+Math.floor(x*32/F.FCS),c=chunkCanvas(ci),cx0=(ci%F.FCX)*F.FCS,cy0=Math.floor(ci/F.FCX)*F.FCS;
      const t=cvs(32,32);t.getContext('2d').drawImage(c,x*32-cx0,y*32-cy0,32,32,0,0,32,32);S.add(k+'_'+String(n).padStart(2,'0'),t,{tile:[x,y]})}))}
  return S.finish('Every tile is 32x32, 16 per row, grouped by terrain type. Tiles are pulled from the game\'s own painted world, so edge-blends, cracks, puddles and grime decals are real in-game variants. (tile = map coordinate it came from)')};

// ===================== 02 terrain backgrounds =====================
B.backgrounds=()=>{
  const S=new Sheet('02_terrain_backgrounds',1544,4);
  const nx=F.FCX,ny=Math.floor(MH_W*32/F.FCS),stat=[];
  for(let cy=0;cy<ny;cy++)for(let cx=0;cx<nx;cx++){const c={g:0,road:0,dirt:0,field:0,floor:0,rail:0,n:0};
    for(let ty=cy*16;ty<cy*16+16;ty++)for(let tx=cx*16;tx<cx*16+16;tx++){const i=idx(tx,ty);c.n++;const t=map[i];if(F.COB[i])c.road++;else if(t===T.GROUND||t===T.TREE)c.g++;else if(t===T.ROAD||t===T.CAR)c.road++;else if(t===T.DIRT)c.dirt++;else if(t===T.FIELD||t===T.CROP)c.field++;else if(t===T.FLOOR||t===T.DOOR)c.floor++;else if(t===T.RAIL)c.rail++}
    stat.push({ci:cy*nx+cx,...c})}
  const best=(k,ex=[])=>stat.filter(s=>!ex.includes(s.ci)).sort((a,b)=>b[k]-a[k])[0];
  const used=[];const take=(label,k)=>safe(label,()=>{const s=best(k,used);if(!s)return;used.push(s.ci);S.add(label,copy(chunkCanvas(s.ci)),{chunk:s.ci,note:'512x512 raw world chunk'})});
  S.group('terrain chunks (512x512)');take('chunk_grassland','g');take('chunk_roads_town','road');take('chunk_dirt_highway','dirt');take('chunk_farm_fields','field');take('chunk_interiors_wood','floor');take('chunk_railway','rail');
  // Warwick outpost
  safe('warwick',()=>{S.add('warwick_outpost_ground',grabWorld(F.WX0*32,F.WY0*32,512,512),{note:'512x512 at the Warwick palisade corner'})});
  // room interiors with rugs / porches
  S.group('room interiors (rugs, boards, holes)');
  const cand=F.buildings.filter(b=>!b.upper&&b.rug&&b.y<MH_W-2&&b.w>=4&&b.h>=4&&b.w<=11&&b.h<=9).sort((a,b)=>a.w*a.h-b.w*b.h);
  const seenKind={};let n=0;
  for(const b of cand){const k=(b.kind||'house')+b.w;if(seenKind[k])continue;seenKind[k]=1;if(n>=10)break;n++;safe('room'+n,()=>S.add('room_'+String(n).padStart(2,'0')+'_'+(b.kind||'house'),grabWorld(b.x*32,b.y*32,b.w*32,b.h*32),{building:F.buildings.indexOf(b)}))}
  return S.finish('Raw painted ground. The 512px chunks are exactly what the game uses to draw the world; rooms are whole building footprints with rugs, planks and floor damage.')};

// ===================== 03 nature =====================
B.nature=()=>{
  const S=new Sheet('03_nature_props',1024);
  S.group('trees');F.TREES.forEach((c,i)=>S.add('tree_'+i,copy(c)));
  S.group('bushes');F.BUSHES.forEach((c,i)=>S.add('bush_'+i,copy(c)));
  S.group('grass tufts (2 sway frames each)');F.GRASS.forEach((fr,i)=>fr.forEach((c,k)=>S.add('grass_'+i+'_f'+k,copy(c))));
  S.group('garden greens (3 variants each)');F.GREENS.forEach((fr,i)=>fr.forEach((c,k)=>S.add('greens_'+i+'_v'+k,copy(c))));
  S.group('cornstalks (2 sway frames each)');F.CORN.forEach((fr,i)=>fr.forEach((c,k)=>S.add('corn_'+i+'_f'+k,copy(c))));
  return S.finish('Natural world sprites. Trees are picked by tile shade; grass/corn swap between their 2 frames to sway.')};

// ===================== 04 vehicles =====================
B.vehicles=()=>{
  const S=new Sheet('04_vehicles',1024);
  S.group('cars (final, 2x res) - horizontal then vertical, 5 paint colours');
  F.W2.CARS2.forEach((p,i)=>{S.add('car_'+i+'_horizontal',copy(p[0]),{hires:2});S.add('car_'+i+'_vertical',copy(p[1]),{hires:2})});
  S.group('cars (legacy low-res set, defined in code but superseded)');F.CARS.forEach((pair,i)=>pair.forEach((c,k)=>S.add('legacy_car_'+i+(k?'_vertical':'_horizontal'),copy(c))));
  return S.finish('Wrecked cars drawn at 2x the game\'s base pixel grid (hires:2).')};

// ===================== 05 structures & props =====================
B.structures=()=>{
  const S=new Sheet('05_structures_props',1536);
  S.group('big structures');for(const k of Object.keys(F.STRUCT_SPR))S.add(k,copy(F.STRUCT_SPR[k]),{hires:2,drawScale:F.STRUCT_K[k]||1});
  S.group('poles, pumps, windmill frames');S.add('telephone_pole',copy(F.W2.POLE),{hires:2});S.add('water_pump',copy(F.W2.PUMP),{hires:2});F.W2.MILLS.forEach((c,i)=>S.add('windmill_frame_'+i,copy(c),{hires:2}));
  S.group('shop signs');F.W2.SIGN_NAMES.forEach((t,i)=>safe('sign'+t,()=>S.add('sign_'+t.toLowerCase().replace(/[^a-z]+/g,'_'),copy(F.W2.signBoard(t,1000+i*37)),{hires:2,text:t})));
  safe('warch',()=>S.add('warwick_gate_sign',copy(F.WARCH_SIGN),{hires:2}));
  // fences by neighbour layout
  S.group('fences (by connection layout: L R U D)');
  const seen={},fences=[];for(let y=2;y<MH_W-2&&fences.length<40;y++)for(let x=2;x<MW-2;x++)if(map[idx(x,y)]===T.FENCE){const k=[F.tAt(x-1,y),F.tAt(x+1,y),F.tAt(x,y-1),F.tAt(x,y+1)].map(t=>t===T.FENCE?1:0).join('');if(!seen[k]){seen[k]=1;fences.push([x,y,k])}}
  for(const [x,y,k] of fences)safe('fence'+k,()=>{const ax=48,ay=80;const c=matteTrim(128,128,ax,ay,()=>{F.setCam(x*TS-ax,y*TS-ay);F.drawFence(x,y)});if(c)S.add('fence_'+k,c,{anchor:c.anchor,layout:'LRUD='+k})});
  // gate arch
  safe('arch',()=>{const c=matteTrim(260,330,0,0,()=>{F.setCam(170*TS-40,(F.WY1+1)*TS-300);F.drawArch()});if(c)S.add('warwick_gate_arch',c)});
  return S.finish('Structures and props. hires:2 means the PNG is drawn at 2 pixels per game pixel; drawScale is the extra multiplier the game applies when it places the sprite. Fences are recovered with alpha-matting from the draw routine.')};

// ===================== 06 buildings =====================
B.buildings=()=>{
  const S=new Sheet('06_buildings_walls_roofs',1700);
  const mats={0:'red_brick',1:'wood_siding',2:'painted_wood',3:'sandstone',4:'barn_red_planks',5:'whitewash',6:'sod_log'};
  const real=F.buildings.filter(b=>!b.upper&&b.y<MH_W);
  S.group('wall tiles (32 wide, tall: face + top)');
  for(const m of Object.keys(mats)){const bs=real.filter(b=>(b.mat||0)==m&&b.w>=4).slice(0,40);let nW=0,nP=0,nI=0;
    for(const b of bs){const y=b.y+b.h-1;for(let x=b.x+1;x<b.x+b.w-1;x++){const i=idx(x,y);if(map[i]!==T.WALL)continue;const win=F.winSet.has(i);
      if(win&&nW<2){nW++;safe('w',()=>S.add('wall_'+mats[m]+'_window_'+nW,copy(F.wallTile(i)),{tile:[x,y]}))}else if(!win&&nP<2){nP++;safe('w',()=>S.add('wall_'+mats[m]+'_plain_'+nP,copy(F.wallTile(i)),{tile:[x,y]}))}}
      // interior-facing wall (north wall seen from inside)
      if(nI<1){const yy=b.y;for(let x=b.x+1;x<b.x+b.w-1;x++){const i=idx(x,yy);if(map[i]===T.WALL&&map[idx(x,yy+1)]===T.FLOOR){nI++;safe('wi',()=>S.add('wall_'+mats[m]+'_interior_face',copy(F.wallTile(i)),{tile:[x,yy]}));break}}}
      if(nW>=2&&nP>=2&&nI>=1)break}}
  S.group('palisade (Warwick wall)');let pn=0,bn=0;
  for(let y=F.WY0;y<=F.WY1&&(pn<4||bn<3);y++)for(let x=F.WX0;x<=F.WX1;x++){const i=idx(x,y);if(map[i]!==T.PAL)continue;const br=F.BROKEN.has(i);if(br&&bn<3){bn++;safe('pb',()=>S.add('palisade_broken_'+bn,copy(F.wallTile(i)),{tile:[x,y]}))}else if(!br&&pn<4){pn++;safe('pp',()=>S.add('palisade_'+pn,copy(F.wallTile(i)),{tile:[x,y]}))}}
  S.group('doors (closed / open, front-facing and side-facing)');
  const doors=[];for(let y=2;y<MH_W-2&&doors.length<200;y++)for(let x=2;x<MW-2;x++)if(map[idx(x,y)]===T.DOOR)doors.push([x,y]);
  let hz=0,vt=0;
  for(const [x,y] of doors){const horiz=F.wallish(F.tAt(x-1,y))&&F.wallish(F.tAt(x+1,y));if(horiz&&hz>=3)continue;if(!horiz&&vt>=3)continue;horiz?hz++:vt++;
    for(const open of [0,1])safe('door',()=>{const i=idx(x,y),old=F.doorOpen[i];F.doorOpen[i]=open;try{const c=matteTrim(96,200,32,150,()=>{F.setCam(x*TS-32,y*TS-150);F.drawDoor(x,y,false)});if(c)S.add('door_'+(horiz?'front':'side')+'_'+(horiz?hz:vt)+'_'+(open?'open':'closed'),c,{anchor:c.anchor})}finally{F.doorOpen[i]=old}})}
  S.group('roofs (shingle surface only)');
  const seenR={};const byRoof={};for(const b of real){(byRoof[b.roof]=byRoof[b.roof]||[]).push(b)}
  for(const rk of Object.keys(byRoof)){const list=byRoof[rk].filter(b=>b.w>=5&&b.h>=4).sort((a,b)=>a.w*a.h-b.w*b.h);const pick=[list[0],list[Math.floor(list.length/2)]].filter(Boolean);
    pick.forEach((b,k)=>safe('roof',()=>S.add('roof_'+rk+'_'+k+(b.chim?'_chimney':''),copy(F.roofImg(F.buildings.indexOf(b))),{building:F.buildings.indexOf(b)})))}
  S.group('complete roofs with steeple / cupola / porch / awning');
  const specials=[['church',b=>b.steeple],['school',b=>b.cupola],['porch_house',b=>b.porch&&!b.steeple],['awning_shop',b=>b.awning],['bank',b=>b.kind==='BANK'],['barn',b=>b.kind==='BARN']];
  for(const [lab,fn] of specials){const b=real.filter(fn).sort((a,c)=>a.w*a.h-c.w*c.h)[0];if(!b)continue;safe(lab,()=>{const W=b.w*32+140,H=b.h*32+300,ax=70,ay=250;const c=matteTrim(W,H,ax,ay,()=>{F.setCam(b.x*TS-ax,b.y*TS-ay);F.drawRoof(b,F.buildings.indexOf(b))});if(c)S.add('roof_complete_'+lab,c,{anchor:c.anchor})})}
  return S.finish('Wall tiles, palisade, doors and roofs. The game builds walls per tile with random brick/vine/stain detail, so these are real in-game samples; for a full set of variants the game itself re-rolls details each launch.')};

// ===================== 07 interactables =====================
B.interactables=()=>{
  const S=new Sheet('07_containers_stations_lights',1400);
  const kinds=['Cabinet','Icebox','Trunk','Hay','Feed bin','Cellar','Wagon','Pew','Desk','Locker','Footlocker','Shelf','Dresser','Crate'];
  S.group('lootable containers (closed, then opened/searched)');
  for(const searched of [false,true])for(const k of kinds)safe(k,()=>{const ax=110,ay=130;const c=matteTrim(240,180,ax,ay,()=>F.drawContainer({x:ax,y:ay-12,kind:k,searched,car:false}));if(c)S.add('container_'+k.toLowerCase().replace(/ /g,'_')+(searched?'_open':'_closed'),c,{anchor:c.anchor,drawScale:1.5})});
  S.group('Warwick stations');
  for(const k of ['bench','stash','bed'])safe(k,()=>{const ax=90,ay=120;const c=matteTrim(200,160,ax,ay,()=>F.drawStation({x:ax,y:ay-12,kind:k}));if(c)S.add('station_'+k,c,{anchor:c.anchor,drawScale:1.4})});
  S.group('lights and fire');
  for(const lamp of [true,false])safe('torch',()=>{const ax=80,ay=140;const c=matteTrim(200,200,ax,ay,()=>F.drawTorch({x:ax,y:ay,lamp}));if(c)S.add(lamp?'street_lamp':'wall_torch',c,{anchor:c.anchor,drawScale:1.6})});
  safe('fire',()=>{const ax=60,ay=80,o={x:F.FIRE.x,y:F.FIRE.y};F.FIRE.x=ax;F.FIRE.y=ay;try{const c=matteTrim(140,120,ax,ay,()=>F.drawFire());if(c)S.add('campfire',c,{anchor:c.anchor})}finally{F.FIRE.x=o.x;F.FIRE.y=o.y}});
  S.group('stairs');
  for(const dir of ['up','down'])safe('stairs',()=>{const ax=60,ay=100;const c=matteTrim(160,200,ax,ay,()=>F.drawStairs({x:ax,y:ay,dir}));if(c)S.add('stairs_'+dir,c,{anchor:c.anchor})});
  return S.finish('Recovered from the game\'s draw routines using alpha-matting (drawn on black and on white to recover true transparency). anchor = the point inside each PNG that corresponds to the object\'s world position; drawScale is the multiplier the game applies when drawing it.')};

// ===================== 08 item icons =====================
B.items=()=>{
  const S=new Sheet('08_item_icons',26*16+16*2,2);
  const keys=[...Object.keys(F.ITEMS),'cash','pack'];
  S.group('supplies');for(const k of keys)safe(k,()=>{const c=F.itemIcon(k);if(!blank(c))S.add('item_'+k,copy(c))});
  S.group('guns (inventory icons)');for(const k of Object.keys(F.GUNS))safe(k,()=>{const c=F.itemIcon(k);if(!blank(c))S.add('gun_'+k,copy(c),{label:F.GUNS[k].name})});
  S.group('bow, arrows, brick');for(const k of ['bow','arrows','brick'])safe(k,()=>{const c=F.itemIcon(k);if(!blank(c))S.add('item_'+k,copy(c))});
  S.group('melee weapons (inventory icons)');for(const k of Object.keys(F.MELEE))safe(k,()=>{const c=F.itemIcon(k);if(!blank(c))S.add('melee_'+k,copy(c),{label:F.MELEE[k].name})});
  return S.finish('26x26 inventory icons, exactly as shown in the backpack and trade windows. (label = in-game name)')};

// ===================== 09 weapons =====================
B.weapons=()=>{
  const S=new Sheet('09_weapons_held',1400);
  const dummy=cvs(8,8).getContext('2d'),old=F.getWT();
  const guns=new Set(Object.keys(F.GUNS).concat(['shot','rifle','rev','pipeshot','eoka','piperifle','flare']));
  const melee=Object.keys(F.WS).filter(k=>!guns.has(k)&&k!=='arrow'&&k!=='brick');
  const one=(label,k)=>safe(k,()=>{F.setWT(dummy);F.wshape(k,0,0,0,1);F.setWT(old);const c=F.wsCache.get(k+'|0|1');if(!c)return;const t=trim(c);if(t)S.add(label,t.c,{hires:2,origin:[96-t.bx,96-t.by],name:(F.MELEE[k]||F.GUNS[k]||{}).name||k})});
  S.group('melee weapons (pointing right, grip at origin)');melee.forEach(k=>one('melee_'+k,k));
  S.group('firearms (pointing right)');[...guns].filter(k=>F.WS[k]).forEach(k=>one('gun_'+k,k));
  S.group('thrown / ammo');['arrow','brick'].forEach(k=>one('misc_'+k,k));
  S.group('short bow: rest, half-draw, full draw with arrow');
  for(const [lab,d,n] of [['rest',0,false],['half',.5,true],['full',1,true]])safe('bow',()=>{const c=cvs(192,192),g=c.getContext('2d');g.scale(2,2);F.setWT(g);F.drawBow(48,48,0,d,n);F.setWT(old);const t=trim(c);if(t)S.add('bow_'+lab,t.c,{hires:2,origin:[96-t.bx,96-t.by]})});
  F.setWT(old);
  return S.finish('Held weapon art at 2 pixels per game pixel (hires:2), rotated to point right. origin = the grip point inside each PNG (where the hand holds it). The game rotates these at runtime; the in-game weapons are generated from compact shape tables in the code.')};

// ===================== character sprites =====================
const mkP=(o)=>({...F.DEFAULT_LOOK,gear:['canteen'],pack:1,lantern:1,...o});
const DIRN=['down','left','right','up'];
B.survivor=()=>{
  const S=new Sheet('10_survivor_animation',92*16+2*16,2);const L=mkP({});
  const rows=[['no weapon in hand',{hold:''}],['one-handed hold',{hold:'1'}],['two-handed hold',{hold:'2'}],['hurt flash',{hold:'',hurt:true}]];
  for(const [lab,st] of rows){S.group('default survivor - '+lab+' (4 directions x frames 0-3)');
    for(const d of [0,1,2,3])for(const f of [0,1,2,3])safe('sv',()=>S.add(`survivor_${st.hurt?'hurt':'hold'+(st.hold||'0')}_${DIRN[d]}_f${f}`,copy(F.HY.make(L,d,f,null,{...st})),{hires:2,dir:DIRN[d],frame:f}))}
  const g=F.GUARD_LOOK;S.group('Warwick guard (two-handed rifle)');for(const d of [0,1,2,3])for(const f of [0,1,2,3])safe('guard',()=>S.add(`guard_${DIRN[d]}_f${f}`,copy(F.HY.make(g,d,f,null,{hold:'2'})),{hires:2,dir:DIRN[d],frame:f}));
  return S.finish('Frame 0 = idle, 1/2 = walk steps, 3 = breathing idle. Directions: down (toward camera), left, right, up. Sprites are 92x144 (2x res); the game draws them at 46x72.')};

B.zombies=()=>{
  const S=new Sheet('11_zombies',92*16+2*16,2);
  S.group('16 random infected: idle x4 dirs | step A x4 | step B x4 | reaching x4');
  withSeed(4242,()=>{for(let n=0;n<16;n++){const look=F.randLook(true),zx=F.zombieExtras(look);
    for(const [f,reach] of [[0,false],[1,false],[2,false],[0,true]])for(const d of [0,1,2,3])safe('z',()=>S.add(`zombie_${String(n).padStart(2,'0')}_${DIRN[d]}_${reach?'reach':'f'+f}`,copy(F.HY.make(look,d,f,zx,{reach,atk:false,hold:''})),{hires:2,dir:DIRN[d],variant:n}))}});
  S.group('attack lunge frames (8 infected, facing down)');
  withSeed(77,()=>{for(let n=0;n<8;n++){const look=F.randLook(true),zx=F.zombieExtras(look);safe('za',()=>S.add('zombie_attack_'+n,copy(F.HY.make(look,0,0,zx,{reach:true,atk:true,hold:''})),{hires:2}))}});
  return S.finish('Zombies are randomised each spawn in the game (skin rot, ribs, missing arm, clothes, hair). These are 16 sample variants x 4 directions x 4 poses.')};

B.npcs=()=>{
  const S=new Sheet('12_npcs',92*12+2*12,2);
  S.group('Warwick townsfolk (4 directions, idle)');
  F.G.forEach((n,i)=>{for(const d of [0,1,2,3])safe('npc',()=>S.add(`npc_${String(i).padStart(2,'0')}_${n.role}_${DIRN[d]}`,copy(F.HY.make(n.look,d,0,null,{hold:''})),{hires:2,role:n.role,dir:DIRN[d]}))});
  return S.finish('The 22 residents currently generated for Warwick. Their looks are re-rolled by the game on each launch.')};

// ===================== survivor options =====================
function optSheet(name,dirs){
  const S=new Sheet(name,92*dirs.length*6+2*dirs.length*6,2);const base=mkP({});
  const add=(grp,list)=>{S.group(grp);for(const [lab,patch] of list)for(const d of dirs)safe(lab,()=>S.add(`${lab}_${DIRN[d]}`,copy(F.HY.make({...base,...patch},d,0,null,{hold:''})),{hires:2,dir:DIRN[d]}))};
  add('body type',[['male',{sex:'m'}],['female',{sex:'f',hair:'long',facial:'none'}],['build_gaunt',{build:'gaunt'}],['build_sturdy',{build:'sturdy'}]]);
  add('skin tones',F.SKINS.map((s,i)=>['skin_'+i,{skin:i}]));
  add('age',F.AGES.map(a=>['age_'+a,{age:a}]));
  add('hair styles',F.HAIRS.map(h=>['hair_'+h,{hair:h,head:'none'}]));
  add('hair colours',F.HAIRC.map((c,i)=>['haircol_'+i,{hairC:c,head:'none'}]));
  add('facial hair',F.FACIAL.map(h=>['facial_'+h,{facial:h,head:'none'}]));
  add('headwear',F.HEADS.map(h=>['head_'+h,{head:h}]));
  add('eyewear',F.EYEWEAR.map(h=>['eyewear_'+h,{eyewear:h,head:'none'}]));
  add('tops',F.TOPS.map(t=>['top_'+t,{top:t,sex:t==='dress'?'f':'m'}]));
  add('bottoms',F.BOTTOMS.map(t=>['bottom_'+t,{bottom:t}]));
  add('gloves',F.GLOVES.map(t=>['gloves_'+t,{gloves:t}]));
  add('scarf',[['scarf_none',{scarf:null}],...F.SCARFC.map((c,i)=>['scarf_'+i,{scarf:c}])]);
  add('gear and extras',[['bandolier',{bandolier:true}],...F.GEAR.map(g=>['gear_'+g,{gear:[g]}]),['gear_holster',{gear:['holster']}],['gear_boot_knife',{gear:['knife']}],['lantern_off',{lantern:2}],['no_pack',{pack:0}]]);
  return S.finish('Character-creator options, one at a time, applied to the default survivor. Use it to touch up hats, hair, coats etc. individually.')}
B.options_front=()=>optSheet('13_survivor_options_front_back',[0,3]);
B.options_side=()=>optSheet('14_survivor_options_side',[1,2]);

// ===================== portraits (faces) =====================
function portraitSheet(name,groups,W){
  const S=new Sheet(name,W,4);const base={...F.DEFAULT_LOOK,head:'none',hair:'messy',marks:[]};const st={inj:0,grime:0,band:0};
  for(const [grp,list,stt] of groups){S.group(grp);for(const [lab,patch,s2] of list)safe(lab,()=>{const L={...base,...patch};const c=F.PAINT.get(L,{...st,...(s2||{})},true);S.add(lab,copy(c))})}
  return S}
B.faces_features=()=>{
  const g=[['face shapes',F.FACE_SHAPES.map(v=>['face_shape_'+v,{fshape:v}])],['eyes',F.FACE_EYES.map(v=>['eyes_'+v,{feyes:v}])],['eye colours',F.EYESC.map((c,i)=>['eyecolor_'+i,{eyes:c}])],['brows',F.FACE_BROWS.map(v=>['brows_'+v,{fbrows:v}])],['noses',F.FACE_NOSES.map(v=>['nose_'+v,{fnose:v}])],['mouths',F.FACE_MOUTHS.map(v=>['mouth_'+v,{fmouth:v}])],['ages',F.AGES.map(v=>['age_'+v,{age:v}])],['skin tones',F.SKINS.map((s,i)=>['skin_'+i,{skin:i}])],['face marks (one each)',F.MARKS.map(v=>['mark_'+v,{marks:[v]}])]];
  return portraitSheet('15_faces_features',g,272*6+24).finish('272x320 painted portraits (what the HUD and character creator show). Each swaps one face feature on the same default survivor.')};
B.faces_styling=()=>{
  const g=[['hair',F.HAIRS.map(v=>['hair_'+v,{hair:v}])],['facial hair',F.FACIAL.map(v=>['facial_'+v,{facial:v}])],['eyewear',F.EYEWEAR.map(v=>['eyewear_'+v,{eyewear:v}])],['headwear',F.HEADS.map(v=>['head_'+v,{head:v}])],['tops / coats',F.TOPS.map(v=>['top_'+v,{top:v,sex:v==='dress'?'f':'m'}])],['female survivors',[['female_long_hair',{sex:'f',hair:'long',facial:'none'}],['female_bun',{sex:'f',hair:'bun',facial:'none'}],['female_braid',{sex:'f',hair:'braid',facial:'none'}],['female_ponytail',{sex:'f',hair:'ponytail',facial:'none'}],['female_short',{sex:'f',hair:'short',facial:'none'}],['female_young',{sex:'f',hair:'long',facial:'none',age:'young'}],['female_old',{sex:'f',hair:'bun',facial:'none',age:'old'}]]],['scarf and gloves in frame',[['scarf_0',{scarf:F.SCARFC[0]}],['scarf_1',{scarf:F.SCARFC[1]}],['scarf_2',{scarf:F.SCARFC[2]}],['bandolier',{bandolier:true}]]]];
  return portraitSheet('16_faces_styling',g,272*6+24).finish('Hair, hats, coats and eyewear on the portrait.')};
B.faces_wounds=()=>{
  const g=[['injury ramp (health 100% to dead), no bandage',[0,.15,.3,.5,.7,.85,1].map(v=>['wound_'+Math.round(v*100),{},{inj:v,grime:v*.6,band:0}])],['injury + bandage',[.5,.7,.85,1].map(v=>['bandaged_'+Math.round(v*100),{},{inj:v,grime:v*.6,band:1}])],['grime levels',[0,.3,.6,1].map(v=>['grime_'+Math.round(v*100),{},{inj:0,grime:v,band:0}])],['dead',[['dead',{},{inj:1,grime:.6,band:0,dead:true}],['dead_female',{sex:'f',hair:'long',facial:'none'},{inj:1,grime:.6,band:0,dead:true}]]]];
  return portraitSheet('17_faces_wounds',g,272*6+24).finish('How the portrait changes as the survivor is hurt, bandaged, dirty, or dead.')};

window.__fwBuild=(name)=>{const t0=performance.now();const r=B[name]();r.ms=Math.round(performance.now()-t0);return r};
window.__fwNames=Object.keys(B);
})();
