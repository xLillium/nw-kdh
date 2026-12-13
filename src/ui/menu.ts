import { CIRCUITS,COURSES,EXPRESS,clockText,grade,ranks } from '../run/courses'
import type { Run,RunMode } from '../run/Run'
import { best,recordNote,type Tape } from '../run/records'
import { $,icon,n2 } from './icons'
import { btn, cleanText, close, cta, heading, intro, modeButtons, modes, secs, tab } from './elements'
import type { Series, SeriesResult } from '../run/series'
import { seriesPane, seriesFinish, seriesReset, seriesRecord, seriesStatus } from './series'
import type { Practice } from '../run/Practice'
import { lessonPause,practiceFinish } from './practice'
import type { Prefs } from './prefs'
import { actions,actionList,prompt,type Action,type Device,type Family,type Capture } from '../input/Bindings'
import './menu.css'

export type Panel='courses'|'settings'|'records'|'guide'|'pause'|'result'|'error'|'splits'|'bindings'|'series'|'resetSeries'|'drill'
export type Selection={stage:number,mode:RunMode,obstacle:number}
export type Page=Panel|'home'|'game'|'replay'|'count'|'loading'

function coursePane({stage,mode,obstacle}:Selection) {
  const c=CIRCUITS[stage]
  const pb=best(stage,mode)
  const prompt=c.events[obstacle]
  const data=mode==='practice'?'No limit':clockText(c.limit).slice(0,5)+' limit'
  const challenge=c===EXPRESS&&mode!=='practice'
  const story=challenge?`Beat the Line 7 train to the buzzer in ${c.par} seconds. ${mode==='standard'?'Each fall adds 1.75 s.':'One slip ends your run.'}`:modes[mode][1]
  return `<article class="panel course-picker">
    <div class="course-left">
      ${heading('Courses','Seoul series','flag')}
      <div class="banners">${CIRCUITS.map(a=>`<button data-go="course-${a.id}" aria-pressed="${stage===a.id}"
          class="course-banner c${a.id}"><span>${a.vertical?icon('up'):a===EXPRESS?icon('train'):n2(a.id+1)}</span>
          <div><small>${a.round}${a.vertical?' · 25 m':a===EXPRESS?' · '+a.par+' s':''}</small><strong>${a.name}</strong></div>${icon('right')}</button>`).join('')}</div>
    </div>
    <div class="course-right">
      ${modeButtons(mode)}
      <p class="mode-story">${story}</p>
      <div class="route-stats"><span>${icon('clock')}${data}</span>
        <button data-go="preview" aria-label="Preview course" title="Watch Rumi run this course">${icon('video')}Preview</button>
        <span>${icon('trophy')}${pb?clockText(pb.time):'—'}</span></div>
      ${c.vertical?`<div class="tower-intro"><strong>25<small> M</small></strong><div><h3>One continuous climb</h3>
        <p>Spring into the shaft, scale the ladder and climb the rope to the buzzer. Chase a clean finish in ${c.par} seconds for gold.</p></div></div>`:''}
      <div class="sections">${c.events.map((e,i)=>`<button data-go="section-${i}" aria-pressed="${obstacle===i}"><i>${n2(i+1)}</i>${e.name}
        ${icon('right')}</button>`).join('')}</div>
      <p class="section-story">${stage===0&&prompt.kind==='wall'?
        'Jump from the stripe. For the 5.64 m Mega Wall, reach this section in 32 s without falling. Steer left and jump again on the ramp. Practice always opens both lanes.':prompt.story}</p>
      <div class="actions">${btn('drill',mode==='practice'?'Solo drill':'Practice here','play')}${cta('play',mode==='practice'?'Free practice':'Start run')}</div>
    </div></article>`
}

const deviceTabs=(d:Device)=>`<div class="tabs">${['keys','touch','pad'].map((a,i)=>tab('help-'+a,['Keyboard','Touch','Gamepad'][i],d===a)).join('')}</div>`
function guidePane(tabName:Device,p:Prefs,family:Family) {
  const key=(a:Action)=>prompt(p.bindings,tabName==='pad'?'pad':'keys',a,family)
  const arrow=(a:Action,code:string,symbol:string)=>key(a)+(Object.values(p.bindings.keys).includes(code)?'':' / '+symbol)
  const desktop=tabName==='keys'
  const physical=[
    [desktop?arrow('run','ArrowUp','↑'):key('run'),'Run & climb'],
    [desktop?key('left')+'  '+key('right'):'Left stick','Steer & balance'],
    [key('jump'),'Jump, release & pull'],[desktop?arrow('slide','ArrowDown','↓'):key('slide'),'Slide or tuck'],
    [key('boost'),'Speed burst'],[key('retry'),'Retry obstacle'],[key('camera'),'Switch camera'],[desktop?'Esc':'Menu','Pause'],
  ]
  const touch=[['Run','Auto-run is optional'],['Drag ↔','Steer & balance'],['Jump','Jump, release & pull'],['Slide','Hold to slide or tuck'],['Bolt','Speed burst'],['Pause','Settings & retry']]
  const set=tabName==='touch'?touch:physical
  return `<article class="panel guide">
    <div class="guide-head">${heading('How to play','Hit the buzzer','pad')}
    ${deviceTabs(tabName)}</div>
    <div class="guide-grid">
      <div class="inputs">${set.map(([key,move])=>`<div><kbd>${key}</kbd>${move}</div>`).join('')}
        <p>${tabName==='touch'?'With auto-run off, hold the center of the steering pad to run.':
          tabName==='pad'?'Standard controller layout. Turn on auto-run in Settings to free your trigger.':
          'Click to run, then click to jump. Drag to steer and hold right-click to slide.'}</p>
      </div>
      <div class="instructions">
        <h3>Hit the gold zone</h3>
        <div class="example-bar"><div></div></div>
        <p>Keep running. Jump when the marker reaches gold. Hit the white band for a perfect move and a faster landing.</p>
        <h3>Catch & release</h3>
        <p>Rumi grabs automatically. For speed, hold Slide on cyan to tuck. Let go, then jump on gold. On the ladder, tap once per rung.</p>
        <h3>Go Golden</h3>
        <p>Link clean landings and perfect releases to build Flow. Reach Golden and light up the Honmoon over Seoul.</p>
        ${btn('courses','Pick an obstacle to practice','courses')}
      </div>
    </div></article>`
}
const controls:Record<string,string[]>={quality:['auto','high','balanced','fast'],camera:['chase','broadcast','profile'],controls:['auto','touch','keys']}
const optionLabel:Record<string,string>={auto:'Automatic',high:'Ultra',balanced:'Balanced',fast:'Performance',chase:'Chase',broadcast:'Broadcast',profile:'Side view',touch:'Touch',keys:'Keyboard & pad'}
const row=(p:Prefs,k:keyof Prefs,title:string)=>{
  const v=p[k]
  if(typeof v==='number')return `<label class="volume-row">${title}<input type="range" min="0" max="100" step="1" data-pref="${k}" value="${Math.round(v*100)}"><output>${Math.round(v*100)}</output></label>`
  if(typeof v==='string')
    return `<button class="pref" data-go="set-${k}">${title}<strong>${optionLabel[v]}${icon('right')}</strong></button>`
  return `<button class="pref" data-go="set-${k}" role="switch" aria-checked="${v}">${title}<i class="toggle"></i></button>`
}
export function changeOption(p:Prefs,name:string) {
  if(!(name in p))return
  const k=name as keyof Prefs,cur=p[k]
  if(typeof cur==='boolean')Object.assign(p,{[k]:!cur})
  else if(typeof cur==='string'){
    const values=controls[k]
    Object.assign(p,{[k]:values[(values.indexOf(cur)+1)%values.length]})
  }
}
function settingsPane(p:Prefs){
  return `<article class="panel settings">${heading('Settings','Control room','cog')}
    <div class="settings-grid"><div>
      <h3>Gameplay</h3>${row(p,'auto','Auto-run')}${row(p,'hints','Timing guide')}${row(p,'phantom','Best run ghost')}
      ${row(p,'vibration','Vibration')}${row(p,'controls','Input overlay')}
      <button class="pref" data-go="bindings">Customize controls<strong>${icon('pad')}${icon('right')}</strong></button>
      <h3>Display</h3>${row(p,'camera','Camera')}${row(p,'quality','Graphics')}${row(p,'reduced','Reduced motion')}
    </div><div>
      <h3>Sound</h3>
      ${row(p,'muted','Mute all')}${row(p,'master','Master')}${row(p,'music','Music')}${row(p,'effects','Effects')}
      <div class="pref-notes"><p>Reduced motion limits camera tilt, shake, flashes and screen movement.</p>
        <p id="pref-status"></p></div>
      ${cta('back','Done')}
    </div></div></article>`
}

function bindingPane({pref:p,help:device,capture,family}:MenuView) {
  const knob=(name:'deadzone'|'sensitivity'|'shake',label:string,min:number,max:number)=>{
    const n=Math.round(100*p[name])
    return `<label class="volume-row">${label}<input type="range" min="${min}" max="${max}" step="1" data-pref="${name}" value="${n}"><output>${n}</output></label>`
  }
  const table=device==='touch'?`<h3>Touch layout</h3>
    ${row(p,'leftHanded','Left-handed buttons')}${row(p,'auto','Auto-run')}
    <p>Drag on the ${p.leftHanded?'right':'left'} half to steer. Tap on the other side to jump. With auto-run off, hold the steering pad to run.</p>
    <div class="thumb-map ${p.leftHanded?'flipped':''}" aria-hidden="true">
      <i>${icon('left')}${icon('run')}${icon('right')}</i>
      <span>${icon('slide')}</span><b>${icon('up')}</b></div>`:
      `<h3>${device==='keys'?'Keyboard':'Gamepad'} bindings</h3>${actionList.map(a=>{
        const listening=capture?.action===a
        const value=listening?device==='keys'?'Press a key…':'Press a button…':prompt(p.bindings,device,a,family)
        return `<button class="pref bind" data-go="bind-${a}" aria-pressed="${listening}">${actions[a]}<kbd>${value}</kbd></button>`
      }).join('')}
      <p class="bind-help">${capture?'Press Esc or the controller menu button to cancel.':'Select an action, then press a new '+(device==='keys'?'key':'button')+'. Assigning one already in use swaps the two actions.'}</p>`
  return `<article class="panel settings bindings">
    <div class="guide-head"><div>${heading('Controls','Settings','pad')}</div>${deviceTabs(device)}</div>
    <div class="settings-grid"><div>${table}
    </div><div>
      <h3>Steering</h3>
      ${knob('deadzone','Dead zone',5,45)}${knob('sensitivity','Sensitivity',50,150)}
      <h3>Accessibility</h3>
      ${row(p,'holdPull','Hold to climb')}${row(p,'softFlash','Reduce flashes')}${knob('shake','Camera shake',0,100)}
      <p class="bind-help">Hold to climb repeats pulls on the ladders and rope. Release and tap again to dismount.</p>
      <div class="actions">${btn('defaults','Reset layout','replay')}${cta('back','Done')}</div>
    </div></div></article>`
}

function pausePane(r:Run,watching:boolean,series?:Series) {
  return `<article class="panel pause">${heading('Paused',intro(r),'pause')}
    ${series?seriesStatus(series,r):''}
    <div class="pause-section"><div>${n2(r.at+1)}<span>/ ${n2(r.course.events.length)}</span></div><b>${r.eventName}</b></div>
    <p>${r.e.story}</p>
    <nav>${cta('back',watching?'Resume replay':'Resume run')}
      ${!watching&&r.mode!=='elimination'&&!r.isFinish&&r.status!=='ready'&&!r.fallState?btn('retry','Retry obstacle'+(r.practice?'':'  +1.75 s'),'replay'):''}
      ${!watching&&!r.reached?btn('example','Watch this obstacle','play'):''}
      ${series?'':btn('restart',watching?'Replay from start':'Restart '+(r.practice?'practice':'run'),'flag')}
      ${btn('photo','Photo mode','camera')}
      ${btn('settings','Settings','cog')}
      ${btn('guide','How to play','pad')}
      ${btn('home',series?'Save and exit':'Main menu','home')}
      ${series?.notice?`<p>${series.notice}</p>`:''}
    </nav></article>`
}

export function recordsPane(mode:RunMode,series:Series) {
  const mega=best(0,mode,true)
  return `<article class="panel records">${heading('Records','Personal bests','trophy')}
    ${modeButtons(mode,false)}
    <div class="record-list">${CIRCUITS.map(c=>{
      const pb=best(c.id,mode)
      return `<div class="record"><div><small>${c.vertical?'25 m':c===EXPRESS?'Line 7':n2(c.id+1)} <em></em> ${c.round}</small><h3>${c.name}</h3></div>
        <strong>${pb?clockText(pb.time):'--:--.--'}</strong>
        <div class="record-acts">${pb?btn('splits-'+c.id,'Splits','clock')+btn('watch-'+c.id,'Replay','play'):
          btn('race-'+c.id,'Race','flag')}</div></div>`
    }).join('')}
    ${mega?`<div class="record high-wall"><div><small>Bonus <em></em> Gangnam</small><h3>Mega Wall</h3></div>
      <strong>${clockText(mega.time)}</strong><div class="record-acts">${btn('splits-mega','Splits','clock')+btn('watch-mega','Replay','play')}</div></div>`:''}
    ${seriesRecord(series)}</div>
    <p>${CIRCUITS.map(c=>recordNote(c.id,mode)).find(Boolean)||recordNote(0,mode,true)||
      (mega?'Mega Wall times include the full qualifier.':'Finish a timed course to save your fastest run and ghost on this device.')}</p></article>`
}

export function splitsPane(t:Tape,prior?:Tape) {
  const c=CIRCUITS[t.id]
  return `<article class="panel splits">${heading('Splits',c.name+'<em></em>'+modes[t.mode][0],'clock')}
    <div class="splits-row head"><b>Obstacle</b><span>Section</span><strong>Total</strong><small>${prior?'vs best':'Falls'}</small></div>
    ${t.splits.map((s,i)=>{
      const delta=prior?s.time-prior.splits[i].time:0
      return `<div class="splits-row"><b>${t.mega&&c.events[i].kind==='wall'?'Mega Wall':c.events[i].name}</b>
      <span>${(s.time-(i?t.splits[i-1].time:0)).toFixed(2)}</span><strong>${clockText(s.time)}</strong>
      <small class="${delta<0?'faster':delta>0?'later':''}">${prior?secs(delta):s.falls}</small></div>`
    }).join('')}
    <div class="actions">${btn('back','Back','back')}${cta('watch-splits','Replay')}</div></article>`
}

export function resultPane(r:Run,pb:boolean,prior?:Tape) {
  const c=r.course,won=r.reached,next=c.id+1<CIRCUITS.length
  const time=clockText(won?r.resultTime:r.total)
  const delta=prior&&won?r.resultTime-prior.time:undefined
  const medal=won&&r.falls===0&&r.resultTime<=c.par
  const lead=Math.round((c.par-r.resultTime)*100)
  const finish=lead===0?'Dead heat with Line 7':(lead>0?'Beat the train by ':'Train won by ')+(Math.abs(lead)/100).toFixed(2)+' s'
  const title=won?r.clearMega?'Mega Wall clear':r.practice?'Practice clear':c.vertical?'Tower clear':c.id===2?'Honmoon sealed':'Course clear':r.reason==='Time up'?'Time up':'Run over'
  const ribbon=r.practice?'Practice':pb?'Personal best':medal?'Gold time':won?'Buzzer hit':modes[r.mode][0]
  return `<article class="panel result ${won?'win':'loss'}">
    ${heading(title,intro(r),won?'trophy':'clock')}
    <div class="bigtime">${time}</div>
    <div class="finish-tag">${icon(won?'star':'flag')}${ribbon}
      ${delta!==undefined?`<span class="${delta<0?'faster':'later'}">${secs(delta)} s</span>`:''}</div>
    <div class="scores"><div>Flow<strong class="${r.bestFlow===1?'gold-text':''}">${ranks[grade(r.bestFlow)]}</strong></div>
      <div>Perfect<strong>${r.perfects}</strong></div><div>Best chain<strong>×${r.bestCombo}</strong></div><div>Falls<strong>${r.falls}</strong></div></div>
    ${!won?`<div class="tip"><b>${r.eventName}</b><p>${r.reason==='Time up'?r.e.instruction:r.reason+'. '+r.e.instruction}</p></div>`:
     r.practice?'<p>Practice times are separate from personal bests.</p>':
     pb&&recordNote(c.id,r.mode,r.clearMega)?`<p>${recordNote(c.id,r.mode,r.clearMega)}</p>`:
     r.clearMega?`<p>5.64 m <em></em> ${pb?'Mega Wall best saved':'Mega Wall qualifier'}</p>`:
     c===EXPRESS?`<p class="express-result">${icon('train')} ${finish}<em></em>${medal?'Gold time earned':'Gold target '+c.par+' s with no falls'}</p>`:
      `<p>${cleanText(r.splits.length,'obstacle')} cleared <em></em> ${medal?'Gold time earned':'Gold target '+clockText(c.par)+' with no falls'}</p>`}
    <nav>
      ${won&&next&&!r.practice?cta('next',c.id===COURSES.length-1?'25 m encore':c.vertical?'Race the train':'Next course'):cta('restart',r.practice?'Practice again':'Run again')}
      <div class="actions">${won&&next&&!r.practice?btn('restart','Retry','replay'):''}
        ${won&&!r.practice?btn('splits-last','Splits','clock')+btn('watch-last','Replay','play'):(!won?btn('drill-current','Drill','flag'):'')+btn('courses','Courses','courses')}
        ${btn('home','Menu','home')}</div>
    </nav>
  </article>`
}

export type MenuView={panel:Panel,selection:Selection,pref:Prefs,help:Device,r:Run,capture?:Capture,family:Family,
  series:Series,history:boolean,tour?:Series,outcome?:SeriesResult,lesson?:Practice,
  watching:boolean,personal:boolean,previous?:Tape,split?:Tape,compare?:Tape,error:string}
export function panelView(v:MenuView) {
  const wrap=$('overlay')
  const s=v.selection
  const canClose=v.panel!=='result'&&v.panel!=='error'
  let content=''
  switch(v.panel){
    case 'courses':content=coursePane(s);break
    case 'guide':content=guidePane(v.help,v.pref,v.family);break
    case 'bindings':content=bindingPane(v);break
    case 'settings':content=settingsPane(v.pref);break
    case 'pause':content=v.lesson?lessonPause(v.lesson):pausePane(v.r,v.watching,v.watching?undefined:v.tour);break
    case 'drill':content=practiceFinish(v.lesson!);break
    case 'result':content=v.tour&&v.outcome?seriesFinish(v.tour,v.r,v.outcome):resultPane(v.r,v.personal,v.previous);break
    case 'records':content=recordsPane(s.mode==='practice'?'standard':s.mode,v.series);break
    case 'series':content=seriesPane(v.series,v.history);break
    case 'resetSeries':content=seriesReset(v.series);break
    case 'splits':content=splitsPane(v.split!,v.compare);break
    case 'error':content=`<article class="panel error">${heading('Couldn’t load','Arena unavailable','flag')}
      <p id="error-text"></p>${cta('reload','Reload game')}</article>`;break
  }
  wrap.dataset.panel=v.panel
  wrap.innerHTML=`<div class="shade"></div><div class="layer">${content}</div>${canClose?close(v.panel==='pause'?'Resume':'Back'):''}`
  if(v.panel==='error')$('error-text').textContent=v.error
}
