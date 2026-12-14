import * as T from '../vendor/three.module.js'
import {point,heading} from './drive.js'
import {shader,uniforms} from './material.js'
import {section,gatePeriod,gateStart,gateEnd,sector,portalReady} from './journey.js'

const concrete=shader(`
void surface(){
  float grain=noise(world.xy*52.)*.055;
  float lit=max(0.,dot(normalize(norm),sun));
  vec3 col=(vec3(.41,.414,.439)+lit*vec3(.42,.268,.123)+grain)*(.7+.3*max(norm.y,0.));
  float edge=pow(1.-abs(dot(normalize(cameraPosition-world),normalize(norm))),3.);
  vec3 glow=vec3(.055,.109,.21)+cyan*(.16+.48*edge+.32*grid(world.y*.29));
  gl_FragColor=vec4(fogged(mix(col*(1.-weather.x*.72),glow,styleMix)),1.);
}`)
const beacon=shader(`
void surface(){
  vec3 col=mix(vec3(1.,.84,.52),cyan,styleMix)+.2*beat;
  if(weather.x>.5)col=mix(col,vec3(.98,.12,.55),step(0.,sin(world.z*.15))*.75);
  if(show>.001){
    vec3 disco=mix(cyan,vec3(1.,.15,.62),step(0.,sin(world.z*.2+time*6.)));
    col=mix(col,disco*(.75+.95*showPulse.z),show);
  }
  gl_FragColor=vec4(fogged(col),1.);
}`)
const facade=shader(`
void surface(){
  vec3 n=normalize(norm);
  vec2 p=vec2(coord.x*10.,world.y*.32);
  float pane=hash(floor(p));
  float shade=hash(vec2(floor(world.y*.32),3.45));
  float skyline=step(.19,fract(p.y))*step(fract(p.y),.79)*step(.12,fract(p.x));
  float windowLight=skyline*smoothstep(.67,.95,pane+.09*shade);
  float roof=step(.491,localPos.y);
  float corner=step(.489,min(abs(localPos.x),abs(localPos.z)));
  float color=hash(floor(world.xz*.043));
  vec3 windows=mix(vec3(1.,.753,.452),vec3(.521,.813,1.),step(.47,shade));
  vec3 base=mix(vec3(.045,.065,.112),vec3(.092,.133,.196),n.x*.5+.5);
  float future=smoothstep(14800.,15000.,mod(-world.z,18000.));
  vec3 neon=mix(vec3(.944,.084,.423),cyan,step(.5,color));
  float street=1.-smoothstep(3.,5.,world.y);
  base+=windows*windowLight*(.29+.49*shade);
  base+=skyline*vec3(.064,.081,.105)*(.43+.57*shade);
  base+=street*skyline*windows*(.25+.15*pane);
  base+=.08*grid(p.y);
  base+=neon*(roof*.54+.65*line(localPos.y-.433,.006)+future*.55*corner);
  vec3 net=vec3(.021,.03,.092)+neon*(.08+.9*roof+corner*.47+.41*windowLight+.26*grid(p.y*.25));
  gl_FragColor=vec4(fogged(mix(base,net,styleMix)),1.);
}`)
const bore=shader(`
void surface(){
  float x=coord.x,s=coord.y;
  float stone=texture2D(rockMap,vec2(x*.16,s*.185)).r;
  float seam=max(line(mod(s,4.)-2.,.018),line(mod(x,1.)-.5,.014));
  float crown=smoothstep(1.,6.,world.y);
  float lamp=line(abs(x)-6.48,.135)*step(.18,fract(s*.125));
  float glint=exp(-abs(abs(x)-6.48)*1.38)*(.54+.46*sin(s*.785398));
  float band=line(world.y-1.14,.104);
  vec3 col=(vec3(.344,.337,.345)+stone*.14)*(.84-.55*crown)*(.88+.12*sin(s*.785398));
  col*=1.-.37*seam;
  col+=vec3(1.,.754,.459)*(lamp+.4*glint+band*.44);
  col*=.68+.32*smoothstep(0.,1.2,world.y);
  vec3 net=vec3(.025,.043,.115)+cyan*(seam*.28+band+lamp+.45*glint);
  net+=vec3(.81,.026,.39)*line(mod(s-time*6.,15.)-7.5,.085)*(.71+.29*beat);
  gl_FragColor=vec4(fogged(mix(col,net,styleMix)),1.);
}`)
const galaxy=shader(`
void surface(){
  vec2 p=coord;
  float a=p.x*.43+p.y*.033+time*.55;
  float swirl=.5+.5*cos(a);
  vec3 spectrum=mix(vec3(.99,.1,.55),vec3(.075,.885,1.),swirl);
  float beams=pow(swirl,12.)+pow(1.-swirl,12.);
  float ring=line(mod(p.y+time*10.,9.)-4.5,.093);
  float stars=step(.975,hash(floor(p*vec2(7.,1.1))))*line(fract(p.x*7.)-.5,.045);
  vec3 col=vec3(.019,.013,.086)+spectrum*(.036+.18*beams+.9*ring+.12*grid(p.x*1.7)+.43*stars);
  col+=vec3(.8,.4,.91)*(.09+beat*.16)*beams;
  gl_FragColor=vec4(fogged(col),1.);
}`)
const unit=new T.BoxGeometry()
function member(buffer,from,to,w,h=w){
  const a=new T.Vector3(...from),b=new T.Vector3(...to)
  const obj=new T.Object3D()
  obj.position.lerpVectors(a,b,.5)
  obj.scale.set(w,h,a.distanceTo(b))
  obj.lookAt(b)
  obj.updateMatrix()
  buffer.push(obj.matrix)
}
function blocks(group,mat,matrices){
  if(!matrices.length)return
  const mesh=new T.InstancedMesh(unit,mat,matrices.length)
  matrices.forEach((m,i)=>mesh.setMatrixAt(i,m))
  group.add(mesh)
}

export function architecture(group,start,len,rand,strip,hidden){
  const stage=section(start)
  const frames=[],lights=[],buildings=[]
  function cube(list,s,x,y,w,h,l){
    const m=new T.Matrix4().makeRotationY(-heading(s))
    m.scale(new T.Vector3(w,h,l))
    m.setPosition(...point(s,x,y))
    list.push(m)
  }
  if(stage===2||hidden){
    // Arc length UVs keep the tile joints and ceiling lights continuous.
    const profile=[[-9.76,-.28,-15],[-9.76,3.1,-12]]
    for(let j=-20;j<=20;j++){
      const a=j*Math.PI/40
      profile.push([-2.05+7.71*Math.sin(a),3.12+4.8*Math.cos(a),j*.59])
    }
    profile.push([5.66,3.1,12],[5.66,-.28,15])
    strip(group,start,1,len,()=>profile,hidden?galaxy:bore)
    if(!hidden){
      const outer=profile.map(([x,y,u])=>[x+(x+2.05)*.095,y+.92,u])
      strip(group,start,1,len,()=>outer,concrete)
      for(const end of [start,start+len]){
        if(end%3000)continue
        for(let j=1;j<outer.length;j++){
          const a=profile[j-1],b=profile[j]
          member(frames,point(end,a[0],a[1]),point(end,b[0],b[1]),1.1,1.47)
        }
      }
    }
  }
  if(stage===3&&!hidden){
    // A fan of stays is anchored to each side of the bridge deck.
    for(const x of [-9.32,5.22]){
      strip(group,start,1,len,()=>[[x-.16,0],[x-.16,.67],[x+.16,.67],[x+.16,0]],concrete)
      for(const y of [.91,1.11])strip(group,start,1,len,()=>[[x,y],[x,y+.055]],concrete)
      for(let k=0;k<len;k+=4)cube(frames,start+k,x,.87,.09,.6,.1)
    }
    if(start%120===0){
      for(const side of [-1,1]){
        const x=-2.05+side*8.38
        const top=-2.05+side*4.41
        member(frames,point(start,x,-4),point(start,top,34),1.38,1.85)
        member(lights,point(start,x,0),point(start,top,34),.078,.083)
        for(const dir of [-1,1])for(let k=1;k<=9;k++){
          const base=point(start+dir*(5+k*5.4),x,.28)
          member(frames,base,point(start,top+side*(9-k)*.16,21+1.41*k),.107)
        }
      }
      cube(frames,start,-2.05,28,10,1.62,1.63)
      cube(lights,start,-2.05,27.12,10,.112,1.69)
    }
  }
  if(stage>=4&&!hidden){
    for(const side of [-1,1]){
      const x=-2.05+side*7.91
      strip(group,start,1,len,()=>[[x-side*.58,0],[x-side*.58,.22],[x+side*2,.22],[x+side*5,.22],[x+side*10,.22],[x+side*23,.22]],concrete)
      for(let k=0;k<len;k+=20){
        const s=start+k
        cube(frames,s,x,3.64,.14,7.28,.14)
        cube(frames,s,x-side*1.31,7.24,2.7,.145,.19)
        cube(lights,s,x-side*2.29,7.14,.77,.087,.31)
      }
      for(let j=0;j<2;j++)for(let k=0;k<len;k+=15){
        const s=start+k+7.5+rand()*2,h=12+rand()**2*58+j*24
        const cx=x+side*(9.9+rand()*3+j*18)
        cube(buildings,s,cx,h/2,11+rand()*4,h,11+rand()*4)
        cube(buildings,s,cx,h+1.4,7,2.8,8)
        if(rand()>.48)cube(lights,s,cx,h+4,.11,5,.11)
      }
    }
    if(stage===5){
      for(let k=0;k<len;k+=15){
        const s=start+k
        for(const sign of [1,-1]){
          member(lights,point(s,-2.05+sign*7.4,.1),point(s+5,-2.05+sign*6.6,11),.134)
          member(lights,point(s+5,-2.05+sign*6.6,11),point(s+7,-2.05+sign*3.5,14),.134)
        }
        cube(lights,s+7,-2.05,14,7.07,.134,.134)
      }
    }
  }
  if(start%gatePeriod===1020){
    for(let i=0;i<6;i++){
      const s=start+4+i*10
      cube(frames,s,5,1.07,.54,2.15,.77)
      cube(lights,s,4.96,1.63,.57,.48,.8)
    }
  }
  blocks(group,concrete,frames)
  blocks(group,beacon,lights)
  blocks(group,facade,buildings)
}

export function hiddenTile(start,d){
  if(!d||!portalReady(d))return false
  const offset=start-sector(d.s)
  return offset>=gateStart&&offset<gateEnd
}
export function climate(d){
  const s=d.s%18000
  const ramp=(a,b)=>T.MathUtils.smoothstep(s,a,b)
  const night=ramp(11000,12200)*(1-ramp(17600,18000))
  const rain=ramp(3250,3860)*(1-ramp(5000,5770))
  const fog=ramp(2870,3400)*(1-ramp(5600,6100))
  uniforms.weather.value.set(night,fog*.77,rain,Number(d.secret))
}

// A camera-local volume of falling streaks feeds depth testing against the
// road and cars. It lives outside the environment probe and behind the cabin.
export function rainPass(){
  const scene=new T.Scene()
  const positions=[]
  for(let i=0;i<1500;i++){
    const x=(Math.random()-.5)*28,y=Math.random()*13,z=Math.random()*18
    positions.push(x,y,z,x+.009,y,z,x+.016,y+.22,z)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  const mat=new T.ShaderMaterial({
    uniforms:{time:uniforms.time,weather:uniforms.weather,mode:uniforms.mode},
    vertexShader:`
      uniform float time;
      void main(){
        vec3 p=position;
        p.y=mod(p.y-time*14.,13.)-6.;
        p.x+=sin(p.z)*.8+p.y*.16;
        p.z=-mod(p.z-time*12.,18.)-.32;
        gl_Position=projectionMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform vec4 weather;
      uniform float mode;
      void main(){gl_FragColor=vec4(mix(vec3(.78,.86,.92),vec3(.26,.91,1.),mode),weather.z*.31);}
    `,transparent:true,depthWrite:false,side:T.DoubleSide
  })
  const rain=new T.Mesh(g,mat)
  rain.frustumCulled=false
  scene.add(rain)
  return (renderer,camera)=>{
    if(uniforms.weather.value.z>.01)renderer.render(scene,camera)
  }
}
