import {test} from 'node:test'
import assert from 'node:assert/strict'
import {makeHud} from '../src/hud.js'
import {drivingControls} from '../src/controls.js'
import {newDrive} from '../src/drive.js'

function setup(){
  const labels=[]
  const ctx=new Proxy({
    measureText:t=>({width:t.length*14}),
    fillText:(value,x,y)=>labels.push({value,x,y})
  },{get:(o,k)=>o[k]??(()=>{})})
  class Element{
    children=[]
    style={setProperty(k,v){this[k]=v}}
    scrollTop=0
    open=false
    setAttribute(k,v){this[k]=v}
    getAttribute(k){return this[k]}
    append(el){this.children.push(el)}
    getContext(){return ctx}
    close(){this.open=false}
    showModal(){this.open=true}
  }
  globalThis.Path2D=class {}
  globalThis.devicePixelRatio=2
  globalThis.document={body:new Element(),fullscreenEnabled:true,createElement:()=>new Element()}
  const d=newDrive(),actions=[]
  const hud=makeHud(d,id=>{
    if(id==='help'||hud.open)hud.toggle()
    if(id!=='help')actions.push(id)
  })
  const [help,dialog]=document.body.children
  const [close,scroll,resume]=dialog.children
  function draw(){
    labels.length=0
    hud.render({render(){}})
    return labels.map(o=>o.value)
  }
  return {d,hud,help,dialog,scroll,close,resume,actions,draw,labels}
}

test('only the help button is visible on the road, at either camera and any size',()=>{
  const {d,hud,help,dialog,close,scroll,resume,draw,labels}=setup()
  assert.deepEqual(document.body.children,[help,dialog])
  for(const cockpit of [false,true])for(const [w,h] of [[320,568],[390,844],[568,320],[720,390],[768,1024],[1360,800],[1920,1080]]){
    d.cockpit=cockpit
    hud.resize(w,h)
    assert.deepEqual(draw(),['?'])
    assert.equal(dialog.open,false)
    assert.ok(!help.hidden)
    const px=parseFloat(help.style.left),py=parseFloat(help.style.top)
    assert.ok(px>=0&&px+46<=w&&py>=0&&py+46<=h)
    assert.equal(labels[0].x,px+23)
    help.onpointerenter()
    assert.deepEqual(draw(),['?'])
    help.onpointerleave()
    help.onclick()
    assert.ok(hud.open&&help.hidden)
    const guide=draw()
    for(const label of ['驾驶指南','键盘','鼠标 / 触屏','空格','加速','急刹','继续驾驶',cockpit?'切换到电影运镜':'进入驾驶室']){
      assert.ok(guide.includes(label),label)
    }
    for(const key of ['W','A','S','D','空格']){
      const value=labels.find(t=>t.value===key)
      const name=labels.find(t=>t.value===({W:'加速',A:'左转',S:'减速',D:'右转','空格':'急刹'})[key])
      assert.equal(value.y,name.y+1)
    }
    assert.ok(parseFloat(dialog.style.height)<=h&&parseFloat(dialog.style.width)<=w)
    assert.ok(parseFloat(scroll.style.height)>0)
    const last=scroll.children.at(-1)
    const bottom=parseFloat(last.style.top)+parseFloat(last.style.height)
    assert.ok(bottom<=parseFloat(scroll.style['--content-height']))
    if(bottom>parseFloat(scroll.style.height)){
      scroll.scrollTop=bottom-parseFloat(scroll.style.height)
      assert.ok(draw().includes('回到起点'))
    }
    ;(cockpit?resume:close).onclick()
    assert.deepEqual(draw(),['?'])
  }
})

test('the help panel exposes the shortcuts and closes on cancel',()=>{
  const {d,hud,help,dialog,scroll,actions,draw}=setup()
  hud.resize(800,600)
  help.onclick()
  const list=scroll.children
  for(const row of list){
    assert.ok(hud.open)
    row.onclick()
    assert.ok(!hud.open)
    help.onclick()
  }
  assert.deepEqual(actions,['camera','style','cruise','music','next','boost','paint','lightshow','rainbow','instruments','sound','screen','reset'])
  dialog.oncancel({preventDefault(){}})
  assert.ok(!hud.open)
  document.fullscreenEnabled=false
  d.digital=d.sound=d.instruments=true
  d.speed=20
  help.onclick()
  const content=draw()
  assert.ok(!content.includes('进入全屏'))
  assert.ok(content.includes('切换到现实风格')&&content.includes('关闭声音'))
  assert.ok(content.includes('隐藏行车信息'))
  assert.equal(list.find(b=>b['aria-keyshortcuts']==='F').hidden,true)
  help.onclick()
  const instruments=draw()
  assert.ok(instruments.includes(72)&&instruments.includes('?'))
  d.combo=3;d.comboTimer=4.2
  assert.ok(draw().includes('COMBO  ×3'))
  d.combo=0;d.comboTimer=0
  assert.ok(!draw().includes('COMBO  ×3'))
  d.intro=1
  assert.deepEqual(draw(),[])
  assert.equal(help.hidden,true)
  d.intro=0
  assert.ok(draw().includes('?'))
  assert.equal(help.hidden,false)
})

test('pointer dragging, keyboard input and interruption do not leave controls held',()=>{
  const canvas=new EventTarget()
  canvas.setPointerCapture=()=>{}
  globalThis.window=new EventTarget()
  let paused=false
  const actions=[]
  const controls=drivingControls(canvas,id=>{
    actions.push(id)
    if(id==='help'){controls.clear();paused=!paused}
  },()=>paused)
  const {keys}=controls
  function key(code,type='keydown',repeat=false){
    window.dispatchEvent(Object.assign(new Event(type),{code,repeat}))
  }
  function pointer(type,x,y,id=1){
    canvas.dispatchEvent(Object.assign(new Event(type),{pointerId:id,clientX:x,clientY:y,button:0}))
  }
  pointer('pointerdown',100,100)
  pointer('pointermove',106,103)
  assert.equal(keys.size,0)
  pointer('pointermove',140,50)
  assert.deepEqual(keys,new Set(['go','right']))
  key('KeyW')
  pointer('pointercancel')
  assert.deepEqual(keys,new Set(['go']))
  key('KeyW','keyup')
  pointer('pointerdown',100,100)
  pointer('pointermove',60,135)
  assert.deepEqual(keys,new Set(['left','brake']))
  pointer('pointermove',100,185)
  assert.deepEqual(keys,new Set(['stop']))
  pointer('lostpointercapture')
  assert.equal(keys.size,0)
  key('ArrowUp')
  key('Slash')
  key('KeyS')
  pointer('pointerdown',0,100)
  pointer('pointermove',0,0)
  assert.equal(keys.size,0)
  key('Slash')
  key('ArrowUp','keydown',true)
  assert.equal(keys.size,0)
  for(const k of ['KeyV','KeyC','KeyM','KeyI','KeyF','KeyR','KeyP','KeyB','KeyN','KeyT','KeyL','KeyK','KeyG'])key(k)
  assert.deepEqual(actions,['help','help','style','camera','sound','instruments','screen','reset','cruise','music','next','boost','paint','lightshow','rainbow'])
  key('KeyD')
  window.dispatchEvent(new Event('blur'))
  assert.equal(keys.size,0)
})
