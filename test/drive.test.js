import {test} from 'node:test'
import assert from 'node:assert/strict'
import {drive,transitionSeconds,newDrive,point,heading,road} from '../src/drive.js'
import {landscape} from '../src/world.js'
import * as T from '../vendor/three.module.js'

function run(d,inputs,seconds){
  const keys=new Set(inputs)
  for(let i=0;i<seconds*100;i++)drive(d,keys,.01)
}
test('acceleration is limited, braking comes to rest without reversing',()=>{
  const d=newDrive()
  run(d,['go'],18)
  assert.equal(d.speed,50)
  run(d,['brake'],1)
  assert.ok(d.speed<41&&d.speed>39)
  run(d,['stop'],5)
  assert.equal(d.speed,0)
  assert.ok(d.distance>d.s)
})
test('steering stays inside barriers and allows returning to the road',()=>{
  const d=newDrive()
  run(d,['go','left'],4)
  assert.equal(d.x,-3.87)
  run(d,['go','right'],1)
  assert.ok(d.x>-3.87&&d.x<3.87)
})
test('switching the shader mode leaves motion and steering intact',()=>{
  const a=newDrive(),b=newDrive()
  run(a,['go'],4);run(b,['go'],4)
  a.digital=true
  run(a,['right'],transitionSeconds+.1);run(b,['right'],transitionSeconds+.1)
  assert.equal(a.style,1)
  assert.deepEqual({...a,digital:false,style:0,sourceStyle:0},b)
  a.digital=false
  run(a,[],transitionSeconds+.1)
  assert.equal(a.style,0)
})
test('road cross sections are perpendicular to the centerline',()=>{
  for(let s=0;s<5000;s+=13){
    const [x,,z]=point(s,4)
    const a=heading(s)
    assert.ok(Math.abs((x-road(s))*Math.sin(a)-(z+s)*Math.cos(a))<1e-8)
    assert.ok(Math.abs(Math.hypot(x-road(s),z+s)-4)<1e-8)
  }
})
test('streaming releases old tiles and supports returning to the start',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  const update=landscape(scene)
  for(const s of [0,79,80,161,1700,5200,0]){
    update(s,camera)
    assert.equal(scene.children.length,8)
  }
  scene.traverse(o=>{
    if(!o.geometry)return
    o.geometry.computeBoundingSphere()
    assert.ok(Number.isFinite(o.geometry.boundingSphere.radius))
  })
})

test('the grid spreads from either style and a quick reversal retraces it',()=>{
  const d=newDrive()
  d.digital=true
  run(d,[],.35)
  assert.equal(d.sourceStyle,0)
  assert.ok(d.style>0&&d.style<.5)
  const progress=d.style
  d.digital=false
  run(d,[],.1)
  assert.ok(d.style>0&&d.style<progress)
  assert.equal(d.sourceStyle,0)
  d.digital=true
  run(d,[],transitionSeconds+.1)
  assert.equal(d.sourceStyle,1)
  d.digital=false
  run(d,[],.35)
  assert.equal(d.sourceStyle,1)
  assert.ok(Math.abs(1-d.style-progress)<1e-6)
  run(d,[],transitionSeconds+.1)
  assert.equal(d.sourceStyle,0)
  assert.equal(d.style,0)
})
