import * as T from '../vendor/three.module.js'
import {shader} from './material.js'

export const emblem='M0 50 L-6 9 Q-18 8 -24 16 L-29 8 Q-19 3 -5 3 L0 9 L5 3 Q19 3 29 8 L24 16 Q18 8 6 9 Z M-31 6 L-34 1 Q0 -11 34 1 L31 6 Q0 -5 -31 6 Z'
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
  vec3 reflected=textureCube(reflections,r,1.65).rgb;
  vec3 pearl=mix(vec3(.355,.35,.375),vec3(.93,.93,.942),up);
  pearl+=vec3(.241,.129,.061)*light;
  pearl*=.56+.44*smoothstep(.14,.63,y);
  pearl=mix(pearl,reflected,.17+rim*.58);
  // Rear surface coordinates track the pressed metal contours in the model.
  float py=y<.61?594.+(.61-y)*708.:594.-(y-.61)*716.;
  vec2 uv=vec2(.5+localPos.x*.431,1.-py/1024.);
  vec3 detail=texture2D(rearMap,uv).rgb;
  float lamp=step(.39,x)*step(.77,y)*step(y,.994)*smoothstep(.12,.34,detail.r-detail.g);
  float trunk=smoothstep(1.51,1.934,localPos.z)*(1.-smoothstep(1.025,1.064,y));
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
  pearl+=vec3(1.,.82,.46)*highlight*1.8;
  vec3 digital=vec3(.062,.151,.24)+up*vec3(.14,.28,.32);
  digital=mix(digital,bodyPaint*.51,.55*(1.-min(bodyPaint.r,bodyPaint.b)));
  digital+=vec3(.22,.95,1.)*(rim+.46*grid(localPos.y*8.)+.28*grid(localPos.x*9.));
  digital+=vec3(.78,.054,.384)*max(0.,n.x);
  digital=mix(digital,lit,trunk*edges*(1.-white));
  digital+=trunk*lamp*vec3(.91,.051,.34)*(1.+show*sidePulse);
  vec3 finalCol=mix(pearl,digital,styleMix);
  if(surge>.001){
    float wave=exp(-abs(localPos.z-(1.-surge)*5.2+2.4)*2.8);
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
  vec3 col=vec3(.025,.033,.044);
  float y=localPos.y;
  vec2 windowUV=vec2(.5+localPos.x*.368,.778+.226*clamp((y-1.078)*2.88,0.,1.));
  vec3 cabin=texture2D(rearMap,windowUV).rgb;
  float rear=smoothstep(.57,1.19,localPos.z)*(1.-smoothstep(.551,.614,abs(localPos.x)));
  col+=rear*cabin*.234;
  col+=environment*(.36+.45*f);
  col+=vec3(.78,.53,.25)*pow(max(0.,dot(r,sun)),96.);
  col*=.53+.47*smoothstep(1.08,1.11,y);
  // Trim follows the cabin surface instead of separate raised rails.
  float curve=smoothstep(1.37,1.445,y);
  float edge=coord.x-.664-.158*curve+.061*(1.-smoothstep(1.078,1.14,y));
  float sheet=smoothstep(.0,.014,edge)*(1.-smoothstep(.922,.945,coord.x));
  float seal=1.-smoothstep(.0,.024,abs(edge+.014));
  float roof=1.-smoothstep(1.43,1.446,y);
  vec3 pillar=mix(vec3(.635,.639,.67),vec3(1.,.965,.93),max(n.y,0.));
  pillar=mix(pillar,environment,.123+.37*f);
  pillar+=vec3(.27,.12,.06)*max(dot(n,sun),0.);
  col=mix(col,vec3(.042,.043,.053),seal*roof);
  col=mix(col,pillar,sheet*roof);
  vec3 net=vec3(.012,.043,.097)+cyan*(f*.74+sheet*roof*.53);
  gl_FragColor=vec4(mix(col,net,styleMix),1.);
}`,{layer:'vehicle'})
const radius=.344, halfTrack=.8, frontZ=-1.415, rearZ=1.419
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
const dark=new T.MeshBasicMaterial({color:0x101216})
const metal=new T.MeshBasicMaterial({color:0x737880})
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

// Each profile specifies height, half width, front and rear extents and corner exponent.
const body=[
  [.157,.774,-1.98,1.97,5],[.21,.821,-2.226,2.106,5],[.265,.878,-2.266,2.211,5],
  [.31,.906,-2.311,2.247,5],[.381,.94,-2.34,2.285,5],[.47,.96,-2.35,2.337,5],
  [.532,.966,-2.341,2.345,5],[.568,.966,-2.33,2.335,5],[.604,.96,-2.321,2.308,5],
  [.632,.956,-2.316,2.317,5],[.69,.959,-2.306,2.315,5],[.805,.963,-2.26,2.33,5],
  [.88,.955,-2.18,2.34,5],[.94,.94,-2.025,2.333,5],[.98,.92,-1.828,2.331,5],
  [1.012,.887,-1.437,2.35,5],[1.035,.87,-1.321,2.344,5],[1.052,.842,-1.245,2.259,5],
  [1.075,.812,-1.206,1.92,4],[1.091,.794,-1.19,1.82,4]
]
const canopy=[
  [.945,.885,-1.389,1.99,4],[1.064,.812,-1.23,1.94,4],[1.138,.789,-1.07,1.68,4],
  [1.241,.75,-.84,1.365,4],[1.337,.707,-.604,1.027,4],[1.398,.677,-.437,.747,4],
  [1.431,.637,-.28,.563,4],[1.447,.564,-.142,.423,4],[1.452,.411,-.03,.29,4],
  [1.453,.01,.115,.125,4]
]
function section([y,w,front,rear,e],a){
  const power=t=>Math.sign(t)*Math.pow(Math.abs(t),2/e)
  return [w*power(Math.sin(a)),y,(front+rear+(rear-front)*power(Math.cos(a)))/2]
}
function shell(rows,steps=144){
  const v=[],ids=[],uv=[]
  rows.forEach((row,i)=>{
    for(let j=0;j<steps;j++){
      const angle=j*2*Math.PI/steps
      v.push(...section(row,angle))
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
  mesh(shell(body),paint)
  mesh(shell(canopy),glass)
  function groundPlane(x,y,z,w,h,material){
    const plane=plate(x,y,z,w,h,material)
    plane.rotation.x=-Math.PI/2
    group.add(plane)
  }
  groundPlane(0,.014,0,3.02,5.96,shadow)
  groundPlane(.33,.011,.91,2.88,5.67,shadow)
  for(const s of [-1,1]){
    for(const z of [frontZ,rearZ]){
      // Mount once along X. Local X rolls inside the steering rotation around Y.
      const wheel=new T.Group()
      wheel.position.set(s*halfTrack,radius,z)
      wheel.rotation.order='YXZ'
      group.add(wheel)
      wheels.push(wheel)
      const rubber=new T.Mesh(new T.CylinderGeometry(radius,radius,.235,80),tire)
      const rim=new T.Mesh(new T.CylinderGeometry(.266,.266,.015,48),dark)
      const ring=new T.Mesh(new T.TorusGeometry(.244,.009,8,48),metal)
      rubber.rotation.z=rim.rotation.z=Math.PI/2
      rim.position.x=s*.111
      ring.position.x=s*.12
      ring.rotation.y=Math.PI/2
      wheel.add(rubber,rim,ring)
      const arch=[]
      for(let j=0;j<=24;j++){
        const a=j/24*Math.PI
        arch.push([s*(.916+Math.sin(a)*.027),.316+Math.sin(a)*.388,z+Math.cos(a)*.398])
      }
      tube(arch,.014,dark)
    }
    tube([[s*.802,1.02,-.84],[s*.925,1.056,-.86],[s*1.017,1.096,-.874]],.035,dark)
    const mirror=mesh(new T.SphereGeometry(1,32,12),paint,s*1.035,1.112,-.895)
    mirror.scale.set(.139,.064,.099)
    const back=mesh(new T.SphereGeometry(1,24,12),dark,s*1.035,1.101,-.853)
    back.scale.set(.133,.059,.073)
    plate(s*.638,.902,2.38,.84,.34,glare)
    groundPlane(s*.66,.023,2.55,1.11,1.6,glare)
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
    // Fade fine tread at speed to avoid a strobing, backwards-spinning pattern.
    tire.uniforms.treadVisibility.value=1-T.MathUtils.smoothstep(speed,1.5,6)
  }
  return {group,chassis,wheels,rollWheels}
}

// Share the vehicle profiles with the smaller background cars.
export function trafficShell(glazing){
  return shell(glazing?canopy:body,36)
}
