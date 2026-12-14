import * as T from '../vendor/three.module.js'
import {GLTFLoader} from '../vendor/GLTFLoader.js'
import {DRACOLoader} from '../vendor/DRACOLoader.js'
import {shader,uniforms} from './material.js'

export const emblem='M0 50 L-6 9 Q-18 8 -24 16 L-29 8 Q-19 3 -5 3 L0 9 L5 3 Q19 3 29 8 L24 16 Q18 8 6 9 Z M-31 6 L-34 1 Q0 -11 34 1 L31 6 Q0 -5 -31 6 Z'
const radius=.344, halfTrack=.8, frontZ=-1.415, rearZ=1.419

const paint=shader(`
void surface(){
  vec3 n=normalize(norm),v=normalize(cameraPosition-world);
  if(dot(n,v)<0.)n=-n;
  vec3 r=reflect(-v,n);
  float facing=clamp(dot(n,v),0.,1.);
  float rim=pow(1.-facing,3.);
  float light=max(0.,dot(n,sun));
  float up=smoothstep(-.38,.64,n.y);
  float y=localPos.y;
  float x=abs(localPos.x);
  float z=localPos.z;
  vec3 reflected=textureCube(reflections,r,1.65).rgb;
  vec3 pearl=mix(vec3(.355,.35,.375),vec3(.93,.93,.942),up);
  pearl+=vec3(.241,.129,.061)*light;
  pearl*=.56+.44*smoothstep(.14,.63,y);
  pearl=mix(pearl,reflected,.17+rim*.58);

  // Subtle sculpted panel shut-lines (hood, front/rear doors, bumper crease).
  float hoodSeam=line(x-.67-(z+2.15)*.14,.005)*step(z,-1.08)*step(-2.15,z)*step(.62,y);
  float doorFront=line(z+.86,.0045)*step(.24,y)*step(y,1.02)*step(.82,x);
  float doorMid=line(z-.04,.0045)*step(.24,y)*step(y,1.02)*step(.85,x);
  float doorRear=line(z-.96+(y-.6)*.22,.0045)*step(.32,y)*step(y,1.03)*step(.84,x);
  float bumperCrease=line(y-.46,.007)*step(z,-1.96)*step(x,.86);
  float seam=max(max(hoodSeam,doorFront),max(max(doorMid,doorRear),bumperCrease));
  pearl*=1.-seam*.38;

  // Recessed wheel-well cavities and lower aero rocker skirt in matte dark charcoal.
  float df=length(vec2((z-${frontZ.toFixed(3)})*.96,(y-${radius.toFixed(3)})*1.02));
  float dr=length(vec2((z-${rearZ.toFixed(3)})*.96,(y-${radius.toFixed(3)})*1.02));
  float well=1.-smoothstep(.395,.428,min(df,dr));
  float archMask=well*step(.45,x);
  float skirt=1.-smoothstep(.195,.235,y);
  vec3 trimCol=vec3(.042,.045,.052)+vec3(.04)*up;

  // Rear surface coordinates track the pressed metal contours in the model.
  float py=y<.61?594.+(.61-y)*708.:594.-(y-.61)*716.;
  vec2 uv=vec2(.5+localPos.x*.431,1.-py/1024.);
  vec3 detail=texture2D(rearMap,uv).rgb;
  float lamp=step(.39,x)*step(.77,y)*step(y,.994)*smoothstep(.12,.34,detail.r-detail.g);
  float trunk=smoothstep(1.51,1.934,z)*(1.-smoothstep(1.025,1.064,y));
  float edges=1.-smoothstep(.84,.975,x);
  float white=smoothstep(.23,.56,detail.g);
  vec3 lit=detail*vec3(.95,.943,.946);
  lit+=white*((reflected-.42)*(.17+.26*rim)+vec3(.21,.135,.053)*light);
  float sidePulse=localPos.x<0.?showPulse.x:showPulse.y;
  float tailBoost=max(brake,show*sidePulse*1.45);
  lit+=lamp*(vec3(.166,.004,.0)+tailBoost*vec3(.57,.168,.074));
  pearl=mix(pearl,lit,trunk*max(edges,lamp));
  pearl*=mix(bodyPaint,vec3(1.),max(lamp,1.-white)*trunk);
  pearl*=1.-weather.x*.42*(1.-lamp);
  float highlight=pow(max(0.,dot(r,sun)),195.);
  pearl+=vec3(1.,.82,.46)*highlight*1.8*(1.-max(archMask,skirt));
  pearl=mix(pearl,trimCol,max(archMask,skirt*.92));

  vec3 digital=vec3(.062,.151,.24)+up*vec3(.14,.28,.32);
  digital=mix(digital,bodyPaint*.51,.55*(1.-min(bodyPaint.r,bodyPaint.b)));
  digital+=vec3(.22,.95,1.)*(rim+.46*grid(y*8.)+.28*grid(x*9.));
  digital+=vec3(.78,.054,.384)*max(0.,n.x);
  digital=mix(digital,lit,trunk*edges*(1.-white));
  digital+=trunk*lamp*vec3(.91,.051,.34)*(1.+show*sidePulse);
  digital=mix(digital,vec3(.012,.025,.055),archMask);
  vec3 finalCol=mix(pearl,digital,styleMix);
  if(surge>.001){
    float wave=exp(-abs(z-(1.-surge)*5.2+2.4)*2.8);
    finalCol+=mix(cyan,vec3(1.,.85,.35),wave)*surge*(rim*1.15+wave*.85);
  }
  if(rainbow>.001){
    vec3 prism=.5+.5*cos(6.28318*(facing*.9+time*.45+vec3(0.,.33,.67)));
    finalCol+=prism*rim*rainbow*.42;
  }
  if(show>.001){
    vec3 showRim=mix(cyan,vec3(1.,.18,.52),step(.5,fract(time*1.6)));
    finalCol+=showRim*rim*show*(.25+.75*showPulse.z);
  }
  gl_FragColor=vec4(finalCol,1.);
}`,{layer:'vehicle'})

const glass=shader(`
void surface(){
  vec3 v=normalize(cameraPosition-world),n=normalize(norm);
  vec3 r=reflect(-v,n);
  float f=pow(1.-clamp(abs(dot(v,n)),0.,1.),3.);
  vec3 environment=textureCube(reflections,r,.57).rgb;
  vec3 col=vec3(.022,.031,.045);
  float y=localPos.y,z=localPos.z,x=abs(localPos.x);
  vec2 windowUV=vec2(.5+localPos.x*.368,.778+.226*clamp((y-1.078)*2.88,0.,1.));
  vec3 cabin=texture2D(rearMap,windowUV).rgb;
  float rear=smoothstep(.57,1.19,z)*(1.-smoothstep(.551,.614,x));
  col+=rear*cabin*.234;
  col+=environment*(.36+.46*f);
  col+=vec3(.78,.53,.25)*pow(max(0.,dot(r,sun)),96.);
  col*=.53+.47*smoothstep(1.06,1.11,y);
  // Roof side rails, B-pillar divider, and satin-black window trim.
  float curve=smoothstep(1.37,1.445,y);
  float edge=coord.x-.664-.158*curve+.061*(1.-smoothstep(1.078,1.14,y));
  float sheet=smoothstep(.0,.014,edge)*(1.-smoothstep(.922,.945,coord.x));
  float seal=1.-smoothstep(.0,.024,abs(edge+.014));
  float roof=1.-smoothstep(1.43,1.446,y);
  float bPillar=step(.55,x)*step(1.06,y)*step(y,1.41)*(1.-smoothstep(.048,.062,abs(z-.08+(y-1.08)*.18)));
  float lowerTrim=step(.55,x)*(1.-smoothstep(1.06,1.105,y));
  vec3 pillar=mix(vec3(.635,.639,.67),vec3(1.,.965,.93),max(n.y,0.));
  pillar=mix(pillar,environment,.123+.37*f);
  pillar+=vec3(.27,.12,.06)*max(dot(n,sun),0.);
  pillar*=bodyPaint;
  vec3 satinBlack=vec3(.034,.037,.044)+environment*.08;
  col=mix(col,satinBlack,max(seal*roof,max(bPillar*.95,lowerTrim*.9)));
  col=mix(col,pillar,sheet*roof*(1.-bPillar));
  vec3 net=vec3(.012,.043,.097)+cyan*(f*.74+sheet*roof*.53);
  gl_FragColor=vec4(mix(col,net,styleMix),1.);
}`,{layer:'vehicle'})

const headlampMat=shader(`
void surface(){
  vec3 n=normalize(norm),v=normalize(cameraPosition-world);
  float f=pow(1.-clamp(abs(dot(n,v)),0.,1.),2.6);
  float sidePulse=localPos.x<0.?showPulse.x:showPulse.y;
  float boost=1.+show*sidePulse*1.2;
  // Smoked internal housing with crisp upper/outer LED DRL signature & dual projectors.
  vec2 q=coord;
  float drlUpper=exp(-abs(q.y-.82+q.x*.12)*30.)*smoothstep(.04,.18,q.x);
  float drlOuter=exp(-abs(q.x-.91)*28.)*smoothstep(.25,.75,q.y);
  float proj1=exp(-length((q-vec2(.35,.46))*vec2(8.,10.))*1.8);
  float proj2=exp(-length((q-vec2(.66,.52))*vec2(8.,10.))*1.8);
  float led=clamp(max(drlUpper,drlOuter)*1.15+(proj1+proj2)*.95,0.,1.5);
  vec3 env=textureCube(reflections,reflect(-v,n),.6).rgb;
  vec3 col=vec3(.035,.045,.065)+env*(.25+.4*f);
  vec3 glowCol=mix(vec3(.93,.97,1.),cyan,styleMix*.65+show*.35);
  col+=glowCol*led*(.95+weather.x*.55+weather.z*.35)*boost;
  gl_FragColor=vec4(col,1.);
}`,{layer:'vehicle'})

const drlMat=shader(`
void surface(){
  float sidePulse=localPos.x<0.?showPulse.x:showPulse.y;
  float boost=.95+weather.x*.45+show*sidePulse*1.35;
  vec3 col=mix(vec3(.96,.985,1.),cyan,styleMix*.55);
  gl_FragColor=vec4(col*boost,1.);
}`,{layer:'vehicle'})

const trimMat=shader(`
void surface(){
  vec3 n=normalize(norm),v=normalize(cameraPosition-world);
  float f=pow(1.-clamp(abs(dot(n,v)),0.,1.),3.);
  float lit=max(0.,dot(n,sun));
  vec3 col=vec3(.042,.045,.052)+vec3(.06)*max(n.y,0.)+vec3(.12,.09,.07)*lit+vec3(.14)*f;
  vec3 digi=vec3(.02,.05,.11)+cyan*(.22*f);
  gl_FragColor=vec4(mix(col,digi,styleMix),1.);
}`,{layer:'vehicle'})

const chromeMat=shader(`
void surface(){
  vec3 n=normalize(norm),v=normalize(cameraPosition-world);
  vec3 r=reflect(-v,n);
  vec3 env=textureCube(reflections,r,.4).rgb;
  vec3 col=mix(vec3(.52,.55,.6),env*1.15,.68)+vec3(1.,.9,.75)*pow(max(0.,dot(r,sun)),60.)*.9;
  gl_FragColor=vec4(mix(col,cyan*1.1,styleMix*.75),1.);
}`,{layer:'vehicle'})

const alloyMat=shader(`
void surface(){
  vec3 n=normalize(norm),v=normalize(cameraPosition-world);
  vec3 r=reflect(-v,n);
  float f=pow(1.-clamp(abs(dot(n,v)),0.,1.),2.5);
  vec3 env=textureCube(reflections,r,1.2).rgb;
  vec3 col=vec3(.21,.225,.25)+env*(.28+.34*f)+vec3(.32,.26,.2)*max(0.,dot(n,sun));
  gl_FragColor=vec4(mix(col,vec3(.05,.18,.3)+cyan*(.45*f),styleMix),1.);
}`,{layer:'vehicle'})

const caliperMat=shader(`
void surface(){
  vec3 n=normalize(norm);
  float lit=.65+.35*max(0.,dot(n,sun));
  vec3 col=vec3(.88,.08,.09)*lit;
  gl_FragColor=vec4(mix(col,vec3(1.,.08,.45),styleMix),1.);
}`,{layer:'vehicle'})

const tire=shader(`
uniform float treadVisibility;
void surface(){
  float tread=abs(localPos.y)/.118;
  float groove=step(.78,cos(tread*16.));
  float pattern=sin(atan(localPos.x,localPos.z)*72.+tread*4.)*treadVisibility;
  vec3 c=vec3(.089,.088,.093)*(.81+.29*norm.y+.076*pattern-.22*groove);
  gl_FragColor=vec4(c,1.);
}`,{layer:'vehicle'})
tire.uniforms.treadVisibility={value:1}

const shadow=shader(`
void surface(){
  vec2 p=(coord-.5)*2.;
  float a=length(pow(abs(p),vec2(3.)));
  gl_FragColor=vec4(.023,.014,.026,.89*(1.-smoothstep(.11,.84,a)));
}`,{transparent:true,depthWrite:false})
const glare=shader(`
void surface(){
  float a=length((coord-.5)*2.);
  float rightSide=step(0.,dot(world.xz-carCenter.xz,vec2(-carForward.z,carForward.x)));
  float pulse=mix(showPulse.x,showPulse.y,rightSide);
  float level=max(.124+.58*brake,show*(.16+1.15*pulse));
  vec3 col=mix(vec3(1.,.015,.008),mix(vec3(1.,.08,.45),cyan,rightSide*step(.5,showPulse.z)),show*.45);
  gl_FragColor=vec4(col,level*pow(max(0.,1.-a),2.));
}`,{transparent:true,depthWrite:false,blending:T.AdditiveBlending})
const headGlare=shader(`
void surface(){
  float a=length((coord-.5)*2.);
  float rightSide=step(0.,dot(world.xz-carCenter.xz,vec2(-carForward.z,carForward.x)));
  float pulse=mix(showPulse.x,showPulse.y,rightSide);
  float level=max(.16+weather.x*.42+weather.z*.24,show*(.2+1.1*pulse));
  vec3 col=mix(vec3(.88,.95,1.),cyan,styleMix*.45+show*.35);
  gl_FragColor=vec4(col,level*pow(max(0.,1.-a),2.4));
}`,{transparent:true,depthWrite:false,blending:T.AdditiveBlending})

// Sleek Tesla Model 3 lower body cross-sections: low duckbill nose sloping up
// to the windshield cowl, muscular fenders, and high ducktail rear trunk.
const body=[
  [.157,.774,-1.96,1.97,5],[.21,.832,-2.22,2.106,5],[.265,.888,-2.29,2.211,5],
  [.31,.916,-2.33,2.247,5],[.38,.944,-2.35,2.285,5],[.455,.958,-2.35,2.332,5],
  [.525,.964,-2.33,2.345,5],[.585,.964,-2.28,2.335,5],[.64,.959,-2.20,2.318,5],
  [.695,.956,-2.08,2.315,5],[.755,.954,-1.92,2.322,5],[.815,.952,-1.74,2.332,5],
  [.875,.942,-1.56,2.34,5],[.935,.926,-1.40,2.333,5],[.98,.906,-1.28,2.331,5],
  [1.012,.884,-1.24,2.35,5],[1.035,.866,-1.22,2.344,5],[1.052,.840,-1.20,2.259,5],
  [1.075,.812,-1.18,1.92,4],[1.091,.794,-1.17,1.82,4]
]
const canopy=[
  [.945,.885,-1.35,1.99,4],[1.064,.812,-1.22,1.94,4],[1.138,.789,-1.06,1.68,4],
  [1.241,.75,-.84,1.365,4],[1.337,.707,-.604,1.027,4],[1.398,.677,-.437,.747,4],
  [1.431,.637,-.28,.563,4],[1.447,.564,-.142,.423,4],[1.452,.411,-.03,.29,4],
  [1.453,.01,.115,.125,4]
]
function section([y,w,front,rear,e],a){
  const power=t=>Math.sign(t)*Math.pow(Math.abs(t),2/e)
  return [w*power(Math.sin(a)),y,(front+rear+(rear-front)*power(Math.cos(a)))/2]
}
function smoothstep(e0,e1,x){
  const t=T.MathUtils.clamp((x-e0)/(e1-e0),0,1)
  return t*t*(3-2*t)
}
function sculptBody(x,y,z){
  const ax=Math.abs(x),sx=Math.sign(x)
  // Taper the front nose slightly for a sleeker Model 3 plan-view prow.
  let nx=x,ny=y,nz=z
  if(z<-1.75){
    const nose=smoothstep(-1.75,-2.35,z)
    nx*=1-nose*.13
  }
  // Sculpt the signature Model 3 front hood: lower center valley between raised fenders.
  if(z<-1.15&&y>.56){
    const frontFactor=smoothstep(-1.15,-1.95,z)*smoothstep(.56,.96,y)
    const centerValley=1-smoothstep(.22,.78,ax)
    const fenderHump=smoothstep(.45,.74,ax)*(1-smoothstep(.76,.95,ax))*smoothstep(-1.15,-1.65,z)*(1-smoothstep(-1.75,-2.2,z))
    ny-=centerValley*frontFactor*.105
    ny+=fenderHump*.032
  }
  // Carve genuine 3D recessed wheel wells + muscular fender arch lips around all 4 wheels.
  if(ax>.58&&y<.82){
    const df=Math.hypot((z-frontZ)*.96,(y-radius)*1.02)
    const dr=Math.hypot((z-rearZ)*.96,(y-radius)*1.02)
    const d=Math.min(df,dr)
    const recess=1-smoothstep(.385,.435,d)
    const flare=smoothstep(.405,.445,d)*(1-smoothstep(.445,.54,d))
    if(recess>0){
      const target=Math.min(ax,.63)
      nx=sx*(ax+(target-ax)*recess)
    }else if(flare>0){
      nx=sx*(ax+flare*.024)
    }
  }
  return [nx,ny,nz]
}
function shell(rows,steps=144,sculpt=false){
  const v=[],ids=[],uv=[]
  rows.forEach((row,i)=>{
    for(let j=0;j<steps;j++){
      const angle=j*2*Math.PI/steps
      let [x,y,z]=section(row,angle)
      if(sculpt)[x,y,z]=sculptBody(x,y,z)
      v.push(x,y,z)
      uv.push(Math.abs(Math.sin(angle)),row[0])
      const a=i*steps+j,b=i*steps+(j+1)%steps
      if(i)ids.push(a-steps,b-steps,b,b,a,a-steps)
    }
  })
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(v,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(ids)
  g.computeVertexNormals()
  return g
}
function bodyPoint(rowFloat,angle){
  const i0=Math.max(0,Math.min(body.length-2,Math.floor(rowFloat)))
  const t=rowFloat-i0
  const a=body[i0],b=body[i0+1]
  const row=a.map((v,k)=>v+(b[k]-v)*t)
  return sculptBody(...section(row,angle))
}
function headLampGeo(side){
  // Conform the swept-back Model 3 headlamp directly onto the sculpted fender surface.
  const v=[],uv=[],ids=[]
  const cols=16,rows=8
  for(let r=0;r<=rows;r++){
    const ty=r/rows
    for(let c=0;c<=cols;c++){
      const tx=c/cols
      // Sweep from inner prow toward outer fender while tapering smoothly into a cat-eye point.
      const rowFloat=7.3+tx*4.2+ty*(2.4-tx*.85)
      const angle=side*(Math.PI-(.33+tx*.66-ty*.05))
      const [x,y,z]=bodyPoint(rowFloat,angle)
      v.push(x+side*.011,y+.008,z-.011)
      uv.push(tx,ty)
      if(r&&c){
        const a=r*(cols+1)+c,b=a-(cols+1)
        if(side>0)ids.push(b-1,b,a,a,a-1,b-1)
        else ids.push(b-1,a-1,a,a,b,b-1)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(v,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(ids)
  g.computeVertexNormals()
  return g
}

export function makeCar(){
  const group=new T.Group(), chassis=new T.Group(), wheels=[]
  group.add(chassis)
  function mesh(geo,mat,x=0,y=0,z=0){
    const m=new T.Mesh(geo,mat)
    m.position.set(x,y,z)
    chassis.add(m)
    return m
  }
  const plate=(x,y,z,w,h,mat)=>mesh(new T.PlaneGeometry(w,h),mat,x,y,z)
  function tube(pts,r,mat){
    const path=new T.CatmullRomCurve3(pts.map(p=>p.isVector3?p:new T.Vector3(...p)))
    return mesh(new T.TubeGeometry(path,pts.length*5,r,7,false),mat)
  }

  const fallbackParts=[]
  const addFallback=(m)=>{fallbackParts.push(m);return m}
  addFallback(mesh(shell(body,192,true),paint))
  addFallback(mesh(shell(canopy,144,false),glass))

  // Front lower air intake grille, aero chin splitter & flush nose emblem.
  const intake=addFallback(mesh(new T.BoxGeometry(1.16,.14,.08),trimMat,0,.26,-2.285))
  intake.rotation.x=.22
  const splitter=addFallback(mesh(new T.BoxGeometry(1.62,.04,.22),trimMat,0,.17,-2.20))
  splitter.rotation.x=.06
  // Flush chrome Tesla "T" nose badge conforming to the front hood slope.
  const badgeBar=addFallback(mesh(new T.BoxGeometry(.13,.014,.014),chromeMat,0,.648,-2.165))
  badgeBar.rotation.x=.38
  const badgeStem=addFallback(mesh(new T.BoxGeometry(.022,.078,.014),chromeMat,0,.622,-2.205))
  badgeStem.rotation.x=.46

  // Rear diffuser lip for a crisp planted stance.
  addFallback(mesh(new T.BoxGeometry(1.52,.11,.12),trimMat,0,.21,2.30))

  function groundPlane(x,y,z,w,h,material){
    const plane=plate(x,y,z,w,h,material)
    plane.rotation.x=-Math.PI/2
    group.add(plane)
  }
  groundPlane(0,.014,0,3.02,5.96,shadow)
  groundPlane(.33,.011,.91,2.88,5.67,shadow)

  for(const s of [-1,1]){
    // Swept Model 3 LED headlamp + flush DRL light pipe + fog-light intake & bar.
    addFallback(mesh(headLampGeo(s),headlampMat))
    const drlPts=[0,.35,.7,1].map(tx=>{
      const [px,py,pz]=bodyPoint(7.3+tx*4.2+.86*(2.4-tx*.85),s*(Math.PI-(.33+tx*.66-.04)))
      return [px+s*.015,py+.011,pz-.015]
    })
    addFallback(tube(drlPts,.011,drlMat))
    const fogPocket=addFallback(mesh(new T.BoxGeometry(.27,.085,.07),trimMat,s*.68,.355,-2.155))
    fogPocket.rotation.y=s*-.34
    const fogBar=addFallback(mesh(new T.BoxGeometry(.16,.018,.024),drlMat,s*.695,.368,-2.185))
    fogBar.rotation.y=s*-.34
    const [gx,gy,gz]=bodyPoint(9.2,s*(Math.PI-.58))
    const hGlare=addFallback(plate(gx+s*.04,gy+.02,gz-.05,.82,.38,headGlare))
    hGlare.rotation.y=Math.PI+s*-.28

    // Flush Model 3 L-shaped satin-black door handles & Autopilot fender camera.
    for(const dz of [.04,.94]){
      const handle=addFallback(mesh(new T.BoxGeometry(.022,.028,.145),trimMat,s*.942,.875,dz))
      handle.rotation.z=s*-.08
    }
    const camBadge=addFallback(mesh(new T.BoxGeometry(.026,.042,.15),trimMat,s*.946,.745,-.92))
    camBadge.rotation.y=s*.06

    for(const z of [frontZ,rearZ]){
      // Deep inner wheel-well liner barrel behind each tire.
      const liner=addFallback(mesh(new T.CylinderGeometry(.395,.395,.26,28,1,true,0,Math.PI),trimMat,s*.72,radius,z))
      liner.rotation.z=Math.PI/2

      // Stationary metallic brake rotor & red Performance brake caliper inside the hub.
      const rotor=addFallback(new T.Mesh(new T.CylinderGeometry(.175,.175,.022,32),chromeMat))
      rotor.rotation.z=Math.PI/2
      rotor.position.set(s*(halfTrack-.02),radius,z)
      group.add(rotor)
      const caliper=addFallback(new T.Mesh(new T.BoxGeometry(.055,.11,.065),caliperMat))
      caliper.position.set(s*(halfTrack+.01),radius+.02,z+(z<0?.13:-.13))
      group.add(caliper)

      // Mount once along X. Local X rolls inside the steering rotation around Y.
      const wheel=addFallback(new T.Group())
      wheel.position.set(s*halfTrack,radius,z)
      wheel.rotation.order='YXZ'
      group.add(wheel)
      wheels.push(wheel)
      const rubber=new T.Mesh(new T.CylinderGeometry(radius,radius,.235,80),tire)
      const rim=new T.Mesh(new T.CylinderGeometry(.252,.252,.018,48),trimMat)
      const ring=new T.Mesh(new T.TorusGeometry(.246,.012,10,48),alloyMat)
      rubber.rotation.z=rim.rotation.z=Math.PI/2
      rim.position.x=s*.085
      ring.position.x=s*.114
      ring.rotation.y=Math.PI/2
      // 10 sculpted Überturbine-style metallic spokes + center hub cap on the rotating rim.
      const hub=new T.Mesh(new T.CylinderGeometry(.048,.048,.024,24),alloyMat)
      hub.position.y=s*-.026
      rim.add(hub)
      for(let k=0;k<10;k++){
        const a=k*Math.PI/5
        const spoke=new T.Mesh(new T.BoxGeometry(.024,.022,.205),alloyMat)
        spoke.position.set(Math.sin(a)*.128,s*-.022,Math.cos(a)*.128)
        spoke.rotation.y=a+.14*s
        rim.add(spoke)
      }
      wheel.add(rubber,rim,ring)
    }

    // Sleek sculpted aero side mirror with dark lower stem & painted upper cap.
    addFallback(tube([[s*.805,1.00,-.84],[s*.92,1.045,-.86],[s*1.01,1.08,-.874]],.026,trimMat))
    const mirror=addFallback(mesh(new T.SphereGeometry(1,32,12),paint,s*1.028,1.095,-.892))
    mirror.scale.set(.132,.054,.088)
    const back=addFallback(mesh(new T.SphereGeometry(1,24,12),trimMat,s*1.028,1.084,-.856))
    back.scale.set(.126,.048,.066)

    // Rear tail light flares and ground reflection.
    addFallback(plate(s*.638,.902,2.38,.84,.34,glare))
    groundPlane(s*.66,.023,2.55,1.11,1.6,glare)
  }

  let glb=null
  async function loadRealModel(url='./assets/model3.glb',dracoPath='./vendor/draco/'){
    const loader=new GLTFLoader()
    const draco=new DRACOLoader()
    draco.setDecoderPath(dracoPath)
    loader.setDRACOLoader(draco)
    try{
      const asset=await loader.loadAsync(url)
      const root=asset.scene
      // Normalize dimensions to authentic Model 3 length (4.694m) and ground tires at y=0.
      root.updateMatrixWorld(true)
      const rawBox=new T.Box3().setFromObject(root)
      const size=rawBox.getSize(new T.Vector3())
      const lengthAxis=Math.max(size.x,size.z)
      if(size.x>size.z)root.rotation.y=Math.PI/2
      const scale=4.694/Math.max(.001,lengthAxis)
      root.scale.setScalar(scale)
      root.updateMatrixWorld(true)
      const box=new T.Box3().setFromObject(root)
      const center=box.getCenter(new T.Vector3())
      root.position.set(-center.x,-box.min.y,-center.z)

      const paintMats=[],glassMats=[],headMats=[],tailLeftMats=[],tailRightMats=[],brakeMats=[],indLeftMats=[],indRightMats=[],fogMats=[],allMats=[],axles=[]
      const seenMats=new Set()
      root.traverse(obj=>{
        if(obj.name==='wheels'||obj.name==='wheels.001')axles.push(obj)
        if(!obj.isMesh||!obj.material)return
        const list=Array.isArray(obj.material)?obj.material:[obj.material]
        for(const mat of list){
          if(seenMats.has(mat))continue
          seenMats.add(mat)
          allMats.push(mat)
          const n=(mat.name||'').toLowerCase()
          if(/^primary/.test(n)){
            mat.metalness=.32
            mat.roughness=.16
            mat.envMapIntensity=1.55
            paintMats.push(mat)
          }else if(/glass/.test(n)){
            mat.color.setRGB(.06,.09,.12)
            mat.metalness=.15
            mat.roughness=.05
            mat.transparent=true
            mat.opacity=.58
            mat.envMapIntensity=1.9
            glassMats.push(mat)
          }else if(/front.?light/.test(n)){
            mat.color.setRGB(.95,.98,1)
            mat.emissive=new T.Color(.92,.97,1)
            mat.emissiveIntensity=1.4
            headMats.push(mat)
          }else if(/foglight/.test(n)){
            mat.color.setRGB(1,.98,.92)
            mat.emissive=new T.Color(1,.96,.88)
            mat.emissiveIntensity=.95
            fogMats.push(mat)
          }else if(/breaklight/.test(n)){
            mat.color.setRGB(.75,.04,.04)
            mat.emissive=new T.Color(1,.06,.04)
            mat.emissiveIntensity=.5
            brakeMats.push(mat)
          }else if(/left_rear_light/.test(n)){
            mat.color.setRGB(.7,.03,.03)
            mat.emissive=new T.Color(1,.05,.04)
            mat.emissiveIntensity=.8
            tailLeftMats.push(mat)
          }else if(/right_rear_light/.test(n)){
            mat.color.setRGB(.7,.03,.03)
            mat.emissive=new T.Color(1,.05,.04)
            mat.emissiveIntensity=.8
            tailRightMats.push(mat)
          }else if(/indicator.*l/.test(n)){
            mat.emissive=new T.Color(1,.55,.02)
            mat.emissiveIntensity=0
            indLeftMats.push(mat)
          }else if(/indicator.*r/.test(n)){
            mat.emissive=new T.Color(1,.55,.02)
            mat.emissiveIntensity=0
            indRightMats.push(mat)
          }else if(/chrome|aluminium|movsteer|hub|wheel/.test(n)){
            mat.envMapIntensity=1.3
          }else{
            mat.envMapIntensity=.75
          }
        }
      })
      chassis.add(root)
      for(const part of fallbackParts)part.visible=false
      glb={root,paintMats,glassMats,headMats,tailLeftMats,tailRightMats,brakeMats,indLeftMats,indRightMats,fogMats,allMats,axles}
      return true
    }finally{
      draco.dispose()
    }
  }

  const tmpColor=new T.Color(),cyberBase=new T.Color(.05,.13,.24),cyberEmissive=new T.Color(.08,.76,1),surgeCol=new T.Color(.25,.92,1),prismCol=new T.Color()
  function updateVisuals(d){
    if(!glb)return
    const env=uniforms.reflections.value
    if(env&&glb.allMats[0]&&glb.allMats[0].envMap!==env){
      for(const m of glb.allMats){m.envMap=env;m.needsUpdate=true}
    }
    const mode=uniforms.mode.value,show=uniforms.show.value,surge=uniforms.surge.value,rb=uniforms.rainbow.value
    const sp=uniforms.showPulse.value,night=uniforms.weather.value.x,rain=uniforms.weather.value.z,t=uniforms.time.value
    const [pr,pg,pb]=[[0.94,0.95,0.97],[0.14,0.29,0.58],[0.85,0.11,0.09]][d.paint]
    tmpColor.setRGB(pr,pg,pb).lerp(cyberBase,mode*.85)
    if(rb>.01){
      prismCol.setHSL((t*.18)%1,.85,.55)
      tmpColor.lerp(prismCol,rb*.14)
    }
    const addEm=(target,src,k)=>{target.r+=src.r*k;target.g+=src.g*k;target.b+=src.b*k}
    for(const m of glb.paintMats){
      m.color.copy(tmpColor)
      if(!m.emissive)m.emissive=new T.Color()
      m.emissive.setRGB(0,0,0)
      if(mode>.01)addEm(m.emissive,cyberEmissive,mode*(.24+.18*uniforms.beat.value))
      if(surge>.01)addEm(m.emissive,surgeCol,surge*.75)
      if(show>.01)addEm(m.emissive,cyberEmissive,show*sp.z*.32)
      m.emissiveIntensity=1
    }
    for(const m of glb.glassMats){
      if(!m.emissive)m.emissive=new T.Color()
      m.emissive.copy(cyberEmissive)
      m.emissiveIntensity=mode*.35
    }
    const headLevel=1.2+night*1.2+rain*.6+show*sp.z*2.4
    for(const m of glb.headMats)m.emissiveIntensity=headLevel
    for(const m of glb.fogMats)m.emissiveIntensity=.85+night*.9+show*sp.z*1.8
    const brakeLevel=d.braking?3.4:.65
    for(const m of glb.brakeMats)m.emissiveIntensity=Math.max(brakeLevel,show*sp.z*3.2)
    for(const m of glb.tailLeftMats)m.emissiveIntensity=Math.max(brakeLevel,show*sp.x*3.5)
    for(const m of glb.tailRightMats)m.emissiveIntensity=Math.max(brakeLevel,show*sp.y*3.5)
    const blink=Math.sin(t*10)>0?1:0
    const leftInd=show>.01?sp.x*2.6:(d.steer<-.45&&d.speed>2?blink*2.2:0)
    const rightInd=show>.01?sp.y*2.6:(d.steer>.45&&d.speed>2?blink*2.2:0)
    for(const m of glb.indLeftMats)m.emissiveIntensity=leftInd
    for(const m of glb.indRightMats)m.emissiveIntensity=rightInd
  }

  function rollWheels(travel,turn,speed){
    // The inside tire covers a shorter arc. Front tires follow the turn
    // around the same center as the rears, one wheelbase further forward.
    const curvature=travel>0?T.MathUtils.clamp(turn/travel,-.04,.04):0
    for(const wheel of wheels){
      const along=1-wheel.position.x*curvature
      const across=(rearZ-wheel.position.z)*curvature
      wheel.rotation.y=-Math.atan2(across,along)
      const distance=travel*Math.hypot(along,across)
      wheel.rotation.x=(wheel.rotation.x-distance/radius)%(2*Math.PI)
    }
    if(glb&&travel>0){
      for(const axle of glb.axles)axle.rotation.x=(axle.rotation.x-travel/radius)%(2*Math.PI)
    }
    // Fade fine tread at speed to avoid a strobing, backwards-spinning pattern.
    tire.uniforms.treadVisibility.value=1-T.MathUtils.smoothstep(speed,1.5,6)
  }
  return {group,chassis,wheels,rollWheels,loadRealModel,updateVisuals}
}

// Share the vehicle profiles with the smaller background cars.
export function trafficShell(glazing){
  return shell(glazing?canopy:body,36,!glazing)
}
