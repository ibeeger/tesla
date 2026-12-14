import * as T from '../vendor/three.module.js'
import {newDrive,point,heading} from './drive.js'
import {createTraffic,stepJourney,nextSection,notify} from './journey.js'
import {makeEncounters} from './encounters.js'
import {climate,rainPass} from './scenery.js'
import {makeAudio} from './audio.js'
import {uniforms} from './material.js'
import {landscape} from './world.js'
import {makeCar} from './car.js'
import {loadMaps,reflectionProbe} from './light.js'
import {makeCockpit,setView} from './cockpit.js'
import {makeHud} from './hud.js'
import {drivingControls} from './controls.js'

const status=document.getElementById('status')
const intro=document.getElementById('intro')
const sysState=document.getElementById('sysState')
const launchBtn=document.getElementById('launchBtn')
const audioToggle=document.getElementById('audioToggle')
const canvas=document.querySelector('canvas')
const gl=canvas.getContext('webgl2',{antialias:true,alpha:false})
if(!gl){
  intro?.classList.add('error')
  if(sysState)sysState.textContent='WEBGL 2 REQUIRED'
  status.textContent='需要 WebGL 2 才能驾驶。请开启浏览器硬件加速后刷新。'
}else{
  start().catch(error=>{
    console.error(error)
    intro?.classList.add('error')
    if(sysState)sysState.textContent='LOAD ERROR'
    status.textContent='无法载入公路场景，请尝试刷新页面。'
  })
}
async function start(){
  const renderer=new T.WebGLRenderer({canvas,context:gl,antialias:true})
  renderer.autoClear=false
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(50,1,.045,1050)
  // Synchronized PBR lighting illuminates the real 2024 Model 3 GLB without altering ShaderMaterial world.
  const hemiLight=new T.HemisphereLight(0xb2d4f4,0x3d363a,1.35)
  const sunLight=new T.DirectionalLight(0xffdcb8,2.45)
  const fillLight=new T.DirectionalLight(0x88c4ff,.9)
  scene.add(hemiLight,sunLight,sunLight.target,fillLight,fillLight.target)
  const d=newDrive()
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)')
  let introPhase=intro?'ready':'done',wantAudio=true
  if(introPhase==='ready')d.intro=1
  const car=makeCar(),world=landscape(scene)
  scene.add(car.group)
  await Promise.all([
    loadMaps(renderer),
    car.loadRealModel('./assets/model3.glb','./vendor/draco/').catch(err=>console.warn('GLB fallback:',err))
  ])
  const traffic=createTraffic(),encounters=makeEncounters(scene,traffic),rain=rainPass()
  const reflect=reflectionProbe(renderer,scene,car.group)
  const hud=makeHud(d,action)
  const controls=drivingControls(canvas,action,()=>hud.open||introPhase==='ready')
  const cabin=makeCockpit()
  let sound,camHeading=0,prev=0,cruiseTaps=[],stormArmed=true
  const autoThrottle=new Set(['go'])
  function launch(){
    if(introPhase!=='ready')return
    introPhase='launching'
    intro?.classList.add('leaving')
    if(wantAudio){
      sound??=makeAudio()
      d.music=true
      d.sound=true
      sound.ctx.resume()
      sound.boot()
    }
    if(reducedMotion.matches){
      d.intro=0
      introPhase='done'
      if(intro)intro.hidden=true
      notify(d,'欢迎驾驶 Model 3  ·  按 ? 查看指南')
      return
    }
    d.surge=1
    setTimeout(()=>{if(intro)intro.hidden=true},950)
  }
  launchBtn?.addEventListener('click',launch)
  audioToggle?.addEventListener('click',()=>{
    wantAudio=!wantAudio
    audioToggle.setAttribute('aria-pressed',String(wantAudio))
    audioToggle.textContent=wantAudio?'配乐与音效：开':'配乐与音效：关'
  })
  window.addEventListener('keydown',e=>{
    if(introPhase!=='ready'||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return
    if(['Enter','Space','KeyW','ArrowUp'].includes(e.code)){
      e.preventDefault()
      launch()
    }
  })
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.65,Math.sqrt(2600000/(w*h))))
    renderer.setSize(w,h,false)
    camera.aspect=w/h
    // Keep sunset and its reflection inside the portrait field of view.
    const azimuth=Math.min(.369,.38*camera.aspect)
    uniforms.sun.value.set(-Math.sin(azimuth),.099,-Math.cos(azimuth)).normalize()
    hud.resize(w,h)
    cabin.resize(w,h)
  }
  window.addEventListener('resize',resize)
  document.addEventListener('fullscreenchange',resize)
  resize()
  function syncSound(){
    if(!sound)return
    if((d.sound||d.music)&&!document.hidden&&!hud.open)sound.ctx.resume()
    else sound.ctx.suspend()
  }
  function action(id){
    if(introPhase==='ready')return
    if(id==='help'||hud.open){
      controls.clear()
      hud.toggle()
      prev=0
      syncSound()
      if(id==='help')return
    }
    if(id==='style'){
      d.digital=!d.digital
      if(d.digital&&!d.secret)notify(d,'在右车道收集 3 枚碎片，开启星轨')
    }
    if(id==='camera'){
      d.lightShow=false
      if(!d.cockpit&&!d.cinema){d.cockpit=true;notify(d,'驾驶室视角')}
      else if(d.cockpit){d.cockpit=false;d.cinema=true;notify(d,'电影自动运镜')}
      else{d.cinema=false;notify(d,'跟车视角')}
    }
    if(id==='instruments')d.instruments=!d.instruments
    if(id==='next'){
      d.lightShow=false
      nextSection(d,traffic)
      camHeading=heading(d.s)
    }
    if(id==='cruise'){
      const now=performance.now()
      cruiseTaps=cruiseTaps.filter(t=>now-t<2200)
      cruiseTaps.push(now)
      if(cruiseTaps.length>=4){
        cruiseTaps.length=0
        d.rainbow=!d.rainbow
        if(d.rainbow&&!d.music){sound??=makeAudio();d.music=true;sound.update(d);syncSound()}
        notify(d,d.rainbow?'彩蛋触发  ·  彩虹公路！(More Cowbell)':'已关闭彩虹公路')
      }else{
        controls.clear()
        d.lightShow=false
        d.cruise=!d.cruise
        d.passing=false
        notify(d,d.cruise?'自动巡航  ·  手动操作即可接管':'已退出巡航')
      }
    }
    if(id==='lightshow'){
      d.lightShow=!d.lightShow
      if(d.lightShow){
        controls.clear()
        d.cruise=false
        d.passing=false
        d.cockpit=false
        d.cinema=false
        d.showTime=0
        sound??=makeAudio()
        d.music=true
        sound.update(d)
        syncSound()
        notify(d,'特斯拉灯光秀  ·  按加速键或 K 退出')
      }else notify(d,'已退出灯光秀')
    }
    if(id==='rainbow'){
      d.rainbow=!d.rainbow
      if(d.rainbow&&!d.music){sound??=makeAudio();d.music=true;sound.update(d);syncSound()}
      notify(d,d.rainbow?'彩虹公路彩蛋已开启':'已关闭彩虹公路')
    }
    if(id==='boost'){
      d.boost=!d.boost&&d.battery>=5
      notify(d,d.battery<5?'电量低  ·  暂不可用':d.boost?'性能模式  ·  加速增强':'已恢复标准动力')
    }
    if(id==='paint'){
      if(d.badges.length){
        d.paint=(d.paint+1)%3
        notify(d,['珍珠白','午夜蓝','烈焰红'][d.paint])
      }else notify(d,'获得首个成就后可更换车漆')
    }
    if(id==='reset'){
      controls.clear()
      const {digital,cockpit,cinema,sound,music,style,sourceStyle,instruments,paint,badges,rainbow,rainbowMix}=d
      Object.assign(d,newDrive(),{digital,cockpit,cinema,sound,music,style,sourceStyle,instruments,paint,badges,rainbow,rainbowMix})
      traffic.splice(0,traffic.length,...createTraffic())
      car.wheels.forEach(wheel=>wheel.rotation.set(0,0,0))
      camHeading=0
    }
    if(id==='sound'||id==='music'){
      sound??=makeAudio()
      d[id]=!d[id]
      sound.update(d)
      if(id==='music')notify(d,d.music?'音乐开启  ·  随世界切换编曲':'音乐已关闭')
      syncSound()
    }
    if(id==='screen'){
      if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})
      else document.documentElement.requestFullscreen?.().catch(()=>{})
    }
  }
  document.addEventListener('visibilitychange',()=>{
    prev=0;controls.clear()
    syncSound()
  })
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault()
    if(intro){intro.hidden=false;intro.classList.remove('ready','leaving');intro.classList.add('error')}
    status.textContent='图形连接中断，等待恢复…'
  })
  canvas.addEventListener('webglcontextrestored',()=>{
    status.textContent=''
    if(intro&&introPhase==='done'){intro.classList.remove('error');intro.hidden=true}
  })
  const steering=()=>d.steer*Math.min(1,d.speed*.4)
  function render(ms){
    const dt=prev&&!hud.open?Math.min((ms-prev)*.001,.12):0
    prev=ms
    const previousDistance=d.distance,previousYaw=heading(d.s)+steering()*.128,previousS=d.s
    const substeps=Math.max(1,Math.ceil(dt*100))
    if(!hud.open){
      if(introPhase==='ready')d.introTime+=dt
      else if(introPhase==='launching'){
        d.introTime+=dt
        d.intro=Math.max(0,d.intro-dt/2.05)
        if(d.intro===0){
          introPhase='done'
          notify(d,'欢迎驾驶 Model 3  ·  按 ? 查看指南')
        }
      }
      const activeKeys=introPhase==='launching'&&d.intro<.55&&!controls.keys.size?autoThrottle:controls.keys
      for(let i=0;i<substeps;i++)stepJourney(d,activeKeys,traffic,dt/substeps)
      uniforms.beat.value=sound&&(d.music||d.sound)?sound.update(d):0
    }
    if(reducedMotion.matches)d.style=d.sourceStyle=Number(d.digital)
    uniforms.mode.value=d.style
    uniforms.sourceStyle.value=d.sourceStyle
    uniforms.time.value+=dt
    uniforms.brake.value=Number(d.braking)
    uniforms.bodyPaint.value.fromArray([[1,1,1],[.21,.369,.655],[.93,.17,.107]][d.paint])
    climate(d)
    const storm=uniforms.time.value%13
    uniforms.lightning.value=reducedMotion.matches?0:uniforms.weather.value.z*Math.max(0,1-Math.abs(storm-6)*3.8)
    if(uniforms.lightning.value>.6&&stormArmed){d.thunder++;stormArmed=false}
    if(uniforms.lightning.value<.05)stormArmed=true
    uniforms.streaks.value=reducedMotion.matches?0:T.MathUtils.smoothstep(d.speed,16,42)
    uniforms.surge.value=reducedMotion.matches?0:d.surge
    uniforms.rainbow.value=d.rainbowMix
    const targetLane=d.x>=0?2.05:-2.05
    uniforms.laneCenter.value+=(targetLane-uniforms.laneCenter.value)*(1-Math.exp(-dt*9))
    const introWake=introPhase==='launching'?Math.sin(d.intro*Math.PI)*.9:0
    uniforms.show.value=d.lightShow?1:introWake
    uniforms.stagePos.value=d.s%18000
    if(d.lightShow){
      const beat=uniforms.beat.value||(.5+.5*Math.sin(uniforms.time.value*10))
      const step=Math.floor(uniforms.time.value*3.2)%4
      const left=step===0||step===2?1:.15+beat*.85
      const right=step===1||step===2?1:.15+beat*.85
      uniforms.showPulse.value.set(left,right,beat)
    }else if(introWake>.01){
      const sweep=1-d.intro
      uniforms.showPulse.value.set(
        T.MathUtils.smoothstep(sweep,.05,.35),
        T.MathUtils.smoothstep(sweep,.2,.5),
        introWake
      )
    }else uniforms.showPulse.value.set(0,0,0)
    if(reducedMotion.matches){
      d.warp=0
      uniforms.beat.value=0
    }
    const a=heading(d.s),delta=steering(),bodyYaw=a+delta*.128
    const jumped=d.s-previousS>20
    if(jumped)camHeading=a
    camHeading+=(a-camHeading)*(1-Math.exp(-dt*10))
    const [x,,z]=point(d.s,d.x)
    car.group.position.set(x,0,z)
    car.group.rotation.y=-bodyYaw
    uniforms.carCenter.value.set(x,.81,z)
    uniforms.carForward.value.set(Math.sin(bodyYaw),0,-Math.cos(bodyYaw))
    car.chassis.rotation.z=-delta*.017
    car.rollWheels(d.distance-previousDistance,jumped?0:bodyYaw-previousYaw,d.speed)
    const nightAmt=uniforms.weather.value.x
    const digiAmt=uniforms.mode.value
    sunLight.position.set(x+uniforms.sun.value.x*24,10+uniforms.sun.value.y*24,z+uniforms.sun.value.z*24)
    sunLight.target.position.set(x,.8,z)
    sunLight.intensity=(2.5*(1-nightAmt*.65))*(1-digiAmt*.55)
    fillLight.position.set(x-uniforms.sun.value.x*18,7,z-uniforms.sun.value.z*18)
    fillLight.target.position.set(x,.8,z)
    fillLight.color.setHex(digiAmt>.5?0x38e8ff:0x88c4ff)
    fillLight.intensity=.85+digiAmt*.95+uniforms.show.value*uniforms.showPulse.value.z*.7
    hemiLight.intensity=1.35*(1-nightAmt*.55)+digiAmt*.45
    car.updateVisuals(d)
    setView(camera,d,car.group.position,bodyYaw,camHeading)
    if(!reducedMotion.matches)camera.rotation.z+=d.gust*.006*Math.sin(uniforms.time.value*29)
    car.group.visible=!d.cockpit
    world(d.s,camera,d)
    encounters(d)
    if(!d.cockpit)reflect()
    renderer.clear()
    renderer.render(scene,camera)
    rain(renderer,camera)
    if(d.cockpit)cabin.render(renderer,d)
    hud.render(renderer)
    if(introPhase==='ready'&&intro&&!intro.classList.contains('ready')){
      intro.classList.add('ready')
      if(sysState)sysState.textContent='READY · WEBGL 2'
    }
    if(status.textContent&&!gl.isContextLost())status.textContent=''
    requestAnimationFrame(render)
  }
  requestAnimationFrame(render)
}

