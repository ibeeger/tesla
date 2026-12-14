// Original eight-bar loop. A common clock keeps the road lights, bass and
// melody in phase while the style mix crossfades between arrangements.
import {section} from './journey.js'
const progression=[
  [38,45,53,60,64],[34,41,53,57,60],[41,48,55,57,64],[36,43,52,55,62],
  [38,45,53,60,65],[34,41,53,57,64],[33,40,52,55,60],[36,43,52,58,62]
]
const phrase=[2,4,3,4,2,3,4,3,2,3,4,3,4,2,3,2]
const eighth=60/96/2
export function makeAudio(){
  const ctx=new AudioContext()
  function bus(output,gain=0){
    const node=ctx.createGain()
    node.gain.value=gain
    node.connect(output)
    return node
  }
  const master=bus(ctx.destination,.67)
  const motor=bus(master),music=bus(master),day=bus(music),night=bus(music)
  const comboBus=bus(music),rainbowBus=bus(music),showBus=bus(music)
  const hum=ctx.createOscillator(),quiet=bus(motor,.067)
  hum.connect(quiet);hum.start()
  const noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
  const samples=noise.getChannelData(0)
  for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
  const wind=ctx.createBufferSource(),filter=ctx.createBiquadFilter()
  wind.buffer=noise;wind.loop=true
  filter.type='lowpass'
  wind.connect(filter).connect(motor)
  wind.start()
  const panner=ctx.createStereoPanner(),pass=bus(panner)
  filter.connect(pass);panner.connect(master)

  function note(dest,at,midi,duration,level,type='sine',attack=.018,kick=false){
    const voice=ctx.createOscillator(),env=bus(dest)
    voice.type=type
    voice.frequency.setValueAtTime(440*2**((midi-69)/12),at)
    if(kick)voice.frequency.exponentialRampToValueAtTime(43,at+.16)
    env.gain.setValueAtTime(0,at)
    env.gain.linearRampToValueAtTime(level,at+attack)
    env.gain.exponentialRampToValueAtTime(.0001,at+duration)
    voice.connect(env);voice.start(at);voice.stop(at+duration+.03)
    voice.onended=()=>{voice.disconnect();env.disconnect()}
  }
  function cowbell(dest,at,level=.065){
    // Classic 808-style metallic cowbell (540Hz + 800Hz through bandpass).
    const bp=ctx.createBiquadFilter(),env=bus(dest)
    bp.type='bandpass'
    bp.frequency.setValueAtTime(720,at)
    bp.Q?.setValueAtTime(2.4,at)
    env.gain.setValueAtTime(0,at)
    env.gain.linearRampToValueAtTime(level,at+.004)
    env.gain.exponentialRampToValueAtTime(.0001,at+.19)
    bp.connect(env)
    let alive=2
    for(const hz of [540,800]){
      const osc=ctx.createOscillator()
      osc.type='square'
      osc.frequency.setValueAtTime(hz,at)
      osc.connect(bp);osc.start(at);osc.stop(at+.21)
      osc.onended=()=>{osc.disconnect();if(--alive===0){bp.disconnect();env.disconnect()}}
    }
  }
  function rumble(at){
    const src=ctx.createBufferSource(),lp=ctx.createBiquadFilter(),env=bus(master)
    lp.type='lowpass'
    lp.frequency.setValueAtTime(165,at)
    lp.frequency.exponentialRampToValueAtTime(52,at+2.2)
    env.gain.setValueAtTime(0,at)
    env.gain.linearRampToValueAtTime(.24,at+.18)
    env.gain.exponentialRampToValueAtTime(.09,at+.9)
    env.gain.exponentialRampToValueAtTime(.0001,at+2.3)
    src.buffer=noise;src.loop=true
    src.connect(lp).connect(env)
    src.start(at);src.stop(at+2.35)
    src.onended=()=>{src.disconnect();lp.disconnect();env.disconnect()}
  }
  function schedule(i,t,state){
    const chord=progression[Math.floor(i/8)%progression.length]
    const key=chord[phrase[i%phrase.length]]
    if(i%8===0){
      for(const pitch of chord)note(day,t,pitch,4,.074,'sine',.6)
      for(const pitch of chord.slice(2))note(night,t,pitch,2.7,.039,'triangle',.28)
    }
    if(i%4===0||i%8===3){
      note(day,t,key+12,2.1,.078)
      note(day,t+eighth*1.5,key+12,1.54,.026)
    }
    if(i%2===0){
      note(night,t,50,.35,.23,'sine',.006,true)
      note(night,t+.083,chord[0],.61,.113,'triangle')
    }else note(night,t,chord[1],.33,.077)
    note(night,t,key+(i%3?12:0),.55,.058,'triangle')
    if(i%4===2){
      const hat=ctx.createBufferSource(),hp=ctx.createBiquadFilter()
      hp.type='highpass';hp.frequency.value=5300
      const gain=bus(night)
      gain.gain.setValueAtTime(.033,t)
      gain.gain.exponentialRampToValueAtTime(.0001,t+.16)
      hat.buffer=noise;hat.connect(hp).connect(gain)
      hat.start(t,0,.18)
      hat.onended=()=>{hat.disconnect();hp.disconnect();gain.disconnect()}
    }
    // Dynamic Near Miss combo shimmer arpeggio layer.
    if(state.combo>0){
      const arp=chord[(i*2)%chord.length]+24
      note(comboBus,t,arp,.28,.055,'triangle',.008)
      if(state.combo>=3)note(comboBus,t+eighth*.5,arp+7,.22,.038,'sine',.008)
    }
    // Official Tesla Rainbow Road "More Cowbell" driving quarter-note groove.
    if(state.rainbowMix>.05){
      if(i%2===0)cowbell(rainbowBus,t,.075)
      if(i%8===7)cowbell(rainbowBus,t,.05)
      const riff=chord[i%chord.length]+12
      note(rainbowBus,t,riff,.22,.038,'triangle',.008)
    }
    // Light Show punchy ostinato synced to the master clock.
    if(state.lightShow){
      if(i%2===0)note(showBus,t,chord[0],.26,.12,'sawtooth',.008)
      else note(showBus,t,chord[2]+12,.22,.07,'triangle',.006)
    }
  }
  let origin=null,index=0,lastCombo=0,lastThunder=0
  function update(d){
    const time=ctx.currentTime
    const fade=(node,value)=>node.gain.setTargetAtTime(value,time,.055)
    const inTunnel=section(d.s)===2||d.secret
    fade(motor,d.sound?.035+d.speed*.008*(inTunnel?1.22:1):0)
    fade(pass,d.sound?d.gust*1.3:0)
    panner.pan.setTargetAtTime(d.pan*.82,time,.06)
    hum.frequency.setTargetAtTime((inTunnel?48:54)+d.speed*6,time,.075)
    filter.frequency.setTargetAtTime((inTunnel?260:360)+d.speed*24+d.gust*1470,time,.08)
    filter.Q?.setTargetAtTime(inTunnel?3.6:1,time,.15)
    if(d.combo>lastCombo&&(d.music||d.sound)){
      const root=64+Math.min(12,d.combo*2)
      note(master,time,root,.38,.09,'triangle',.008)
      note(master,time+.055,root+7,.42,.065,'sine',.008)
    }
    lastCombo=d.combo||0
    if(d.thunder>lastThunder&&d.sound)rumble(time+.35)
    lastThunder=d.thunder||0
    fade(music,d.music?1:0)
    fade(day,1-d.style);fade(night,d.style)
    fade(comboBus,d.combo>0?Math.min(1,.35+d.combo*.15):0)
    fade(rainbowBus,d.rainbowMix||0)
    fade(showBus,d.lightShow?1:0)
    if(!d.music){origin=null;return 0}
    if(origin===null){origin=time+.035;index=0}
    index=Math.max(index,Math.floor((time-origin)/eighth))
    while(origin+index*eighth<time+.25){
      schedule(index,origin+index*eighth,d)
      index++
    }
    const phase=Math.max(0,time-origin)/(eighth*2)
    return Math.exp(-5*(phase-Math.floor(phase)))
  }
  function boot(){
    const at=ctx.currentTime+.02
    const swell=ctx.createOscillator(),sEnv=bus(master)
    swell.type='sine'
    swell.frequency.setValueAtTime(55,at)
    swell.frequency.exponentialRampToValueAtTime(110,at+.45)
    sEnv.gain.setValueAtTime(0,at)
    sEnv.gain.linearRampToValueAtTime(.16,at+.14)
    sEnv.gain.exponentialRampToValueAtTime(.0001,at+.85)
    swell.connect(sEnv);swell.start(at);swell.stop(at+.9)
    swell.onended=()=>{swell.disconnect();sEnv.disconnect()}
    ;[62,66,69,73,76].forEach((midi,i)=>{
      note(master,at+i*.055,midi,.78,.062,'triangle',.014)
    })
  }
  return {ctx,update,boot}
}
