import type { Composition,PhotoCamera } from '../render/PhotoCamera'
import type { Controls } from '../input/Controls'
import { padName,stick } from '../input/Bindings'
import { clamp,clockText } from '../run/courses'
import { $,icon,type Icon,text } from './icons'
import './photo.css'

type Option='zoom'|'roll'|'exposure'|'aperture'
type Point={x:number,y:number}
type Step=(frame:number)=>void
const styles:Composition[]=['track','portrait','side','wide']
const controls:Record<Option,[string,number,number,number]>={
  zoom:['Zoom',.55,3,.01],roll:['Roll',-35,35,.5],exposure:['Exposure',-1.6,1.3,.05],aperture:['Blur',0,2.4,.05]
}
const key=(name:string,symbol:Icon,label:string,pressed=false)=>
  `<button type="button" class="photo-key" data-still="${name}" id="photo-${name}" title="${label}" aria-label="${label}"${pressed?' aria-pressed="false"':''}>${icon(symbol)}</button>`
const range=(id:Option)=>{
  const [label,min,max,step]=controls[id]
  return `<label class="photo-option"><span>${label}<b id="photo-${id}-value"></b></span>
    <input id="photo-${id}" aria-label="${label}" data-lens="${id}" type="range" min="${min}" max="${max}" step="${step}"></label>`
}
const dist=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y)
const msg=(keys:Controls,move:boolean)=>{
  if(keys.device==='pad')return `Sticks to frame · Triggers to zoom · ${padName(0,keys.family)} to save`
  if(move)return 'Drag to frame · Tap move again to orbit'
  return keys.touch?'Drag to orbit · Pinch to zoom':'Drag to orbit · Shift + drag to frame · Scroll to zoom'
}

/** One mode for live-paused and playback photography. The game loop still
 * owns the clock, so opening the controls never advances the race. */
export class Photo {
  private surface=document.createElement('section')
  private canvas=$<HTMLCanvasElement>('venue')
  private stop=new AbortController()
  private points=new Map<number,Point>()
  private dirty=true
  private move=false
  private hidden=false
  private snap=false
  private working=false
  private prev=0
  private padButtons=0
  private selectedPad=-1
  private inputMode=''
  private awaiting=0
  private saveNotice=0
  private held=0
  private lastHeld=0
  private savedFocus=document.activeElement
  private steps:Step|undefined
  private ranges:Option[]=['zoom','roll','exposure']
  constructor(readonly lens:PhotoCamera,private keys:Controls,private leave:()=>void,
    private notify:(label:string)=>void,private frames=0,private origin=0,steps?:Step){
    this.steps=steps
    if(lens.hasFocus)this.ranges.push('aperture')
    const panel=this.surface
    panel.className='view';panel.id='photo-studio'
    panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true')
    panel.setAttribute('aria-label','Photo mode')
    panel.innerHTML=`<div id="thirds" hidden></div>
      <div id="photo-head">
        <div class="photo-title"><i>${icon('camera')}</i><div><b>Photo mode</b><small id="shot-name"></small></div></div>
        ${steps?`<div id="frame-step">${key('previous','left','Previous frame')}<div><span>Replay</span>
            <strong id="photo-time"></strong></div>${key('next','right','Next frame')}</div>`:''}
        <div class="photo-actions">
          ${key('grid','grid','Rule of thirds (G)',true)}
          ${key('hide','eye','Hide controls (H)')}
          ${key('close','x','Close photo mode (Esc)')}
        </div>
      </div>
      <div class="photo-foot">
        <div id="photo-tip">${msg(keys,false)}</div>
        <div id="photo-bar">
          <div class="camera-row">
            <div id="compositions" aria-label="Camera presets">
            ${styles.map((style,i)=>`<button data-still="${style}" aria-pressed="${i===0}">${['Game','Portrait','Side','Wide'][i]}</button>`).join('')}</div>
            <div class="photo-shortcuts">${key('move','move','Move framing',true)}${key('reset','undo','Reset camera (R)')}</div>
            <button type="button" id="photo-save" data-still="save" aria-label="Save PNG">${icon('download')}<span>Save PNG</span></button>
          </div>
          <div class="photo-options">${this.ranges.map(range).join('')}</div>
        </div>
      </div>`
    $('stage').appendChild(panel)
    document.body.classList.add('posing')
    if(this.savedFocus instanceof HTMLElement)this.savedFocus.blur()
    const signal=this.stop.signal
    panel.addEventListener('click',this.click,{signal})
    panel.addEventListener('input',this.input,{signal})
    panel.addEventListener('pointerdown',this.hold,{signal})
    document.addEventListener('pointerup',this.release,{signal})
    document.addEventListener('pointercancel',this.release,{signal})
    window.addEventListener('blur',this.blur,{signal})
    document.addEventListener('keydown',this.keyDown,{signal})
    this.canvas.addEventListener('pointerdown',this.down,{signal})
    this.canvas.addEventListener('pointermove',this.drag,{signal})
    this.canvas.addEventListener('pointerup',this.up,{signal})
    this.canvas.addEventListener('lostpointercapture',this.up,{signal})
    this.canvas.addEventListener('pointercancel',this.up,{signal})
    this.canvas.addEventListener('wheel',this.wheel,{signal,passive:false})
    this.refresh()
  }
  refresh(){
    this.dirty=true
    const l=this.lens
    text($('shot-name'),l.event)
    if(this.steps){
      const frame=l.range-this.origin
      text($('photo-time'),clockText(frame/120))
      $<HTMLButtonElement>('photo-previous').disabled=frame<=0
      $<HTMLButtonElement>('photo-next').disabled=frame>=this.frames
    }
    for(const n of this.surface.querySelectorAll<HTMLButtonElement>('#compositions button'))
      n.setAttribute('aria-pressed',String(n.dataset.still===l.preset))
    for(const prop of this.ranges){
      const el=$<HTMLInputElement>('photo-'+prop)
      const n=l[prop]
      if(+el.value!==n)el.value=String(n)
      const suffix=prop==='roll'?n.toFixed(1)+'°':prop==='exposure'?(n>0?'+':'')+n.toFixed(2):n.toFixed(2)+'×'
      text($('photo-'+prop+'-value'),suffix)
    }
  }
  private input=(e:Event)=>{
    const el=e.target as HTMLInputElement,id=el.dataset.lens as Option
    if(!this.ranges.includes(id))return
    this.lens[id]=el.valueAsNumber
    this.refresh()
  }
  private change(prop:Option,n:number) {
    const [,lo,hi]=controls[prop]
    this.lens[prop]=clamp(n,lo,hi)
    this.refresh()
  }
  private heldAction(e:Event) {
    return (e.target as HTMLElement).closest<HTMLElement>('[data-still]')?.dataset.still
  }
  private click=(e:MouseEvent)=>{
    e.stopPropagation()
    const action=this.heldAction(e)
    if(action&&!(e.detail>0&&(action==='previous'||action==='next')))this.act(action)
  }
  private hold=(e:PointerEvent)=>{
    const a=this.heldAction(e)
    if(a==='previous'||a==='next'){
      this.held=a==='previous'?-1:1
      this.lastHeld=performance.now()+240
      this.advance(this.held)
    }
  }
  private release=()=>{this.held=0}
  private blur=()=>{this.held=0;this.points.clear()}
  private advance(n:number) {
    if(this.steps){
      this.awaiting+=n
      this.dirty=true
    }
  }
  private act(a:string){
    const l=this.lens
    if(a==='close')this.leave()
    else if(a==='move'){
      this.move=!this.move
      this.canvas.classList.toggle('moving',this.move)
      $('photo-move').setAttribute('aria-pressed',String(this.move))
      text($('photo-tip'),msg(this.keys,this.move))
    }else if(a==='hide'){
      this.hidden=!this.hidden;this.surface.hidden=this.hidden
      if(this.hidden&&document.activeElement instanceof HTMLElement)document.activeElement.blur()
    }else if(a==='reset'){
      l.reset();this.refresh()
    }else if(a==='grid'){
      const grid=$('thirds')
      grid.hidden=!grid.hidden
      $('photo-grid').setAttribute('aria-pressed',String(!grid.hidden))
    }else if(a==='save'){
      if(this.working||this.snap)return
      this.dirty=this.snap=true
    }else if(a==='next'||a==='previous')this.advance(a==='next'?1:-1)
    else if(styles.includes(a as Composition)){l.choose(a as Composition);this.refresh()}
  }
  private keyDown=(e:KeyboardEvent)=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return
    if(e.target instanceof HTMLInputElement&&e.code.startsWith('Arrow'))return
    if(e.target instanceof HTMLButtonElement&&(e.code==='Space'||e.code==='Enter'))return
    const hot:Record<string,string>={Escape:'close',KeyV:'close',KeyH:'hide',KeyG:'grid',KeyR:'reset',KeyS:'save',
      Space:'save',Enter:'save',Digit1:'track',Digit2:'portrait',Digit3:'side',Digit4:'wide',KeyT:'move'}
    const a=hot[e.code]
    if(a){if(!e.repeat)this.act(a)}
    else if(e.code==='Comma'||e.code==='Period')this.advance((e.code==='Comma'?-1:1)*(e.shiftKey?12:1))
    else if(e.code==='Minus'||e.code==='Equal')this.change('zoom',this.lens.zoom*(e.code==='Minus'?.93:1.074))
    else if(e.code.startsWith('Arrow')){
      const x=e.code==='ArrowLeft'?-1:e.code==='ArrowRight'?1:0
      const y=e.code==='ArrowUp'?-1:e.code==='ArrowDown'?1:0
      if(e.shiftKey||this.move)this.lens.pan(-.02*x,-.02*y)
      else this.lens.orbit(x*.056,-y*.036)
      this.dirty=true
    }else return
    // Closing on Escape must not also pause or resume the race underneath.
    e.stopPropagation()
    e.preventDefault()
  }
  private down=(e:PointerEvent)=>{
    e.preventDefault()
    if(this.hidden){this.act('hide');return}
    if(this.points.size>=2)return
    this.canvas.setPointerCapture(e.pointerId)
    this.points.set(e.pointerId,{x:e.clientX,y:e.clientY})
  }
  private drag=(e:PointerEvent)=>{
    const a=this.points.get(e.pointerId)
    if(!a)return
    const b={x:e.clientX,y:e.clientY}
    const dx=b.x-a.x,dy=b.y-a.y
    if(this.points.size===2){
      const other=Array.from(this.points.values()).find(p=>p!==a)!
      this.change('zoom',this.lens.zoom*Math.max(10,dist(other,b))/Math.max(10,dist(other,a)))
      this.lens.pan(-dx/(innerWidth*2),-dy/(innerHeight*2))
    }else if(this.move||e.shiftKey||e.buttons===2)this.lens.pan(-dx/innerWidth,-dy/innerHeight)
    else this.lens.orbit(-dx*3.86/Math.max(380,innerWidth*.69),dy*2.1/Math.max(320,innerHeight*.87))
    this.points.set(e.pointerId,b)
    this.dirty=true
  }
  private up=(e:PointerEvent)=>{this.points.delete(e.pointerId)}
  private wheel=(e:WheelEvent)=>{
    e.preventDefault()
    this.change('zoom',this.lens.zoom*Math.exp(clamp(-e.deltaY*(e.deltaMode?.04:.00143),-.27,.27)))
  }
  private pollPad(dt:number) {
    const pad=this.keys.activePad
    if(!pad){this.selectedPad=-1;this.padButtons=0;return}
    const mask=pad.buttons.slice(0,16).reduce((v,b,i)=>b.pressed?v|(1<<i):v,0)
    const fresh=mask&~this.padButtons
    this.padButtons=mask
    if(!this.prev||this.selectedPad!==pad.index){this.selectedPad=pad.index;return}
    const {deadzone,sensitivity}=this.keys.pref
    const {x,y}=stick(pad.axes[0],pad.axes[1],deadzone,sensitivity)
    const {x:u,y:v}=stick(pad.axes[2],pad.axes[3],deadzone,sensitivity)
    const pressure=(pad.buttons[7]?.value||0)-(pad.buttons[6]?.value||0)
    const zoom=Math.abs(pressure)>.075?pressure:0
    if(x||y||u||v||zoom){
      this.lens.orbit(x*dt*2.1,-y*dt*1.8)
      this.lens.pan(u*.52*dt,v*.52*dt)
      if(zoom)this.change('zoom',this.lens.zoom*Math.exp(zoom*dt))
      this.dirty=true
    }
    if(fresh&2||fresh&512){this.leave();return}
    if(fresh&1)this.act('save')
    if(fresh&4)this.act('hide')
    if(fresh&8)this.act(styles[(styles.indexOf(this.lens.preset)+1)%styles.length])
    if(fresh&16)this.advance(-1)
    if(fresh&32)this.advance(1)
  }
  tick(now:number) {
    this.pollPad(Math.min(.05,(now-this.prev)*.001))
    this.prev=now
    if(this.stop.signal.aborted)return
    if(this.inputMode!==this.keys.device){
      this.inputMode=this.keys.device
      text($('photo-tip'),msg(this.keys,this.move))
    }
    if(this.held&&now>this.lastHeld+74){
      this.advance(this.held);this.lastHeld=now
    }
    if(!this.dirty)return
    this.dirty=false
    if(this.awaiting){
      this.lens.restore()
      this.steps!(clamp(this.lens.range-this.origin+this.awaiting,0,this.frames))
      this.awaiting=0;this.refresh()
      this.dirty=false
    }
    this.lens.render(this.snap)
    if(this.snap)this.save()
  }
  private save(){
    this.working=true;this.snap=false;this.dirty=true
    const canvas=this.canvas
    const w=canvas.width,h=canvas.height
    const name='Ninja-Rush-'+this.lens.kind.replaceAll(' ','-')+'-'+String(this.lens.range-this.origin).padStart(5,'0')+'.png'
    const button=$<HTMLButtonElement>('photo-save')
    button.disabled=true
    const complete=(blob:Blob|null)=>{
      this.working=false;button.disabled=false
      if(!blob){this.notify('Could not save this frame');return}
      const url=URL.createObjectURL(blob)
      const a=document.createElement('a')
      a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove()
      window.setTimeout(()=>URL.revokeObjectURL(url),30_000)
      if(this.stop.signal.aborted)return
      button.innerHTML=icon('check')+'<span>'+w+' × '+h+'</span>'
      clearTimeout(this.saveNotice)
      this.saveNotice=window.setTimeout(()=>button.innerHTML=icon('download')+'<span>Save PNG</span>',1680)
    }
    try{canvas.toBlob(complete,'image/png')}catch{complete(null)}
  }
  close(){
    this.stop.abort();clearTimeout(this.saveNotice)
    this.canvas.classList.remove('moving')
    this.lens.restore()
    this.surface.remove()
    document.body.classList.remove('posing')
    if(this.savedFocus instanceof HTMLElement)this.savedFocus.focus({preventScroll:true})
  }
}
