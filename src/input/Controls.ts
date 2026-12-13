import { clamp } from '../run/courses'
import type { Control, Run } from '../run/Run'
import type { Prefs } from '../ui/prefs'
import { $ } from '../ui/icons'
import {
  actions,assign,freshBindings,learnKey,mappings,padFamily,prompt,stick,
  type Action,type Capture,type Device,type Family,type Remappable,
} from './Bindings'

type Hotkey='pause'|'retry'|'mute'|'camera'|'full'|'back'|'accept'|'prev'|'next'|'playback'|'hide'|'left'|'right'|'rate'|'photo'|'prevframe'|'nextframe'|'chapter-prev'|'chapter-next'|'racepreview'
type Surface='menu'|'game'|'replay'|'count'|'loading'|'demo'|'photo'
type Contact={type:string,el:HTMLElement,anchor:number,reach:number}
const down=(mask:number,id:number)=>!!(mask&(1<<id))
const mask=(pad:Gamepad)=>pad.buttons.slice(0,17).reduce((n,b,i)=>n|(b.pressed?1<<i:0),0)
const movement=(a:Action)=>a==='run'||a==='left'||a==='right'||a==='slide'

export class Controls {
  device:Device=matchMedia('(pointer:coarse)').matches?'touch':'keys'
  family:Family='standard'
  capture?:Capture
  private map:ReturnType<typeof mappings>
  private held=new Set<string>()
  private contacts=new Map<number,Contact>()
  private jump=false
  private boost=false
  private buttons=0
  private axis=0
  private pedal=0
  private latch=false
  private contactX=0
  private lastNav=0
  private padId=-1
  private sampled?:Gamepad
  private padLocked=false
  private lastPull=-1
  constructor(readonly pref:Prefs,private surface:()=>Surface,private hot:(key:Hotkey)=>void,
    private wake:()=>void,private blur:()=>void,private bound:(message:string)=>void) {
    this.map=mappings(pref.bindings)
    window.addEventListener('keydown',this.down)
    window.addEventListener('keyup',this.up)
    window.addEventListener('blur',this.background)
    document.addEventListener('visibilitychange',this.visibility)
    document.addEventListener('pointerdown',this.pointerDown)
    document.addEventListener('pointermove',this.pointerMove)
    for(const name of ['pointerup','pointercancel','lostpointercapture'] as const) {
      document.addEventListener(name,this.pointerEnd)
    }
    document.addEventListener('contextmenu',e=>{ if(this.surface()!=='menu')e.preventDefault() })
  }

  get touch(){
    return this.pref.controls==='touch'||(this.pref.controls==='auto'&&this.device==='touch')
  }
  get gamepad(){return this.device==='pad'&&!this.touch}
  get activePad(){return this.sampled}
  get automatic(){return this.pref.auto||this.latch}
  label(a:Action){return prompt(this.pref.bindings,this.gamepad?'pad':'keys',a,this.family)}
  private action(a:Action) {
    if(a==='camera'||a==='retry')this.hot(a)
    if(a==='jump')this.jump=true
    if(a==='boost')this.boost=true
    if(a==='run')this.latch=false
  }
  resetBindings(d:Remappable){
    Object.assign(this.pref.bindings[d],freshBindings()[d])
    this.map=mappings(this.pref.bindings)
    this.held.clear();this.capture=undefined
  }
  private bind(code:string|number){
    const c=this.capture
    if(!c)return
    const result=assign(this.pref.bindings,c,code)
    if(!result.ok){this.bound('Choose a different '+(c.device==='keys'?'key':'button'));return}
    this.held.clear();this.map=mappings(this.pref.bindings)
    this.capture=undefined
    this.bound(result.swap?'Swapped with '+actions[result.swap]:actions[c.action]+' saved')
  }
  private down=(e:KeyboardEvent)=>{
    if(e.altKey||e.metaKey||e.isComposing)return
    const code=e.code
    const state=this.surface(),ui=state==='menu'
    if(state==='photo')return
    const a=this.map.keys.get(code)
    // Keep platform shortcuts available outside a race. Ctrl can also be
    // held for a slide while the player presses movement or jump.
    if(e.ctrlKey&&!code.startsWith('Control')&&(ui||!a||a==='retry'||a==='camera'))return
    if(e.repeat){
      if(a&&!ui)e.preventDefault()
      return
    }
    this.device='keys'
    learnKey(code,e.key)
    this.wake()
    if(this.capture){
      e.preventDefault()
      if(code==='Escape'){this.capture=undefined;this.bound('Binding cancelled')}
      else if(this.capture.device==='keys')this.bind(code)
      return
    }
    if(code==='Escape'||code==='KeyP'&&!ui) {
      e.preventDefault();this.hot(ui?'back':'pause');return
    }
    if(code==='KeyM'||code==='KeyF') {
      e.preventDefault();this.hot(code==='KeyM'?'mute':'full');return
    }
    if(ui){
      const onForm=e.target instanceof HTMLSelectElement||e.target instanceof HTMLInputElement
      if(onForm&&code!=='ArrowUp'&&code!=='ArrowDown')return
      if(a&&movement(a)&&!code.startsWith('Arrow'))this.held.add(code)
      if((code==='Space'||code==='Enter')&&!(e.target instanceof HTMLButtonElement)){
        e.preventDefault();this.hot('accept')
      } else if(['ArrowRight','ArrowDown','ArrowUp','ArrowLeft'].includes(code)){
        e.preventDefault();this.hot(code==='ArrowLeft'||code==='ArrowUp'?'prev':'next')
      }
      return
    }
    if(state==='replay'||state==='demo'){
      if(a==='camera') {this.hot('camera');e.preventDefault();return}
      if(state==='replay'&&code==='KeyV'){e.preventDefault();this.hot('photo');return}
      if(state==='replay'&&code==='KeyT'){e.preventDefault();this.hot('racepreview');return}
      if(state==='replay'&&(code==='ArrowUp'||code==='ArrowDown')){
        e.preventDefault();this.hot(code==='ArrowUp'?'chapter-prev':'chapter-next');return
      }
      if(state==='replay'&&(code==='Period'||code==='Comma')){
        e.preventDefault();this.hot(code==='Period'?'nextframe':'prevframe');return
      }
      if(state==='demo'&&code==='Tab'){this.hot('pause');e.preventDefault();return}
      if(state==='demo'&&code==='KeyT'){this.hot('rate');e.preventDefault();return}
      if(code==='Space'||code==='Enter'){this.hot('playback');e.preventDefault()}
      if(code==='KeyH'&&state==='replay')this.hot('hide')
      if(code==='ArrowLeft'||code==='ArrowRight'){
        e.preventDefault();this.hot(code==='ArrowLeft'?'left':'right')
      }
      return
    }
    if(code==='Tab'){this.hot('pause');e.preventDefault();return}
    if(!a)return
    e.preventDefault()
    if(state==='loading'&&!movement(a))return
    this.held.add(code)
    this.action(a)
  }
  private up=(e:KeyboardEvent)=>{this.held.delete(e.code)}
  private pointerDown=(e:PointerEvent)=>{
    const target=e.target as HTMLElement
    if(!target.closest)return
    this.wake()
    const finger=e.pointerType==='touch'||e.pointerType==='pen'
    if(finger)this.device='touch'
    else if(this.device==='pad')this.device='keys'
    const s=this.surface()
    if(s!=='game'&&s!=='count')return
    let el=target.closest<HTMLElement>('[data-touch]')||(target.id==='venue'?target:null)
    if(!el||e.button!==0&&e.button!==2)return
    e.preventDefault()
    let type=el.dataset.touch||''
    let anchor=e.clientX,reach=Math.min(108,Math.max(44,innerWidth*.094))
    if(!type){
      if(this.touch) {
        const steeringSide=this.pref.leftHanded?e.clientX>innerWidth*.55:e.clientX<innerWidth*.45
        type=steeringSide?'drag':'jump'
        el=$(steeringSide?'joystick':'jump-key')
        reach=clamp(innerWidth*.12,38,86)
      }else{
        this.latch=true
        type=e.button===2?'slide':'mouse'
      }
    }
    if(type==='stick'){
      const rect=el.getBoundingClientRect()
      anchor=rect.left+rect.width*.5;reach=rect.width*.38
    }
    if(type==='jump'||type==='mouse')this.jump=true
    if(type==='boost')this.boost=true
    const contact={type,el,anchor,reach}
    this.contacts.set(e.pointerId,contact)
    el.classList.add('pressed')
    el.setPointerCapture(e.pointerId)
    this.moveStick(contact,e.clientX)
  }
  private pointerMove=(e:PointerEvent)=>{
    const hit=this.contacts.get(e.pointerId)
    if(hit)this.moveStick(hit,e.clientX)
  }
  private moveStick(contact:Contact,x:number){
    const {type,reach,anchor}=contact
    if(type!=='stick'&&type!=='drag'&&type!=='mouse')return
    this.contactX=stick((x-anchor)/reach,0,this.pref.deadzone,this.pref.sensitivity).x
    if(type!=='mouse')$('joystick').style.setProperty('--shift',this.contactX.toFixed(3))
  }
  private pointerEnd=(e:PointerEvent)=>{
    const hit=this.contacts.get(e.pointerId)
    if(!hit)return
    this.contacts.delete(e.pointerId)
    if(!Array.from(this.contacts.values()).some(c=>c.el===hit.el)){
      hit.el.classList.remove('pressed')
      if(hit.type==='stick'||hit.type==='drag'||hit.type==='mouse'){
        this.contactX=0;$('joystick').style.removeProperty('--shift')
      }
    }
  }
  private visibility=()=>{if(document.hidden)this.background()}
  private background=()=>{this.clear(true);this.blur()}

  clear(hard=false){
    // Retain a physically held direction across pause or the loading screen.
    // Keyup runs on every surface, including menus. Blur is a hard release.
    for(const code of this.held){
      const a=this.map.keys.get(code)
      if(hard||!a||!movement(a))this.held.delete(code)
    }
    this.latch=false;this.lastPull=-1
    this.pulses()
    this.contactX=this.axis=this.pedal=0
    this.contacts.forEach(({el},id)=>{
      el.classList.remove('pressed')
      if(el.hasPointerCapture(id))el.releasePointerCapture(id)
    })
    this.contacts.clear()
    $('joystick')?.style.removeProperty('--shift')
  }
  pulses(){this.jump=this.boost=false}
  rewind(){this.lastPull=-1;this.pulses()}
  pulseGamepad(ms:number,strength:number) {
    if(!this.pref.vibration)return
    if(this.gamepad&&this.padId>=0){
      const pad=navigator.getGamepads?.()[this.padId]
      const motor=pad?.vibrationActuator
      if(motor?.playEffect)void motor.playEffect('dual-rumble',{duration:ms,strongMagnitude:strength*.65,weakMagnitude:strength}).catch(()=>{})
    }
    if(this.touch&&navigator.vibrate&&strength>=.5&&document.hasFocus())navigator.vibrate(Math.round(ms*.45))
  }
  poll(now:number){
    this.sampled=undefined
    if(this.padLocked||!navigator.getGamepads)return
    let pads:(Gamepad|null)[]
    try{pads=navigator.getGamepads()}catch{this.padLocked=true;return}
    let pad:Gamepad|undefined
    for(const p of pads){
      if(!p?.connected||p.mapping!=='standard')continue
      if(!pad||p.index===this.padId)pad=p
      if(p.buttons.some(b=>b.pressed)||Math.hypot(p.axes[0],p.axes[1])>.39){pad=p;break}
    }
    if(!pad){
      const lost=this.padId>=0&&this.device==='pad'
      this.padId=-1;this.buttons=this.axis=this.pedal=0
      if(lost){this.device='keys';this.blur()}
      return
    }
    const old=this.padId===pad.index?this.buttons:0
    this.sampled=pad
    this.padId=pad.index
    this.buttons=mask(pad)
    const pressed=(i:number)=>down(this.buttons&~old,i)
    const {x,y}=stick(pad.axes[0]||0,pad.axes[1]||0,this.pref.deadzone,this.pref.sensitivity)
    this.axis=x
    const run=this.pref.bindings.pad.run
    const pedal=run===7||run===6?pad.buttons[run]?.value||0:0
    this.pedal=Math.max(-y,pedal<.14?0:pedal)
    if(!this.buttons&&Math.abs(x)<.1&&Math.abs(y)<.1&&this.pedal<.15)return
    this.device='pad';this.family=padFamily(pad.id)
    if(old!==this.buttons)this.wake()
    if(this.capture){
      if(pressed(9)){this.capture=undefined;this.bound('Binding cancelled')}
      else if(this.capture.device==='pad'){
        const id=pad.buttons.findIndex((_,i)=>pressed(i))
        if(id>=0)this.bind(id)
      }
      return
    }
    const ui=this.surface()
    if(ui==='photo')return
    if(pressed(9)){this.hot(ui==='menu'?'accept':'pause');return}
    if(ui==='menu'){
      if(pressed(0))this.hot('accept')
      else if(pressed(1))this.hot('back')
      else if(pressed(12)||pressed(13))this.hot(pressed(12)?'prev':'next')
      else if(pressed(14)||pressed(15))this.hot(pressed(14)?'left':'right')
      else if(now-this.lastNav>240&&(Math.abs(y)>.56||Math.abs(x)>.56)){
        this.hot(Math.abs(y)>Math.abs(x)?y<0?'prev':'next':x<0?'left':'right')
        this.lastNav=now
      }
    } else if(ui==='replay'||ui==='demo'){
      if(pressed(0))this.hot('playback')
      if(pressed(1))this.hot('pause')
      if(pressed(14)||pressed(15))this.hot(pressed(14)?'left':'right')
      if(pressed(2)&&ui==='replay')this.hot('hide')
      if(pressed(3))this.hot('camera')
      if(pressed(5))this.hot('rate')
      if(pressed(4)&&ui==='replay')this.hot('photo')
      if(ui==='replay'){
        if(pressed(12)||pressed(13))this.hot(pressed(12)?'chapter-prev':'chapter-next')
        if(pressed(8))this.hot('racepreview')
      }
    } else if(ui!=='loading') {
      for(const [id,a] of this.map.pad)if(pressed(id))this.action(a)
    }
  }
  sample(r:Run):Control {
    let run=this.automatic?1:this.pedal
    let slide=false,heldJump=false
    let left=false,right=false
    const read=(a?:Action)=>{
      if(a==='run')run=1
      else if(a==='slide')slide=true
      else if(a==='left')left=true
      else if(a==='right')right=true
      else if(a==='jump')heldJump=true
    }
    for(const code of this.held)read(this.map.keys.get(code))
    for(const [id,a] of this.map.pad)if(down(this.buttons,id))read(a)
    for(const hit of this.contacts.values()) {
      if(hit.type==='slide')slide=true
      if(hit.type==='stick'||hit.type==='drag')run=1
      if(hit.type==='jump'||hit.type==='mouse')heldJump=true
    }
    const steer=clamp(+right-+left+this.axis+this.contactX,-1,1)
    if(r.status==='ready'&&this.jump) {
      // A click or a jump press from rest begins a one-button run. The same
      // press cannot spend the first jump before the take-off zone.
      if(run<=0){run=1;this.latch=true}
      this.jump=false
    }
    if(this.pref.holdPull&&heldJump&&r.status==='hold'&&r.holdTime>.21){
      const m=r.mark
      if(m?.hold==='chimney'&&r.climbBeat.open&&r.climbBeat.phase>.65)this.jump=true
      if(m?.hold==='ladder'&&r.pull<=0&&r.rung<m.rise)this.jump=true
      if(m?.hold==='rope'&&!r.ropeReady&&r.clock-this.lastPull>=.53)this.jump=true
    }
    if(this.jump)this.lastPull=r.clock
    const c={run,steer,slide,jump:this.jump,boost:this.boost}
    this.pulses()
    return c
  }
}
