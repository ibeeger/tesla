// Original eight-bar loop. A common clock keeps the road lights, bass and
// melody in phase while the style mix crossfades between arrangements.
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
  function schedule(i,t){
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
  }
  let origin=null,index=0
  function update(d){
    const time=ctx.currentTime
    const fade=(node,value)=>node.gain.setTargetAtTime(value,time,.055)
    fade(motor,d.sound?.035+d.speed*.008:0)
    fade(pass,d.sound?d.gust*1.3:0)
    panner.pan.setTargetAtTime(d.pan*.82,time,.06)
    hum.frequency.setTargetAtTime(54+d.speed*6,time,.075)
    filter.frequency.setTargetAtTime(360+d.speed*24+d.gust*1470,time,.08)
    fade(music,d.music?1:0)
    fade(day,1-d.style);fade(night,d.style)
    if(!d.music){origin=null;return 0}
    if(origin===null){origin=time+.035;index=0}
    index=Math.max(index,Math.floor((time-origin)/eighth))
    while(origin+index*eighth<time+.25){
      schedule(index,origin+index*eighth)
      index++
    }
    const phase=Math.max(0,time-origin)/(eighth*2)
    return Math.exp(-5*(phase-Math.floor(phase)))
  }
  return {ctx,update}
}
