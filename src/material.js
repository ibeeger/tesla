import * as T from '../vendor/three.module.js'
export const uniforms={
  carCenter:{value:new T.Vector3()},carForward:{value:new T.Vector3(0,0,-1)},
  sourceStyle:{value:0},weather:{value:new T.Vector4()},beat:{value:0},bodyPaint:{value:new T.Vector3(1,1,1)},
  streaks:{value:0},lightning:{value:0},
  surge:{value:0},rainbow:{value:0},laneCenter:{value:2.05},show:{value:0},showPulse:{value:new T.Vector3()},stagePos:{value:0},
  coastMap:{value:null},asphaltMap:{value:null},rockMap:{value:null},
  treesMap:{value:null},rearMap:{value:null},interiorMap:{value:null},reflections:{value:null},
  sun:{value:new T.Vector3(-.359,.099,-.928).normalize()},mode:{value:0},time:{value:0},brake:{value:0}}
export const shared=`
uniform float mode,time,brake,sourceStyle;
uniform vec4 weather;
uniform float beat,streaks,lightning,surge,rainbow,laneCenter,show,stagePos;
uniform vec3 showPulse;
uniform vec3 bodyPaint;
uniform vec3 carCenter,carForward;
float styleMix;
varying vec3 world,localPos,norm;
varying vec2 coord;
varying vec3 tint;
uniform vec3 sun;
uniform sampler2D coastMap,asphaltMap,rockMap,treesMap,rearMap;
uniform samplerCube reflections;
const vec3 cyan=vec3(.12,.84,1.);
float hash(vec2 p){
  vec3 v=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  v+=dot(v,v.yzx+33.33);
  return fract((v.x+v.y)*v.z);
}
float noise(vec2 p){
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float fbm(vec2 p){
  float a=.5,r=0.;
  for(int i=0;i<5;i++){r+=a*noise(p);p=mat2(1.68,-1.2,1.2,1.68)*p+14.36;a*=.51;}
  return r;
}
float line(float x,float w){
  float f=max(fwidth(x),.0001);
  return 1.-smoothstep(w-f*.5,w+f*.5,abs(x));
}
float grid(float x){
  float f=max(fwidth(x),.0001);
  return (1.-smoothstep(.0,f*1.25,abs(fract(x+.5)-.5)))*(1.-smoothstep(.16,.6,f));
}
vec3 fogged(vec3 col){
  float d=length(world-cameraPosition);
  vec3 haze=mix(vec3(.614,.567,.553),vec3(.055,.135,.29),styleMix);
  haze=mix(haze,vec3(.12,.155,.255),weather.x*(1.-styleMix));
  haze=mix(haze,vec3(.49,.54,.58),weather.y*(1.-styleMix));
  haze=mix(haze,vec3(.055,.044,.144),weather.w);
  return mix(col,haze,1.-exp(-max(d-14.,0.)*(.0031+.008*weather.y+.002*weather.x)));
}
`
// The mesh follows each surface. Stagger the material blend independently of
// the line animation so the leading threads appear over the outgoing style.
const gridLayers={
  cabin:`
    cell=vec2(world.x,world.y-world.z*.38)*24.;
    delay=.021+.067*length(world.xy)+.028*noise(world.xy*5.);
    brightness=.8;
  `,
  vehicle:`
    vec3 fromCenter=world-carCenter;
    cell=vec2(localPos.x*9.,localPos.y*8.-localPos.z*3.);
    delay=.018*length(fromCenter)+.037*noise(localPos.xy*3.4);
    brightness=1.;
  `,
  road:`
    cell=coord*2.;
    brightness=.84;
  `,
  terrain:`
    cell=vec2(world.x*.86+world.z*.54,world.y-.42*world.z)*1.58;
    brightness=.65;
  `,
  sky:`
    vec3 ray=normalize(world-cameraPosition);
    vec2 angles=vec2(atan(ray.x,-ray.z),asin(clamp(ray.y,-1.,1.)));
    cell=angles*vec2(22.,23.);
    float offAxis=1.-dot(ray,carForward);
    delay=.317+.28*abs(angles.y)+.16*offAxis+.098*noise(angles*6.);
    brightness=.49;
  `
}
function transition(layer){
  const landscape=layer==='road'||layer==='terrain'
  return `
void main(){
  styleMix=mode;
  bool changing=mode>0. && mode<1.;
  vec2 cell=vec2(0.);
  float brightness=0., age=0.;
  if(changing){
    float delay;
    ${gridLayers[layer]}
    ${landscape?`
    vec3 relative=world-carCenter;
    float distanceDelay=log2(1.+length(relative)*.37);
    delay=.096+.057*distanceDelay+.067*noise(relative.xz*.45+relative.y*.31);
    `:''}
    age=abs(mode-sourceStyle)-min(.55,delay);
    float fade=smoothstep(.065,.44,age);
    styleMix=mix(sourceStyle,1.-sourceStyle,fade);
  }
  surface();
  if(changing){
    // Grow short segments from the junctions, then let the new material take over.
    vec2 edge=abs(fract(cell+.5)-.5);
    vec2 width=max(fwidth(cell),vec2(.0001));
    vec2 trace=(1.-smoothstep(vec2(.0),width*1.1,edge))*
               (1.-smoothstep(vec2(.17),vec2(.55),width));
    float spread=smoothstep(.0,.19,age);
    vec2 segments=trace*(1.-smoothstep(vec2(.55*spread-.09),vec2(.55*spread+.05),edge.yx));
    float junction=trace.x*trace.y;
    float strength=smoothstep(.0,.092,age)*(1.-smoothstep(.176,.425,age));
    float mesh=max(segments.x,segments.y);
    vec3 light=mix(vec3(.20,.90,1.),vec3(1.,.80,.49),sourceStyle);
    float intensity=strength*brightness;
    gl_FragColor.rgb*=1.-.17*intensity;
    gl_FragColor.rgb=mix(gl_FragColor.rgb,light,mesh*intensity*.84);
    gl_FragColor.rgb+=intensity*(.43*mesh*light+vec3(.52)*junction);
  }
  ${layer==='sky'?'gl_FragColor.rgb=drawSun(gl_FragColor.rgb);':''}
}
`
}
export function shader(body,{layer='terrain',...params}={},vertexTransform='world=(m*vec4(position,1.)).xyz;'){
  return new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{...uniforms},
    vertexShader:`
      varying vec3 world,localPos,norm,tint;
      varying vec2 coord;
      void main(){
        tint=vec3(1.);
        localPos=position;
        coord=uv;
        mat4 m=modelMatrix;
        #ifdef USE_INSTANCING
          m=m*instanceMatrix;
        #endif
        #ifdef USE_INSTANCING_COLOR
          tint=instanceColor;
        #endif
        #ifdef USE_COLOR
          tint=color.rgb;
        #endif
        ${vertexTransform}
        norm=normalize(mat3(m)*normal);
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    // Shadows and tail light flares are transparent quads, not mesh surfaces.
    fragmentShader:shared+body+(params.transparent?'void main(){surface();}':transition(layer)),
    ...params
  })
}
export const skyMaterial=shader(`
// The photograph fixes the sun's elevation. Both styles share its direction.
const float sunElevation=.035;
vec3 sunDirection(){
  vec2 bearing=normalize(sun.xz)*cos(sunElevation);
  return vec3(bearing.x,sin(sunElevation),bearing.y);
}

// Composite one solid disc after both skies and the grid. Only the appearance
// changes over time, including when the driver reverses a transition.
vec3 drawSun(vec3 sky){
  vec3 ray=normalize(world-cameraPosition);
  vec3 center=sunDirection();
  float change=smoothstep(.42,.86,abs(mode-sourceStyle));
  float phase=mix(sourceStyle,1.-sourceStyle,change);
  float radius=mix(.011,.033,phase);
  float d=distance(ray,center);
  float aa=max(fwidth(d),.00025);
  float coverage=1.-smoothstep(radius-aa*.65,radius+aa*.65,d);
  float h=(ray.y-center.y)/radius;
  vec3 sunset=vec3(1.,.997,.913);
  vec3 neon=mix(vec3(1.,.12,.5),vec3(1.,.84,.33),smoothstep(-.93,1.,h));
  float band=abs(fract(h*5.+.5)-.5);
  float stripes=(1.-smoothstep(.06,.22,band))*smoothstep(.06,.27,-h);
  neon=mix(neon,vec3(.49,.055,.265),stripes);
  vec3 color=mix(sunset,neon,phase);
  sky+=vec3(.38,.092,.055)*phase*exp(-max(0.,d-radius)*37.);
  return mix(sky,color,coverage);
}
vec3 pacific(vec3 r,float delta){
  // Cylindrical projection calibrated against the horizon and sun in the panorama.
  float altitude=asin(clamp(r.y,-1.,1.));
  float u=.296+delta*.495;
  if(u<.1)u=.1*exp((u-.1)*10.);
  if(u>.9)u=1.-.1*exp(-10.*(u-.9));
  float v=.419+altitude*1.29;
  vec2 uv=vec2(u,v);
  float water=smoothstep(.002,.045,-altitude);
  // Subtle wave motion in the water, never on the mountain silhouettes.
  vec2 w=vec2(delta*32.,altitude*270.);
  float ripple=noise(w+vec2(time*.34,time*.48))- .5;
  float seaMask=water*(1.-smoothstep(.49,.77,u));
  uv+=vec2(.00085,.0022)*ripple*seaMask;
  vec3 sky=texture2D(coastMap,uv).rgb;
  sky=mix(sky,vec3(.29,.45,.59),smoothstep(.96,1.68,v));
  sky=mix(sky,vec3(.10,.20,.26),1.-smoothstep(-.25,.045,v));
  float streak=exp(-abs(delta)*20.)*seaMask;
  sky+=vec3(1.,.71,.31)*streak*max(0.,ripple-.18)*.44;
  float glow=length(vec2(delta,altitude-sunElevation));
  sky+=vec3(1.,.66,.27)*(.065*exp(-glow*6.)+.38*exp(-glow*63.));
  return sky;
}
vec3 skyWonders(vec3 r,float angle){
  vec3 add=vec3(0.);
  if(r.y>.06){
    // Periodic shooting stars streaking across clear/night/digital skies.
    float clearSky=(1.-weather.y*.9);
    for(int m=0;m<2;m++){
      float id=float(m);
      float period=7.5+id*4.3;
      float slot=floor((time+id*3.1)/period);
      float life=fract((time+id*3.1)/period);
      if(life<.26){
        float p=life/.26;
        float startA=(hash(vec2(slot,id+1.7))-.5)*1.5;
        float startY=.22+hash(vec2(slot+3.1,id))*.32;
        vec2 head=vec2(startA+p*.42*(id>.5?-1.:1.),startY-p*.19);
        vec2 dir=normalize(vec2(.42*(id>.5?-1.:1.),-.19));
        vec2 rel=vec2(angle,r.y)-head;
        float along=dot(rel,-dir);
        float perp=abs(dot(rel,vec2(-dir.y,dir.x)));
        float tail=smoothstep(0.,.012,along)*(1.-smoothstep(.012,.14,along));
        float core=exp(-perp*620.)*tail*sin(p*3.14159);
        add+=vec3(1.,.95,.85)*core*1.65*clearSky*(.55+.45*max(weather.x,styleMix));
      }
    }
    // Shimmering aurora curtains on the sea bridge, night sections, or digital sky.
    float bridge=smoothstep(8900.,9300.,stagePos)*(1.-smoothstep(11800.,12200.,stagePos));
    float auroraAmt=max(bridge*.72,max(weather.x*.75,styleMix*.65))*(1.-weather.y*.85);
    if(auroraAmt>.01){
      float wave=sin(angle*3.2+time*.28)*.08+sin(angle*6.8-time*.41)*.04;
      float band=exp(-abs(r.y-.27-wave)*14.);
      float rays=.55+.45*sin(angle*34.+noise(vec2(angle*7.,time*.35))*6.);
      vec3 aCol=mix(vec3(.08,.95,.68),vec3(.58,.24,1.),smoothstep(.16,.44,r.y-wave));
      add+=aCol*band*rays*auroraAmt*(.32+.14*beat);
    }
    // Celebratory distant ocean fireworks over the sea bridge.
    if(bridge>.05){
      for(int f=0;f<2;f++){
        float fi=float(f);
        float cycle=4.4+fi*1.9;
        float slot=floor((time+fi*2.2)/cycle);
        float age=fract((time+fi*2.2)/cycle);
        if(age<.55){
          float p=age/.55;
          vec2 center=vec2((hash(vec2(slot,fi+9.2))-.5)*1.25,.14+hash(vec2(slot+4.,fi))*.16);
          vec2 delta=vec2(angle,r.y)-center;
          float dist=length(delta);
          float rad=p*.078;
          float sparks=pow(.5+.5*cos(atan(delta.y,delta.x)*18.+fi*2.),6.);
          float ring=exp(-abs(dist-rad)*160.)*(.35+.65*sparks);
          float flash=exp(-dist*70.)*(1.-p)*(1.-p);
          vec3 fCol=mix(vec3(1.,.78,.28),mix(cyan,vec3(1.,.24,.66),fi),hash(vec2(slot,fi+2.)));
          add+=fCol*(ring*(1.-p)+flash*.8)*bridge*1.35;
        }
      }
    }
  }
  return add;
}
void surface(){
  vec3 r=normalize(world-cameraPosition);
  float angle=atan(r.x,-r.z);
  float sunAngle=atan(sun.x,-sun.z);
  vec3 c=pacific(r,angle-sunAngle);
  vec3 twilight=mix(vec3(.265,.21,.342),vec3(.023,.046,.112),smoothstep(-.08,.32,r.y));
  twilight+=c*vec3(.23,.172,.26);
  c=mix(c,twilight,weather.x);
  c=mix(c,vec3(.515,.565,.62)+.1*c,weather.y*.86);
  if(lightning>0.){
    float bolt=angle-.19+.14*r.y+.041*(noise(vec2(41.*r.y,10.))-.5)+.013*(noise(vec2(135.*r.y,4.))-.5);
    c+=vec3(.68,.77,1.)*lightning*(.16+.22*exp(-abs(bolt)*16.)+line(bolt,.002)*step(.04,r.y));
  }
  vec3 wonders=skyWonders(r,angle);
  c+=wonders;
  if(styleMix==0.){gl_FragColor=vec4(c,1.);return;}
  float sd=distance(r,sunDirection());
  vec3 digi=mix(vec3(.56,.14,.53),vec3(.021,.041,.13),smoothstep(-.04,.3,r.y));
  digi+=vec3(.21,.046,.14)*exp(-sd*4.);
  digi+=step(.998,hash(floor(vec2(angle,r.y)*530.)))*smoothstep(.1,.42,r.y)*.68;
  digi+=wonders;
  if(r.y<0.){
    vec2 sea=cameraPosition.xz-r.xz*(cameraPosition.y+25.)/min(-.0001,r.y);
    vec2 w=sea*vec2(.56,5.);
    float wave=noise(w+time*.66)*.55+noise(w*2.4-time*.51)*.32+noise(w*.24)*.22;
    float sparkle=pow(max(0.,1.-abs(angle-sunAngle)),16.)*smoothstep(.27,.8,wave);
    digi=vec3(.025,.07,.2)+vec3(.15,.27,.6)*max(grid(sea.x*.055),grid(sea.y*.055));
    digi+=sparkle*vec3(.87,.08,.55);
  }
  for(int j=0;j<4;j++){
    float i=float(j);
    float k=angle+i*.21;
    float height=.026-.016*i+.21*smoothstep(-.48,.43,k-.36*i)+
      (.12+.027*i)*(fbm(vec2(angle*6.+i*8.,i*9.))-.48);
    height-=.09*exp(-pow(abs(angle-sunAngle)*5.,2.));
    if(r.y<height && r.y>-.008-i*.012)
      digi=vec3(.13,.069,.27)-i*.023+vec3(.32,.12,.42)*line(r.y-height,.001);
  }
  gl_FragColor=vec4(mix(c,digi,styleMix),1.);
}`,{layer:'sky',depthWrite:false,side:T.BackSide})
export const asphalt=shader(`
void surface(){
  vec2 p=coord;
  float x=abs(p.x);
  float d=length(world-cameraPosition);
  vec3 r=normalize(world-cameraPosition);
  vec3 t=texture2D(asphaltMap,p*.235).rgb;
  vec3 grain=texture2D(asphaltMap,mat2(.39,.92,-.92,.39)*p*.72).rgb;
  float aggregate=dot(t,vec3(.27,.57,.16));
  float flecks=dot(grain,vec3(.33));
  float track=1.-smoothstep(.08,.53,abs(abs(x-2.05)-.79));
  float streak=noise(p*vec2(7.,.12))*.033+noise(p*vec2(22.,.31))*.018;
  float base=.208+(aggregate-.36)*.87+(flecks-.36)*.39+streak-track*.032;
  float patchValue=fbm(p*vec2(.43,.17));
  base*=.82+.32*patchValue;
  vec3 color=vec3(.94,.987,1.073)*max(.057,base);
  // Scattered warm light on the mineral aggregate, along with cooler skylight.
  vec3 mirror=reflect(r,vec3(0,1,0));
  float alignment=max(dot(mirror,sun),0.);
  float sheen=pow(alignment,17.);
  float spec=pow(alignment,83.)*(.42+1.11*flecks);
  color+=vec3(.31,.168,.073)*(sheen*(aggregate+.11)+spec);
  color+=vec3(.092,.104,.143)*pow(1.-abs(r.y),5.);
  float shoulder=smoothstep(4.23,5.13,x+.14*(aggregate-.36));
  color=mix(color,texture2D(rockMap,p*.69).rgb*vec3(.74,.64,.54),shoulder*.87);
  float yellow=line(abs(p.x+4.1)-.126,.061);
  float white=max(line(p.x-4.08,.083),line(p.x+8.2,.083));
  white=max(white,line(p.x,.075)*line(mod(p.y,10.)-2.,2.));
  float wear=smoothstep(.14,.37,aggregate+.53*(flecks-.34)+.075*patchValue);
  vec3 paint=mix(vec3(.93,.673,.216),vec3(.89,.87,.81),white);
  color=mix(color,paint*(.62+.74*aggregate),wear*max(white,yellow));
  float stud=line(p.x+4.1,.045)*line(mod(p.y+3.,6.)-3.,.07);
  color+=stud*vec3(1.,.88,.5);
  color*=1.-smoothstep(6.5,7.3,abs(p.x+2.05))*.46;
  color+=vec3((hash(floor(p*231.))-.5)*.044*(1.-smoothstep(5.,17.,d)));
  // Evaluate the sun ray in the local road frame even as the road turns.
  vec2 side=normalize(dFdx(world.xz)*dFdy(p.y)-dFdy(world.xz)*dFdx(p.y));
  if(side.x<0.)side=-side;
  float across=p.x+9.1;
  float incidence=-dot(sun.xz,side);
  float advance=dot(sun.xz,vec2(side.y,-side.x));
  float travel=across/max(.001,incidence);
  float y=travel*.116;
  float penumbra=.012+travel*.009;
  float beam=1.-smoothstep(.105,.105+penumbra,abs(y-.59));
  float post=(1.-smoothstep(.069,.069+penumbra*1.5,abs(mod(p.y+2.+travel*advance,4.)-2.)))*(1.-smoothstep(.75,.85,y));
  float shade=max(beam,post)*smoothstep(.055,.19,incidence)*step(.0,across);
  color=mix(color,color*vec3(.742,.783,.854)-vec3(.089,.044,.01)*sheen,shade);
  vec3 dark=vec3(.022,.05,.117)+vec3(.07,.21,.31)*max(grid(p.x*.5),grid(p.y*.5));
  dark+=cyan*(white+exp(-abs(abs(p.x+2.05)-6.15)*6.)*.48)+vec3(.99,.12,.58)*(yellow+exp(-abs(p.x+4.1)*3.)*.43);
  dark+=vec3(.12,.017,.099)*sheen;
  float stage=mod(p.y,18000.);
  float tunnel=smoothstep(5980.,6015.,stage)*(1.-smoothstep(8980.,9020.,stage));
  float night=max(tunnel,weather.x);
  float canopy=noise(world.xz*.32)+.32*noise(world.xz*1.7);
  float forest=smoothstep(3000.,3100.,stage)*(1.-smoothstep(5800.,6000.,stage));
  color*=1.-.5*forest*smoothstep(.45,.81,canopy);
  color*=1.-.62*night;
  vec2 rel=world.xz-carCenter.xz;
  float advanceCar=dot(rel,carForward.xz);
  float beamWidth=abs(dot(rel,vec2(-carForward.z,carForward.x)));
  float beams=smoothstep(1.7,4.,advanceCar)*(1.-smoothstep(6.,36.,advanceCar))*
    (1.-smoothstep(1.3,3.2+advanceCar*.14,beamWidth));
  float headGlow=max(max(night,weather.z),show*showPulse.z*1.35);
  vec3 beamColor=mix(vec3(.86,.9,1.),vec3(.35,.95,1.),show*.55);
  color+=beamColor*beams*(.12+.28*aggregate)*headGlow;
  dark+=beamColor*beams*.38*show*showPulse.z;
  float lamp=pow(.5+.5*cos(p.y*.785398),3.);
  color+=tunnel*vec3(.15,.108,.064)*(.35+lamp);
  color+=weather.z*vec3(.19,.26,.33)*(sheen+.26*grain.r);
  color+=weather.x*vec3(.26,.204,.15)*lamp*smoothstep(2.,7.,abs(p.x+2.05));
  dark+=cyan*beat*.22*max(grid(p.y*.5),grid(p.x*.5));
  float tail=smoothstep(1.3,2.4,-advanceCar)*(1.-smoothstep(3.,9.,-advanceCar));
  dark+=vec3(1.,.035,.374)*streaks*tail*exp(-abs(beamWidth-.71)*11.);
  dark+=weather.w*vec3(.47,.12,.56)*grid(p.y*1.5+time*3.);
  float pad=mod(p.y,1500.)-1020.;
  if(pad>0.&&pad<60.&&abs(p.x-2.05)<1.65){
    vec3 charge=vec3(.07,.91,.62)*(.19+.54*line(abs(p.x-2.05)-1.56,.07)+.45*line(mod(pad-abs(p.x-2.05)*.54,5.)-2.5,.14));
    color+=charge;
    dark+=charge;
  }
  vec3 roadCol=mix(color,dark,styleMix);
  if(rainbow>.001){
    // Official Tesla Rainbow Road: 6 parallel longitudinal color bands inside
    // the active driving lane, framed by glowing Autopilot blue lane edges.
    float relX=p.x-laneCenter;
    float halfW=1.94;
    float u=(relX+halfW)/(2.*halfW);
    float inLane=smoothstep(-.015,.015,u)*(1.-smoothstep(.985,1.015,u));
    float band=clamp(u,0.,.999)*6.;
    float idx=floor(band);
    float f=fract(band);
    vec3 c0=vec3(1.,.12,.16);
    vec3 c1=vec3(1.,.54,.02);
    vec3 c2=vec3(1.,.90,.05);
    vec3 c3=vec3(.08,.85,.30);
    vec3 c4=vec3(.09,.56,1.);
    vec3 c5=vec3(.62,.20,1.);
    vec3 stripe=idx<.5?mix(c0,c1,smoothstep(.88,1.,f)):
                idx<1.5?mix(c1,c2,smoothstep(.88,1.,f)):
                idx<2.5?mix(c2,c3,smoothstep(.88,1.,f)):
                idx<3.5?mix(c3,c4,smoothstep(.88,1.,f)):
                idx<4.5?mix(c4,c5,smoothstep(.88,1.,f)):c5;
    float flow=.88+.14*sin(p.y*.55-time*11.)+.1*beat;
    float sparkle=smoothstep(.92,.995,hash(floor(vec2(p.x*6.,p.y*2.-time*8.))));
    float apBorder=line(abs(relX)-halfW,.085);
    float apGlow=exp(-abs(abs(relX)-halfW)*5.5);
    vec3 rb=stripe*flow+vec3(1.,.98,.92)*sparkle*.42;
    roadCol=mix(roadCol,rb,rainbow*inLane*.9);
    roadCol+=vec3(.18,.64,1.)*(apBorder*.95+apGlow*.35)*rainbow;
    // Soft rainbow bounce light onto the adjacent shoulder/lane.
    float spill=exp(-max(0.,abs(relX)-halfW)*1.6)*(1.-inLane);
    roadCol+=mix(c0,c5,step(0.,relX))*spill*.14*rainbow;
  }
  gl_FragColor=vec4(fogged(roadCol),1.);
}`,{layer:'road'})
