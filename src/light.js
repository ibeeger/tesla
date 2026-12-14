import * as T from '../vendor/three.module.js'
import {uniforms} from './material.js'
import atlas from './atlas.js'

export async function loadMaps(renderer){
  const loader=new T.TextureLoader()
  const filtering=Math.min(8,renderer.capabilities.getMaxAnisotropy())
  await Promise.all(Object.entries(atlas).map(async ([name,url])=>{
    const map=await loader.loadAsync(url)
    map.anisotropy=filtering
    // These maps are authored for the shaders' display-referred palette.
    if(name==='asphalt'||name==='rock')map.wrapS=map.wrapT=T.MirroredRepeatWrapping
    uniforms[name+'Map'].value=map
  }))
}

// Capture only the surroundings. The probe stays world-aligned as the car turns.
export function reflectionProbe(renderer,scene,car){
  const target=new T.WebGLCubeRenderTarget(128,{
    generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  })
  const camera=new T.CubeCamera(.1,1100,target)
  uniforms.reflections.value=target.texture
  let dirty=true
  renderer.domElement.addEventListener('webglcontextrestored',()=>dirty=true)
  return ()=>{
    const mode=uniforms.mode.value
    if(mode===1)return
    if(!dirty&&camera.position.distanceToSquared(car.position)<10)return
    camera.position.copy(car.position)
    camera.position.y=1.46
    const clear=renderer.autoClear
    car.visible=false
    uniforms.mode.value=0
    renderer.autoClear=true
    try{
      camera.update(renderer,scene)
      dirty=false
    }finally{
      car.visible=true
      uniforms.mode.value=mode
      renderer.autoClear=clear
    }
  }
}
