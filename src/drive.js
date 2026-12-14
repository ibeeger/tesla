export const transitionSeconds=1.6
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
export const road=s=>24*(1-Math.cos(s/60))+6*(1-Math.cos(s/29))+14*(1-Math.cos(s/103))
export const heading=s=>Math.atan(.4*Math.sin(s/60)+6/29*Math.sin(s/29)+14/103*Math.sin(s/103))
export function point(s,x=0,y=0){
  const a=heading(s)
  return [road(s)+Math.cos(a)*x,y,-s+Math.sin(a)*x]
}
export function newDrive(){
  return {s:0,x:2.05,speed:0,steer:0,distance:0,braking:false,style:0,sourceStyle:0,
    digital:false,cockpit:false,cinema:false,sound:false,instruments:false,music:false,cruise:false,passing:false,
    gust:0,pan:0,passes:0,fragments:0,picked:0,secret:false,shortcuts:0,warp:0,notice:'',remaining:0,
    boost:false,battery:100,charging:false,clean:0,badges:[],paint:0,
    combo:0,comboTimer:0,bestCombo:0,surge:0,drafting:0,
    rainbow:false,rainbowMix:0,lightShow:false,showTime:0,thunder:0,intro:0,introTime:0}
}
export function drive(d,keys,dt,pilot=null){
  const turn=d.lightShow?0:pilot?pilot.steer:Number(keys.has('right'))-Number(keys.has('left'))
  d.braking=keys.has('brake')||keys.has('stop')
  let acceleration=d.lightShow?-10:keys.has('stop')?-18:d.braking?-10:keys.has('go')?(d.boost?11:7.5)+d.drafting*1.6-.11*d.speed:-.65-.03*d.speed
  if(pilot&&!d.lightShow)acceleration=clamp((pilot.speed-d.speed)*1.25,-5,4.4)
  if(d.battery<1)acceleration=Math.min(acceleration,12+38*d.battery-d.speed)
  d.braking=d.braking||(d.lightShow?d.speed>.2:acceleration<-2.4)
  d.speed=clamp(d.speed+acceleration*dt,0,50)
  d.steer+=(turn-d.steer)*(1-Math.exp(-dt*7))
  const step=d.speed*dt, angle=d.steer* Math.min(.32,6/(d.speed+1))
  d.distance+=step
  d.s+=step*Math.cos(heading(d.s))*Math.cos(angle)
  d.x+=step*Math.sin(angle)
  if(Math.abs(d.x)>3.87){
    d.x=clamp(d.x,-3.87,3.87)
    d.speed*=Math.exp(-1.4*dt)
  }
  // Retrace the existing grid if the driver changes their mind midway.
  d.style=clamp(d.style+(d.digital?1:-1)*dt/transitionSeconds,0,1)
  if(d.style===0||d.style===1)d.sourceStyle=d.style
  d.rainbowMix=clamp(d.rainbowMix+(d.rainbow?1:-1)*dt/.85,0,1)
  if(d.lightShow)d.showTime+=dt
  else d.showTime=0
}
