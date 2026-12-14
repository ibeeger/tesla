import * as T from '../vendor/three.module.js'
import {shader,uniforms} from './material.js'
import {heading,point} from './drive.js'
import {sections,section} from './journey.js'

// A separate perspective pass keeps the steering wheel at arm's length when
// the road camera widens its field of view with speed.
export function setView(camera,d,position,yaw,followYaw){
  const mobile=Math.max(0,1-camera.aspect)
  if(d.intro>0&&!d.cockpit){
    const e=T.MathUtils.smoothstep(d.intro,0,1)
    const chaseBack=7.04+3.8*mobile,chaseH=2.16+1.35*mobile
    const cx=position.x-Math.sin(followYaw)*chaseBack
    const cz=position.z+Math.cos(followYaw)*chaseBack
    const orbit=yaw+2.18+Math.sin(d.introTime*.28)*.62
    const dist=5.15+1.85*mobile
    const sx=position.x+Math.sin(orbit)*dist
    const sy=1.14+.22*Math.cos(d.introTime*.45)
    const sz=position.z+Math.cos(orbit)*dist
    const arc=Math.sin(e*Math.PI)*.95
    camera.position.set(cx+(sx-cx)*e,chaseH+(sy-chaseH)*e+arc,cz+(sz-cz)*e)
    const pitch=-.084,cosP=Math.cos(pitch)
    const clx=cx+Math.sin(followYaw)*cosP*12
    const cly=chaseH+Math.sin(pitch)*12
    const clz=cz-Math.cos(followYaw)*cosP*12
    camera.lookAt(clx+(position.x-clx)*e,cly+(.82-cly)*e,clz+(position.z-clz)*e)
    const chaseFov=50+mobile*19+d.speed*.093
    camera.fov=chaseFov+(44+mobile*14-chaseFov)*e+arc*4
    camera.updateProjectionMatrix()
    return
  }
  if(d.lightShow&&!d.cockpit){
    const orbit=yaw+Math.PI*.78+d.showTime*.42
    const dist=5.4+1.8*mobile
    const height=1.48+.32*Math.sin(d.showTime*.55)
    camera.position.set(position.x+Math.sin(orbit)*dist,height,position.z+Math.cos(orbit)*dist)
    camera.lookAt(position.x,.82,position.z)
    camera.fov=46+mobile*14
    camera.updateProjectionMatrix()
    return
  }
  if(d.cinema&&!d.cockpit){
    const t=uniforms.time.value
    const slot=6.5,idx=Math.floor(t/slot)%4,frac=(t%slot)/slot
    const blend=T.MathUtils.smoothstep(frac,.82,1)
    const shot=(k)=>{
      if(k===0)return [-2.35,2.55,.74,0,.78,-1.2]
      if(k===1)return [2.15,-5.5,1.28,0,.85,.4]
      if(k===2)return [Math.sin(t*.42)*3.4,5.4,1.92,0,.85,-2]
      return [-3.8,11.2,6.2,0,.6,-8]
    }
    const a=shot(idx),b=shot((idx+1)%4)
    const lerp=(i)=>a[i]+(b[i]-a[i])*blend
    const side=lerp(0),back=lerp(1)+2.2*mobile,height=lerp(2)+.8*mobile
    const tx=lerp(3),ty=lerp(4),tz=lerp(5)
    const ang=followYaw
    camera.position.set(
      position.x-Math.sin(ang)*back+Math.cos(ang)*side,
      height,
      position.z+Math.cos(ang)*back+Math.sin(ang)*side
    )
    camera.lookAt(
      position.x-Math.sin(ang)*tz+Math.cos(ang)*tx,
      ty,
      position.z+Math.cos(ang)*tz+Math.sin(ang)*tx
    )
    camera.fov=48+mobile*16+d.speed*.07+(d.surge||0)*3.5
    camera.updateProjectionMatrix()
    return
  }
  const angle=d.cockpit?yaw:followYaw
  const back=d.cockpit?.19:7.04+3.8*mobile
  const side=d.cockpit?-.365:0
  const height=d.cockpit?1.21:2.16+1.35*mobile
  camera.position.set(position.x-Math.sin(angle)*back+Math.cos(angle)*side,
    height,position.z+Math.cos(angle)*back+Math.sin(angle)*side)
  camera.rotation.set(d.cockpit?-.089:-.084,-angle,0,'YXZ')
  camera.fov=(d.cockpit?59+mobile*16+d.speed*.043:50+mobile*19+d.speed*.093)+(d.surge||0)*3.5
  camera.updateProjectionMatrix()
}

function add(parent,geometry,material,x=0,y=0,z=0){
  const mesh=new T.Mesh(geometry,material)
  mesh.position.set(x,y,z)
  parent.add(mesh)
  return mesh
}
function panel(parent,material,width,height,radius,depth,x,y,z){
  const w=width/2,h=height/2,r=radius
  const shape=new T.Shape()
  shape.moveTo(-w+r,-h)
  shape.lineTo(w-r,-h);shape.quadraticCurveTo(w,-h,w,-h+r)
  shape.lineTo(w,h-r);shape.quadraticCurveTo(w,h,w-r,h)
  shape.lineTo(-w+r,h);shape.quadraticCurveTo(-w,h,-w,h-r)
  shape.lineTo(-w,-h+r);shape.quadraticCurveTo(-w,-h,-w+r,-h)
  return extrude(parent,shape,material,depth,x,y,z)
}
function extrude(parent,shape,mat,depth,x,y,z){
  const bevel=Math.min(depth*.35,.006)
  return add(parent,new T.ExtrudeGeometry(shape,{depth,bevelSegments:4,
    bevelSize:bevel,bevelThickness:bevel,curveSegments:10}),mat,x,y,z)
}

// Coordinates refer to the 1640-wide proof of Ot's Model 3 photograph.
// Each part samples its own region, so only the rim and spokes turn.
const cabinShader=body=>shader(`
  uniform sampler2D interiorMap;
  vec3 photo(vec2 pixel){
    return texture2D(interiorMap,vec2(pixel.x,1093.333-pixel.y)/vec2(1640.,1093.333)).rgb;
  }
  void surface(){
    vec3 n=normalize(norm);
    vec3 v=normalize(-world);
    float edge=pow(1.-clamp(abs(dot(n,v)),0.,1.),3.);
    float side=dot(sun,vec3(-carForward.z,0.,carForward.x));
    vec3 light=normalize(vec3(side,.31,-.76));
    vec3 amber=vec3(1.,.61,.28);
    float warm=max(dot(n,light),0.);
    float grain=hash(floor(localPos.xy*2340.))-.5;
    ${body}
    float luma=dot(col,vec3(.28,.6,.12));
    vec3 neon=vec3(.009,.025,.06)+vec3(.18,.56,.86)*luma+cyan*edge*.45;
    gl_FragColor=vec4(mix(col,neon,styleMix),1.);
  }`,{layer:'cabin'})
const black=cabinShader(`
  vec3 col=vec3(.033,.035,.044)+.064*max(n.y,0.)+.12*edge+.012*grain;
  col+=amber*.14*warm;`)
const metal=cabinShader(`
  vec3 col=vec3(.23,.23,.24)+.39*abs(n.y)+.21*edge+amber*.26*warm;`)

function steeringWheel(){
  const wheel=new T.Group()
  const leather=`
    vec3 leather=photo(pixel);
    vec3 col=pow(leather,vec3(1.42))*vec3(.82,.785,.75);
    col+=amber*(warm*.18+edge*.12)+.026*grain;
  `
  const rim=cabinShader(`
    vec2 dir=normalize(localPos.xy);
    float r=clamp((length(localPos.xy)-.183)/.042,0.,1.);
    vec2 pixel=vec2(295.,650.)+dir*vec2(1.,-.985)*mix(197.,226.,r);
    ${leather}
    col*=.68+.32*max(n.z,0.);
    col+=amber*.26*pow(warm,8.)+.04*edge;
    float glint=max(dot(n,normalize(vec3(side,.64,.35))),0.);
    col+=amber*(.31*pow(glint,22.)+.065*pow(glint,3.));
  `)
  add(wheel,new T.TorusGeometry(.204,.021,32,128),rim)
  // Follow the thumb rests, both scroll wheels and the tapered lower spoke.
  const outline=new T.Shape()
  outline.moveTo(104,609)
  outline.bezierCurveTo(161,639,193,601,232,589)
  outline.bezierCurveTo(277,560,353,557,398,593)
  outline.quadraticCurveTo(445,615,490,593)
  outline.lineTo(491,690)
  outline.lineTo(403,694)
  outline.quadraticCurveTo(365,739,358,770)
  outline.lineTo(339,839)
  outline.quadraticCurveTo(332,859,302,859)
  outline.lineTo(275,859)
  outline.quadraticCurveTo(258,857,256,837)
  outline.lineTo(245,757)
  outline.quadraticCurveTo(242,738,207,697)
  outline.lineTo(105,693)
  outline.closePath()
  const shape=new T.Shape(outline.getPoints(16).map(p=>new T.Vector2((p.x-295)*.00097,(650-p.y)*.00097)))
  const spokes=cabinShader(`
    vec2 pixel=vec2(295.,650.)+localPos.xy*vec2(1.,-1.)/.00097;
    ${leather}
    col*=.48+.52*abs(n.z);
  `)
  extrude(wheel,shape,spokes,.018,0,0,-.012)
  return wheel
}

// Rows run over the curved dash, down the air slot, across the wood and
// underneath the chrome lip. The two source heights rectify the perspective.
function dashboard(){
  const rows=[
    [.594,1.64,435,467],[.605,1.59,448,482],[.618,1.48,462,505],
    [.666,1.26,537,571],[.674,1.23,547,581],[.700,1.26,566,601],
    [.718,1.22,583,614],[.723,1.21,593,623],[.798,1.19,653,667],
    [.806,1.18,663,678],[.82,1.19,676,688],[1.08,1.31,772,776]
  ]
  const pos=[],uv=[],indices=[]
  const segments=96
  for(let i=0;i<=segments;i++){
    const u=i/segments, x=u*1.16-.58
    const t=1-Math.abs(1-(u*6)%2)
    rows.forEach(([y,depth,left,right],j)=>{
      const curve=.092*(x-.04)**2
      const v=y+curve*(1.02-j*.13)-x*.018
      pos.push(x*depth,(.5-v)*depth,-depth)
      uv.push(1010+300*t,left+(right-left)*t)
      const k=i*rows.length+j
      if(i&&j)indices.push(k-rows.length-1,k-rows.length,k,k-rows.length-1,k,k-1)
    })
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices)
  g.computeVertexNormals()
  const surface=cabinShader(`
    vec2 p=localPos.xy/-localPos.z;
    float grainY=noise(vec2(p.x*12.,p.y*780.));
    vec3 tex=photo(coord);
    float band=smoothstep(590.,599.,coord.y-(coord.x-1010.)*.1);
    float wood=band*(1.-smoothstep(648.,657.,coord.y-(coord.x-1010.)*.05));
    float reflection=exp(-5.7*abs(world.x/world.z+side*.79));
    vec3 col=pow(tex,vec3(1.36))*mix(vec3(.325,.329,.342),vec3(.68,.49,.319),wood);
    col+=wood*(grainY-.5)*.074;
    col+=amber*reflection*(.21+.22*wood)*tex.r+.023*grain;
    col*=.64+.36*smoothstep(-.48,-.24,p.x);
    float shade=smoothstep(.135,.3,-p.y);
    col*=1.-shade*(.74*exp(-42.*pow(abs(p.x+.095),2.))+.76*exp(-23.*pow(abs(p.x-.304),2.)));
    col+=vec3(.53,.52,.49)*smoothstep(.94,1.,tex.r)*(1.-wood)*.51;
    col+=amber*.08*reflection*line(coord.y-(coord.x-1010.)*.11-448.,1.4);
    // Recessed defroster grille close to the base of the windshield.
    float vent=coord.y-(coord.x-1010.)*.113;
    col*=1.-.36*line(vent-454.,2.)*(.45+.55*grid(world.x*138.));
  `)
  return new T.Mesh(g,surface)
}

function driverSide(){
  // Project the driver's A pillar and door into the near left corner.
  const side=new T.Group()
  const pos=[],uv=[],indices=[]
  const profile=[[-.098,0],[-.091,.04],[-.067,.19],[-.025,.75],[-.009,.94],[-.006,1],[0,1.03]]
  for(let i=0;i<=32;i++){
    const y=i/32*.78-.06, x=-.567+.338*y+.032*y*y
    profile.forEach(([offset,u],j)=>{
      const depth=1+y*.61
      pos.push((x+offset*(1.3-y*.54))*depth,(.5-y)*depth,-depth)
      uv.push(u,y)
      const k=i*profile.length+j
      if(i&&j)indices.push(k-profile.length-1,k-profile.length,k,k-profile.length-1,k,k-1)
    })
  }
  const pillar=new T.BufferGeometry()
  pillar.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  pillar.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  pillar.setIndex(indices)
  pillar.computeVertexNormals()
  const cloth=cabinShader(`
    float u=coord.x;
    vec3 col=photo(vec2(12.+u*81.,325.+coord.y*120.));
    col*=vec3(.44,.432,.42)*(.58+.42*coord.y);
    col+=amber*pow(max(u,0.),5.)*.21+.029*grain;
    if(u>.94)col=vec3(.033,.038,.043)+.076*line(u-.981,.004);
  `)
  add(side,pillar,cloth)
  const door=new T.Shape()
  door.moveTo(-.62,-.047)
  door.bezierCurveTo(-.46,-.057,-.383,-.081,-.343,-.118)
  door.bezierCurveTo(-.317,-.147,-.357,-.174,-.367,-.218)
  door.lineTo(-.378,-.305)
  door.lineTo(-.53,-.59);door.lineTo(-.62,-.59)
  door.closePath()
  extrude(side,door,cabinShader(`
    float y=localPos.y;
    float t=clamp((-localPos.x-.361)*6.,0.,1.);
    float d=-y-.233-.114*t;
    vec3 col=vec3(.036,.037,.048)+.022*grain+edge*.094;
    float roll=exp(-2300.*pow(abs(d+.038),2.));
    col+=vec3(.113,.109,.105)*roll;
    col+=amber*.12*roll*(1.-t);
    float u=clamp(d/(.066+.04*t),0.,1.);
    vec3 veneer=photo(vec2(1010.+184.*t,596.+18.*t+54.*u));
    if(d>0.&&u<1.)col=pow(veneer,vec3(1.36))*vec3(.59,.43,.28)+grain*.044;
    col+=.41*line(d-.07-.04*t,.003);
    col*=.52+.48*smoothstep(-.5,-.36,localPos.x);
    float speaker=dot(localPos.xy-vec2(-.506,-.117),vec2(.46,1.));
    col+=.033*line(speaker,.039)*step(.4,grain+.5);
  `),.012,0,0,-1.03)
  return side
}

function navigation(){
  const canvas=document.createElement('canvas')
  canvas.width=800;canvas.height=480
  const c=canvas.getContext('2d')
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.minFilter=T.LinearFilter
  map.generateMipmaps=false
  const screen=new T.Group()
  panel(screen,metal,.49,.305,.016,.01,0,0,-.018)
  panel(screen,black,.488,.302,.015,.006,0,0,-.006)
  add(screen,new T.PlaneGeometry(.464,.2784),new T.MeshBasicMaterial({map}),0,0,.004)
  function label(value,x,y,size,color,weight=500){
    c.fillStyle=color;c.font=weight+' '+size+'px Arial, "PingFang SC", "Microsoft YaHei", sans-serif';c.textAlign='center'
    c.fillText(value,x,y)
  }
  function rect(x,y,w,h,r,color){
    c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()
  }
  let previous=''
  function paint(d){
    const speed=Math.round(d.speed*3.6),stage=section(d.s),night=d.style>.5||stage>=4||stage===2
    const trip=(d.distance/1000).toFixed(1)
    const rainbow=d.rainbowMix>.5
    const key=[speed,d.sound,d.music,d.cruise,d.boost,d.secret,Math.round(d.battery),trip,Math.round(d.s),Math.round(d.x*10),night,d.braking,rainbow,d.combo].join('/')
    if(previous===key)return
    previous=key
    const ink=night?'#f1f4ff':'#22262b',muted=night?'#95aabb':'#71777f'
    const card=night?'#212a36':'#f5f6f7'
    c.fillStyle=card;c.fillRect(0,0,800,480)
    c.save()
    c.beginPath();c.rect(292,0,508,430);c.clip()
    c.fillStyle=night?'#243440':'#d6dfca';c.fillRect(292,0,508,430)
    const a=heading(d.s),[x,,z]=point(d.s,d.x)
    function path(offset,color,width,ocean=false){
      c.beginPath()
      for(let i=-200;i<=350;i+=5){
        const [px,,pz]=point(d.s+i,Math.min(22,offset))
        const contour=Math.max(0,offset-22)*(1+.115*Math.sin(i*.039+d.s*.039+offset*.025))
        c.lineTo(531+2.2*((px-x)*Math.cos(a)+(pz-z)*Math.sin(a)+contour),274+2.2*((pz-z)*Math.cos(a)-(px-x)*Math.sin(a)))
      }
      if(ocean){
        c.lineTo(-500,-500);c.lineTo(-500,940)
        c.fillStyle=night?'#113e59':'#a6d4ed';c.fill()
      }
      c.strokeStyle=color;c.lineWidth=width;c.stroke()
    }
    path(-35,night?'#466784':'#ede7ce',17,true)
    for(let i=1;i<=13;i++)path(i*13,night?'#304652':'#c4d5bb',i%4?2:11)
    path(0,night?'#bbcde1':'#ffffff',24)
    path(0,night?'#09ccec':'#327ae1',13)
    c.beginPath();c.moveTo(531,243);c.lineTo(558,298);c.lineTo(531,287);c.lineTo(504,298);c.closePath()
    c.fillStyle='#e24037';c.fill();c.strokeStyle='white';c.lineWidth=4;c.stroke()
    rect(313,23,255,58,10,'#0002')
    rect(313,20,255,58,10,card)
    label('↑',344,59,37,ink)
    label(d.secret?'星轨隧道':sections[stage],448,58,27,ink)
    label('N',755,57,23,ink,600)
    c.restore()
    ;[...'PRND'].forEach((gear,i)=>label(gear,32+31*i,39,23,i===3?ink:muted,i===3?700:400))
    label('KM/H',237,39,19,muted)
    label(speed,146,158,123,ink,400)
    rect(28,175,236,4,2,night?'#45515d':'#c4c8cc')
    if(speed)rect(146,175,d.braking?-74:speed*.56,4,2,d.braking?'#4d9761':ink)
    const lane=heading(d.s+30)-a
    c.save();c.beginPath();c.rect(0,192,292,238);c.clip()
    const laneOffset=-(d.x-(d.x>0?2.05:-2.05))*44
    const edgePt=(u,k)=>146+(u*89+laneOffset)*k
    if(rainbow){
      const bands=['#ff2226','#ff8c00','#ffe600','#14d94c','#1c8cff','#9b32ff']
      bands.forEach((col,i)=>{
        const u0=-1+i/3,u1=-1+(i+1)/3
        c.beginPath()
        c.moveTo(edgePt(u0,1.48),440)
        c.quadraticCurveTo(edgePt(u0,.52),275,edgePt(u0,.11)+lane*62,209)
        c.lineTo(edgePt(u1,.11)+lane*62,209)
        c.quadraticCurveTo(edgePt(u1,.52),275,edgePt(u1,1.48),440)
        c.closePath()
        c.fillStyle=col
        c.fill()
      })
    }
    for(const sign of [-1,1]){
      c.beginPath();c.moveTo(edgePt(sign,1.48),440)
      c.quadraticCurveTo(edgePt(sign,.52),275,edgePt(sign,.11)+lane*62,209)
      c.lineWidth=rainbow?6:5
      c.strokeStyle=rainbow?'#3fa6ff':d.cruise?'#3d8ef7':night?'#697989':'#b7bec3'
      c.stroke()
    }
    rect(89,318,114,55,21,'#0003')
    rect(94,252,104,116,30,'#818995')
    rect(96,254,100,107,28,'#fafafa')
    rect(104,258,84,75,17,'#292f3a')
    const rear=uniforms.rearMap.value?.image
    if(rear){
      c.save()
      c.beginPath();c.roundRect(94,321,104,43,11);c.clip()
      c.drawImage(rear,0,.395*rear.height,rear.width,.462*rear.height,82,321,128,43)
      c.restore()
    }
    for(const x of [96,174])rect(x,332,22,d.braking?8:4,2,d.braking?'#ff1f15':'#b43635')
    c.restore()
    rect(0,430,800,50,0,'#191d24')
    label('MODEL 3',82,463,21,'#f4f4f5',600)
    label(trip+' km',708,463,23,'#e2e5e9')
    for(let k=0;k<5;k++)rect(218+k*9,451-k*3,6,9+k*3,2,d.sound||d.music?'white':'#717983')
    label(d.combo>0?'连击 ×'+d.combo:d.cruise?'自动巡航':d.boost?'性能模式':'手动驾驶',376,462,23,d.combo>0?'#ffdd66':d.cruise?'#70bfff':'#e2e5e9')
    label(Math.round(d.battery)+'%',546,462,23,d.battery<15?'#ffad66':'#71e2b3')
    map.needsUpdate=true
  }
  return {screen,paint}
}

export function hasCenterScreen(width,height){
  return width/height>=1.15
}
export function makeCockpit(){
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(2*Math.atan(.5)*180/Math.PI,1,.01,5)
  const dash=dashboard(),side=driverSide()
  scene.add(dash,side)
  const steering=new T.Group(),wheel=steeringWheel()
  wheel.name='steeringWheel'
  steering.add(wheel)
  steering.rotation.x=-.19
  // The steering column and the two stalks stay fixed to the dashboard.
  panel(steering,black,.167,.158,.056,.05,0,-.02,-.162)
  for(const sign of [-1,1]){
    const stalk=panel(steering,black,.193,.023,.01,.023,sign*.167,.054,-.111)
    stalk.rotation.z=sign*.133
    const cap=panel(steering,metal,.002,.017,.001,.021,sign*.254,.066,-.109)
    cap.rotation.z=sign*.133
  }
  scene.add(steering)
  const {screen,paint}=navigation()
  screen.name='centerScreen'
  scene.add(screen)
  screen.rotation.set(-.08,.13,-.031)
  function resize(w,h){
    const aspect=w/h
    camera.aspect=aspect
    camera.updateProjectionMatrix()
    const narrow=!hasCenterScreen(w,h)
    const scale=Math.min(1,aspect/1.45)
    dash.scale.x=side.scale.x=aspect
    side.visible=!narrow
    steering.position.set(narrow?0:-aspect*.077,narrow?-.33:-.306,-.865)
    steering.scale.setScalar(narrow?Math.min(1,aspect*1.28):scale)
    const low=(w<800||matchMedia('(pointer: coarse)').matches)&&h<510
    const clearance=.024*T.MathUtils.smoothstep(1.7-aspect,0,.25)
    screen.position.set(((low?.22:.27)+clearance)*aspect,low?-.235:-.298,-1.005)
    screen.scale.setScalar(scale*(low?.78:1.06))
    screen.visible=!narrow
  }
  function render(renderer,d){
    const bend=(heading(d.s+3)-heading(d.s-3))*.5
    wheel.rotation.z=-d.steer*.83-bend*5.5*Math.min(1,d.speed*.4)
    if(screen.visible)paint(d)
    renderer.clearDepth()
    renderer.render(scene,camera)
  }
  return {render,resize}
}
