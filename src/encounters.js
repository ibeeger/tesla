import * as T from '../vendor/three.module.js'
import {point,heading} from './drive.js'
import {trafficShell} from './car.js'
import {shader,uniforms} from './material.js'
import {gateStart,sector,shards,portalReady} from './journey.js'

const coachwork=shader(`
void surface(){
  vec3 n=normalize(norm),v=normalize(cameraPosition-world);
  float edge=pow(1.-clamp(abs(dot(n,v)),0.,1.),3.);
  float lit=max(0.,dot(n,sun));
  float sky=max(0.,n.y);
  vec3 r=reflect(-v,n);
  float glint=pow(max(0.,dot(r,sun)),55.);
  float paint=step(.15,max(max(tint.x,tint.y),tint.z));
  vec3 color=tint*(.49+.51*sky+.35*lit)+vec3(.75,.48,.25)*lit*.24;
  color+=paint*(.18*edge+.15*glint+.12*smoothstep(.21,.45,r.y));
  if(abs(tint.b-.125)<.001){
    color=mix(vec3(.037,.046,.063),texture2D(coastMap,vec2(.5+r.x*.4,.45+r.y*.45)).rgb,.21+edge*.51);
    color+=vec3(.83,.43,.11)*glint;
  }
  float rim=abs(localPos.x);
  if(rim>.77&&localPos.y<.58&&abs(tint.r-.0625)<.001){
    float hub=length(vec2(mod(localPos.z+2.83,2.83)-1.415,localPos.y-.344));
    color+=.34*(1.-smoothstep(.19,.22,hub))*step(.75,abs(n.x));
  }
  color*=.56+.44*smoothstep(.09,.93,localPos.y);
  color*=1.-weather.x*.51;
  vec3 digital=vec3(.03,.066,.15)+.18*tint+cyan*(.56*edge+.3*grid(localPos.y*6.));
  if(tint.r>1.){
    color=tint*.93;
    digital=tint.g>.7?vec3(.57,1.,1.):vec3(1.,.08,.42);
  }
  gl_FragColor=vec4(fogged(mix(color,digital,styleMix)),1.);
}`,{vertexColors:true})
const shadow=shader(`void surface(){
  vec2 p=abs(coord-.5)*2.;
  gl_FragColor=vec4(.021,.016,.033,.82*(1.-smoothstep(.49,1.,length(p*p))));
}`,{transparent:true,depthWrite:false})

// Merge static parts once per model. All traffic shares the same shader and
// never samples the player's own reflection probe during cube captures.
const models=new Map()
function model(kind){
  if(models.has(kind))return models.get(kind)
  const xyz=[],colors=[],normals=[],indices=[]
  const black=[.0625,.065,.076],glass=[.035,.067,.125],chrome=[.64,.66,.68]
  const red=[1.36,.06,.034],white=[1.44,1.4,1.29]
  const paint={sedan:[.285,.38,.49],sport:[.79,.082,.055],truck:[.748,.75,.716],van:[.843,.81,.734],bike:[.94,.38,.066]}[kind]
  function part(g,color,x,y,z,sx,sy,sz,tilt=0){
    g.scale(sx,sy,sz)
    if(tilt)g.rotateX(tilt)
    g.translate(x,y,z)
    const offset=xyz.length/3
    const {position,normal}=g.attributes
    for(let i=0;i<position.count;i++){
      xyz.push(position.getX(i),position.getY(i),position.getZ(i))
      normals.push(normal.getX(i),normal.getY(i),normal.getZ(i))
      colors.push(...color)
    }
    for(const i of g.index.array)indices.push(i+offset)
    g.dispose()
  }
  const box=(...args)=>part(new T.BoxGeometry(),...args)
  const round=(...args)=>part(new T.SphereGeometry(.5,14,9),...args)
  const wheel=(x,z,r=.344)=>part(new T.CylinderGeometry(r,r,.218,24).rotateZ(Math.PI/2),black,x,r,z,1,1,1)
  if(kind==='bike'){
    for(const z of [-.71,.71])wheel(0,z,.31)
    round(paint,0,.7,-.13,.63,.72,1.39)
    box(black,0,.49,0,.39,.21,1.38)
    box(black,0,.92,0,.49,.124,1.48)
    box(red,0,.94,.768,.33,.09,.04)
    box(white,0,.93,-.79,.28,.21,.061)
    round(black,0,1.29,.03,.65,.85,.5,-.41)
    round(black,0,1.77,-.154,.43,.47,.47)
    round(glass,0,1.8,-.284,.426,.25,.287)
    for(const side of [-1,1]){
      round(black,side*.32,1.31,-.265,.164,.194,.75,-.48)
      round(black,side*.25,.825,.076,.22,.297,.766,-.18)
      round(black,side*.27,.635,.036,.17,.67,.203,.5)
    }
  }else if(kind==='van'||kind==='truck'){
    const truck=kind==='truck',rear=truck?3.43:2.42,front=truck?-3.48:-2.48
    box(black,0,.562,0,1.88,.471,rear*2)
    box(paint,0,1.06,front+.985,2.03,1.09,1.93)
    box(glass,0,1.84,front+1.026,1.97,.82,1.82,-.15)
    box(paint,0,2.296,front+1.093,2.01,.16,1.76)
    box(paint,0,truck?2.06:1.48,1.02,2.088,truck?2.75:1.87,(rear-1.02)*2)
    box(black,0,1.026,front,1.094,.32,.09)
    box(black,0,.505,rear,2.09,.16,.143)
    box(black,0,1.535,rear,.036,1.73,.04)
    for(const side of [-1,1]){
      wheel(side*.94,front+.94,.413)
      wheel(side*.94,rear-.884,.413)
      if(truck)wheel(side*.94,rear-1.81,.413)
      box(white,side*.78,1.105,front,.393,.131,.137)
      box(red,side*.894,.803,rear,.166,.39,.073)
      box(chrome,side*.58,1.41,rear,.051,1.27,.053)
      box(black,side*1.108,1.84,front+.48,.174,.312,.134)
      box(black,side*.974,1.84,front+1.03,.076,.998,.103)
      if(!truck)box(glass,side*.471,1.847,rear,.802,.64,.027)
    }
    box(chrome,0,.803,rear,.511,.171,.055)
  }else{
    const sport=kind==='sport'
    part(trafficShell(false),paint,0,0,0,1,1,1)
    part(trafficShell(true),glass,0,sport?.136:0,0,1,sport?.86:1,1)
    box(paint,0,sport?1.362:1.435,.136,1.19,.054,.533)
    for(const side of [-1,1]){
      for(const z of [-1.415,1.415])wheel(.87*side,z)
      round(paint,side*.993,1.062,-.787,.366,.123,.214)
      round(white,side*.662,.807,-2.182,.497,.114,.16)
      round(red,side*.646,.876,2.288,.545,.144,.175)
      box(black,side*.761,1.217,.15,.066,.374,.108)
      box(chrome,side*.95,.905,.536,.03,.04,.267)
    }
    box(black,0,.359,-2.34,1.328,.118,.082)
    box(black,0,.723,2.331,.532,.179,.033)
    box(chrome,0,.735,2.355,.421,.119,.034)
  }
  const g=new T.BufferGeometry()
  for(const [key,arr] of [['position',xyz],['normal',normals],['color',colors]])
    g.setAttribute(key,new T.Float32BufferAttribute(arr,3))
  g.setIndex(indices)
  models.set(kind,g)
  return g
}
const energy=shader(`void surface(){
  float edge=pow(1.-abs(dot(normalize(norm),normalize(cameraPosition-world))),2.);
  vec3 c=mix(vec3(.11,.91,1.),vec3(.92,.72,1.),max(norm.y,0.));
  gl_FragColor=vec4(c+edge*.64+beat*.18,smoothstep(.14,.67,mode));
}`,{transparent:true,blending:T.AdditiveBlending,depthWrite:false})
const halo=shader(`void surface(){
  float a=1.-smoothstep(0.,.5,length(coord-.5));
  gl_FragColor=vec4(.16,.73,1.,a*a*smoothstep(.14,.67,mode)*.75);
}`,{transparent:true,blending:T.AdditiveBlending,depthWrite:false})

export function makeEncounters(scene,cars){
  const traffic=new T.Group()
  scene.add(traffic)
  const vehicles=cars.map(v=>{
    const group=new T.Group()
    const ground=new T.Mesh(new T.PlaneGeometry(v.kind==='bike'?1.1:3,2*v.half+1.32),shadow)
    ground.rotation.x=-Math.PI/2
    ground.position.y=.016
    group.add(new T.Mesh(model(v.kind),coachwork),ground)
    traffic.add(group)
    return group
  })
  const gems=shards.map(()=>{
    const group=new T.Group()
    group.add(new T.Mesh(new T.OctahedronGeometry(.48),energy),
      new T.Mesh(new T.TorusGeometry(.72,.019,8,56),energy),
      new T.Mesh(new T.PlaneGeometry(3.65,3.65),halo))
    scene.add(group)
    return group
  })
  const gate=new T.Group()
  for(let i=0;i<4;i++){
    const arc=new T.Mesh(new T.TorusGeometry(7.66,.105,10,80,Math.PI),energy)
    arc.position.z=-i*1.65
    gate.add(arc)
  }
  scene.add(gate)
  return d=>{
    traffic.visible=!d.secret
    vehicles.forEach((group,i)=>{
      const v=cars[i]
      const gap=v.s-d.s
      group.visible=gap<280&&gap> -24&&!(gap<0&&Math.abs(v.x-d.x)<2.05&&gap> -12)
      if(!group.visible)return
      group.position.set(...point(v.s,v.x))
      group.rotation.y=-heading(v.s)+(v.pace<0?Math.PI:0)
    })
    gems.forEach((group,i)=>{
      const s=sector(d.s)+shards[i]
      group.visible=d.style>.14&&s>d.s&&s-d.s<235&&!(d.picked&(1<<i))
      if(!group.visible)return
      const time=uniforms.time.value
      group.position.set(...point(s,2.05,1.114+.11*Math.sin(time*3+i)))
      group.rotation.y=-heading(s)
      group.children[0].rotation.y=time*2
      group.children[1].rotation.x=.41*Math.sin(time)
    })
    gate.visible=portalReady(d)&&!d.secret
    if(gate.visible){
      const s=sector(d.s)+gateStart
      gate.position.set(...point(s,-2.05,.03))
      gate.rotation.y=-heading(s)
    }
  }
}
