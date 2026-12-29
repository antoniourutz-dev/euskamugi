import {sections,platforms} from './street-scene.js';
import {localMarkers,pathOnMap} from './route-drawing.js';
import {primary,clamp} from './network.js';
import {colors,lineLabel,type,makeSprites} from './icons.js';
const circle=(ctx,x,y,r,color,stroke,w=1)=>{
 ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
 if(stroke){ctx.lineWidth=w;ctx.strokeStyle=stroke;ctx.stroke()}
};
const fillBox=(ctx,x,y,w,h,r,c)=>{ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=c;ctx.fill()};
const font=(weight,sz)=>weight+' '+sz+'px Manrope, sans-serif';
const fontLabel=(ctx,text,x,y,c)=>{
 ctx.lineJoin='round';ctx.lineWidth=4;ctx.strokeStyle='rgba(8,20,36,.88)';ctx.strokeText(text,x,y);
 ctx.fillStyle=c;ctx.fillText(text,x,y)
};
const districts=['Alde Zaharra','Salburua','Zabalgana','Arriaga-Lakua','Mendizorrotza','Zaramaga','Sansomendi','Adurtza','Gamarra Mayor / Gamarra Nagusia','Betoño','Abetxuko','Judimendi','San Martín','Goikolarra','Armentia','Mariturri','Arana','Aranbizkarra','Santa Luzia','Txagorritxu','Zabalgunea','Lakuabizkarra','Gazalbide','San Kristobal','Lovaina','Ariznabarra','Ibaialde','Pilar','Elorriaga','Aretxabaleta'];
const prominent=['Abetxuko','Ibaiondo','Salburua','Mendizorrotza','Zaramaga / Boulevard','Unibertsitatea','Honduras','Angulema','Intermodal','Europa','Hegoalde','Lovaina','Euskal Herria','Nikosia','Txagorritxu','Aragón','Arriaga','Florida','Jacinto Benavente / Florida','Legebiltzarra/Parlamento'];
const priority=s=>prominent.includes(s.name)?prominent.indexOf(s.name):s.lines.some(k=>primary.includes(k))?30:40;
const short=s=>s.name==='Zaramaga / Boulevard'?'Boulevard':s.name.includes('Parlamento')?'Parlamento':s.name.includes('Sancho El Sabio')?'Sancho el Sabio':s.name;
const touch=()=>innerWidth<761||innerHeight<511;
function blocked(x,y,w,h,boxes){
 return boxes.some(([a,b,c,d])=>x<=a+c&&x+w>=a&&y<=b+d&&y+h>=b)
}
function offsetRoute(path,cam,shift,fast,w,h){
 const pts=[];
 for(let i=0;i<path.length;i++){
  const p=cam.project(path[i][0],path[i][1],1),a=pts.at(-1);
  if(fast&&a&&i<path.length-1&&p.s&&a.s&&Math.abs(a.x-p.x)+Math.abs(a.y-p.y)<2)continue;
  pts.push(p)
 }
 const line=new Path2D(),arrows=[];let traveled=0;
 for(let i=0;i<pts.length;i++){
   const p=pts[i],a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)];
   let dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1;
   let off=shift*Math.max(0,Math.min(1,(1.9-p.s)*.75));
   const x=p.x-off*dy/len,y=p.y+off*dx/len;
   if(!i||a.s===0||!p.s||a.x<-16&&p.x<-16||a.x>w+16&&p.x>w+16||a.y<-16&&p.y<-16||a.y>h+16&&p.y>h+16)line.moveTo(x,y);
   else {
    line.lineTo(x,y);
    traveled+=Math.hypot(p.x-a.x,p.y-a.y);
    if(traveled>132){traveled=0;arrows.push([x,y,Math.atan2(dy,dx)])}
   }
 }
 return {line,arrows}
}
const defaults={colors,primary,type,lineLabel,priority};
export function cartography(cam,city,net,mob,custom=null){
 const {colors,primary,type,lineLabel,priority}=custom||defaults;
 const layer=custom?.layer||document.querySelector('#routes'),over=custom?.over||document.querySelector('#vehicles');
 const ctx=layer.getContext('2d'),ui=over.getContext('2d');
 let w,h,stops=[],markers=[],labels=[],lines={},selected,enabled,visible,frame,records=[],hits=[],lastSlots={},routes=[];
 const sprites=makeSprites();
 const platform=new Map(platforms(net).map(p=>[p.id,p]));
 const hood=custom?city.labels:city.labels.filter(p=>districts.includes(p[2])).sort((a,b)=>districts.indexOf(a[2])-districts.indexOf(b[2]));
 const allStops=Object.values(net.stops).sort((a,b)=>priority(a)-priority(b));
 const scale=document.getElementById('scale');
 function resize(){
  w=custom?over.clientWidth:innerWidth;h=custom?over.clientHeight:innerHeight;const dpr=Math.min(devicePixelRatio||1,2);
  for(const c of [ctx,ui]){c.canvas.width=w*dpr;c.canvas.height=h*dpr;c.setTransform(dpr,0,0,dpr,0,0)}
 }
 function setDay(trips){
  lines={};
  for(let t of trips){
    (lines[t.k]??=new Set()).add(t.pi);
  }
 }
 function paint(filter,selection,fast=false){
  selected=selection;enabled=filter;visible=new Set([...filter].filter(k=>net.lines[k]));
  const zoom=cam.ppm,detail=zoom>1.5,compact=touch(),focus=selected?.k;
  const lw=detail?Math.min(4,zoom*1.35):compact?2.45:3.3;
  frame=Math.round(zoom*100);
  ctx.clearRect(0,0,w,h);ctx.lineJoin='round';ctx.lineCap='round';
  routes=[];
  const spine=primary.some(k=>visible.has(k));
  const order=(mob.itinerary?[]:[...visible]).sort((a,b)=>(a===focus?4:primary.includes(a)?2:0)-(b===focus?4:primary.includes(b)?2:0));
  for(let k of order){
    const l=net.lines[k],main=primary.includes(k),tram=!l.op;
    let activePaths=custom&&selected?.pi!=null&&k===focus?[selected.pi]:lines[k]?[...lines[k]]:l.paths;
    if(custom&&!selected?.explicit&&focus!==k&&order.length>12){
     if(!main&&spine&&zoom<.46)continue;
     if(!main&&zoom<1.6)activePaths=activePaths.slice(0,2);
     if(main&&zoom<.5)activePaths=activePaths.slice(0,2)
    }
    if(!custom&&zoom<.95&&tram)activePaths=[activePaths.sort((a,b)=>net.paths[b].at(-1)[2]-net.paths[a].at(-1)[2])[0]];
    const shift=detail?0:custom?(k==='L1'||k==='L2')&&visible.has('L1')&&visible.has('L2')?lw*.69:0:tram&&visible.has('TG1')&&visible.has('TG2')?(k==='TG1'?-1:1)*lw*.72:(k==='A'||k==='B')&&visible.has('A')&&visible.has('B')?lw*.53:0;
    for(let id of activePaths){
      const p=net.paths[id];
      if(custom&&custom.skip(id,p,cam,w,h))continue;
      const side=custom&&shift?(p[0][0]<p.at(-1)[0]?1:-1)*(k==='L1'?1:-1):1;
      const {line,arrows}=offsetRoute(p,cam,shift*side,fast,w,h);
      const alpha=custom&&order.length>12&&!main&&k!==focus?(focus?.18:.44):focus&&focus!==k?.29:!main&&focus!==k&&order.length>5?.62:1;
      const weight=(main||k===focus?lw:lw*.8)*(k===focus?1.18:1);
      routes.push({line,alpha,weight,c:colors[k],arrows:!tram&&(k===focus||k==='A'||k==='B')&&id===activePaths[0]?arrows:[]});
    }
  }
  for(const pass of fast?[0,3]:[0,1,2,3]){
    for(const {line,alpha,weight,c} of routes){
      ctx.strokeStyle=pass===0?'#020f20':c;
      ctx.globalAlpha=alpha*(detail?[.25,.04,.06,.36]:[.68,.11,.21,1])[pass];
      ctx.lineWidth=weight+[2.1,10,5,0][pass];
      ctx.stroke(line)
    }
  }
  if(!fast&&zoom>.23&&zoom<3.6){
    for(const {arrows,alpha,c} of routes){
     ctx.globalAlpha=alpha*.94;
     for(const [x,y,a] of arrows){
      if(x<0||y<0||x>w||y>h)continue;
      ctx.save();ctx.translate(x,y);ctx.rotate(a);
      ctx.beginPath();ctx.moveTo(-2.2,-3);ctx.lineTo(1.7,0);ctx.lineTo(-2.2,3);
      ctx.lineWidth=3.7;ctx.strokeStyle=c;ctx.stroke();
      ctx.lineWidth=1.65;ctx.strokeStyle='#101e32';ctx.stroke();ctx.restore()
     }
    }
  }
  ctx.globalAlpha=1;
  if(!mob.itinerary)mob.mapLines(ctx);
  else pathOnMap(ctx,cam,mob.itinerary);
  stops=[];labels=[];
  const allowed=selection?.stopKeys?new Set(selection.stopKeys):null;
  for(let s of mob.itinerary?[]:allStops){
    if(allowed&&!allowed.has(s.id))continue;
    let ks=s.lines.filter(k=>visible.has(k));if(!ks.length)continue;
    const pl=platform.get(s.id),close=zoom>1.5&&pl;
    const p=close?cam.project(pl.x,pl.z,4):cam.project(s.x,s.z,1);
    if(close)p.y-=32;
    if(p.x<-15||p.y<-15||p.x>w+15||p.y>h+15||!p.s)continue;
    const active=selected?.sid===s.id,core=ks.some(k=>primary.includes(k));
    let k=ks.includes(focus)?focus:ks.find(k=>primary.includes(k))||ks[0];
    if(custom&&zoom<.42&&!selected?.explicit&&!active&&!core&&visible.size>12&&k!==focus)continue;
    const r=close?11:active?7:core?(compact?3:3.5)+clamp((zoom-.24)*2,0,2):2.7;
    const same=stops.find(z=>Math.abs(p.x-z.x)<r*2.15&&Math.abs(p.y-z.y)<r*2.15);
    if(same&&!active){same.near.push(s.id);continue}
    const item={x:p.x,y:p.y,sid:s.id,near:[],name:short(s),k,r,key:'S'+s.id};
    stops.push(item);
    const c=colors[k];
    if(close){
      const shape=sprites[type(k)];
      ctx.fillStyle='#182a41';ctx.fillRect(p.x-1,p.y,2,18);
      fillBox(ctx,p.x-12,p.y-12,24,24,8,'#0c182b');
      fillBox(ctx,p.x-10,p.y-10,20,20,6,c);
      if(shape.complete&&shape.naturalWidth)ctx.drawImage(shape,p.x-7,p.y-7,14,14);
      labels.push(item);continue
    }
    if(active)circle(ctx,p.x,p.y,14,c+'27',c,1.5);
    ctx.globalAlpha=focus&&!ks.includes(focus)&&!active?.58:1;
    circle(ctx,p.x,p.y,r+.75,'#0e1e33',c,1);
    circle(ctx,p.x,p.y,r-.8,active?c:'#f0f8ff');
    ctx.globalAlpha=1;
    if(active||custom&&core&&(zoom>.22||visible.size<=6&&/^C[1-5]$/.test(k))||priority(s)<(compact?6:13)||zoom>.45&&core||zoom>1.1||focus&&ks.includes(focus))labels.push(item)
  }
  if(custom&&(!scale||document.getElementById('cityHud').hidden))return;
  const meters=[5,10,20,50,100,200,300,500,1000,2000].find(m=>zoom*m>=50)||2000;
  scale.textContent=meters>=1000?meters/1000+' km':meters+' m';scale.style.width=clamp(meters*zoom,44,140)+'px';
  document.querySelector('#north svg').style.transform='rotate('+(-cam.state.yaw)+'deg)';
  if(!custom)document.querySelector('#flat').textContent=cam.state.tilt<5?'3D':'2D'
 }
 function renderLabels(boxes){
  const compact=touch(),zoom=cam.ppm;
  ui.textAlign='center';ui.textBaseline='middle';
  const names=new Set();
  for(let [x,z,title] of hood){
    if(custom&&zoom<.37&&names.size>=(compact?7:15))break;
    const index=custom?(custom.major.some(p=>p[2]===title)?0:4):districts.indexOf(title);
    if(custom&&zoom<.092&&index)continue;
    if(index>(zoom>.37?35:compact?6:15)||zoom>1.4||names.has(title))continue;
    const pt=cam.project(x,z,24);
    let name=(title==='Alde Zaharra'?'Casco Viejo':title==='Arriaga-Lakua'?'Lakua':title.split(' / ')[0]).toLocaleUpperCase('es');
    let fs=compact?10.5:index===0?14.5:12.5;
    ui.font=font(800,fs);ui.letterSpacing=compact?'1.35px':'2.3px';
    if(!pt.s||pt.x<0||pt.x>w||pt.y<16||pt.y>h-15)continue;
    const width=ui.measureText(name).width+14;
    if(pt.x<width/2||pt.x>w-width/2||blocked(pt.x-width/2,pt.y-13,width,26,boxes))continue;
    boxes.push([pt.x-width/2,pt.y-13,width,26]);names.add(title);
    ui.globalAlpha=index===0?.97:.82;
    fontLabel(ui,name,pt.x,pt.y,'#c1d3e6');
  }
  ui.letterSpacing='0px';ui.globalAlpha=1;
  ui.font=font(700,compact?11.2:12.5);ui.textAlign='center';
  for(let v of labels){
    const {x,y,name}=v;if(names.has(name))continue;
    const width=ui.measureText(name).width+(zoom>1.5?22:10);
    for(let [dx,dy] of [[width*.5+7,0],[-width*.5-7,0],[0,-17],[0,17]]){
      const lx=x+dx,ly=y+dy,b=[lx-width/2,ly-10,width,20];
      if(b[0]<2||b[1]<4||b[0]+width>w-2||ly>h-12||blocked(...b,boxes))continue;
      fontLabel(ui,name,lx,ly,'#f1f6fc');boxes.push(b);names.add(name);
      hits.push({...v,rect:b});break
    }
  }
 }
 function draw(fleet,occlusion){
  ui.clearRect(0,0,w,h);markers=[];hits=[];let slots={},compact=touch(),close=cam.ppm>1.2;
  let boxes=[...occlusion],dim=selected?.k!=null;
  cam.streetLayer(ui,fleet,colors,enabled,mob.itinerary);
  const all=(mob.itinerary?[]:fleet).filter(v=>enabled.has(v.t.k)).map(v=>({...cam.project(v.x,v.z,close?4:1),v,key:v.t.uid})).filter(m=>m.s&&m.x>-12&&m.y>-12&&m.x<w+12&&m.y<h+12);
  for(let item of all){
    let {x,y,v}=item,k=v.t.k,c=colors[k];
    if(dim&&k!==selected.k)ui.globalAlpha=.6;
    if(close){
      for(const p of sections(v)){
       const z=p.length*.5,dx=Math.sin(p.yaw)*z,dz=Math.cos(p.yaw)*z;
       const a=cam.project(p.x-dx,p.z-dz,3),b=cam.project(p.x+dx,p.z+dz,3);
       if(!a.s||!b.s)continue;
       const length=Math.hypot(b.x-a.x,b.y-a.y),width=(a.s+b.s)*1.32;
       const angle=Math.atan2(b.y-a.y,b.x-a.x);
       const hit=Math.max(9,width*.6);
       for(let i=0;i<length;i+=hit)hits.push({v,key:v.t.uid,rect:[a.x+Math.cos(angle)*i-hit,a.y+Math.sin(angle)*i-hit,hit*2,hit*2]})
      }
    }
    const r=close?3.5:compact?5.4:6.4;
    circle(ui,x,y,r+5,c+'42');circle(ui,x,y,r+1.3,'#0b172a');
    ui.setLineDash([3.5,2]);
    circle(ui,x,y,r,c,'#fff',1.8);ui.setLineDash([]);
    if(custom&&!v.gps)circle(ui,x,y,2.4,'#ffb238','#112335',1);
    if(v.gps){
      const fix=cam.project(v.t.g.x,v.t.g.z,1);
      const offset=Math.hypot(fix.x-x,fix.y-y);
      if(fix.s&&offset>8){
        circle(ui,fix.x,fix.y,8,'#53efbe45');
        circle(ui,fix.x,fix.y,4.7,'#53efbe','#0d1729',1.8);
        hits.push({key:v.t.uid,v,fix:true,rect:[fix.x-6,fix.y-6,12,12]});
      }else if(offset<=8)circle(ui,x,y,3,'#53efbe','#14253a',1.2)
    }
    ui.globalAlpha=1;markers.push(item)
  }
  const signals=mob.itinerary?.advice?.hits||(mob.focusSignal?[mob.focusSignal]:mob.signals||[]);
  for(let p of signals){
   const {x,y,s}=cam.project(p.x,p.z,5),focus=mob.focusSignal===p;
   if(!s||x<-20||x>w+20||y<0||y>h+20)continue;
   const event=p.kind==='event',c=event?'#c5aeff':'#ffb879',img=sprites[event?'flag':'warning'];
   const rect=[x-15,y-33,30,34];
   if(!focus&&blocked(...rect,boxes))continue;
   if(focus)circle(ui,x,y,Math.min(135,p.radius*s),c+'18',c+'96',1.25);
   circle(ui,x,y,4.2,c,'#08172c',2);
   circle(ui,x,y-18,15,'#091520');circle(ui,x,y-18,13,c);
   if(img.complete&&img.naturalWidth)ui.drawImage(img,x-8,y-26,16,16);
   boxes.push(rect);if(!mob.itinerary)hits.push({key:'I'+p.id,signal:p,rect})
  }
  if(!custom||custom.landmarks)localMarkers({ui,cam,boxes,hits,selected,route:mob.itinerary,sprites,places:custom?.landmarks});
  const rank=m=>m.key===selected?.uid?-10:dim&&m.v.t.k===selected.k?-4:primary.includes(m.v.t.k)?0:2;
  markers.sort((a,b)=>rank(a)-rank(b)||a.key.localeCompare(b.key));
  for(let {x,y,key,v} of markers){
    let k=v.t.k,c=colors[k],chosen=selected?.uid===key;
    const tag=lineLabel(k),icon=sprites[type(k)],small=compact&&!chosen;
    const height=small?22:26,fs=small?11.5:12.5,isBus=!primary.includes(k);
    ui.font=font(800,fs);
    const tw=ui.measureText(tag).width,ww=Math.round(tw)+(small?29:35);
    const rise=close?46:compact?23:30;
    const slotsFor=[[0,-rise],[0,rise],[ww*.65+4,-rise*.75],[-ww*.65-4,-rise*.75],[ww*.65+4,rise*.75],[-ww*.65-4,rise*.75],[0,-rise-33],[0,rise+33]];
    let winner=-1;
    for(let opt of new Set([lastSlots[key]??0,0,1,2,3,4,5,6,7])){
      const [dx,dy]=slotsFor[opt];
      const rect=[x+dx-ww/2-3,y+dy-height/2-3,ww+6,height+6];
      if(rect[0]<1||rect[1]<1||rect[0]+rect[2]>w-1||rect[1]+rect[3]>h-2||blocked(...rect,boxes))continue;
      if(markers.some(v=>Math.abs(v.x-x-dx)<ww*.5+4&&Math.abs(v.y-y-dy)<height*.5+5))continue;
      winner=opt;break;
    }
    if(winner===-1)continue;
    if(custom&&!chosen&&!dim&&markers.length>15&&rank({v,key})>0&&cam.ppm<.45&&Object.keys(slots).length>=(compact?10:25))continue;
    if(isBus&&all.length>22&&!chosen&&cam.ppm<.34&&dim&&k!==selected.k)continue;
    const [dx,dy]=slotsFor[winner],left=Math.round(x+dx-ww/2),top=Math.round(y+dy-height/2),cx=left+ww/2,cy=top+height/2;
    slots[key]=winner;
    if(dim&&!chosen&&selected.k!==k)ui.globalAlpha=.68;
    boxes.push([left-3,top-3,ww+6,height+6]);
    ui.lineWidth=2;ui.strokeStyle=c;ui.beginPath();ui.moveTo(x+dx*6/Math.hypot(dx,dy),y+dy*6/Math.hypot(dx,dy));ui.lineTo(cx,cy);ui.stroke();
    ui.shadowBlur=9;ui.shadowColor='#050810bb';ui.shadowOffsetY=3;
    fillBox(ui,left-1.6,top-1.6,ww+3.2,height+3.2,8,chosen?'white':'#0a1a2e');
    ui.shadowBlur=ui.shadowOffsetY=0;
    fillBox(ui,left,top,ww,height,6.6,c);
    const is=small?14:16;
    if(icon.complete&&icon.naturalWidth)ui.drawImage(icon,left+(small?5:7),cy-is*.5,is,is);
    ui.textAlign='left';ui.textBaseline='middle';ui.fillStyle='#061727';
    ui.fillText(tag,left+(small?21:26),cy+.6);
    ui.globalAlpha=1;
    hits.push({key,rect:[left-4,top-4,ww+8,height+8],v});
  }
  lastSlots=slots;
  const reserved=boxes.concat(markers.map(p=>[p.x-8,p.y-8,16,16]));
  if(!mob.itinerary)mob.draw(ui,reserved,selected);renderLabels(reserved);
 }
 function hit(x,y,wide=false){
   const b=hits.find(v=>blocked(x,y,0,0,[v.rect]));
   if(b?.v||b?.spot||b?.signal)return b;
   if(mob.itinerary)return null;
   const mobHit=mob.hit(x,y);if(mobHit)return mobHit;
   if(b)return b;
   let best=wide?23:13,ans;
   for(let p of [...markers,...stops]){
    const d=Math.hypot(x-p.x,y-p.y);
    if(d<best){best=d;ans=p}
   }
   return ans
 }
 return {resize,paint,draw,hit,setDay}
}
