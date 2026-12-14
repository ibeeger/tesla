import {test} from 'node:test'
import assert from 'node:assert/strict'
import {makeAudio} from '../src/audio.js'
import {newDrive} from '../src/drive.js'

test('music runs independently of the motor, switches arrangement and keeps the same beat',()=>{
  const events=[]
  class Param {
    setValueAtTime(value,t){assert.ok(Number.isFinite(value+t));this.value=value}
    setTargetAtTime(value,t){this.setValueAtTime(value,t)}
    linearRampToValueAtTime(value,t){this.setValueAtTime(value,t)}
    exponentialRampToValueAtTime(value,t){assert.ok(value>0);this.setValueAtTime(value,t)}
  }
  class Source {
    frequency=new Param()
    gain=new Param()
    pan=new Param()
    connect(target){this.target=target;return target}
    start(t){if(t!==undefined)events.push([this,t])}
    stop(t){this.end=t}
  }
  globalThis.AudioContext=class {
    currentTime=0
    sampleRate=8000
    destination=new Source()
    createGain(){return new Source()}
    createBuffer(){return {getChannelData:()=>new Float32Array(16000)}}
    createOscillator(){return new Source()}
    createBiquadFilter(){return new Source()}
    createStereoPanner(){return new Source()}
    createBufferSource(){return new Source()}
  }
  const {ctx,update,boot}=makeAudio()
  const d=newDrive()
  assert.equal(update(d),0)
  assert.equal(events.length,0)
  boot()
  assert.ok(events.length>=6)
  events.length=0
  d.music=true
  update(d)
  const [first,at]=events[0]
  assert.equal(first.target.target.gain.value,1)
  ctx.currentTime=at+.22
  const low=update(d)
  d.style=1
  ctx.currentTime=at+.625
  assert.ok(update(d)>low)
  assert.equal(first.target.target.gain.value,0)
  for(let k=0;k<1250;k++){
    ctx.currentTime+=.02
    update(d)
  }
  assert.ok(events.length>100)
  d.music=false
  d.sound=true
  const total=events.length
  ctx.currentTime+=5
  assert.equal(update(d),0)
  assert.equal(events.length,total)
  // Near Miss combo chime, thunder rumble, Rainbow Road and Light Show layers schedule cleanly.
  d.thunder=1
  update(d)
  assert.ok(events.length>total)
  const afterThunder=events.length
  d.music=true
  d.combo=3
  d.rainbowMix=1
  d.lightShow=true
  ctx.currentTime+=1
  update(d)
  assert.ok(events.length>afterThunder+4)
})
