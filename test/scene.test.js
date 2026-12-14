import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from '../vendor/three.module.js'
import atlas from '../src/atlas.js'
import {uniforms} from '../src/material.js'
import {makeCar} from '../src/car.js'
import {reflectionProbe} from '../src/light.js'

test('embedded maps match the six local WebP files',()=>{
  assert.equal(Object.keys(atlas).length,6)
  for(const [name,url] of Object.entries(atlas)){
    assert.ok(uniforms[name+'Map'])
    const data=Buffer.from(url.split(',')[1],'base64')
    assert.equal(data.toString('ascii',8,12),'WEBP')
    assert.deepEqual(data,readFileSync(new URL('../assets/'+name+'.webp',import.meta.url)))
  }
})
test('the vehicle surface has complete texture coordinates and cleared wheel wells',()=>{
  const {group,chassis,wheels}=makeCar()
  assert.equal(wheels.length,4)
  group.traverse(mesh=>{
    if(!mesh.isMesh)return
    const {position,uv}=mesh.geometry.attributes
    assert.equal(uv.count,position.count)
    assert.ok(uv.array.every(Number.isFinite))
    assert.ok(position.array.every(Number.isFinite))
  })
  const pos=chassis.children[0].geometry.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=Math.abs(pos.getX(i)),y=pos.getY(i),z=pos.getZ(i)
    const d=Math.min(Math.hypot(z+1.415,y-.344),Math.hypot(z-1.419,y-.344))
    if(d<.36)assert.ok(x<.68)
  }
})
test('a full revolution keeps all four tires upright, in the arches and on the ground',()=>{
  const {group,wheels,rollWheels}=makeCar()
  const radius=wheels[0].position.y
  for(let i=1;i<=64;i++){
    rollWheels(2*Math.PI*radius/64,0,15)
    group.updateMatrixWorld(true)
    for(const wheel of wheels){
      const [tire,rim,ring]=wheel.children
      const axle=new T.Vector3(0,1,0).transformDirection(tire.matrixWorld)
      assert.ok(axle.distanceTo(new T.Vector3(-1,0,0))<1e-6)
      const bounds=new T.Box3().setFromObject(wheel,true)
      assert.ok(Math.max(Math.abs(bounds.min.x),Math.abs(bounds.max.x))<.94)
      assert.ok(Math.abs(bounds.min.y)<.0003)
      for(const part of [rim,ring]){
        const offset=part.getWorldPosition(new T.Vector3()).sub(wheel.position)
        assert.ok(Math.hypot(offset.y,offset.z)<1e-6)
      }
      // After a quarter-turn the point at the bottom has rolled to the rear.
      if(i===16){
        const mark=new T.Vector3(-radius,0,0).applyMatrix4(tire.matrixWorld)
        assert.ok(Math.abs(mark.z-wheel.position.z-radius)<1e-6)
      }
    }
  }
})
test('only the front axle steers, inside wheels roll less, and braking stops spin',()=>{
  for(const direction of [-1,1]){
    const {group,chassis,wheels,rollWheels}=makeCar()
    chassis.rotation.z=-direction*.017
    rollWheels(.5,direction*.015,8)
    group.updateMatrixWorld(true)
    for(const front of [true,false]){
      const pair=wheels.filter(w=>(w.position.z<0)===front)
      const inside=pair.find(w=>w.position.x*direction>0)
      const outside=pair.find(w=>w!==inside)
      assert.ok(Math.abs(inside.rotation.x)<Math.abs(outside.rotation.x))
      if(front){
        assert.ok(inside.rotation.y*direction<outside.rotation.y*direction)
        assert.ok(outside.rotation.y*direction<0)
      }else{
        assert.ok(pair.every(w=>w.rotation.y===0))
      }
    }
    for(const wheel of wheels){
      const bounds=new T.Box3().setFromObject(wheel,true)
      assert.ok(Math.abs(bounds.min.y)<.0003)
    }
    const stopped=wheels.map(w=>w.rotation.x)
    rollWheels(0,0,0)
    assert.deepEqual(wheels.map(w=>w.rotation.x),stopped)
  }
})
test('reflection capture excludes the car, skips parked frames and restores state',t=>{
  const {group}=makeCar()
  const scene=new T.Scene()
  scene.add(group)
  let calls=0
  const renderer={domElement:{addEventListener(){}},autoClear:false}
  t.mock.method(T.CubeCamera.prototype,'update',()=>{
    assert.equal(group.visible,false)
    assert.equal(uniforms.mode.value,0)
    assert.equal(renderer.autoClear,true)
    calls++
  })
  const capture=reflectionProbe(renderer,scene,group)
  capture()
  capture()
  assert.equal(calls,1)
  uniforms.mode.value=1
  group.position.z=-18
  capture()
  assert.equal(calls,1)
  uniforms.mode.value=.42
  capture()
  assert.equal(calls,2)
  assert.equal(group.visible,true)
  assert.equal(renderer.autoClear,false)
  assert.equal(uniforms.mode.value,.42)
})
