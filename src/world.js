import * as T from '../vendor/three.module.js'
import {point,heading} from './drive.js'
import {shader,asphalt,skyMaterial} from './material.js'
import {section} from './journey.js'
import {architecture,hiddenTile} from './scenery.js'

const rocky=shader(`
void surface(){
  vec3 n=normalize(norm);
  if(n.y<0.)n=-n;
  vec2 p=world.zy+world.x*vec2(.21,.71);
  vec2 uv=p*.19;
  float broken=noise(uv*2.);
  vec3 stone=texture2D(rockMap,uv+.035*broken).rgb;
  vec3 chips=texture2D(rockMap,p*.54).rgb;
  float sunward=max(dot(n,sun),0.);
  vec3 color=mix(stone,chips,.23)*(.57+.42*broken);
  color*=vec3(.49,.54,.64)+vec3(.98,.712,.46)*sunward;
  float scrub=smoothstep(.47,.74,noise(world.xz*.71)+.16*chips.g)*smoothstep(.59,.944,n.y);
  color=mix(color,color*vec3(.53,.609,.32),scrub);
  float shade=fbm(world.xz*.25+world.y*.26);
  color*=.61+.51*smoothstep(.301,.64,shade);
  color*=.69+.31*smoothstep(.0,.51,world.y);
  float trace=max(grid(coord.x*.54),grid(coord.y*.35));
  vec3 digital=vec3(.027,.057,.139)+vec3(.05,.53,.83)*(trace*.78+.18*sunward);
  gl_FragColor=vec4(fogged(mix(color,digital,styleMix)),1.);
}`)
// Turn foliage around each trunk axis while keeping its roots planted.
const tree=shader(`
void surface(){
  float species=floor(tint.r);
  float u=coord.x;
  if(species<.5&&u>.889&&coord.y<.47)discard;
  if(species==1.&&u<.203&&coord.y>.475)discard;
  vec4 sampleTree=texture2D(treesMap,vec2(fract(tint.r)+u*tint.g,coord.y));
  if(sampleTree.a<.41)discard;
  vec3 col=sampleTree.rgb*tint.b*vec3(.95,.941,.926);
  col*=.55+.5*smoothstep(.01,.47,coord.y);
  col+=vec3(.038,.05,.074)*(.9-col.g);
  vec3 neon=vec3(.018,.061,.112)+cyan*(.9*col.g+.25*(1.-sampleTree.a));
  gl_FragColor=vec4(fogged(mix(col,neon,styleMix)),1.);
}`,{vertexColors:true},`
  vec2 toward=normalize(cameraPosition.xz-position.xz);
  world=position+vec3(toward.y,0.,-toward.x)*normal.x;
`)
const leaf=shader(`
void surface(){
  vec3 color=tint*(.58+.52*abs(dot(norm,sun)))+vec3(.098,.048,.013)*max(norm.x*-1.,0.);
  float edge=pow(1.-abs(dot(normalize(norm),normalize(cameraPosition-world))),3.);
  vec3 digital=vec3(.02,.105,.2)+vec3(.06,.64,.91)*(edge*.56+.11*grid(world.y*3.));
  gl_FragColor=vec4(fogged(mix(color,digital,styleMix)),1.);
}`,{vertexColors:true})
const rail=shader(`
void surface(){
  vec3 n=normalize(norm);
  float shine=pow(max(0.,dot(sun,reflect(normalize(world-cameraPosition),n))),5.);
  vec3 col=vec3(.375,.377,.382)+n.y*.27+shine*vec3(.64,.419,.21);
  col*=.78+.19*noise(world.zy*vec2(13.,93.))+.22*noise(world.zy*vec2(.75,3.));
  col+=.09*line(world.y-.717,.006);
  col*=1.-.34*line(mod(coord.y,4.)-.1,.015);
  col*=1.-.63*line(mod(coord.y,4.)-.2,.026)*line(world.y-.578,.021);
  col*=.75+.25*smoothstep(.12,.73,world.y);
  vec3 neon=vec3(.025,.09,.2)+cyan*(.14+.9*smoothstep(.692,.72,world.y)+.8*line(world.y-.5,.014));
  gl_FragColor=vec4(fogged(mix(col,neon,styleMix)),1.);
}`)
const marker=shader(`void surface(){gl_FragColor=vec4(fogged(mix(vec3(1.,.58,.125),cyan,styleMix)),1.);}`)
const sign=shader(`
void surface(){
  vec2 q=coord-.5;
  float arrow=step(abs(q.x-.132+abs(q.y)*.8),.14)*step(abs(q.y),.437);
  float border=step(.462,max(abs(q.x),abs(q.y)));
  vec3 col=mix(vec3(.967,.667,.156),cyan,styleMix)*(1.-.94*max(arrow,border));
  gl_FragColor=vec4(fogged(col),1.);
}`)
function seeded(n){
  return ()=>{n=(Math.imul(1664525,n)+1013904223)>>>0;return n/4294967296}
}
function geometry(vertices,uv,indices,colors){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  if(uv) g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  if(colors)g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  if(indices)g.setIndex(indices)
  g.computeVertexNormals()
  return g
}
function strip(parent,start,step,count,profile,mat){
  const v=[],u=[],ids=[]
  for(let i=0;i<=count;i++){
    const s=start+i*step,row=profile(s)
    row.forEach(([x,y,k=x],j)=>{
      const a=v.length/3,b=a-row.length
      v.push(...point(s,x,y))
      u.push(k,s)
      if(i&&j)ids.push(b-1,b,a,a,a-1,b-1)
    })
  }
  parent.add(new T.Mesh(geometry(v,u,ids),mat))
}
function forest(group,items){
  const v=[],uv=[],colors=[],ids=[],axis=[]
  for(const [s,x,y,h,k,brightness] of items){
    const [left,width,ratio]=[[.001,.395,.599],[.342,.343,.515],[.693,.306,.465]][k]
    const i=v.length/3
    for(const [u,t] of [[0,0],[1,0],[1,1],[0,1]]){
      v.push(...point(s,x,y+h*t))
      axis.push((u-.5)*h*ratio,0,1)
      uv.push(u,t)
      colors.push(k+left,width,brightness)
    }
    ids.push(i,i+1,i+2,i,i+2,i+3)
  }
  const g=geometry(v,uv,ids,colors)
  g.setAttribute('normal',new T.Float32BufferAttribute(axis,3))
  g.computeBoundingSphere()
  g.boundingSphere.radius+=7
  group.add(new T.Mesh(g,tree))
}
const box=new T.BoxGeometry(),board=new T.PlaneGeometry()
function batch(group,geo,mat,items){
  const mesh=new T.InstancedMesh(geo,mat,items.length)
  const obj=new T.Object3D()
  items.forEach(([s,x,y,w,h,z,rot=-heading(s)],i)=>{
    obj.position.set(...point(s,x,y))
    obj.scale.set(w,h,z)
    obj.rotation.y=rot
    obj.updateMatrix()
    mesh.setMatrixAt(i,obj.matrix)
  })
  group.add(mesh)
}
const len=60
function tile(id,hidden){
  const start=id*len,group=new T.Group(),rand=seeded(12032+id*14721)
  group.userData.hiddenRoute=hidden
  const stage=section(start)
  strip(group,start,1,len,()=>[[-9.81,0],[-8.6,0],[-6.15,0],[-4.5,0],[-3,0],[-2,0],[-1,0],[0,0],[1,0],[2,0],[3,0],[4.5,0],[5.74,0]],asphalt)
  architecture(group,start,len,rand,strip,hidden)
  if(hidden||stage>=2)return group
  const height=(s,x)=>{
    const ridge=.74+.29*Math.sin(s*.048+.86)+.18*Math.sin(.19*s)
    return Math.max(0,x-5.4)*ridge*(.66+.18*Math.cos(x*.7+s*.2))
  }
  for(const side of [1,-1]){
    strip(group,start,1,len,s=>{
      const row=[[side>0?5.45:-9.55,-.026,0]]
      for(let j=1;j<=25;j++){
        const x=5.3+j*.48+.026*j*j
        const k=Math.sin(s*78.26+j*14.13)*Math.cos(j*51.7-s*9.53)
        const h=side>0||stage===1?height(s,x)+k*Math.min(j*.13,1.82):Math.min(-.1,-(x-5.36)*1.08+k*.36)
        row.push([side>0?x:-4.1-x,h,j])
      }
      return row
    },rocky)
  }
  strip(group,start,1,len,()=>[[-9.14,.44],[-9.05,.46],[-9.047,.51],[-9.127,.584],[-9.047,.674],[-9.05,.73],[-9.175,.74]],rail)
  const posts=[],reflectors=[],trees=[],signs=[]
  for(let i=0;i<len;i+=4){
    const s=start+i
    posts.push([s,-9.187,.38,.113,.79,.145])
    if(i%12===0){
      posts.push([s,4.89,.387,.092,.825,.12])
      reflectors.push([s,4.89,.714,.1,.123,.13],[s,-9.02,.626,.05,.105,.125])
    }
    if(i%16===0&&heading(s+10)-heading(s-10)>.091){
      posts.push([s,-9.31,1,.09,2,.095])
      signs.push([s,-9.31,1.71,.69,.92,1])
    }
  }
  for(let i=0;i<57;i++){
    const s=start+rand()*len,x=7.29+rand()*18.25
    const h=(3.8+rand()*9.1)*(.8+.33*Math.cos(s*.067))
    const type=rand()<.38?0:rand()<.7?1:2
    trees.push([s,x,height(s,x)-1.32,h,type,.58+rand()*.49])
    if(stage===1){
      trees.push([s,-4.1-x,height(s,x)-1.64,h*1.67,type,.56+rand()*.37])
      trees.push([s,6.82+rand()*6,-.4,h*1.6,2,.75])
    }else if(i<6&&Math.cos(s*.084)<-.1)trees.push([s,-11.2-rand()*3,-6,h*.81,2,.84])
  }
  for(let i=0;i<100;i++){
    const s=start+rand()*len,x=6.2+rand()*6
    trees.push([s,x,height(s,x)-.87,1.08+rand()*2.14,Math.floor(rand()*2),.68+rand()*.5])
  }
  // Tawny roadside grasses catch the last light on the shoulder.
  const v=[],c=[]
  for(let i=0;i<5500;i++){
    const s=start+rand()*len,x=5.065+rand()**2*1.97,y=height(s,x)-.076
    const h=.065+rand()*.36,k=.29+rand()*.44
    v.push(...point(s,x-.009,y),...point(s+.018,x+.012,y),...point(s+.098,x+rand()*.18-.09,y+h))
    c.push(.14,.12,.07,.19,.16,.11,k*.81,.71*k,.39*k)
  }
  group.add(new T.Mesh(geometry(v,null,null,c),leaf))
  batch(group,box,rail,posts)
  batch(group,box,marker,reflectors)
  if(signs.length)batch(group,board,sign,signs)
  forest(group,trees)
  return group
}
export function landscape(scene){
  const sky=new T.Mesh(new T.BoxGeometry(1000,1000,1000,4,4,4),skyMaterial)
  // Draw the sky after solid objects so depth testing rejects occluded fragments.
  sky.renderOrder=10
  scene.add(sky)
  const tiles=new Map()
  return (s,camera,d)=>{
    sky.position.copy(camera.position)
    const index=Math.floor(s/len)
    for(const [id,g] of tiles){
      if(id>=index-1&&id<=index+5&&g.userData.hiddenRoute===hiddenTile(id*len,d))continue
      scene.remove(g)
      g.children.forEach(m=>m.isInstancedMesh?m.dispose():m.geometry.dispose())
      tiles.delete(id)
    }
    for(let i=index-1;i<=index+5;i++)if(!tiles.has(i)){
      const g=tile(i,hiddenTile(i*len,d))
      tiles.set(i,g)
      scene.add(g)
    }
  }
}
