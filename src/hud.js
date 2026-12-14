import * as T from '../vendor/three.module.js'
import {emblem} from './car.js'
import {point,heading} from './drive.js'
import {section,sections,sector,shards} from './journey.js'
const paths={
  mute:'M3 9H7L12 5V19L7 15H3Z M16 10L21 15 M21 10L16 15',
  sound:'M3 9H7L12 5V19L7 15H3Z M16 8Q20 12 16 16 M19 5Q26 12 19 19',
  camera:'M3 7H7L9 4H15L17 7H21Q22 7 22 9V18Q22 20 20 20H4Q2 20 2 18V9Q2 7 3 7Z M16 13A4 4 0 1 1 8 13A4 4 0 1 1 16 13',
  expand:'M4 10V4H10 M14 4H20V10 M20 14V20H14 M10 20H4V14',
  shrink:'M4 10H10V4 M14 4V10H20 M20 14H14V20 M10 20V14H4',
  sun:'M17 12A5 5 0 1 1 7 12A5 5 0 1 1 17 12 M12 2V4 M12 20V22 M2 12H4 M20 12H22 M5 5L6.4 6.4 M17.6 17.6L19 19 M19 5L17.6 6.4 M6.4 17.6L5 19',
  cube:'M12 2L21 7V17L12 22L3 17V7Z M3 7L12 12L21 7 M12 12V22',
  close:'M6 6L18 18M18 6L6 18',
  route:'M12 2L21 21L12 17L3 21Z',
  reset:'M4 10A8.4 8.4 0 1 1 5 17 M4 4V10H10',
  wheel:'M22 12A10 10 0 1 0 2 12A10 10 0 1 0 22 12 M15 12A3 3 0 1 0 9 12A3 3 0 1 0 15 12 M2 10L9 11 M22 10L15 11 M12 15V22',
  music:'M9 17V5L20 3V15 M9 17A3.5 3 0 1 0 2 17A3.5 3 0 1 0 9 17 M20 15A3.5 3 0 1 0 13 15A3.5 3 0 1 0 20 15',
  boost:'M14 2L4 14H11L10 22L20 9H13Z',
  next:'M4 21V4M4 5Q8 2 12 5T21 5V15Q16 18 12 15T4 15',
  paint:'M12 2Q4 12 4 15A8 7 0 1 0 20 15Q20 12 12 2Z',
  spark:'M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5Z',
  rainbow:'M3 18A9 9 0 0 1 21 18 M6 18A6 6 0 0 1 18 18 M9 18A3 3 0 0 1 15 18',
  chevron:'M9 6L15 12L9 18'
}
const white='#f7f9fc',muted='#b3bdca',rule='#ffffff21'
const driving=[
  ['加速','W','↑','向上拖'],
  ['减速','S','↓','向下拖'],
  ['左转','A','←','向左拖'],
  ['右转','D','→','向右拖'],
  ['急刹','空格','','大幅下拖']
]
const tips=[
  '车辆会自动过弯，你来控制车速和车道位置。',
  '按住对应的键，或在画面上拖动后保持。斜向拖动可同时转向和变速。松开后方向回正，车辆滑行。'
]
const discovery='切换到数字风格，沿右车道收集 4 枚碎片中的 3 枚。穿过光门就能从星轨隧道直达下一段。每隔 1.5 公里都有新机会。'
function commands(d){
  const full=!!document.fullscreenElement
  const camLabel=d.cockpit?'切换到电影运镜':d.cinema?'返回跟车视角':'进入驾驶室'
  return [
    ['camera','camera',camLabel,'在跟车、驾驶室与电影运镜间循环','C'],
    ['style',d.digital?'sun':'cube',d.digital?'切换到现实风格':'切换到数字风格','网格从车身向整条公路扩散','V'],
    ['cruise','wheel',d.cruise?'退出自动巡航':'开启自动巡航','自动跟车和超车，连按 4 次 P 触发彩蛋','P'],
    ['music','music',d.music?'关闭音乐':'播放音乐','海岸旋律与数字节拍随风格和连击变奏','B'],
    ['next','next','前往下一段',sections[(section(d.s)+1)%sections.length]+'，保留当前车速和里程','N'],
    ['boost','boost',d.boost?'恢复标准动力':'开启性能模式','手动加速更快，紧跟前车可尾流省电','T'],
    ['paint','paint','更换车漆',d.badges.length?'珍珠白、午夜蓝、烈焰红':'首次超车或解锁其他成就后可用','L'],
    ['lightshow','spark',d.lightShow?'退出灯光秀':'开启特斯拉灯光秀','停车环绕展示与音乐同步灯光律动','K'],
    ['rainbow','rainbow',d.rainbow?'关闭彩虹公路':'开启彩虹公路','致敬 Model 3 彩蛋，路面绽放彩虹光带','G'],
    ['instruments','route',d.instruments?'隐藏行车信息':'显示行车信息','在画面下方查看车速和路线','I'],
    ['sound',d.sound?'mute':'sound',d.sound?'关闭声音':'打开声音','电机、风声、雷鸣与隧道回声','M'],
    ...(document.fullscreenEnabled?[['screen',full?'shrink':'expand',full?'退出全屏':'进入全屏','切换窗口与全屏显示','F']]:[]),
    ['reset','reset','回到起点','停车并重置本次行驶里程','R']
  ]
}

// All visible controls are part of the WebGL pass. A transparent native
// dialog provides modal focus, Escape, screen reader labels and touch scroll.
export function makeHud(d,action){
  const canvas=document.createElement('canvas'),c=canvas.getContext('2d')
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.generateMipmaps=false
  map.minFilter=T.LinearFilter
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,2)
  const mat=new T.MeshBasicMaterial({map,transparent:true,depthTest:false,depthWrite:false})
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),mat)
  quad.position.z=-1
  scene.add(quad)
  let w,h,scale,layout,cache='',hover=null
  function place(el,x,y,width,height){
    Object.assign(el.style,{left:x+'px',top:y+'px',width:width+'px',height:height+'px'})
  }
  function button(parent,id,label){
    const b=document.createElement('button')
    b.setAttribute('aria-label',label)
    b.onpointerenter=()=>hover=b
    b.onpointerleave=()=>hover=null
    b.onclick=()=>action(id)
    parent.append(b)
    return b
  }
  const help=button(document.body,'help','驾驶帮助（?）')
  help.setAttribute('aria-haspopup','dialog')
  help.setAttribute('aria-keyshortcuts','?')
  const panel=document.createElement('dialog')
  panel.setAttribute('aria-label','Model 3 驾驶指南，行驶已暂停')
  const instructions=driving.map(([name,key,arrow,drag])=>name+'，'+key+(arrow?' 或 '+arrow:'')+'，'+drag)
  panel.setAttribute('aria-description',[...tips,...instructions,discovery,'按问号或 Esc 继续驾驶。'].join(' '))
  document.body.append(panel)
  const close=button(panel,'help','关闭驾驶指南')
  const scroll=document.createElement('div')
  panel.append(scroll)
  const rows=new Map()
  const resume=button(panel,'help','继续驾驶')
  panel.oncancel=e=>{e.preventDefault();action('help')}
  panel.onclick=e=>{
    if(e.target!==panel)return
    const r=panel.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)action('help')
  }
  function arrange(){
    const narrow=w<720
    const pw=Math.min(w-(w<480?20:48),narrow?466:784)
    const pad=narrow?Math.min(24,Math.round(pw*.055)):32
    const head=68,foot=68
    const cw=narrow?pw-2*pad:(pw-2*pad-56)/2
    const list=commands(d)
    const row=54
    const start=narrow?574:0
    const content=Math.max(574,start+list.length*row)
    const ph=Math.min(h-(h<560?16:40),head+content+foot)
    const body=ph-head-foot
    const x=Math.round((w-pw)/2),y=Math.round((h-ph)/2)
    const right=pw-pad-cw
    const edge=w<720?14:26
    layout={pw,ph,x,y,pad,head,foot,cw,right,narrow,body,row,start,content,edge,list}
    place(help,w-edge-46,edge,46,46)
    place(panel,x,y,pw,ph)
    place(close,pw-pad-38,(head-44)/2,44,44)
    place(scroll,0,head,pw,body)
    scroll.style.setProperty('--content-height',content+'px')
    place(resume,pw-pad-(narrow?114:146),ph-foot/2-22,narrow?114:146,44)
    for(const b of rows.values())b.hidden=true
    list.forEach(([id,,label,detail,key],i)=>{
      if(!rows.has(id))rows.set(id,button(scroll,id,label))
      const b=rows.get(id)
      b.hidden=false
      b.setAttribute('aria-label',label+'，'+detail+'（'+key+'）')
      b.setAttribute('aria-keyshortcuts',key)
      place(b,right,start+i*row,cw,row)
    })
    cache=''
  }
  function toggle(){
    hover=null
    if(panel.open){
      help.hidden=false
      panel.close()
    }else{
      arrange()
      panel.showModal()
      help.hidden=true
      scroll.scrollTop=0
    }
    cache=''
  }
  function rect(x,y,bw,bh,r,color,border){
    c.beginPath()
    c.roundRect(x-bw/2,y-bh/2,bw,bh,r)
    c.fillStyle=color
    c.fill()
    if(border){c.strokeStyle=border;c.lineWidth=1;c.stroke()}
  }
  function text(t,x,y,size,weight=500,color=white,align='center'){
    c.font=weight+' '+size+'px Arial, "PingFang SC", "Microsoft YaHei", sans-serif'
    c.textAlign=align
    c.textBaseline='middle'
    c.fillStyle=color
    c.fillText(t,x,y)
    return c.measureText(t).width
  }
  function icon(name,x,y,size,color=white,angle=0){
    c.save()
    c.translate(x,y)
    c.rotate(angle)
    c.scale(size/24,size/24)
    c.translate(-12,-12)
    c.lineWidth=1.85
    c.lineCap=c.lineJoin='round'
    c.strokeStyle=color
    c.stroke(new Path2D(paths[name]))
    c.restore()
  }
  function mapView(x,y,r){
    c.save()
    c.translate(x,y)
    c.beginPath();c.arc(0,0,r,0,Math.PI*2)
    c.fillStyle='rgba(14,20,28,.63)';c.fill()
    c.strokeStyle='#ffffff54';c.lineWidth=1.3;c.stroke()
    c.clip()
    const a=heading(d.s),[ox,,oz]=point(d.s,d.x)
    const route=(offset,width,color,fill=false)=>{
      c.beginPath()
      for(let i=-100;i<231;i+=3){
        const [px,,pz]=point(d.s+i,offset)
        c.lineTo(((px-ox)*Math.cos(a)+(pz-oz)*Math.sin(a))*r/124,((pz-oz)*Math.cos(a)-(px-ox)*Math.sin(a))*r/124+r*.23)
      }
      if(fill){c.lineTo(-r*2,-r*2);c.lineTo(-r*2,r*2);c.fillStyle='#5089ae46';c.fill()}
      c.strokeStyle=color;c.lineWidth=width;c.stroke()
    }
    route(-26,1,'#7cc8e38c',true)
    for(let i=0;i<9;i++)route(17+i*11,.8,'#ffffff18')
    route(0,7,'#1c2631')
    route(0,4.2,'#f5f9ff')
    if(d.digital)for(const k of shards){
      const s=sector(d.s)+k
      if(s<=d.s||s>d.s+160)continue
      const [px,,pz]=point(s,2.05)
      rect(((px-ox)*Math.cos(a)+(pz-oz)*Math.sin(a))*r/124,
        ((pz-oz)*Math.cos(a)-(px-ox)*Math.sin(a))*r/124+r*.23,7,7,3,'#40efff','#103861')
    }
    c.translate(0,.23*r)
    c.rotate(d.steer*.24)
    c.beginPath();c.moveTo(0,-13);c.lineTo(10,10);c.lineTo(0,6);c.lineTo(-10,10);c.closePath()
    c.fillStyle='#229eff';c.fill();c.strokeStyle=white;c.lineJoin='round';c.lineWidth=2;c.stroke()
    c.restore()
    const nx=x-Math.sin(a)*(r+1),ny=y-Math.cos(a)*(r+1)
    rect(nx,ny,21,21,11,'#222931', '#ffffff55')
    text('N',nx,ny+1,11,600)
  }
  function keycap(key,x,y,width=28){
    rect(x,y,width,25,6,'#ffffff0b','#ffffff39')
    text(key,x,y+1,14,500)
  }
  function paragraph(value,x,y,width,size){
    let line=''
    for(const glyph of value){
      if(c.measureText(line+glyph).width>width){
        text(line,x,y,size,400,muted,'left')
        y+=size+7
        line=''
      }
      line+=glyph
    }
    text(line,x,y,size,400,muted,'left')
    return y+size+12
  }
  function guide(){
    const {x,y,pw,ph,pad,head,foot,cw,narrow,body,right,start,row,content,list}=layout
    c.fillStyle='rgba(3,8,14,.45)'
    c.fillRect(0,0,w,h)
    c.save()
    c.translate(x,y)
    c.shadowColor='#0006';c.shadowBlur=32*scale;c.shadowOffsetY=12*scale
    rect(pw/2,ph/2,pw,ph,22,'#191e25',rule)
    c.shadowColor='transparent'
    const mid=head/2
    c.save()
    c.translate(pad+15,mid-11);c.scale(.44,.44)
    c.fillStyle=white;c.fill(new Path2D(emblem))
    c.restore()
    text('驾驶指南',pad+43,mid+1,narrow?21:25,600,white,'left')
    if(!narrow)text('Model 3  /  '+(d.secret?'星轨隧道':sections[section(d.s)]),pad+164,mid+3,15,400,muted,'left')
    else if(scroll.scrollTop<24&&content>body)text('下滑看功能',pw-pad-49,mid+1,12,400,muted,'right')
    rect(pw-pad-16,mid,36,36,18,hover===close?'#ffffff29':'#ffffff0f')
    icon('close',pw-pad-16,mid,20)
    c.save()
    c.beginPath();c.rect(0,head,pw,body);c.clip()
    c.translate(0,head-scroll.scrollTop)
    if(!narrow)rect(pw/2,content/2,1,content-12,0,rule)
    const keyX=pad+cw*.438,dragX=pad+cw*.803
    text('驾驶操作',pad,15,14,500,muted,'left')
    text('键盘',keyX,15,14,500,muted)
    text('鼠标 / 触屏',dragX,15,14,500,muted)
    driving.forEach(([label,key,arrow,drag],i)=>{
      const cy=52+i*37
      text(label,pad,cy,16,500,white,'left')
      if(arrow){
        keycap(key,keyX-24,cy)
        text('/',keyX,cy,13,400,muted)
        keycap(arrow,keyX+24,cy)
      }else keycap(key,keyX,cy,76)
      text(drag,dragX,cy,14,400)
    })
    rect(pad+cw/2,225,cw,1,0,rule)
    const font=cw<290?13:14
    c.font=font+'px "PingFang SC","Microsoft YaHei", sans-serif'
    paragraph(tips.join(''),pad,249,cw,font)
    rect(pad+cw/2,334,cw,1,0,rule)
    text('隐藏路线',pad,357,16,600,white,'left')
    text('碎片 '+Math.min(d.fragments,3)+' / 3',pad+cw,357,14,500,'#7adaed','right')
    paragraph(discovery,pad,385,cw,font)
    text('本次行程',pad,480,16,600,white,'left')
    text('电量 '+Math.round(d.battery)+'%',pad+cw,480,14,500,'#71e2b3','right')
    text('超车 '+d.passes+' 次   ·   最高连击 ×'+d.bestCombo+'   ·   成就 '+d.badges.length+' / 6',pad,505,13,400,muted,'left')
    paragraph('高速贴身超车触发连击补电与音乐加轨。松开加速可回收电能，右车道绿区可充电。',pad,531,cw,font)
    if(narrow)rect(pw/2,start-1,cw,1,0,rule)
    list.forEach(([id,symbol,label,detail,k],i)=>{
      const cy=start+row*(i+.5),hot=hover===rows.get(id)
      if(hot)rect(right+cw/2,cy,cw+16,row-2,9,'#ffffff10')
      icon(symbol,right+11,cy,20,hot?white:muted)
      text(label,right+34,cy-9,16,500,white,'left')
      text(detail,right+34,cy+12,cw<290?12:13,400,muted,'left')
      keycap(k,pw-pad-40,cy)
      icon('chevron',pw-pad-8,cy,16,muted)
    })
    c.restore()
    if(body<content){
      const thumb=body*body/content
      rect(pw-6,head+thumb/2+scroll.scrollTop*body/content,3,thumb,1.5,'#ffffff48')
    }
    const fy=ph-foot/2,bw=narrow?114:146
    rect(pw/2,ph-foot+4,pw-pad*2,1,0,rule)
    rect(pad+2,fy-9,3,11,1,'#9cc5fe')
    rect(pad+8,fy-9,3,11,1,'#9cc5fe')
    text('已暂停',pad+18,fy-8,14,500,white,'left')
    const speed=Math.round(d.speed*3.6)+' km/h'
    text(speed+'  ·  '+(d.distance/1000).toFixed(1)+' km',pad,fy+13,narrow?12:14,400,muted,'left')
    if(!narrow)text('按 ? 或 Esc 关闭',pw-pad-bw-20,fy+1,14,400,muted,'right')
    rect(pw-pad-bw/2,fy,bw,44,10,hover===resume?'#508bf1':'#316bda')
    text('继续驾驶',pw-pad-bw/2,fy+1,16,600)
    c.restore()
  }
  function draw(){
    const {edge}=layout
    const introHide=d.intro>.15
    help.hidden=panel.open||introHide
    const key=[panel.open,introHide,scroll.scrollTop,hover?.getAttribute('aria-label'),d.instruments,d.notice,
      Math.ceil(Math.min(.36,d.remaining)*20),Math.ceil(d.warp*25),d.cruise,d.boost,d.combo,Math.ceil((d.comboTimer||0)*10),
      d.instruments&&Math.round(d.battery),
      d.instruments&&Math.round(d.speed*3.6),d.instruments&&Math.round(d.s),d.instruments&&Math.round(d.steer*10)].join('/')
    if(cache===key)return
    cache=key
    c.setTransform(scale,0,0,scale,0,0)
    c.clearRect(0,0,w,h)
    if(introHide){map.needsUpdate=true;return}
    if(panel.open)guide()
    else{
      if(d.warp>0){
        c.fillStyle='rgba(181,232,255,'+Math.min(1,d.warp*2.6)+')'
        c.fillRect(0,0,w,h)
      }
      if(d.remaining>0){
        const size=w<500?13:16
        c.save()
        c.globalAlpha=Math.min(1,d.remaining/.36)
        c.font=size+'px Arial, "PingFang SC", "Microsoft YaHei", sans-serif'
        const width=Math.min(w-36,c.measureText(d.notice).width+36)
        const y=w<560?94:edge+23
        rect(w/2,y,width,40,20,'#101823cf','#ffffff28')
        c.fillStyle=white;c.textAlign='center';c.textBaseline='middle'
        c.fillText(d.notice,w/2,y+1,width-22)
        c.restore()
      }
      if(d.combo>0&&d.comboTimer>0){
        const ratio=Math.min(1,d.comboTimer/6.5)
        const cx=edge+64,cy=edge+23
        rect(cx,cy,128,36,18,'#101823cf','#ffdd6688')
        text('COMBO  ×'+d.combo,cx,cy-2,14,700,'#ffdd66')
        rect(cx-(1-ratio)*44,cy+12,88*ratio,3,1.5,'#48e5ff')
      }
      if(d.instruments){
        const r=w<600||h<510?42:57
        const base=h-edge-r
        c.shadowColor='#000c';c.shadowBlur=6*scale
        const width=text(Math.round(d.speed*3.6),edge,base+11,r,500,white,'left')
        text('km/h',edge+width+7,base+18,15,500,white,'left')
        text(Math.round(d.battery)+'%'+(d.cruise?'   巡航':d.boost?'   性能':''),edge+2,base-28,14,600,'#b2ffdf','left')
        c.shadowColor='transparent'
        mapView(w-edge-r,base,r)
      }
      rect(w-edge-23,edge+23,42,42,21,hover===help?'#151921e6':'#11161f99','#ffffff61')
      text('?',w-edge-23,edge+24,23,500)
    }
    map.needsUpdate=true
  }
  function resize(width,height){
    w=width;h=height
    scale=Math.min(devicePixelRatio,2,3200/w,3200/h)
    canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale)
    arrange()
    map.dispose()
  }
  return {resize,toggle,get open(){return panel.open},render(renderer){draw();renderer.render(scene,camera)}}
}
