import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../vendor/three.module.js'
import {newDrive} from '../src/drive.js'
import {createTraffic,stepJourney,nextSection,portalReady,section,sections} from '../src/journey.js'
import {makeEncounters} from '../src/encounters.js'
import {landscape} from '../src/world.js'
import {climate,hiddenTile} from '../src/scenery.js'
import {uniforms} from '../src/material.js'

const idle=new Set()
const throttle=new Set(['go'])
function run(d,cars,seconds,keys=idle){
  for(let i=0;i<seconds*100;i++)stepJourney(d,keys,cars,.01)
}
function assertSeparate(d,cars){
  for(const v of cars){
    if(Math.abs(d.x-v.x)<(v.kind==='bike'?1.4:1.95))assert.ok(Math.abs(d.s-v.s)>=v.half+2.35)
    for(const u of cars){
      if(u!==v&&u.x===v.x)assert.ok(Math.abs(v.s-u.s)>u.half+v.half)
    }
  }
}
test('a traffic queue can form behind a stopped car and restart without overlaps',()=>{
  const d=newDrive(),cars=createTraffic()
  for(let i=0;i<280;i++){
    run(d,cars,.5,i<160?idle:throttle)
    assertSeparate(d,cars)
  }
  assert.ok(d.distance>250)
})
test('cruise starts, passes traffic, follows the route and yields to manual control',()=>{
  const d={...newDrive(),cruise:true},cars=createTraffic()
  let left=false
  for(let i=0;i<800;i++){
    run(d,cars,.1)
    left||=d.x< -1.6
    assertSeparate(d,cars)
  }
  assert.ok(left&&d.passes>0&&d.badges.includes('首次超车'))
  assert.ok(d.speed>10)
  run(d,cars,.1,new Set(['brake']))
  assert.ok(!d.cruise&&d.braking)
})
test('the digital gate opens after three pickups, skips ahead without padding mileage and returns to reality',()=>{
  const d={...newDrive(),cruise:true,digital:true},cars=createTraffic()
  let entered=false
  for(let i=0;i<7500&&!d.shortcuts;i++){
    stepJourney(d,idle,cars,.01)
    if(d.secret){
      assert.ok(d.fragments>=3&&portalReady(d)&&hiddenTile(420,d))
      entered=true
    }
  }
  assert.ok(entered)
  assert.equal(d.shortcuts,1)
  assert.ok(d.s>=3000&&d.distance<700)
  assert.ok(!d.secret&&!d.digital&&d.fragments===0)
  assert.equal(d.badges.filter(b=>b==='星轨穿梭').length,1)
  run(d,cars,2)
  assert.equal(d.style,0)
  assertSeparate(d,cars)
})
test('a missed gate stays closed and progress resets for the next shard group',()=>{
  for(const digital of [false,true]){
    const d={...newDrive(),digital,style:+digital,sourceStyle:+digital,x:-2.05}
    run(d,[],17,throttle)
    assert.ok(d.s>360&&!d.secret&&!d.fragments)
    d.s=1499.9
    d.fragments=2
    run(d,[],.1,throttle)
    assert.equal(d.fragments,0)
  }
})
test('regeneration, charging pads, boost and the reserve speed cap affect the drive',()=>{
  const d={...newDrive(),speed:32,battery:30}
  run(d,[],1,new Set(['stop']))
  assert.ok(d.battery>30)
  const afterBraking=d.battery
  run(d,[],1)
  assert.ok(d.battery>afterBraking)
  const boost={...newDrive(),boost:true},standard=newDrive()
  run(boost,[],3,throttle);run(standard,[],3,throttle)
  assert.ok(boost.speed>standard.speed&&boost.battery<standard.battery)
  const low={...newDrive(),battery:0}
  run(low,[],15,throttle)
  assert.ok(low.speed<=12)
  low.s=1025
  run(low,[],2,throttle)
  assert.ok(low.battery>22)
})
test('all six sections and the alternate tunnel stream into a bounded WebGL scene',()=>{
  const scene=new T.Scene(),cam=new T.PerspectiveCamera()
  const d=newDrive(),cars=createTraffic(),world=landscape(scene),traffic=makeEncounters(scene,cars)
  const count=scene.children.length+7
  for(let i=0;i<=sections.length;i++){
    assert.equal(section(d.s),i%sections.length)
    for(const offset of [0,300,420,2850]){
      d.s=i*3000+offset
      d.secret=offset===420
      climate(d)
      traffic(d)
      world(d.s,cam,d)
      assert.equal(scene.children.length,count)
      assert.equal(uniforms.weather.value.w,+d.secret)
      scene.traverseVisible(m=>{
        if(!m.geometry)return
        m.geometry.computeBoundingSphere()
        assert.ok(Number.isFinite(m.geometry.boundingSphere.radius))
        if(m.isInstancedMesh)assert.ok(m.instanceMatrix.array.every(Number.isFinite))
      })
    }
    nextSection(d,cars)
    assert.equal(d.distance,0)
  }
})

test('near-miss close passes build combo, surge energy, unlock badge and break on wall scrape',()=>{
  const d={...newDrive(),x:-0.6,speed:35,battery:60}
  const cars=[{kind:'sedan',x:2.05,s:4,speed:16,pace:16,span:600,half:2.4}]
  for(let k=1;k<=5;k++){
    cars[0].s=d.s+2
    run(d,cars,.2,throttle)
    assert.equal(d.combo,k)
    assert.ok(d.surge>0&&d.comboTimer>0)
  }
  assert.ok(d.battery>60)
  assert.ok(d.badges.includes('风驰电掣'))
  d.x=3.87
  run(d,[],.05)
  assert.equal(d.combo,0)
})

test('drafting reduces energy draw and light show smoothly parks until throttle resumes',()=>{
  const lead=[{kind:'sedan',x:2.05,s:16,speed:26,pace:26,span:600,half:2.4}]
  const d={...newDrive(),speed:26,battery:80}
  const free={...newDrive(),speed:26,battery:80}
  run(d,lead,1.5,throttle)
  run(free,[],1.5,throttle)
  assert.ok(d.drafting>.3)
  assert.ok(d.battery>free.battery)
  d.lightShow=true
  run(d,[],4)
  assert.equal(d.speed,0)
  assert.ok(d.showTime>3.5)
  run(d,[],.2,throttle)
  assert.equal(d.lightShow,false)
  assert.ok(d.speed>0)
})
