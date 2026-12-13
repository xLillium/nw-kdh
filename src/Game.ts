import type { Arena } from './world/Arena'
import type { Quality } from './render/Optics'
import { MotionFrame } from './render/MotionFrame'
import { Score } from './audio/Score'
import { Controls } from './input/Controls'
import { actionList,type Action,type Device } from './input/Bindings'
import { COURSES,CIRCUITS,TOWER,clamp } from './run/courses'
import { Run,STEP,type RunMode } from './run/Run'
import { Practice,nextPace,type DrillAction } from './run/Practice'
import { Playback,Recorder,best,keep,type Tape } from './run/records'
import { previews } from './run/previews'
import { cameraName,chapterTicks,nextCamera,type ReplayCamera } from './run/replay'
import { Series,combined,type SeriesResult,type Competition } from './run/series'
import { $,icon,n2,text } from './ui/icons'
import { Hud } from './ui/Hud'
import { Photo } from './ui/Photo'
import { readPrefs,savePrefs } from './ui/prefs'
import { panelView,changeOption,type Page,type Panel,type Selection } from './ui/menu'

const RAF=()=>new Promise(requestAnimationFrame)
const active=(page:Page)=>page==='game'||page==='count'||page==='replay'
const primary:Partial<Record<Page,string>>={home:'play',pause:'back',settings:'back',courses:'play',guide:'back',
  splits:'watch-splits',series:'tour',resetSeries:'back',drill:'attempt'}
type StartOptions={replay?:Tape,tour?:Series,lesson?:Practice}
type Activity='count'|'game'|'replay'
const soundBtn=document.querySelector<HTMLElement>('[data-go=sound]')!
const fullBtn=document.querySelector<HTMLElement>('[data-go=full]')!
const stageKey='ninja-rush/selection/v1'

export class Game {
  arena?:Arena
  race=new Run()
  pref=readPrefs()
  readonly score=new Score()
  private photo?:Photo
  readonly keys=new Controls(this.pref,()=>this.photo?'photo':this.page==='loading'?'loading':this.page==='game'&&this.lesson?.demo?'demo':
    active(this.page)?this.page as Activity:'menu',
    action=>this.command(action==='next'?'next-nav':action),()=>this.unlock(),()=>this.interrupt(),
    message=>{this.applyPrefs();this.screen('bindings',true);this.notice(message)})
  readonly hud=new Hud(this.keys,this.pref)
  selection:Selection={stage:0,mode:'standard',obstacle:0}
  page:Page='home'
  private activity:Activity='count'
  private stack:Page[]=[]
  private help:Device='keys'
  private error=''
  private set?:Promise<Arena|undefined>
  private quality?:Quality
  private fallback=false
  private startSelection={...this.selection}
  private initial=false
  private count=0
  private go=0
  private again=false
  private accumulator=0
  private motion=new MotionFrame()
  private shadow=new MotionFrame()
  private last=0
  private lastClock=0
  private ceremony=0
  private rate=1
  private playing=true
  private hidden=false
  private dirty=false
  private scrub?:number
  private recorder?:Recorder
  private ghost?:Playback
  private watching?:Playback
  private chapters:number[]=[]
  private angle:ReplayCamera='director'
  private get preview(){return !!this.watching&&this.watching.tape===previews[this.watching.tape.id]}
  private get raceCamera():ReplayCamera{
    return this.watching?this.pref.reduced&&this.angle==='director'?'broadcast':this.angle:this.pref.camera
  }
  private tape?:Tape
  private previous?:Tape
  private personal=false
  private split?:Tape
  private compare?:Tape
  private recordMode:RunMode='standard'
  private readonly series={standard:new Series('standard'),elimination:new Series('elimination')}
  private seriesMode:Competition='standard'
  private history=false
  private lesson?:Practice
  private lessonEnd?:DrillAction
  private held?:{race:Run,activity:Activity,go:number,count:number,rate:number}
  private tour?:Series
  private outcome?:SeriesResult
  private watchFrom:Page='records'
  private watchStack:Page[]=[]
  private lastRace?:Run
  private toast?:number
  private saveNext=0
  private controlsOn=true
  private loaded=false
  pausedForTest=false
  constructor(){
    try{
      const data=JSON.parse(localStorage.getItem(stageKey)||'null')
      if(data&&Number.isInteger(data.stage)&&CIRCUITS[data.stage]&&['standard','practice','elimination'].includes(data.mode)){
        const obstacle=clamp(Number(data.obstacle)|0,0,CIRCUITS[data.stage].events.length-1)
        this.selection={stage:data.stage,mode:data.mode,obstacle}
      }
    }catch{/* Defaults above also work in private sessions. */}
    this.audio()
    this.updateButtons()
    this.drawHome()
    document.addEventListener('fullscreenchange',()=>this.updateButtons())
    fullBtn.hidden=!document.fullscreenEnabled
    document.addEventListener('click',this.click)
    document.addEventListener('pointerover',e=>{
      const target=(e.target as Element).closest('button')
      if(!target||target.hasAttribute('data-touch')||e.pointerType!=='mouse'||target.contains(e.relatedTarget as Node))return
      if(this.initial)this.score.play('hover',0,.66)
    })
    document.addEventListener('input',this.change)
    const slider=$<HTMLInputElement>('seek')
    slider.onpointerdown=()=>{this.hud.scrubbing=true}
    slider.onpointerup=slider.onpointercancel=slider.onlostpointercapture=()=>{this.hud.scrubbing=false}
    const resize=()=>{
      this.arena?.gfx.resize()
      this.photo?.refresh()
      this.dirty=true
    }
    window.addEventListener('resize',resize)
    window.visualViewport?.addEventListener('resize',resize)
    window.addEventListener('pagehide',e=>{
      this.suspend()
      if(!e.persisted){
        if(this.arena)this.arena.gfx.onLoss=undefined
        this.arena?.dispose();this.score.dispose()
      }
    })
    document.documentElement.classList.toggle('reduce',this.pref.reduced)
    requestAnimationFrame(this.loop)
    // Decode the athlete and far skyline while the player browses the menu.
    // The title remains interactive even on a network or GPU failure.
    setTimeout(()=>{if(!this.set&&document.visibilityState==='visible')void this.prepare()},300)
  }
  private drawHome(){
    const {stage,mode,obstacle}=this.selection,c=CIRCUITS[stage]
    $('series-entry').classList.toggle('continue',this.series.standard.pending||this.series.elimination.pending)
    const sub=mode==='standard'?c.vertical?'25 m':c.round+' '+n2(stage+1):mode==='practice'?'Practice':'One life'
    const title=mode==='practice'?c.events[obstacle].name:c.name
    $('now').innerHTML=`<i>${icon('flag')}</i><small>${sub}</small><b></b>${title}${icon('right')}`
    text($('start').firstElementChild as HTMLElement,mode==='practice'?'Practice':'Start run')
    try{localStorage.setItem(stageKey,JSON.stringify(this.selection))}catch{/* no write permission */}
  }
  private unlock(){
    if(!this.initial){this.initial=true;void this.score.unlock()}
  }
  private audio(){
    const p=this.pref
    this.score.setVolume(p.muted?0:p.master,p.music,p.effects)
  }
  private updateButtons(){
    const muted=this.pref.muted,full=!!document.fullscreenElement
    soundBtn.innerHTML=icon(muted?'muted':'volume')
    soundBtn.title=muted?'Unmute':'Mute'
    soundBtn.setAttribute('aria-label',soundBtn.title)
    fullBtn.innerHTML=icon(full?'exit':'full')
    fullBtn.title=full?'Exit fullscreen':'Fullscreen'
    fullBtn.setAttribute('aria-label',fullBtn.title)
  }
  private applyPrefs(){
    this.audio()
    this.updateButtons()
    document.documentElement.classList.toggle('reduce',this.pref.reduced)
    savePrefs(this.pref)
    this.dirty=true
  }
  private change=(e:Event)=>{
    const el=e.target as HTMLInputElement
    if(el.id==='seek'){
      this.scrub=el.valueAsNumber
      return
    }
    const key=el.dataset.pref
    if(key!=='master'&&key!=='music'&&key!=='effects'&&key!=='deadzone'&&key!=='sensitivity'&&key!=='shake')return
    this.pref[key]=el.valueAsNumber/100
    text(el.nextElementSibling as HTMLElement,el.value)
    this.audio()
    if(this.saveNext)clearTimeout(this.saveNext)
    this.saveNext=window.setTimeout(()=>savePrefs(this.pref),180)
  }
  private notice(str:string){
    const t=$('toast')
    text(t,str);t.hidden=false
    clearTimeout(this.toast)
    this.toast=window.setTimeout(()=>{t.hidden=true},1080)
  }
  private click=(e:MouseEvent)=>{
    if(this.photo)return
    const target=e.target as HTMLElement
    if(this.page==='replay'&&target.id==='venue'){
      if(this.hidden){this.hidden=false;this.dirty=true}
      else this.command('playback')
      return
    }
    const button=target.closest<HTMLElement>('[data-go]')
    if(button) {
      this.unlock()
      this.command(button.dataset.go!)
    }
  }
  /** Scene changes discard the fractional tick. Menus and the camera
   * freeze that exact fraction, including the matching supports and ghost. */
  private switchRun(race:Run) {
    this.motion.clear();this.shadow.clear()
    this.accumulator=0
    return this.race=race
  }
  private screen(next:Page,redraw=false) {
    if(!redraw){
      if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
      this.page=next
      this.last=0
      if(next==='count'||next==='game'||next==='replay')this.activity=next
    }
    const title=next==='home'||this.stack.includes('home')&&!active(next)&&next!=='loading'&&next!=='result'&&next!=='pause'
    const cover=$('home'),panel=$('overlay')
    cover.hidden=!title
    cover.inert=next!=='home'
    $('loading').hidden=next!=='loading'
    $('hud').hidden=!active(next)
    panel.hidden=active(next)||next==='home'||next==='loading'
    panel.classList.toggle('editing',redraw)
    if(!panel.hidden){
      const offset=redraw?panel.querySelector('.layer')?.scrollTop:0
      const prior=redraw?(document.activeElement as HTMLElement)?.dataset.go:undefined
      const data=next==='records'?{...this.selection,mode:this.recordMode}:this.selection
      const series=this.series[next==='records'?this.recordMode==='elimination'?'elimination':'standard':this.seriesMode]
      panelView({panel:next as Panel,selection:data,pref:this.pref,help:this.help,
        series,history:this.history,tour:this.tour,outcome:this.outcome,lesson:this.lesson,
        r:this.race,watching:!!this.watching,personal:this.personal,previous:this.previous,
        split:this.split,compare:this.compare,error:this.error,capture:this.keys.capture,family:this.keys.family})
      if(next==='settings'){
        const gfx=this.arena?.gfx
        text($('pref-status'),(gfx?gfx.hardware.webgpu?'WebGPU':'WebGL2':'Automatic rendering')+
          (this.quality!==this.pref.quality&&this.quality?' · Graphics changes apply on the next start.':''))
      }
      if(redraw&&prior)panel.querySelector<HTMLElement>('[data-go="'+prior+'"]')?.focus({preventScroll:true})
      if(offset)panel.querySelector('.layer')!.scrollTop=offset
    }else if(!redraw)panel.replaceChildren()
  }
  private panel(next:Panel) {
    if(this.page===next)return
    if(next==='records')this.recordMode=this.selection.mode==='elimination'?'elimination':'standard'
    if(next==='guide'||next==='bindings')this.help=this.keys.touch?'touch':this.keys.gamepad?'pad':'keys'
    this.stack.push(this.page)
    this.screen(next)
  }
  private back(){
    if(this.page==='error'||this.page==='loading')return
    if(this.page==='drill')return this.leaveLesson()
    if(this.page==='pause'){this.resume();return}
    if(active(this.page)){this.pause();return}
    const from=this.stack.pop()
    if(!from||this.page==='result'){this.home();return}
    this.screen(from)
  }
  private interrupt(){
    if(!active(this.page)||this.pausedForTest||this.photo)return
    this.pause()
  }
  private suspend(){
    if(this.tour&&!this.lesson&&!this.outcome&&!this.watching&&this.recorder?.race===this.race)this.tour.suspend(this.recorder)
  }
  private pause(){
    if(!active(this.page))return
    this.suspend()
    this.keys.clear();this.again=false
    this.score.setScene('pause',this.race.course.id)
    this.stack=[]
    this.screen('pause')
  }
  private resume(){
    if(this.page!=='pause')return
    this.keys.clear()
    this.stack=[]
    this.screen(this.activity)
    this.score.setScene(this.activity==='count'?'menu':this.playing?'run':'pause',this.race.course.id)
    this.dirty=true
  }
  private home(){
    this.suspend()
    this.lesson=this.held=this.lessonEnd=undefined
    this.tour=this.outcome=undefined
    this.stack=[]
    this.keys.clear()
    this.watching=undefined;this.ghost=undefined
    this.score.setScene('menu',this.selection.stage)
    this.drawHome()
    this.screen('home')
  }
  private activeElements(){
    const area=this.page==='home'?$('home'):$('overlay')
    return Array.from(area.querySelectorAll<HTMLElement>('button:not(:disabled),input')).filter(x=>x.offsetWidth>0)
  }
  private navigate(a:string){
    if(active(this.page)||this.page==='loading')return
    const list=this.activeElements()
    const focus=list.indexOf(document.activeElement as HTMLElement)
    const preferred=list.findIndex(e=>e.dataset.go===primary[this.page])
    const idx=focus>=0?focus:preferred>=0?preferred:0
    if(a==='accept'){list[idx]?.click();return}
    if(!list.length)return
    if(a==='left'||a==='right'){
      const el=list[focus]
      if(el instanceof HTMLInputElement){
        if(a==='left')el.stepDown(5)
        else el.stepUp(5)
        el.dispatchEvent(new Event('input',{bubbles:true}))
        return
      }
      a=a==='left'?'prev':'next'
    }
    const next=list[focus<0?idx:(idx+(a==='next'?1:-1)+list.length)%list.length]
    next.focus({preventScroll:true});next.scrollIntoView({block:'nearest',behavior:this.pref.reduced?'instant':'smooth'})
  }
  command(a:string):void {
    if(this.photo)return
    if(this.lesson?.demo&&this.page==='game'){
      if(a==='left'||a==='right')a='route'
      else if(a==='rate')a='tempo'
      else if(a==='playback')a=this.lesson.inRace?'leave':'attempt'
    }
    if(this.keys.capture){
      this.keys.capture=undefined
      if(a==='back'||a.startsWith('bind-')){this.screen('bindings',true);return}
    }
    if((a==='left'||a==='right')&&!active(this.page)){this.navigate(a);return}
    if(a==='accept'||a==='prev'||a==='next-nav'){this.navigate(a==='next-nav'?'next':a);return}
    if(a==='back'||a==='home'||a==='stop'||a==='leave')this.score.play('back')
    else if(['play','restart','race','drill','next','tour','abandon','attempt','onward'].includes(a))this.score.play('start')
    else if(!['retry','hide','mute','sound','pause','playback'].includes(a))this.score.play('select')
    const [act,param]=a.split('-')
    const index=Number(param)
    const select=this.selection
    const lesson=this.lesson
    const redraw=()=>this.screen(this.page,true)
    switch(act){
      case 'back':return this.back()
      case 'home':return this.home()
      case 'pause':return this.pause()
      case 'photo':return this.openPhoto()
      case 'nextframe':case 'prevframe':
        if(this.watching&&this.page==='replay'){
          this.playing=false
          this.score.setScene('pause',this.race.course.id)
          this.scrub=(this.watching.frame+(a==='nextframe'?1:-1))*STEP
        }
        return
      case 'reload':return location.reload()
      case 'sound':case 'mute':
        this.pref.muted=!this.pref.muted;this.applyPrefs()
        if(this.page==='settings')redraw()
        if(active(this.page))this.notice(this.pref.muted?'Sound off':'Sound on')
        if(!this.pref.muted)this.score.play('select')
        return
      case 'full':
        if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{})
        else if(document.fullscreenEnabled)void document.documentElement.requestFullscreen().catch(()=>this.notice('Fullscreen unavailable'))
        return
      case 'camera':
        if(this.watching&&this.page==='replay'){
          this.angle=nextCamera(this.raceCamera,this.pref.reduced)
          this.arena?.rig.reset();this.arena?.director.reset()
          this.notice(cameraName(this.angle));this.dirty=true
          return
        }
        changeOption(this.pref,'camera');this.applyPrefs()
        this.notice(this.pref.camera==='profile'?'Side view':this.pref.camera)
        if(this.watching&&!this.playing)this.arena?.rig.reset()
        return
      case 'guide':case 'settings':case 'courses':case 'records':case 'bindings':return this.panel(act)
      case 'series':{
        const fromResult=this.page==='result'
        if(fromResult)this.home()
        if(param==='record')this.seriesMode=this.recordMode==='elimination'?'elimination':'standard'
        else if(!fromResult){
          const previous=this.series[this.seriesMode].pending
          const other=this.seriesMode==='standard'?'elimination':'standard'
          if(!previous&&this.series[other].pending)this.seriesMode=other
        }
        this.history=param==='record'&&!!this.series[this.seriesMode].best
        return this.panel('series')
      }
      case 'standings':this.history=!this.history;return redraw()
      case 'resetSeries':return this.panel('resetSeries')
      case 'abandon':
        if(this.page!=='resetSeries')return
        this.series[this.seriesMode].clear()
        return void this.start({tour:this.series[this.seriesMode]})
      case 'tour':return void this.start({tour:this.series[this.seriesMode]})
      case 'help':
        if(param==='keys'||param==='touch'||param==='pad')this.help=param
        return redraw()
      case 'bind':
        if(this.help!=='touch'&&actionList.includes(param as Action)){
          this.keys.capture={device:this.help,action:param as Action}
          return redraw()
        }
        return
      case 'defaults':
        if(this.help==='touch'){this.pref.leftHanded=false;this.pref.sensitivity=1;this.pref.deadzone=.16}
        else this.keys.resetBindings(this.help)
        this.applyPrefs();this.notice('Default controls restored')
        return redraw()
      case 'set':changeOption(this.pref,param);this.applyPrefs();return redraw()
      case 'course':select.stage=index;select.obstacle=0;this.drawHome();return redraw()
      case 'mode':
        if(this.page==='records')this.recordMode=param as RunMode
        else if(this.page==='series'){
          this.seriesMode=param==='elimination'?'elimination':'standard'
          this.history=false
        }
        else {select.mode=param as RunMode;this.drawHome()}
        return redraw()
      case 'section':
        select.obstacle=index;this.drawHome();return redraw()
      case 'next':
        select.stage=(this.race.course.id+1)%CIRCUITS.length;select.mode=this.race.mode;select.obstacle=0
        this.drawHome();return void this.start()
      case 'encore':
        select.stage=TOWER.id;select.mode=this.race.mode;select.obstacle=0
        this.drawHome();return void this.start()
      case 'play':return void this.start()
      case 'race':
        select.stage=index;select.obstacle=0;select.mode=this.recordMode;this.drawHome();return void this.start()
      case 'drill':return void this.start({lesson:param==='current'?
        new Practice(this.race.course.id,this.race.at):new Practice(select.stage,select.obstacle)})
      case 'example':
        if(this.page!=='pause'||lesson||this.watching||this.race.reached)return
        this.held={race:this.race,activity:this.activity,count:this.count,go:this.go,rate:this.rate}
        this.lesson=new Practice(this.race.course.id,this.race.at,true)
        if(this.race.mega&&this.lesson.choices.length>1)this.lesson.route=1
        return this.restartLesson(true)
      case 'leave':return this.leaveLesson()
      case 'attempt':return lesson?.inRace?this.leaveLesson():this.restartLesson(false)
      case 'show':return this.restartLesson(true)
      case 'onward':{
        const n=lesson?.next
        if(!n||!lesson||lesson.inRace)return
        const next=new Practice(n.stage,n.at)
        next.demoRate=lesson.demoRate;next.speed=lesson.speed
        return void this.start({lesson:next})
      }
      case 'route':
        if(lesson?.demo&&lesson.choices.length>1){
          lesson.route=(lesson.route+1)%lesson.choices.length
          this.restartLesson(true)
        }
        return
      case 'tempo':
        if(!lesson)return
        if(lesson.demo)lesson.demoRate=nextPace(lesson.demoRate)
        else lesson.speed=nextPace(lesson.speed)
        this.rate=lesson.pace;this.dirty=true
        if(!active(this.page))redraw()
        return
      case 'restart':
        if(this.watching)return void this.start({replay:this.watching.tape})
        Object.assign(select,this.startSelection);this.drawHome();return void this.start()
      case 'retry':
        if(this.page==='pause')this.resume()
        if(this.page==='game'&&this.race.mode!=='elimination')this.again=true
        return
      case 'splits':
        this.split=param==='last'?this.tape:param==='mega'?best(0,this.recordMode,true):
          param.startsWith('leg')?this.series[this.seriesMode].best?.[Number(param.slice(3))]:best(index,this.recordMode)
        this.compare=param==='last'?this.previous:undefined
        if(this.split)this.panel('splits')
        return
      case 'preview':case 'watch':{
        const tape=act==='preview'?previews[select.stage]:param==='last'?this.tape:param==='splits'?this.split:
          param==='mega'?best(0,this.recordMode,true):best(index,this.recordMode)
        if(!tape)return
        this.angle=this.pref.reduced?this.pref.camera:'director'
        this.watchFrom=this.page
        this.watchStack=this.stack.slice()
        this.lastRace=this.race
        return void this.start({replay:tape})
      }
      case 'stop':return this.leaveReplay()
      case 'chapter':{
        if(!this.watching||this.page!=='replay')return
        const frame=this.chapters[this.race.at+(param==='next'?1:-1)]
        if(frame!==undefined)this.scrub=frame*STEP
        return
      }
      case 'racepreview':
        if(this.preview&&this.page==='replay')return void this.start()
        return
      case 'rate':
        this.rate=this.rate===1?.5:this.rate===.5?.25:this.rate===.25?2:1;this.dirty=true;return
      case 'hide':this.hidden=!this.hidden;this.dirty=true;return
      case 'left':case 'right':
        if(this.watching)this.scrub=this.watching.frame*STEP+(a==='left'?-2:2)
        return
      case 'playback':
        if(this.watching){
          if(!this.playing&&this.watching.frame>=this.watching.tape.frames)this.scrub=0
          this.playing=!this.playing
          this.score.setScene(this.playing?'run':'pause',this.race.course.id);this.dirty=true
        }
        return
    }
  }
  private restartLesson(demo:boolean,instant=false){
    const lesson=this.lesson
    if(!lesson)return
    lesson.reset(demo)
    this.lessonEnd=undefined
    this.stack=[]
    if(instant&&!demo)this.keys.rewind()
    else this.keys.clear()
    this.switchRun(new Run(lesson.stage,'practice',lesson.at))
    this.hud.setup(this.race,false)
    this.arena!.reset()
    this.rate=lesson.pace
    this.go=0;this.again=false
    this.count=demo||instant?0:1.8
    this.screen(this.count?'count':'game')
    this.score.setScene(this.count?'menu':'run',lesson.stage)
    if(this.count)this.score.play('countdown')
    this.dirty=true
  }
  private leaveLesson(){
    const lesson=this.lesson
    if(!lesson)return
    const held=this.held
    this.lesson=this.held=this.lessonEnd=undefined
    this.keys.clear();this.again=false
    if(held){
      this.switchRun(held.race);this.activity=held.activity
      this.count=held.count;this.go=held.go;this.rate=held.rate
      this.stack=[]
      this.hud.setup(this.race,false,this.previous,this.tour?combined(this.tour.rounds):undefined)
      this.arena!.reset()
      this.score.setScene('pause',this.race.course.id)
      this.screen('pause');this.dirty=true
      return
    }
    this.selection.stage=lesson.stage;this.selection.obstacle=lesson.at
    this.home();this.panel('courses')
  }
  private finishLesson(end:DrillAction){
    this.lessonEnd=undefined
    if(end==='clear'){
      this.keys.clear()
      this.score.play('clear')
      this.score.setScene('finish',this.race.course.id)
      this.stack=[]
      this.screen('drill')
    }else this.restartLesson(end==='loop',true)
  }
  private leaveReplay(){
    this.watching=undefined;this.keys.clear()
    this.stack=this.watchStack
    this.switchRun(this.lastRace||new Run())
    this.score.setScene(this.stack.includes('home')||this.watchFrom==='records'?'menu':'finish',this.race.course.id)
    this.screen(this.watchFrom)
    if(this.watchFrom==='result'||this.stack.includes('result')){
      this.arena?.reset()
      this.dirty=true
    }
  }
  private prepare(quality=this.pref.quality){
    if(this.set)return this.set
    this.quality=quality
    return this.set=import('./world/Arena').then(({Arena})=>Arena.load($<HTMLCanvasElement>('venue'),quality,this.fallback))
      .then(arena=>{
        this.arena=arena
        arena.gfx.onLoss=()=>{void this.recoverGraphics(arena)}
        return arena
      })
      .catch(e=>{this.error=String(e);console.error(e);return undefined})
  }
  private retireArena(){
    const prior=this.arena
    this.arena=this.set=undefined
    this.loaded=false
    if(prior){
      prior.gfx.onLoss=undefined
      if(prior.gfx.lost&&prior.gfx.hardware.webgpu)this.fallback=true
      try{prior.dispose()}catch(e){
        // A driver can reject deletion of objects on a lost device.
        if(!prior.gfx.lost)throw e
      }
    }
    const old=$('venue')
    old.replaceWith(old.cloneNode(false))
  }
  /** Recreate only the graphics. The controller, recording, split times,
   * active lesson, ghost and replay cursor all belong to the game. */
  private async recoverGraphics(source:Arena){
    if(source!==this.arena||this.page==='loading')return
    if(this.photo){this.photo.close();this.photo=undefined}
    if(active(this.page))this.pause()
    const restore=this.page,quality=this.quality
    const visible=([restore,...this.stack]).some(p=>p==='pause'||p==='result'||p==='drill')
    this.retireArena()
    if(!visible)return // The next selection can create its own scene.
    this.keys.clear()
    this.hud.scrubbing=false
    this.screen('loading')
    text($('venue-name'),'Restoring '+this.race.course.name)
    try{
      // Wait until a backgrounded tab is able to present frames again.
      await RAF()
      await this.openVenue(this.race,quality)
      this.screen(restore)
      this.dirty=true
      this.notice('Graphics restored')
    }catch(error){this.failure(error)}
  }
  private async openVenue(r:Run,quality=this.pref.quality){
    // A loss during compilation or the transition to the next stage is
    // handled here, so two requests can never rebuild the same canvas.
    for(let attempt=0;attempt<2;attempt++){
      const arena=await this.prepare(quality)
      if(!arena)throw new Error(this.error||'Graphics unavailable.')
      const fresh=!this.loaded||this.lastStage!==r.course.id
      try{
        if(!arena.gfx.lost)await arena.setCourse(r.course)
        if(!arena.gfx.lost){
          arena.gfx.resize()
          arena.draw(r,0,this.raceCamera,this.pref.reduced,undefined,this.count)
          if(fresh){
            await RAF()
            if(!arena.gfx.lost)arena.draw(r,0,this.raceCamera,this.pref.reduced,undefined,this.count)
            await RAF()
          }
        }
      }catch(error){if(!arena.gfx.lost)throw error}
      if(!arena.gfx.lost){
        this.lastStage=r.course.id
        this.loaded=true
        return
      }
      this.retireArena()
    }
    throw new Error('The graphics device is still unavailable.')
  }
  private failure(e:unknown){
    console.error(e);this.stack=[]
    this.error='Check that hardware acceleration is enabled and reload. '+String(e).slice(0,175)
    this.keys.clear();this.score.setScene('menu',0);this.screen('error')
  }
  async start({replay,tour,lesson}:StartOptions={}) {
    if(this.page==='loading')return
    const sel=replay?{stage:replay.id,mode:replay.mode,obstacle:0}:
      lesson?{stage:lesson.stage,mode:'practice' as const,obstacle:lesson.at}:
      tour?{stage:tour.rounds.length,mode:tour.mode,obstacle:0}:this.selection
    this.lesson=lesson
    this.held=this.lessonEnd=undefined
    if(!replay){
      this.startSelection={...sel}
      this.tour=tour;this.outcome=this.tape=undefined
    }
    this.stack=[]
    this.keys.clear()
    this.screen('loading')
    text($('venue-name'),CIRCUITS[sel.stage].name)
    this.score.setScene('menu',sel.stage)
    void this.score.prepare(sel.stage)
    this.initial=false
    this.unlock()
    this.go=this.lastClock=0
    this.rate=lesson?.pace??1;this.hidden=this.again=false;this.playing=true
    this.scrub=undefined
    try{
      const changed=this.quality&&this.quality!==this.pref.quality
      if(changed){
        await this.set
        this.retireArena()
      }
      this.count=replay||lesson?.demo?0:1.8
      this.watching=replay?new Playback(replay):undefined
      this.chapters=replay?chapterTicks(replay):[]
      const resumed=tour?.start()
      const r=this.switchRun(this.watching?.race||resumed?.race||new Run(sel.stage,sel.mode,sel.obstacle))
      this.ghost=undefined
      if(!replay){
        this.recorder=lesson?undefined:resumed||new Recorder(r);this.personal=false
        this.previous=lesson?undefined:best(sel.stage,sel.mode)
        if(this.previous&&sel.mode!=='practice'){
          this.ghost=new Playback(this.previous)
          if(resumed)this.ghost.seek(resumed.snapshot().frames*STEP)
        }
      }
      this.hud.setup(r,!!replay,replay||this.previous,tour?combined(tour.rounds):undefined,this.preview,this.selection.mode==='practice')
      this.drawHome()
      await this.openVenue(r)
      this.screen(replay?'replay':lesson?.demo?'game':'count')
      if(replay||lesson?.demo)this.score.setScene('run',sel.stage)
      else this.score.play('countdown')
      this.dirty=true
      this.view(0)
      if(document.hidden)this.pause()
    } catch(e){this.failure(e)}
  }
  private lastStage=-1
  private events(){
    const r=this.race
    for(const sig of r.queue) {
      this.arena?.signal(sig)
      this.score.play(sig.type,clamp(sig.at.x*.25,-.6,.6),sig.amount)
      if(!this.watching&&!this.lesson?.demo){
        if(this.tour&&(sig.type==='checkpoint'||sig.type==='fail'||sig.type==='buzzer'))this.suspend()
        if(sig.type==='buzzer')this.keys.pulseGamepad(168,1)
        if(sig.type==='rung'||sig.type==='land'||sig.type==='grapple'||sig.type==='palm')this.keys.pulseGamepad(27,.55)
        if(sig.type==='padHit')this.keys.pulseGamepad(86,.72)
        if(sig.type==='belay'||sig.type==='splash')this.keys.pulseGamepad(70,.61)
        if(sig.type==='push'||sig.type==='sphere')this.keys.pulseGamepad(18,.34)
      }
    }
    r.queue.length=0
  }
  private complete() {
    this.keys.clear()
    const r=this.race
    this.ceremony=0
    if(r.reached){
      this.score.play('clear')
      this.tape=this.recorder!.finish()
      if(r.clearMega)this.previous=best(r.course.id,r.mode,true)
      this.personal=keep(this.tape)
    }
    if(this.tour)this.outcome=this.tour.finish(r.reached?this.tape:undefined)
    this.score.setScene(r.reached?'finish':'pause',r.course.id)
    this.stack=[]
    this.screen('result')
    this.dirty=true
  }
  private cheer(now:number) {
    const reduced=this.pref.reduced
    const dt=this.last?Math.min(.1,(now-this.last)/1000):0
    // Let the final portrait rest after the gesture. Standings remain
    // responsive without running the renderer at full rate on an idle tab.
    if(!this.dirty&&(this.ceremony>=12.2||reduced||this.last&&dt<.032))return
    this.last=now
    this.ceremony=reduced?1.86:Math.min(12.2,this.ceremony+dt)
    if(this.dirty&&this.ceremony>0)this.arena!.rig.reset()
    this.arena!.podium(this.race,this.ceremony,this.dirty?0:dt,this.pref.camera,reduced)
    this.dirty=false
  }
  private openPhoto(){
    if(!this.arena||this.page!=='replay'&&this.page!=='pause')return
    const lens=this.arena.photo()
    if(!lens)return
    const watch=this.watching
    this.keys.clear()
    if(watch){
      this.playing=false;this.scrub=undefined
      this.hidden=false;this.hud.scrubbing=false
      this.score.setScene('pause',this.race.course.id)
    }
    this.photo=new Photo(lens,this.keys,()=>{
      this.photo?.close();this.photo=undefined
      this.keys.clear()
      this.last=0
      this.dirty=true
    },message=>this.notice(message),watch?.tape.frames,watch?.tape.origin,watch?frame=>{
      const shot=this.seek(frame*STEP)
      if(shot)lens.attach(this.race,shot)
    }:undefined)
  }
  private seek(target:number){
    if(!this.watching)return
    const to=clamp(target,0,this.watching.tape.frames*STEP)
    const replay=this.watching=new Playback(this.watching.tape)
    this.switchRun(replay.race)
    this.arena!.reset()
    const end=Math.round(to/STEP)
    let shot
    if(end)this.arena!.history(this.race,0)
    while(replay.frame<end&&!this.race.hasEnded){
      const start=replay.frame
      // Reconstruct recent motion and impacts with the sound muted.
      // Process the same 60 Hz samples whether scrubbing ahead or back.
      const until=Math.min(end,start+2)
      const history=until<end-58
      while(replay.frame<until&&replay.tick()){
        if(!history)for(const sig of this.race.queue)this.arena!.signal(sig)
        this.race.queue.length=0
      }
      if(start===replay.frame)break
      const dt=(replay.frame-start)*STEP
      if(history)this.arena!.history(this.race,dt)
      else shot=this.arena!.animate(this.race,dt,this.raceCamera,this.pref.reduced)
    }
    this.lastClock=Math.floor(this.race.remaining)
    this.dirty=true
    return shot??this.arena!.animate(this.race,0,this.raceCamera,this.pref.reduced)
  }
  private tick(){
    this.motion.capture(this.race)
    if(this.lesson){
      const s=this.lesson,r=this.race
      if(this.again&&!s.demo&&!s.attempt)r.retry()
      this.again=false
      this.lessonEnd=s.step(r,s.demo||s.attempt?undefined:this.keys.sample(r))
      this.events()
      return
    }
    if(this.watching)this.watching.tick()
    else {
      this.recorder!.tick(this.keys.sample(this.race),this.again)
      this.again=false
      const ghost=this.ghost
      if(this.race.status!=='ready'&&ghost){
        this.shadow.capture(ghost.race)
        ghost.tick();ghost.race.queue.length=0
      }
    }
    this.events()
    const r=this.race
    if(!r.practice&&Math.floor(r.remaining)!==this.lastClock&&r.remaining<10&&!r.reached)this.score.play('danger')
    this.lastClock=Math.floor(r.remaining)
  }
  private view(dt:number) {
    const r=this.race
    const alpha=this.accumulator/STEP
    this.arena!.rig.shakeScale=this.pref.shake
    this.arena!.rig.softFlash=this.pref.softFlash
    this.arena!.musicBeat=this.count>0||this.watching?undefined:this.score.beats
    const ghost=!this.lesson&&this.pref.phantom&&this.ghost&&this.ghost.frame>0?this.ghost.race:undefined
    const gfx=this.arena!.gfx
    this.hud.graphics(gfx.quality,gfx.fps)
    this.arena!.draw(this.motion.sample(r,alpha),dt,this.raceCamera,this.pref.reduced,
      ghost?this.shadow.sample(ghost,alpha):undefined,this.count,active(this.page)&&!(this.watching&&this.hidden))
    if(this.watching)this.hud.replay(r,this.watching.frame*STEP,this.rate,this.playing,this.hidden,this.raceCamera)
    else this.hud.update(r,this.count,this.go,this.lesson)
    this.score.update(dt,r.flow,r.speed)
    this.dirty=false
  }
  private loop=(now:number)=>{
    requestAnimationFrame(this.loop)
    if(document.hidden)return
    if(this.controlsOn)this.keys.poll(now)
    if(!this.arena||this.pausedForTest)return
    if(this.photo){this.photo.tick(now);return}
    if(!active(this.page)){
      if(this.page==='result'&&this.race.reached){
        if(this.outcome?.rounds.length!==COURSES.length)this.cheer(now)
        return
      }
      // Resizing a canvas clears its drawing buffer, even while the clock
      // is stopped. Reframe the frozen pose once behind the pause sheet.
      if(this.dirty&&this.loaded&&(this.page==='pause'||this.page==='result'||this.page==='drill'||
        this.stack.includes('pause')||this.stack.includes('result'))){
        this.view(0)
      }
      return
    }
    const elapsed=this.last?Math.max(0,(now-this.last)/1000):0
    this.last=now
    const dt=Math.min(.1,elapsed)
    if(!this.watching||this.playing)this.arena.gfx.track(elapsed)
    try{
      if(this.page==='count'){
        const before=this.count
        this.count=Math.max(0,this.count-dt)
        if(before>0&&this.count===0){
          this.score.play('go');this.score.setScene('run',this.race.course.id)
          this.keys.pulses();this.screen('game');this.go=.39
        } else if(Math.ceil(before/.6)!==Math.ceil(this.count/.6))this.score.play('countdown')
        if(this.race.status==='ready')this.race.pose.time+=dt
        this.view(dt);return
      }
      if(this.watching){
        if(this.scrub!==undefined){this.seek(this.scrub);this.scrub=undefined}
        if(!this.playing||this.hud.scrubbing){if(this.dirty)this.view(0);return}
      }
      const effective=dt*this.rate
      this.accumulator+=effective
      this.go=Math.max(0,this.go-effective)
      while(this.accumulator>=STEP&&!this.race.hasEnded&&!this.lessonEnd){
        this.tick();this.accumulator-=STEP
      }
      if(this.watching&&(this.watching.frame>=this.watching.tape.frames||this.race.hasEnded)){
        this.playing=false;this.hidden=false;this.score.setScene('pause',this.race.course.id)
      }
      this.view(effective)
      if(this.lessonEnd)this.finishLesson(this.lessonEnd)
      else if(!this.lesson&&!this.watching&&this.race.hasEnded)this.complete()
    }catch(e){this.failure(e)}
  }
  inspect() {
    const r=this.race,s=this.lesson
    return {page:this.page,stage:r.course.id,mode:r.mode,phase:r.status,at:r.at,target:r.target,
      s:r.s,x:r.x,y:r.y,frame:r.frame,time:r.total,reason:r.reason,falls:r.falls,flow:r.flow,grip:r.grip,
      count:this.count,pose:r.pose.action,ratio:r.pose.phase,event:r.eventName,obstacle:r.e.kind,
      chooseLane:r.chooseLane,mega:r.mega,wallPrompt:r.wallPrompt,
      clock:r.clock,remaining:r.remaining,active:r.timing,speed:r.speed,boost:r.boostTime,skip:r.skipOpen,
      swing:r.swinging?{tuck:r.pump.tuck,rate:r.pump.rate,kick:r.pump.extension}:undefined,
      ascent:r.course.vertical?{height:r.altitude,drives:r.climbBeat.pushes,rungs:r.rung}:undefined,
      ready:this.loaded,recorded:this.personal,ghost:!s?this.ghost?.frame:undefined,watching:!!this.watching,
      lesson:s?{at:s.at,demo:s.demo,pace:s.pace,route:s.guide.name,action:s.call,inRace:s.inRace,
        clears:s.clears,misses:s.misses,streak:s.streak,result:s.attempt}:undefined,
      series:this.tour&&!this.watching&&!s?{round:r.course.id+1,finished:this.outcome?.rounds.length,
        lost:this.outcome?.lost,pb:this.outcome?.personal,mode:this.tour.mode,
        time:combined(this.outcome?.rounds??this.tour.rounds)+(this.outcome&&!this.outcome.lost?0:r.total)}:undefined,
      replaySpeed:this.rate,replayFrame:this.watching?.frame,playing:this.playing,photo:this.photo?.lens.preset,
      camera:this.raceCamera,take:this.arena?.director.take,preview:this.preview,
      render:this.arena?.gfx.stats(),touch:this.keys.touch}
  }
}
