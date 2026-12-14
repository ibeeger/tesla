import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../vendor/three.module.js'
import {newDrive} from '../src/drive.js'
import {setView,makeCockpit} from '../src/cockpit.js'
import {uniforms} from '../src/material.js'

test('view switches from chase to the left seat and back without changing the drive',()=>{
  const camera=new T.PerspectiveCamera(50,1.75,.045,1050)
  const position=new T.Vector3(1.2,0,-65)
  const d={...newDrive(),speed:25,digital:true,style:.54,s:65}
  const original={...d}
  assert.equal(d.cockpit,false)
  setView(camera,d,position,0,.12)
  const start=camera.position.clone()
  assert.ok(start.z>position.z+5)
  d.cockpit=true
  setView(camera,d,position,0,.12)
  assert.ok(camera.position.x<position.x)
  assert.ok(camera.position.y>1&&camera.position.y<1.45)
  assert.ok(Math.abs(camera.position.z-position.z)<.5)
  d.cockpit=false
  setView(camera,d,position,0,.12)
  assert.deepEqual(camera.position,start)
  assert.deepEqual(d,original)
})

test('steering, speed and screen layout follow driving and display changes',()=>{
  const labels=[],fills=[]
  const context=new Proxy({fillText:t=>labels.push(t),fill(){fills.push(this.fillStyle)}},{get:(o,k)=>o[k]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>context})}
  globalThis.matchMedia=()=>({matches:false})
  const cockpit=makeCockpit(),d=newDrive()
  let scene,clears=0
  const renderer={clearDepth(){clears++},render(s){scene=s}}
  cockpit.resize(1360,800)
  d.steer=-1
  d.speed=10
  cockpit.render(renderer,d)
  const wheel=scene.getObjectByName('steeringWheel')
  const screen=scene.getObjectByName('centerScreen')
  assert.ok(wheel.rotation.z>0)
  assert.ok(screen.visible)
  assert.ok(labels.includes(36))
  d.steer=1
  d.speed=20
  d.rainbowMix=1
  cockpit.render(renderer,d)
  assert.ok(wheel.rotation.z<0)
  assert.ok(labels.includes(72))
  for(const col of ['#ff2226','#ff8c00','#ffe600','#14d94c','#1c8cff','#9b32ff'])assert.ok(fills.includes(col))
  cockpit.resize(390,844)
  cockpit.render(renderer,d)
  assert.equal(clears,3)
  assert.equal(screen.visible,false)
  assert.equal(wheel.visible,true)
})

test('the wheel stays clear of the live display at both steering limits',()=>{
  const context=new Proxy({},{get:(o,k)=>o[k]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>context})}
  globalThis.matchMedia=()=>({matches:false})
  const cockpit=makeCockpit()
  const renderer={clearDepth(){},render(scene,camera){
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    const bounds=object=>{
      const extent=new T.Box3()
      const v=new T.Vector3()
      object.traverseVisible(mesh=>{
        if(!mesh.isMesh)return
        const vertices=mesh.geometry.attributes.position
        for(let i=0;i<vertices.count;i++){
          v.fromBufferAttribute(vertices,i).applyMatrix4(mesh.matrixWorld).project(camera)
          extent.expandByPoint(v)
        }
      })
      return extent
    }
    const wheel=bounds(scene.getObjectByName('steeringWheel'))
    const screen=bounds(scene.getObjectByName('centerScreen'))
    assert.ok(wheel.max.x<screen.min.x)
    assert.ok(screen.max.x<1&&screen.min.y>-1)
  }}
  for(const [w,h] of [[1360,800],[1150,1000],[1450,1000],[575,500],[780,390]]){
    cockpit.resize(w,h)
    for(const steer of [-1,1])cockpit.render(renderer,{...newDrive(),steer,speed:23})
  }
})

test('cinema cam cycles shots and light show orbits cleanly around the car',()=>{
  const camera=new T.PerspectiveCamera(50,1.75,.045,1050)
  const position=new T.Vector3(2,0,-100)
  const d={...newDrive(),cinema:true,speed:28}
  uniforms.time.value=1
  setView(camera,d,position,0,0)
  const shotA=camera.position.clone()
  uniforms.time.value=8
  setView(camera,d,position,0,0)
  const shotB=camera.position.clone()
  assert.ok(shotA.distanceTo(shotB)>3)
  d.cinema=false;d.lightShow=true;d.showTime=0
  setView(camera,d,position,0,0)
  const orbitA=camera.position.clone()
  d.showTime=3
  setView(camera,d,position,0,0)
  const orbitB=camera.position.clone()
  assert.ok(orbitA.distanceTo(orbitB)>2)
  assert.ok(Math.abs(orbitA.distanceTo(position)-orbitB.distanceTo(position))<1)
  // Intro showcase camera sweeps smoothly and converges onto the chase camera at intro=0.
  const introDrive={...newDrive(),intro:1,introTime:0}
  setView(camera,introDrive,position,0,0)
  const introStart=camera.position.clone()
  introDrive.intro=.5;introDrive.introTime=1
  setView(camera,introDrive,position,0,0)
  const introMid=camera.position.clone()
  introDrive.intro=0
  setView(camera,introDrive,position,0,0)
  const chasePos=camera.position.clone()
  assert.ok(introStart.distanceTo(chasePos)>3)
  assert.ok(introMid.y>chasePos.y)
})
