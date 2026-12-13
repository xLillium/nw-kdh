import type { Controls } from '../input/Controls'
import type { Prefs } from './prefs'
import type { Quality } from '../render/Optics'
import type { Run } from '../run/Run'
import type { Tape } from '../run/records'
import { cameraName,type ReplayCamera } from '../run/replay'
import { clamp,clockText,grade,ranks,TOWER_HEIGHT,EXPRESS } from '../run/courses'
import { finishLine,trainAt } from '../run/express'
import { skipWindow } from '../run/wheels'
import { TUCK_END } from '../run/swing'
import { longWindow } from '../run/bridge'
import { $,icon,n2,text } from './icons'
import { paceLabel,type Practice } from '../run/Practice'
import { lessonControls } from './practice'
import './hud.css'

const ui=`${lessonControls}
  <div id="action-bar">
    <div id="event">
      <div class="event-no"><b id="event-number"></b><small id="event-total"></small></div>
      <div class="event-copy"><div id="hud-course"></div><strong id="hud-event"></strong><div id="course-line"></div></div>
    </div>
    <div id="race-clock">
      <div id="timing"><span>${icon('clock')}<strong id="time">00:00.00</strong></span>
      <small id="limit"></small><b id="versus"></b></div>
      <button class="icon" data-go="pause" aria-label="Pause">${icon('pause')}</button>
    </div>
  </div>
  <div id="height" hidden>
    <div><b id="metres"></b><span> / 25 m</span></div>
    <i><i id="climb-fill"></i></i><strong id="height-note"></strong>
  </div>
  <div id="express" hidden>
    <div><i>${icon('train')}</i><b id="train-gap"></b></div>
    <div class="rail-meter"><i id="train-position"></i><i id="athlete-position"></i></div>
  </div>
  <div id="resonance">
    <div id="flow-badge"><span id="rank">D</span></div>
    <div id="flow-text"><span id="flow-label">Flow</span><strong id="combo"></strong><div id="meter"><div></div></div></div>
  </div>
  <div id="burst"><i>${icon('bolt')}</i><b id="velocity">0</b><span>KM/H</span><div id="energy"><div></div></div></div>
  <div id="cue"><div id="assist">
    <div id="timing-face"><kbd id="key"></kbd><strong id="cta-title"></strong></div>
    <div id="meter-zone"><div id="gold-zone"></div><div id="sweet-zone"></div><div id="skip-zone" hidden></div><div id="marker"></div></div>
    <div id="explain"></div>
  </div></div>
  <div id="grip"><span id="grip-label">Grip</span><div><i></i></div></div>
  <div id="hit"></div>
  <div id="miss" hidden><strong id="miss-title"></strong><span id="miss-info"></span></div>
  <div id="countdown" hidden><i></i><strong></strong><span></span></div>
  <div id="touch">
    <div id="joystick" data-touch="stick" role="button" aria-label="Run and steer">
      ${icon('left')}<span>${icon('run')}</span>${icon('right')}
    </div>
    <button id="sprint-key" data-touch="boost" aria-label="Speed burst">${icon('bolt')}<b hidden>Skip</b></button>
    <button id="duck-key" data-touch="slide" aria-label="Slide">${icon('slide')}<b>Slide</b></button>
    <button id="jump-key" data-touch="jump" aria-label="Jump">${icon('up')}<b>Jump</b></button>
  </div>
  <div id="replay-ui">
    <div id="air-strip">
      <div class="movie-bug">
        <button data-go="chapter-prev" id="chapter-prev" title="Previous obstacle" aria-label="Previous obstacle">${icon('left')}</button>
        <div><b id="film-type">Replay</b><small id="film-angle"></small></div>
        <button data-go="chapter-next" id="chapter-next" title="Next obstacle" aria-label="Next obstacle">${icon('right')}</button>
      </div>
      <button id="leave-preview" data-go="play" hidden><span>Start run</span>${icon('fast')}</button>
    </div>
    <div id="transport">
      <button class="icon" data-go="playback" id="toggle-play" aria-label="Pause replay">${icon('pause')}</button>
      <input type="range" min="0" max="1" value="0" step=".01" id="seek" aria-label="Replay position">
      <button data-go="rate" id="rate">1×</button>
      <button class="icon" data-go="camera" title="Switch camera" aria-label="Switch camera">${icon('video')}</button>
      <button class="icon snapshot" data-go="photo" title="Photo mode (V)" aria-label="Photo mode">${icon('camera')}</button>
      <button class="icon" data-go="hide" aria-label="Hide controls">${icon('full')}</button>
      <button class="icon" data-go="stop" aria-label="Close replay">${icon('x')}</button>
    </div>
  </div>`

const show=(n:HTMLElement,visible:boolean)=>{if(n.hidden===visible)n.hidden=!visible}
const style=(n:HTMLElement,k:string,v:string)=>{if(n.style.getPropertyValue(k)!==v)n.style.setProperty(k,v)}
const scale=(n:HTMLElement,value:number)=>style(n,'transform',`scaleX(${clamp(value).toFixed(4)})`)
const pct=(v:number)=>(v*100).toFixed(2)+'%'
const element=(id:string)=>$(id).firstElementChild as HTMLElement
const last=(id:string)=>$(id).lastElementChild as HTMLElement
const timeLimit=(r:Run)=>r.practice?'Practice':r.mode==='elimination'?'One life':'Limit '+clockText(r.course.limit).slice(0,5)

export class Hud {
  private at=-1
  private lastEvent=''
  private count=0
  private badge=-1
  private text=''
  private loss=false
  private best?:Tape
  private seriesTime?:number
  private comparison=''
  private until=0
  private motion=true
  private nextTime=0
  private endCaptured=false
  scrubbing=false
  constructor(private input:Controls,private pref:Prefs) {
    $('hud').innerHTML=ui
  }
  private light=false
  graphics(quality:Quality,fps:number){
    const light=quality==='fast'||quality==='auto'&&fps>0&&fps<(this.light?53:42)
    if(light!==this.light){
      this.light=light
      $('hud').classList.toggle('light',light)
    }
  }
  setup(r:Run,watching:boolean,best?:Tape,seriesTime?:number,preview=false,practice=false) {
    this.seriesTime=seriesTime
    this.at=-1;this.count=-1;this.badge=-1;this.text='';this.comparison=''
    this.loss=false;this.best=best;this.until=0;this.nextTime=0;this.scrubbing=false;this.endCaptured=false
    $('hud').className='view'+(watching?' watching':'')+(r.course.vertical?' vertical':'')+(this.light?' light':'')
    const line=$('course-line')
    line.innerHTML=r.course.events.map(()=>'<i></i>').join('')
    text($('event-total'),'/'+n2(r.course.events.length))
    text($('hud-course'),r.course.name)
    $('race-clock').classList.remove('danger')
    text($('limit'),timeLimit(r))
    const seek=$<HTMLInputElement>('seek')
    if(watching&&best)seek.max=String(best.frames/120)
    if(watching){
      text($('film-type'),preview?'Preview':'Replay')
      text(element('leave-preview'),practice?'Practice':'Start run')
      show($('leave-preview'),preview)
    }
    show($('replay-ui'),watching)
    show($('height'),!!r.course.vertical)
    show($('express'),false)
    show($('coach'),false)
    show($('hit'),false);show($('miss'),false)
    show($('countdown'),false);show($('versus'),false)
    this.motion=!this.pref.reduced
  }
  private animate(el:HTMLElement) {
    if(!this.motion)return
    el.animate([{opacity:.55,transform:'scale(1.11)'},{opacity:1,transform:'scale(1)'}],
      {duration:207,easing:'cubic-bezier(.15,.83,.3,1)'})
  }
  private frame(r:Run) {
    if(this.at!==r.at||this.lastEvent!==r.eventName) {
      this.at=r.at
      this.lastEvent=r.eventName
      text($('hud-event'),r.eventName);text($('event-number'),n2(r.at+1))
      $('event').classList.toggle('long-name',r.eventName.length>17)
      const pieces=$('course-line').children
      for(let i=0;i<pieces.length;i++)pieces[i].className=i<r.at?'past':i===r.at?'present':''
      this.animate($('event'))
      const idx=r.splits.length-1,previous=this.best?.splits[idx]
      this.comparison=''
      if(idx>=0&&previous){
        const d=r.splits[idx].time-previous.time
        this.comparison=(d<0?'−':'+')+Math.abs(d).toFixed(2)+' PB'
        $('versus').className=d<=0?'faster':'later'
        text($('versus'),this.comparison)
        this.until=r.clock+1.94
      }
    }
    const warn=!r.practice&&r.remaining<=10&&!r.reached
    const express=r.course===EXPRESS&&!r.practice&&!r.reached&&r.status!=='ready'
    show($('express'),express)
    if(express){
      const {head}=trainAt(r.course,r.total),finish=finishLine(r.course)
      const gap=r.s-head,past=r.total>=r.course.par
      const metres=Math.abs(gap).toFixed(1)+' m '
      const label=past?'Arrived':Math.abs(gap)<.15?'Level':metres+(gap<0?'back':'ahead')
      text($('train-gap'),label)
      $('express').classList.toggle('ahead',gap>0&&!past)
      $('express').classList.toggle('arrived',past)
      scale($('train-position'),head/finish)
      scale($('athlete-position'),r.s/finish)
    }
    if(r.course.vertical){
      const m=r.altitude
      text($('metres'),m.toFixed(1))
      const detail=r.e.kind==='ladder'?r.rung+' / '+r.e.targets[0].rise+' Rungs':
        r.e.kind==='rope'?'Crown rope':r.climbBeat.pushes?r.climbBeat.pushes+' Drives':'Spider climb'
      text($('height-note'),detail)
      scale($('climb-fill'),m/TOWER_HEIGHT)
      if(!r.practice)text($('limit'),r.reached?'Clear':clockText(r.remaining)+' left')
    }
    $('race-clock').classList.toggle('danger',warn)
    if(this.seriesTime!==undefined)text($('limit'),'R'+(r.course.id+1)+' · '+clockText(Math.max(0,r.remaining)).slice(0,5)+' left')
    else if(!r.course.vertical&&(warn||this.loss))text($('limit'),warn?clockText(r.remaining)+' left':timeLimit(r))
    this.loss=warn
    show($('versus'),!!this.comparison&&r.clock<this.until)
    text($('time'),clockText(r.total+(this.seriesTime||0)))
    const g=grade(r.flow)
    if(g!==this.badge){
      this.badge=g
      $('resonance').classList.toggle('golden',g===5)
      text($('rank'),g===5?'S':ranks[g]);text($('flow-label'),g===5?'Golden':'Flow')
      this.animate($('flow-badge'))
    }
    text($('combo'),r.combo>1?'×'+r.combo:'')
    scale(element('meter'),r.flow)
    scale(element('energy'),r.energy)
    if(r.clock>=this.nextTime){
      this.nextTime=r.clock+.075
      text($('velocity'),String(Math.round(Math.min(22,r.speed)*3.6)))
    }
  }
  update(r:Run,remaining:number,go:number,lesson?:Practice){
    const touch=this.input.touch
    const gamepad=this.input.gamepad
    this.motion=!this.pref.reduced
    const hud=$('hud')
    const example=!!lesson?.demo
    const hints=this.pref.hints||!!lesson
    hud.classList.toggle('demo',example)
    show($('coach'),example)
    if(lesson){
      text($('limit'),example?'Demo':paceLabel(lesson.pace)+' drill')
      if(example){
        text($('tempo'),paceLabel(lesson.demoRate))
        show($('route'),lesson.choices.length>1)
        const variant=lesson.choices[lesson.route?0:1]?.name
        if(variant)text(last('route'),variant)
        text($('try'),lesson.inRace?'Back to run':'Try it')
        const press=$('demo-action')
        const label=lesson.attempt?'Clear':r.clock<lesson.until?lesson.call:''
        if(label&&label!==press.textContent)this.animate(press)
        text(press,label)
        show(press,!!label)
      }
      if(lesson.attempt){
        show($('cue'),false);show($('grip'),false)
        show($('touch'),false);show($('hit'),false)
        text($('time'),clockText(lesson.attempt.time))
        return
      }
    }
    const live=remaining<=0
    const match=live&&(!r.isFinish||r.wallPrompt)
    hud.classList.toggle('mobile',touch)
    $('touch').classList.toggle('flipped',this.pref.leftHanded)
    hud.classList.toggle('splash',r.status==='splash')
    show($('touch'),!example&&touch&&(!r.isFinish||r.wallPrompt)&&remaining<.82)
    show($('action-bar'),!r.reached)
    show($('height'),!!r.course.vertical&&live&&!example)
    show($('resonance'),!example&&match)
    show($('burst'),!example&&match&&!touch&&(!r.course.vertical||r.at===0&&r.status==='ground'))
    const gliding=r.status==='hold'&&r.mark?.hold==='glider'
    const swing=r.swinging
    text($('grip-label'),r.mark?.hold==='post'||r.mark?.hold==='tank'?'Balance':'Grip')
    show($('grip'),match&&r.status==='hold'&&r.grip<.99&&!gliding)
    show($('miss'),r.fallState)
    this.frame(r)
    if(r.fallState){
      text($('miss-title'),r.reason)
      text($('miss-info'),r.practice?'Try again':r.mode==='elimination'?'One life':'+1.75 s')
    }
    if(!live||go>0){
      const n=Math.max(0,Math.ceil(remaining/.6))
      if(n!==this.count) {
        this.count=n
        const title=$('countdown')
        text(title.children[1] as HTMLElement,n?String(n):'Go!')
        text(last('countdown'),n?r.e.name:'')
        const round=this.seriesTime!==undefined?'Series '+(r.course.id+1)+' of 3':r.course.round
        text(element('countdown'),n?round+'  /  '+r.course.name:'')
        title.classList.toggle('go',!n)
        this.animate(title.children[1] as HTMLElement)
      }
      show($('countdown'),true)
    }else show($('countdown'),false)
    if(r.status==='hold'){
      scale(last('grip').firstElementChild as HTMLElement,r.grip)
      $('grip').classList.toggle('low',r.grip<.34)
    }
    const msg=!example&&r.messageTime>0&&!r.fallState&&!r.isFinish&&r.message!==r.reason?r.message:''
    if(msg!==this.text){
      this.text=msg
      show($('hit'),!!msg);text($('hit'),msg)
      if(msg)this.animate($('hit'))
    }
    const h=r.timing
    let visible=match&&h.key!=='none'&&!r.fallState&&(hints||r.status==='ready')
    const jump=h.key==='jump'||h.key==='tap'
    const auto=this.input.automatic
    const running=auto||r.speed>.2
    const steer=h.key==='steer'
    const goKey=h.key==='run'||h.key==='hold'
    if(goKey&&running&&h.label==='Run'&&r.at>0&&r.timeInSection>.78)visible=false
    show($('cue'),visible)
    const active=hints&&jump&&h.hot
    const leap=$('jump-key')
    leap.classList.toggle('hot',active)
    $('duck-key').classList.toggle('hot',hints&&h.key==='slide'&&h.hot)
    const curl=swing&&h.progress<=TUCK_END
    const duck=$('duck-key')
    const action=gliding||swing?'Tuck':'Slide'
    text(last('duck-key'),action)
    if(duck.ariaLabel!==action)duck.ariaLabel=action
    duck.classList.toggle('pump',hints&&curl)
    const fly=r.canFly
    const shortcut=r.canSkip||fly
    const sprint=$('sprint-key')
    sprint.classList.toggle('dry',!shortcut&&(r.boostCooldown>0||r.energy<.3||r.status!=='ground'||r.onPad))
    sprint.classList.toggle('skip',shortcut)
    sprint.classList.toggle('hot',hints&&r.skipOpen)
    show(last('sprint-key'),shortcut)
    if(shortcut)text(last('sprint-key'),fly?'Fly':'Skip')
    const name=fly?'Long jump':shortcut?'Skip a post':'Speed burst'
    if(sprint.ariaLabel!==name)sprint.ariaLabel=name
    const ascent=!!r.course.vertical&&(r.at>0||r.status==='hold'||r.status==='air')
    const climbing=ascent&&r.status==='hold'
    const rope=climbing&&r.mark?.hold==='rope'&&!r.ropeReady
    const shaft=climbing&&r.mark?.hold==='chimney'&&!r.climbBeat.last
    const rung=h.label==='Pull up'
    const push=shaft||rope||rung
    // Keep an identical thumb target from takeoff to buzzer. All other
    // actions are out of play while climbing. Manual runners retain the stick.
    $('touch').classList.toggle('ascent',ascent)
    $('touch').classList.toggle('automatic',auto)
    leap.classList.toggle('pace',hints&&push)
    if(touch&&push&&hints){
      const progress=shaft?r.climbBeat.phase:rope?1-r.ropeDrive:r.rungProgress
      style(leap,'--climb-phase',pct(clamp(progress)))
      leap.classList.toggle('charged',rope?r.ropeDrive<=0:shaft?!r.climbBeat.active||h.hot:h.hot)
    }
    const word=r.door&&!r.door.up?'Lift':shaft?'Push':rope||rung||h.label==='Power pull'?'Pull':jump&&r.status==='hold'?
      h.label==='Release'?'Let go':h.label==='Pop the bar'?'Pop':'Jump':'Jump'
    text(last('jump-key'),word)
    if(leap.ariaLabel!==word)leap.ariaLabel=word
    if(!visible)return
    const lane=r.chooseLane&&r.status==='ground'
    const title=lane?'Mega Wall':h.key==='run'&&running&&h.label==='Run'?'Sprint':h.label
    const assisted=this.pref.holdPull&&push
    const gesture=touch?assisted?'Hold':'Tap':this.input.label('jump')
    const forward=running&&auto?'':touch?'Hold':this.input.label('run')
    const flank=touch?'Drag':gamepad?'Stick':this.input.label('left')+' '+this.input.label('right')
    const tuck=gliding&&!h.hot
    const wait=h.label==='Wait'
    const key=lane?touch?'←':gamepad?'Stick ←':this.input.label('left'):wait?'':tuck?touch?'Hold':this.input.label('slide'):jump?gesture:goKey?forward:steer?flank:touch?'Hold':this.input.label('slide')
    show($('key'),!!key);text($('key'),key);text($('cta-title'),title)
    const aim=jump?'Jump when the marker hits gold':h.explain
    const tip=r.message===r.reason&&r.messageTime>0?r.message:
      assisted&&running?'Hold '+(touch?word:this.input.label('jump'))+(shaft?' to drive each step':rope?' for extra speed':' to climb each rung'):
      rope&&running?(touch?'Tap Pull':'Tap '+this.input.label('jump'))+' for a stronger pull':
      shaft&&running&&h.label==='Drive up'?(touch?'Tap Push':'Press '+this.input.label('jump'))+' on gold for speed':
      h.hot&&jump?r.onPad?'':h.explain:
      tuck?'Hold to tuck for speed':r.status==='ready'&&touch?'Hold the center of the steering pad':h.explain||aim
    const fast=fly?touch?'Tap Fly on cyan':this.input.label('boost')+' for a long jump':
      touch?'Tap Skip on cyan':this.input.label('boost')+' on cyan to skip'
    const optional=touch?'Tuck':this.input.label('slide')
    const early=swing&&h.progress<.322
    const cue=curl?'Hold '+optional+' on cyan for speed':
      r.pose.tuck&&r.pose.tuck>.24?'Let go of '+optional:touch?'Tap on gold':'Jump on gold'
    const zone=fly?longWindow:skipWindow
    text($('explain'),shortcut&&h.progress<=zone[1]?fast:early?cue:tip)
    const alternate=$('skip-zone')
    show(alternate,shortcut||swing)
    if(shortcut||swing){
      style(alternate,'left',pct(swing?0:zone[0]))
      style(alternate,'width',pct(swing?TUCK_END:zone[1]-zone[0]))
    }
    $('assist').classList.toggle('skip',r.skipOpen||curl)
    $('assist').classList.toggle('late',wait&&h.progress>=.438)
    $('assist').classList.toggle('hot',h.hot&&!steer)
    $('assist').classList.toggle('warning',h.hot&&steer)
    $('assist').classList.toggle('perfect',!!h.perfect)
    show($('meter-zone'),!!h.range)
    show($('sweet-zone'),!!h.sweet)
    if(h.sweet){
      style($('sweet-zone'),'left',pct(h.sweet[0]))
      style($('sweet-zone'),'width',pct(h.sweet[1]-h.sweet[0]))
    }
    if(h.range){
      const [a,b]=h.range
      style($('gold-zone'),'left',pct(a))
      style($('gold-zone'),'width',pct(b-a))
      style($('marker'),'left',pct(clamp(h.progress)))
    }
  }
  replay(r:Run,time:number,rate:number,playing:boolean,hidden:boolean,angle:ReplayCamera) {
    $('hud').classList.toggle('clean',hidden)
    show($('touch'),false);show($('cue'),false);show($('burst'),false);show($('hit'),false)
    show($('grip'),false);show($('miss'),false);show($('countdown'),false)
    show($('action-bar'),!hidden);show($('replay-ui'),!hidden);show($('resonance'),!hidden)
    if(hidden)return
    this.frame(r)
    show($('versus'),false)
    text($('film-angle'),cameraName(angle))
    $<HTMLButtonElement>('chapter-prev').disabled=r.at===0
    $<HTMLButtonElement>('chapter-next').disabled=r.at===r.course.events.length-1
    if(!this.scrubbing)$<HTMLInputElement>('seek').value=String(time)
    text($('rate'),rate+'×')
    if(this.endCaptured!==!playing||!$('toggle-play').dataset.on){
      this.endCaptured=!playing
      $('toggle-play').dataset.on='ready'
      $('toggle-play').innerHTML=icon(playing?'pause':'play')
      $('toggle-play').setAttribute('aria-label',playing?'Pause replay':'Play replay')
    }
  }
}
