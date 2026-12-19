const WIDTH=193000,HEIGHT=139000,TAU=2*Math.PI
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
function random(seed){
 let v=seed|0
 return ()=>{v=(Math.imul(v,1664525)+1013904223)|0;return (v>>>0)/4294967296}
}
const land=outlines.map(([id,vertices])=>{
 const points=[]
 for(let i=0;i<vertices.length;i++){
  const [a,b]=vertices[i],[x,y]=vertices[(i+1)%vertices.length]
  const steps=Math.ceil(Math.hypot(x-a,y-b)*5)
  for(let j=0;j<steps;j++){
   const u=j/steps,dx=a+(x-a)*u,dy=b+(y-b)*u
   const r=110*Math.sin(dx*2+dy*1.8)+60*Math.sin(dx*8+dy*3)
   points.push([dx*1000+r,dy*1000+r*.7])
  }
 }
 return {id,points}
})
// The Amazon winds through the rainforest and out to the Atlantic.
function riverY(x){return 73000+510*Math.sin((x-59000)/1800)+110*Math.sin((x-59000)/490)}
function river(x,y){return x>47700&&x<73500&&Math.abs(y-riverY(x))<Math.min(820,(x-47700)*.45)}
// Scanline lookup keeps coast checks local even on the largest continent.
const bands=new Map()
for(const {id,points} of land)for(let i=0;i<points.length;i++){
 const [a,b]=points[i],[x,y]=points[(i+1)%points.length]
 for(let n=Math.floor(Math.min(b,y)/250);n<=Math.floor(Math.max(b,y)/250);n++){
  if(!bands.has(n))bands.set(n,[])
  bands.get(n).push({id,a,b,x,y})
 }
}
function continentAt(x,y){
 let mask=0
 for(const e of bands.get(Math.floor(y/250))||[]){
  if((e.b>y)!==(e.y>y)&&x<e.a+(y-e.b)*(e.x-e.a)/(e.y-e.b))mask^=1<<e.id
 }
 return mask?31-Math.clz32(mask):7
}
const byContinent=continents.map((_,i)=>places.filter(p=>p.continent===i&&p.kind!=='river'))
function habitat(x,y){
 const id=continentAt(x,y)
 if(id===2&&river(x,y))return places[16]
 let best=Infinity,place
 for(const p of byContinent[id]){
  const d=(x-p.x)**2+(y-p.y)**2
  if(d<best){best=d;place=p}
 }
 return place
}
const water=p=>p.continent===7||p.kind==='river'

const $=id=>document.getElementById(id),canvas=$('game'),ctx=canvas.getContext('2d')
const dialog=document.querySelector('dialog'),images={},keys=new Set()
let x=places[0].x,y=places[0].y,mode='walk',zoom=1,scale=1,t=0
let face=1,moving=false,goal=null,jx=0,jy=0,focus=null,lastPlace,timer,labels=false,hits=[]
function tip(message){
 $('tip').textContent=message
 $('tip').hidden=false
 clearTimeout(timer)
 timer=setTimeout(()=>$('tip').hidden=true,4600)
}
function sync(){
 const p=habitat(x,y)
 mode=water(p)?'swim':'walk'
 for(const k of ['walk','swim'])$(k).setAttribute('aria-pressed',mode===k)
 if(p!==lastPlace){
  lastPlace=p
  $('region').textContent=continents[p.continent]
  $('zone').textContent=p.name
  chart($('mini'),true)
 }
}
function visit(p,id=null){
 x=p.x;y=p.y;focus=id;goal=null;dialog.close();sync()
 tip(id===null?p.name:animals[id])
}
function travel(k){
 goal=null
 if(mode!==k){
  // Search outwards for the opposite shore.
  outer:for(let r=380;r<240000;r+=320)for(let i=0;i<32;i++){
   const a=x+r*Math.cos(i*TAU/32),b=y+r*Math.sin(i*TAU/32)
   if(a>0&&b>0&&a<WIDTH&&b<HEIGHT&&water(habitat(a,b))===(k==='swim')){
    x=a;y=b;focus=null;break outer
   }
  }
  tip(k==='swim'?'Snorkel on!':'Back on shore')
 }
 sync()
}
function move(dt){
 const down=(a,b)=>Number(keys.has(a)||keys.has(b))
 let dx=jx+down('d','arrowright')-down('a','arrowleft'),dy=jy+down('s','arrowdown')-down('w','arrowup')
 if(dx||dy)goal=null
 if(goal){dx=goal.x-x;dy=goal.y-y}
 const n=Math.hypot(dx,dy)
 moving=n>.02
 if(!moving)return
 const step=Math.min(goal?n:Infinity,dt*({walk:240,swim:930}[mode])*(keys.has('shift')?2:1))
 x=clamp(x+step*dx/n,0,WIDTH);y=clamp(y+step*dy/n,0,HEIGHT)
 if(Math.abs(dx)>.08)face=Math.sign(dx)
 if(goal&&step>=n)goal=null
 sync()
}
const biomes={
 grass:['#eace75',0,1,2,3,4,2],dry:['#e79e5c',3,21,2,22],sand:['#f3cf88',21,24,22,2],
 cactus:['#eeb26b',20,21,22,20],jungle:['#7db954',5,8,7,6,5,13],bamboo:['#a3c962',9,8,7,5,9],
 wet:['#9cbf61',6,4,14,13,4],woods:['#99c961',10,12,14,13,10],farm:['#bcdb70',10,4,14,2],
 pine:['#7db68a',11,13,14,11],alpine:['#9bc797',11,17,13,14],ice:['#c5eafa',16,17,18,19],
 snow:['#deeff6',15,17,18,15],river:['#49b9ae',23],reef:['#42cacf',23],cold:['#4797be',19,16],sea:['#399eca',23]
}
const tiles=new Map(),S=640
function oval(c,x,y,w,h,color){
 c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,0,0,TAU);c.fill()
}
// Cache painted ground separately from the moving wildlife.
function ground(i,j){
 const key=i+','+j
 if(tiles.has(key))return tiles.get(key)
 const tile=document.createElement('canvas')
 tile.width=tile.height=320
 const c=tile.getContext('2d'),rand=random(i*73191+j*9337),{sin,cos}=Math
 c.scale(.5,.5)
 for(let a=0;a<S;a+=16)for(let b=0;b<S;b+=16){
  let u=i*S+a,v=j*S+b,p=habitat(u,v)
  c.fillStyle=biomes[p.kind][0];c.fillRect(a,b,16,16)
  let z=sin(u/133+cos(v/82))+cos(v/101+sin(u/72))+sin(u/52+v/63)
  c.fillStyle=z>0?'#fff9ad':'#225b49';c.globalAlpha=Math.abs(z)*.046
  c.fillRect(a,b,16,16);c.globalAlpha=1
 }
 for(let n=0;n<490;n++){
  const a=S*rand(),b=S*rand(),p=habitat(i*S+a,j*S+b)
  if(water(p)){
   oval(c,a,b,4+rand()*24,1+rand()*2,'#ddffff60')
  }else{
   oval(c,a,b,2+rand()*8,1+rand()*3,n%2?'#70471023':'#fffdda54')
   if(n%12===0&&!['ice','snow'].includes(p.kind)){
    c.strokeStyle='#65591250';c.lineWidth=3;c.beginPath()
    for(let k=-1;k<=1;k++){c.moveTo(a,b);c.lineTo(a+8*k,b-7-rand()*8)}
    c.stroke()
   }
  }
 }
 if(tiles.size>=48)tiles.delete(tiles.keys().next().value)
 tiles.set(key,tile);return tile
}
// A few atlas cells overlap. Mask only the neighboring silhouette, once per frame.
// Each strip records side, first row, last row and the horizontal cut.
const cleanSprites={}
function prepareSprites(){
 for(const [key,entries] of Object.entries(spriteCuts)){
  cleanSprites[key]={}
  for(const [id,strips] of Object.entries(entries)){
   const rect=frames[key][id],tile=document.createElement('canvas')
   tile.width=rect[2];tile.height=rect[3]
   const c=tile.getContext('2d')
   c.drawImage(images[key],...rect,0,0,tile.width,tile.height)
   for(const [side,start,end,edge] of strips){
    c.clearRect(side<0?0:edge,start,side<0?edge:tile.width-edge,end-start+1)
   }
   cleanSprites[key][id]=tile
  }
 }
}
function paint(c,key,id,a,b,size,dir=1,angle=0){
 const f=frames[key][id],s=size/Math.max(f[2],f[3]),w=f[2]*s,h=f[3]*s
 c.save();c.translate(a,b);c.scale(dir,1);c.rotate(angle)
 const clean=cleanSprites[key]?.[id]
 if(clean)c.drawImage(clean,-w/2,-h,w,h)
 else c.drawImage(images[key],...f,-w/2,-h,w,h);c.restore()
 return h
}
// Draw the same ranger treading water or swimming, with alternating strokes.
function swimmer(c,a,b,dir,time,active){
 const phase=time*(active?9:3),kick=Math.sin(phase)
 c.save()
 c.translate(a,b+Math.sin(time*3)*2)
 c.scale(dir,1)
 c.lineCap='round'
 function line(points,width,color){
  c.beginPath()
  for(const [u,v] of points)c.lineTo(u,v)
  c.strokeStyle=color;c.lineWidth=width;c.stroke()
 }
 function rim(points,width,color){
  line(points,width+3,'#38291f')
  line(points,width,color)
 }
 oval(c,-9,7,62,17,'#08577766')
 for(let i=0;i<6;i++){
  const p=(time*(active?1.6:.55)+i/6)%1
  oval(c,-48-p*(active?62:15),(i%2?1:-1)*(8+p*16),5*(1-p),2*(1-p),'#deffffcb')
 }
 for(const side of [-1,1]){
  const v=side*(7+kick*(active?6:2))
  const u=-49+side*kick*(active?8:2)
  rim([[-20,3],[u,v]],9,'#ba9964')
  rim([[u,v],[u-16,v*1.4]],10,'#16b8bd')
  line([[u-4,v],[u-15,v*1.4]],2,'#a0fff2')
 }
 function arm(side){
  const reach=side*kick*(active?28:8)
  const v=side*(18+Math.cos(phase)*7)
  rim([[4,side*6],[5+reach*.5,v],[16+reach,v+4]],10,'#f7b576')
  oval(c,16+reach,v+4,7,5,'#ffcb8d')
  oval(c,14+reach,v+9,11,2,'#e1ffff')
 }
 arm(-1)
 oval(c,-11,1,26,14,'#422a1c')
 oval(c,-10,0,24,12,'#deb461')
 oval(c,-21,0,9,12,'#70502e')
 arm(1)
 oval(c,0,7,10,8,'#ebc879')
 // Use the walking frame's head above the waterline.
 const [sx,sy,w]=frames.ranger[1]
 c.drawImage(images.ranger,sx,sy,w,161,-17,-49,68,53)
 rim([[3,-13],[30,-13]],5,'#16848c')
 c.beginPath();c.roundRect(10,-22,30,16,7)
 c.fillStyle='#75edff55';c.fill()
 c.lineWidth=5;c.strokeStyle='#172f38';c.stroke()
 c.lineWidth=2;c.strokeStyle='#39e1ed';c.stroke()
 line([[14,-17],[17,-19],[22,-19]],2,'white')
 rim([[26,-3],[20,1],[7,0],[2,-6],[-3,-39]],4,'#ffc624')
 rim([[-3,-39],[-4,-46]],6,'#ff582b')
 for(const [u,v,w] of [[-40,12,18],[24,9,20],[-5,23,14],[43,1,7]]){
  oval(c,u+kick*3,v,w,1.7,'#dbffffdd')
 }
 c.restore()
}
const rangerHeight=127
function dimensions(id){
 const [key,index]=spriteKeys[id], [,,w,h]=frames[key][index]
 const ratio=animalScale[animals[id]]
 const s=rangerHeight*(ratio.height ? ratio.height/h : ratio.length/w)
 // Keep the smallest wildlife recognizable at normal zoom and on phones.
 const size=Math.max(s*Math.max(w,h),clamp(20/scale,23,42))
 return {size,width:size*w/Math.max(w,h),height:size*h/Math.max(w,h)}
}
function label(a,b,name){
 ctx.font='bold 18px system-ui';ctx.textAlign='center'
 const w=ctx.measureText(name).width+26
 ctx.fillStyle='#193e33ee';ctx.beginPath();ctx.roundRect(a-w/2,b-29,w,32,15);ctx.fill()
 ctx.fillStyle='#fff8da';ctx.fillText(name,a,b-7)
}
function render(){
 const W=innerWidth,H=innerHeight,d=Math.min(devicePixelRatio,2)
 if(canvas.width!==Math.round(W*d)||canvas.height!==Math.round(H*d)){
  canvas.width=Math.round(W*d);canvas.height=Math.round(H*d)
 }
 scale=Math.max(W/1550,H/1380,Math.min(W/800,H/940))*zoom
 // Leave room for the largest swimmers when arriving from the guide.
 if(water(lastPlace)&&focus!==null&&animalScale[animals[focus]].length>2.6){
  scale=Math.min(scale,W/1700*zoom)
 }
 const rx=W/scale/2,ry=H/scale/2
 ctx.setTransform(d*scale,0,0,d*scale,W*d/2,H*d/2)
 ctx.translate(-x,-y)
 for(let i=Math.floor((x-rx)/S);i<=(x+rx)/S;i++)
 for(let j=Math.floor((y-ry)/S);j<=(y+ry)/S;j++)ctx.drawImage(ground(i,j),i*S,j*S,S+1,S+1)
 ctx.globalAlpha=1
 const draw=[],p=lastPlace
 hits=[]
 function prop(a,b,id,size){
  const near=Math.abs(a-x)<size*.38&&b>y-30&&b<y+size*.85
  draw.push({a,b,id,size,key:'terrain',alpha:near?.35:1})
 }
 function critter(a,b,id,seed,home,selected=false){
  const phase=seed+t*(.27+.13*Math.sin(seed)),u=a+Math.sin(phase)*78,v=b+Math.sin(phase*1.7)*46
  if(habitat(u,v)===home){a=u;b=v}
  const dims=dimensions(id)
  // Lift the feet less than the head grows so tall animals stay in view.
  b+=Math.max(0,dims.height-145)*.42
  draw.push({a,b,id,...dims,dir:Math.cos(phase)>0?1:-1,bob:Math.abs(Math.sin(phase*14))*5,selected})
 }
 function grid(step,fn){
  for(let i=Math.floor((x-rx-440)/step);i<(x+rx+440)/step;i++)
  for(let j=Math.floor((y-ry-440)/step);j<(y+ry+440)/step;j++){
   const rand=random((i*92837111)^(j*689287499)^step)
   const a=(i+.15+rand()*.7)*step,b=(j+.15+rand()*.7)*step,h=habitat(a,b)
   if(Math.abs(a-h.x)<768&&Math.abs(b-h.y)<520)continue
   fn(a,b,h,rand)
  }
 }
 grid(296,(a,b,h,r)=>{
  const list=biomes[h.kind]
  if(water(h)&&r()<.68)return
  const id=list[1+Math.floor(r()*(list.length-1))]
  prop(a,b,id,([2,7,13,14,18,22,23].includes(id)?112:309)*(.68+r()*.62))
 })
 grid(440,(a,b,h,r)=>critter(a,b,h.ids[Math.floor(r()*h.ids.length)],r()*100,h))
 const list=biomes[p.kind]
 if(!water(p)){
  for(const [a,b,i,s] of [[-510,-110,1,340],[405,-95,2,365],[-125,-225,3,142],[-590,408,3,167],[590,395,1,220],[170,425,3,115]]){
   if(habitat(p.x+a,p.y+b)===p)prop(p.x+a,p.y+b,list[i]||list[1],s)
  }
 }else for(const a of [-490,475,-215,124])prop(p.x+a,p.y+(Math.abs(a)>400?345:-280),list[1],155)
 const ids=focus===null?p.ids:[focus,...p.ids.filter(n=>n!==focus)]
 // Stagger large bodies around the landing point without changing the spawn count.
 const spacious=water(p)&&ids.slice(0,5).some(id=>dimensions(id).width>350)
 const spots=spacious
  ? [[focus!==null&&dimensions(ids[0]).width<330?245:390,116],[-385,158],[-336,-207],[310,-237],[-48,377]]
  : [[248,42],[-405,161],[-256,-121],[112,-184],[-98,281]]
 spots.forEach(([a,b],i)=>{
  if(habitat(p.x+a,p.y+b)===p)critter(p.x+a,p.y+b,ids[i%ids.length],i*13.6,p,i===0&&focus!==null)
 })
 if(mode==='walk')draw.push({key:'ranger',a:x,b:y+44,size:rangerHeight,id:moving?1+Math.floor(t*8)%2:0,dir:face,bob:moving?Math.abs(Math.sin(t*10))*7:0})
 for(const o of draw.sort((a,b)=>a.key==='ranger'?1:b.key==='ranger'?-1:a.b-b.b)){
  const {a,b,size,id,key,dir,bob=0}=o
  if(key==="terrain"&&hits.some(h=>Math.abs(h.a-a)<size*.38&&b-h.b>=0&&b-h.b<size*.76))ctx.globalAlpha=.26
  else ctx.globalAlpha=o.alpha||1
  if(Math.abs(x-a)>rx+size||b<y-ry-12||b>y+ry+size)continue
  oval(ctx,a,b,(o.width||size)*.36,(o.width||size)*.075,'#20332138')
  const [sheet,index]=key?[key,id]:spriteKeys[id]
  const height=paint(ctx,sheet,index,a,b-bob,size,dir,bob*.004)
  if(!key)hits.push({a,b:b-bob,height,width:o.width,id,selected:o.selected})
  ctx.globalAlpha=1
 }
 ctx.globalAlpha=1
 if(mode==='swim')swimmer(ctx,x,y,face,t,moving)
 for(const o of hits)if(labels||o.selected||Math.hypot(o.a-x,o.b-y)<115)label(o.a,o.b-o.height-15,animals[o.id])
}

function chart(el,mini=false){
 const c=el.getContext('2d'),w=el.width,h=el.height
 c.setTransform(w/WIDTH,0,0,h/HEIGHT,0,0)
 c.fillStyle='#459dbc';c.fillRect(0,0,WIDTH,HEIGHT)
 for(const {points,id} of land){
  c.fillStyle=['#ebbc65','#86b86a','#71b663','#c4cd79','#99c16e','#ebae64','#eefaff'][id]
  c.beginPath();for(const [a,b] of points)c.lineTo(a,b)
  c.closePath();c.strokeStyle='#fff2bc';c.lineWidth=650;c.stroke();c.fill()
 }
 c.setTransform(1,0,0,1,0,0)
 if(!mini)for(const p of places){
  oval(c,p.x*w/WIDTH,p.y*h/HEIGHT,8,8,'#fff5ce')
  oval(c,p.x*w/WIDTH,p.y*h/HEIGHT,5,5,'#153e31')
 }
 oval(c,x*w/WIDTH,y*h/HEIGHT,10,10,'white');oval(c,x*w/WIDTH,y*h/HEIGHT,7,7,'#ed542c')
}
function icon(el,key,id){
 el.width=110;el.height=100
 paint(el.getContext('2d'),key,id,55,96,95)
}
function browse(book){
 keys.clear();goal=null
 const content=$('content'),search=$('search')
 document.querySelector('h1').textContent=book?'Animals · '+animals.length:'World map'
 search.hidden=!book;search.value=''
 dialog.showModal()
 function fill(){
  content.replaceChildren()
  function grid(){
   const g=document.createElement('div');g.className='tiles';content.append(g);return g
  }
  function card(g,name,id,p){
   const btn=document.createElement('button'),el=document.createElement('canvas')
   icon(el,...spriteKeys[id]);btn.append(el,name);g.append(btn)
   btn.onclick=()=>visit(p,book?id:null)
  }
  if(book){
   const g=grid()
   animals.map((name,id)=>({name,id})).sort((a,b)=>a.name.localeCompare(b.name)).forEach(({name,id})=>{
    if(name.toLowerCase().includes(search.value.trim().toLowerCase()))card(g,name,id,places.find(p=>p.ids.includes(id)))
   })
   if(!g.childElementCount)content.textContent='Try another animal name.'
  }else{
   const el=document.createElement('canvas');el.id='atlas';el.width=965;el.height=695
   content.append('Choose a dot or scroll down to pick a destination.',el);chart(el)
   el.onclick=e=>{
    const dist=p=>Math.hypot(p.x/WIDTH-e.offsetX/el.clientWidth,p.y/HEIGHT-e.offsetY/el.clientHeight)
    visit([...places].sort((a,b)=>dist(a)-dist(b))[0])
   }
   continents.forEach((name,i)=>{
    const h=document.createElement('h2');h.textContent=name;content.append(h)
    const g=grid()
    for(const p of places)if(p.continent===i)card(g,p.name,p.ids[0],p)
   })
  }
  dialog.scrollTop=0
 }
 search.oninput=fill;fill()
 if(book)search.focus()
}
function controls(){
 $('book').onclick=()=>browse(true);$('map').onclick=()=>browse(false);$('close').onclick=()=>dialog.close()
 $('plus').onclick=()=>zoom=Math.min(2,zoom*1.2)
 $('minus').onclick=()=>zoom=Math.max(.65,zoom/1.2)
 ;['walk','swim'].forEach((k,i)=>{
  const el=$(k).firstElementChild
  if(i===0)icon(el,'ranger',0)
  else{
   el.width=130;el.height=100
   swimmer(el.getContext('2d'),77,60,1,0,false)
  }
  $(k).onclick=()=>travel(k)
 })
 window.onkeydown=e=>{
  if(dialog.open)return
  const k=e.key.toLowerCase()
  keys.add(k)
  if(e.repeat)return
  if(k==='m')browse(false)
  if(k==='f'&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
   e.preventDefault()
   browse(true)
  }
  if(k==='l')labels=!labels
  if(['1','2'].includes(k))travel(['walk','swim'][Number(k)-1])
 }
 window.onkeyup=e=>keys.delete(e.key.toLowerCase())
 window.onblur=()=>{keys.clear();jx=jy=0}
 canvas.onpointerdown=e=>{
  const a=x+(e.clientX-innerWidth/2)/scale,b=y+(e.clientY-innerHeight/2)/scale
  const hit=hits.slice().reverse().find(o=>Math.abs(o.a-a)<Math.max(o.width/2,17/scale)&&Math.abs(b-o.b+o.height/2)<Math.max(o.height/2,17/scale))
  if(hit)tip(animals[hit.id])
  else goal={x:clamp(a,0,WIDTH),y:clamp(b,0,HEIGHT)}
 }
 const stick=$('stick')
 stick.onpointerdown=e=>{stick.setPointerCapture(e.pointerId);stick.onpointermove(e)}
 stick.onpointermove=e=>{
  if(!stick.hasPointerCapture(e.pointerId))return
  const r=stick.getBoundingClientRect(),a=e.clientX-r.left-r.width/2,b=e.clientY-r.top-r.height/2,n=Math.max(1,Math.hypot(a,b))
  jx=a/n;jy=b/n;stick.firstElementChild.style.transform='translate('+jx*24+'px,'+jy*24+'px)'
 }
 stick.onlostpointercapture=()=>{jx=jy=0;stick.firstElementChild.style.transform=''}
 let sound
 $('sound').onclick=()=>{
  if(sound){sound.close();sound=null}
  else{
   sound=new AudioContext()
   const chirp=()=>{
    if(!sound)return
    const osc=sound.createOscillator(),gain=sound.createGain(),now=sound.currentTime
    const freq=water(lastPlace)?500:1800+Math.random()*900
    osc.frequency.value=freq;osc.frequency.linearRampToValueAtTime(freq*1.45,now+.15)
    gain.gain.value=0;gain.gain.linearRampToValueAtTime(.035,now+.03);gain.gain.linearRampToValueAtTime(0,now+.19)
    osc.connect(gain).connect(sound.destination);osc.start();osc.stop(now+.2)
    const current=sound;setTimeout(()=>{if(current===sound)chirp()},Math.random()<.45?230:2600)
   }
   chirp()
  }
  $('sound').setAttribute('aria-pressed',!!sound)
 }
}
let prev=0
function frame(ms){
 const dt=Math.min(.06,(ms-prev)/1000);prev=ms
 if(!dialog.open){t+=dt;move(dt);render()}
 requestAnimationFrame(frame)
}
Promise.all(Object.keys(frames).map(async k=>{
 const img=images[k]=new Image()
 img.src=globalThis.artwork?.[k]||k+'.png'
 await img.decode()
})).then(()=>{
 prepareSprites();controls();sync();tip('Use arrows or drag the stick · Tap animals')
 requestAnimationFrame(frame)
}).catch(err=>{console.error(err);$('tip').textContent='Could not load the artwork. Please reload.'})
