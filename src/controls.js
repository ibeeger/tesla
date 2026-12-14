// Keyboard and pointer input share the same simulation controls. Releasing
// one device must not cancel a command still held on the other.
const held={KeyW:'go',ArrowUp:'go',KeyS:'brake',ArrowDown:'brake',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',Space:'stop'}
const shortcuts={KeyC:'camera',KeyV:'style',KeyM:'sound',KeyF:'screen',KeyR:'reset',KeyI:'instruments',KeyP:'cruise',KeyB:'music',KeyN:'next',KeyT:'boost',KeyL:'paint',KeyK:'lightshow',KeyG:'rainbow'}

export function drivingControls(surface,action,paused){
  const keys=new Set(),pressed=new Set(),pointers=new Map()
  function combine(){
    keys.clear()
    for(const code of pressed)keys.add(held[code])
    for(const {dx,dy} of pointers.values()){
      if(Math.abs(dx)>19)keys.add(dx<0?'left':'right')
      if(dy<-19)keys.add('go')
      if(dy>19)keys.add(dy>=80?'stop':'brake')
    }
  }
  function clear(){
    pressed.clear()
    pointers.clear()
    keys.clear()
  }
  window.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return
    const id=e.key==='?'||e.code==='Slash'?'help':shortcuts[e.code]
    if(id){
      e.preventDefault()
      if(!e.repeat)action(id)
    }else if(!paused()&&held[e.code]){
      e.preventDefault()
      // A key held across the help panel must be pressed again to drive.
      if(!e.repeat){pressed.add(e.code);combine()}
    }
  })
  window.addEventListener('keyup',e=>{if(pressed.delete(e.code))combine()})
  window.addEventListener('blur',clear)
  surface.addEventListener('pointerdown',e=>{
    if(e.button!==0||paused())return
    surface.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,dx:0,dy:0})
  })
  surface.addEventListener('pointermove',e=>{
    const start=pointers.get(e.pointerId)
    if(!start)return
    start.dx=e.clientX-start.x
    start.dy=e.clientY-start.y
    combine()
  })
  function release(e){
    if(pointers.delete(e.pointerId))combine()
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])surface.addEventListener(type,release)
  return {keys,clear}
}
