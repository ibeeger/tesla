// Road coordinates are in metres. Sections and gates align with the 60 m
// landscape tiles so the portal can replace just the road inside its span.
import {clamp,drive,heading} from './drive.js'

export const sections=['落日海岸','山间森林','穿山隧道','跨海大桥','霓虹城市','未来都市']
export const sectionLength=3000
export const section=s=>Math.max(0,Math.floor(s/sectionLength))%sections.length
export const gatePeriod=1500,gateStart=360,gateEnd=600
export const shards=[100,170,240,310]
export const station=1020
export const sector=s=>Math.floor(s/gatePeriod)*gatePeriod
export function portalReady(d){
  return d.secret||d.digital&&d.fragments>=3&&d.s<sector(d.s)+gateStart
}

export function notify(d,text){
  d.notice=text
  d.remaining=2.6
}
function reward(d,name){
  if(d.badges.includes(name))return
  d.badges.push(name)
  notify(d,'达成  ·  '+name+(d.badges.length===1?'    已解锁新车漆':''))
}

export function createTraffic(s=0){
  const cars=[]
  // A separate opposing lane lies beyond the double yellow lines.
  for(const [x,speed,offset,spacing,kinds] of [
    [2.05,16,46,152,['sedan','van','truck','sedan']],
    [-2.05,27,125,215,['sport','bike','sedan']],
    [-6.15,-23,83,143,['van','sedan','sport','truck']]
  ]){
    kinds.forEach((kind,i)=>{
      const span=kinds.length*spacing
      const along=(offset+i*spacing+100)%span-100
      cars.push({kind,x,s:s+along,speed,pace:speed,span,half:kind==='truck'?3.55:kind==='bike'?1.1:2.4})
    })
  }
  return cars
}
function clearGate(d){
  d.fragments=0
  d.picked=0
  d.secret=false
}
export function nextSection(d,cars){
  d.s=(Math.floor(d.s/sectionLength)+1)*sectionLength
  d.x=2.05
  d.steer=0
  d.passing=false
  d.charging=false
  clearGate(d)
  cars.splice(0,cars.length,...createTraffic(d.s))
  d.warp=.42
  notify(d,sections[section(d.s)])
}

function cruise(d,cars){
  // Look ahead for a slower vehicle, checking the blind spot before
  // changing lanes. Steer back right once the passed car is safely behind.
  if(d.secret||d.digital&&d.s-sector(d.s)<gateStart)d.passing=false
  else if(!d.passing){
    const slow=cars.some(v=>v.x>0&&v.s>d.s&&v.s<d.s+54&&v.speed<26)
    if(slow&&!cars.some(v=>v.x===-2.05&&v.s>d.s-24&&v.s<d.s+55))d.passing=true
  }else if(d.x<-1.8&&!cars.some(v=>v.x>0&&v.s>d.s-16&&v.s<d.s+65)){
    d.passing=false
  }
  const target=d.passing?-2.05:2.05
  const steer=clamp((target-d.x)*.48,-.59,.59)
  return {steer,speed:30-Math.min(7,Math.abs(heading(d.s+45)-heading(d.s))*10)}
}
function moveTraffic(d,cars,dt,beforeS,beforeX){
  let draft=0
  for(const v of cars){
    const prev=v.s-beforeS
    v.speed+=(v.pace-v.speed)*dt
    v.s+=v.speed*dt*Math.cos(heading(v.s))
    if(v.s<d.s-100)v.s+=v.span
    else if(v.s>d.s+v.span-100)v.s-=v.span
    if(d.secret)continue
    const gap=v.s-d.s
    const length=v.half+2.65
    const width=v.kind==='bike'?1.45:v.kind==='truck'?2.19:2.03
    if(v.pace>0&&gap>length&&gap<28&&Math.abs(d.x-v.x)<1.35&&d.speed>15){
      draft=Math.max(draft,1-(gap-length)/28)
    }
    if(Math.abs(d.x-v.x)<width&&v.pace>0){
      if(Math.abs(gap)<length&&Math.abs(beforeX-v.x)>=width){
        // Block a lane change into an occupied space without teleporting either car.
        d.x=beforeX
        d.steer=0
      }else if(gap>=0&&gap<length+Math.max(8,d.speed*1.9)){
        const limit=Math.max(0,v.speed+(gap-length-3)*.52)
        if(d.speed>limit){
          d.speed=Math.max(limit,d.speed-16*dt)
          d.braking=true
        }
        if(gap<length){
          d.s=v.s-length
          d.speed=Math.min(v.speed,d.speed)
          d.braking=true
          d.clean=0
          d.combo=0
          d.comboTimer=0
        }
      }else if(gap<0&&-gap<length+Math.max(2,v.speed*.8)){
        v.speed=Math.min(v.speed,Math.max(0,d.speed+(-gap-length-2)*.78))
        v.s=Math.min(v.s,d.s-length)
      }
    }
    if(prev>0&&gap<=0&&prev<3){
      const separation=Math.abs(d.x-v.x)
      if(separation<7){
        d.gust=Math.min(1,Math.abs(d.speed-v.speed)/34)*(1-separation/10)
        d.pan=Math.sign(v.x-d.x)
      }
      if(v.pace>0&&separation>2&&d.speed>v.speed){
        d.passes++
        if(d.passes===1)reward(d,'首次超车')
      }
      // Reward high-speed close passes (Near Miss) with energy surge and combo multiplier.
      const relSpeed=Math.abs(d.speed-v.speed)
      const close=v.pace<0?separation<3.95:separation<3.35
      if(d.speed>=22&&relSpeed>=10&&close){
        d.combo++
        d.bestCombo=Math.max(d.bestCombo,d.combo)
        d.comboTimer=6.5
        d.surge=1
        const bonus=Math.min(6,2+d.combo*.5)
        d.battery=clamp(d.battery+bonus,0,100)
        if(d.combo===5)reward(d,'风驰电掣')
        else notify(d,'险象超车  ×'+d.combo+'  ·  +'+Math.round(bonus)+'% 电量')
      }
    }
  }
  d.drafting+=(draft-d.drafting)*(1-Math.exp(-dt*5))
  // A queue behind a parked player must advance from front to back.
  // Keep the original array order stable because each slot owns a 3D model.
  const ahead=new Map()
  for(const v of cars.slice().sort((a,b)=>b.s-a.s)){
    if(v.pace<0)continue
    const lead=ahead.get(v.x)
    if(lead){
      const stop=lead.s-lead.half-v.half-2.8
      v.speed=Math.min(v.speed,Math.max(0,lead.speed+(stop-v.s)*.68))
      v.s=Math.min(v.s,stop)
    }
    ahead.set(v.x,v)
  }
}

function explore(d,cars,last){
  const start=sector(d.s),p=d.s-start
  if(start!==sector(last)){
    clearGate(d)
    if(section(last)!==section(d.s)){
      notify(d,sections[section(d.s)])
      if(section(last)===3)reward(d,'踏过晚霞')
    }
  }
  if(d.secret){
    if(p>=gateEnd){
      nextSection(d,cars)
      d.digital=false
      d.shortcuts++
      reward(d,'星轨穿梭')
    }
    return
  }
  if(d.digital&&d.style>.5){
    shards.forEach((pos,i)=>{
      if(last<start+pos&&p>=pos&&Math.abs(d.x-2.05)<1.45){
        d.picked|=1<<i
        d.fragments++
        d.battery=Math.min(100,d.battery+3)
        notify(d,d.fragments>=3?'星轨已开启  ·  穿过青色光门':'能量碎片  '+d.fragments+' / 3')
      }
    })
    if(last<start+gateStart&&p>=gateStart&&d.fragments>=3){
      d.secret=true
      d.warp=.25
      notify(d,'隐藏路线  ·  星轨隧道')
    }
  }
  if(p>=station&&p<station+60&&d.x>1.15){
    if(!d.charging)notify(d,'驶入充电区  ·  减速可延长充电')
    d.charging=true
  }else d.charging=false
}

// Run on the same short substeps as the steering and wheel simulation.
export function stepJourney(d,keys,cars,dt){
  const last=d.s,oldX=d.x,oldSpeed=d.speed,oldDistance=d.distance
  d.remaining=Math.max(0,d.remaining-dt)
  d.warp=Math.max(0,d.warp-dt)
  d.surge=Math.max(0,d.surge-dt*1.8)
  if(d.comboTimer>0){
    d.comboTimer=Math.max(0,d.comboTimer-dt)
    if(d.comboTimer===0)d.combo=0
  }
  d.gust*=Math.exp(-dt*6)
  if(d.lightShow&&keys.has('go')){
    d.lightShow=false
    d.showTime=0
    notify(d,'已退出灯光秀')
  }
  if(d.cruise&&keys.size){
    d.cruise=false
    d.passing=false
    notify(d,'已切换为手动驾驶')
  }
  drive(d,keys,dt,d.cruise&&!d.lightShow?cruise(d,cars):null)
  const intended=d.s-last
  moveTraffic(d,cars,dt,last,oldX)
  if(d.s<last)d.s=last
  if(intended>0&&d.s-last<intended)d.distance=oldDistance+(d.distance-oldDistance)*(d.s-last)/intended
  const travel=d.distance-oldDistance
  if(Math.abs(d.x)>=3.86){
    d.clean=0
    d.combo=0
    d.comboTimer=0
  }else d.clean+=travel
  const coasting=d.speed<oldSpeed
  const recovery=coasting?(oldSpeed*oldSpeed-d.speed*d.speed)*.00092:0
  const consumption=(coasting?.0003:d.boost&&!d.cruise?.008:.0046)*(1-d.drafting*.4)
  d.battery=clamp(d.battery-travel*consumption+recovery+(d.charging?dt*12:0),0,100)
  if(d.battery<5&&d.boost){d.boost=false;notify(d,'电量低  ·  已退出性能模式')}
  if(d.speed>=49.99)reward(d,'极速 180')
  if(d.clean>=10000)reward(d,'平稳行驶 10 公里')
  explore(d,cars,last)
}
