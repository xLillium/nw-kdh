import { COURSES,clockText } from '../run/courses'
import type { Run } from '../run/Run'
import { combined,goldLap,seriesGold,type Series,type SeriesResult } from '../run/series'
import type { Tape } from '../run/records'
import { icon,n2 } from './icons'
import { btn,cta,heading,modeButtons,modes,secs } from './elements'
import './series.css'

const seriesName=(s:Series)=>'Seoul Series <em></em> '+modes[s.mode][0]
const goldTarget=COURSES.reduce((p,c)=>p+c.par,0)
const time=(laps:Tape[])=>clockText(combined(laps))
const setName=(scores:boolean,best?:Tape[])=>scores&&best?(seriesGold(best)?'Golden series':'Series best'):'Seoul Series'
const t=(n:number)=>clockText(n).slice(0,5)
const summary=(series:Series,scores:boolean)=>{
  if(scores)return 'Three runs from your fastest complete series. Select a round to open its splits and replay.'
  return series.mode==='elimination'?'One life across all three rounds. A single fall or a missed time limit ends the series.':
    'Hit all three buzzers before each round’s limit. Falls add 1.75 s to your combined time.'
}

function row(i:number,lap?:Tape,highlight=false,live?:Series['checkpoint'],history=false) {
  const c=COURSES[i]
  const top=live?'Paused <em></em> '+c.events[live.at].name:highlight&&!lap?'Up next <em></em> '+c.round:c.round
  const tag=lap?goldLap(lap)?'gold':'clear':highlight?'upcoming':''
  const value=lap?clockText(lap.time):live?clockText(live.time):`${icon('clock')}${t(c.limit)}<b> limit</b>`
  const el=history?'button':'div'
  return `<${el} class="leg ${tag}"${history?' data-go="splits-leg'+i+'"':''}>
    <i>${lap?icon(goldLap(lap)?'star':'check'):n2(i+1)}</i>
    <div><small>${top}</small><strong>${c.name}</strong></div>
    <span${!lap&&!live?' aria-label="'+c.limit+' seconds limit"':''}>${value}</span>${history?icon('right'):''}</${el}>`
}

export function seriesPane(s:Series,history:boolean) {
  const prior=s.best
  const scores=!!prior&&history
  const rounds=scores?prior!:s.rounds
  const live=scores?undefined:s.checkpoint
  const count=rounds.length
  const subtotal=combined(rounds)+(live?.time||0)
  const next=live?'Resume run':s.active?'Start '+COURSES[count].round:'Start series'
  const label=scores?'Personal best':s.active?'Series time':'Gold target'
  const stamp=scores||s.active?clockText(subtotal):t(goldTarget)
  return `<article class="panel series">
    <div class="cup" aria-hidden="true"></div>
    <div class="sheet">
      ${heading(setName(scores,prior),scores?seriesName(s):'Championship <em></em> 3 rounds','trophy')}
      ${modeButtons(s.mode,false)}
      <p class="series-rules">${summary(s,scores)}</p>
      <div class="legs">${COURSES.map((c,i)=>row(c.id,rounds[i],i===count,i===count?live:undefined,scores)).join('')}</div>
      <div class="totals">
        <b>${label}<strong>${stamp}</strong></b>
        ${scores?btn('standings','Current series','back'):prior?btn('standings','Best '+time(prior),'trophy'):''}
      </div>
      <div class="actions">
        ${s.active&&!scores?btn('resetSeries','Restart','replay'):''}
        ${cta('tour',next)}
      </div>
      <p class="save-hint">${s.notice||(!scores&&s.active?'Your progress is saved on this device.':
        scores?'Gold stars mark clean rounds within the gold target.':'Go clean in '+COURSES.map(c=>c.par+' s').join(' / ')+' for all three stars.')}</p>
    </div>
  </article>`
}

export function seriesReset(s:Series){
  return `<article class="panel pause"><div class="overline">${icon('flag')}${seriesName(s)}</div>
   <h2>Start over?</h2>
   <p>You’ll lose this attempt, including the time from any completed rounds. All personal bests stay on this device.</p>
   <nav>${cta('back','Keep progress')}${btn('abandon','Restart series','replay')}</nav></article>`
}

export function seriesRecord(s:Series){
  const best=s.best
  if(!best&&!s.active)return ''
  return `<div class="record series-row"><div><small>${s.active?'Round '+(s.rounds.length+1)+' in progress':'Three rounds'}</small><h3>Seoul Series</h3></div>
    <strong>${best?time(best):'--:--.--'}</strong>
    <div class="record-acts">${btn('series-record',best?'Series best':'Continue',best?'trophy':'play')}</div></div>`
}

export function seriesStatus(s:Series,r:Run) {
  const subtotal=combined(s.rounds)+r.total
  return `<div class="series-status">${icon('trophy')} Series · ${r.course.id+1} of 3 <b>${clockText(subtotal)}</b></div>`
}

export function seriesFinish(s:Series,r:Run,score:SeriesResult) {
  const {rounds,lost,best,personal}=score
  const won=!lost,complete=rounds.length===COURSES.length
  const elapsed=combined(rounds)+(lost?r.total:0)
  const lead=won&&best?elapsed-combined(best.slice(0,rounds.length)):undefined
  const title=lost?r.reason==='Time up'?'Time up':'Series over':complete?seriesGold(rounds)?'Golden series':'Series clear':
    r.course.id===0?'Qualified':'Finalist'
  const ribbon=lost?r.course.round:personal?'Series best':complete?'Three buzzers':'Series time'
  const next=complete||lost?'New series':'Start '+COURSES[rounds.length].round
  const subtitle=won?(complete?
    rounds.reduce((n,t)=>n+t.perfects,0)+' perfect <em></em> '+rounds.filter(goldLap).length+' of 3 gold stars':
    rounds.at(-1)!.mega?'5.64 m Mega Wall <em></em> Bonus route cleared':goldLap(rounds.at(-1)!)?'Gold star earned':'Round complete')
    :r.eventName+' <em></em> '+r.reason
  return `<article class="panel result competition ${won?'win':'loss'} ${complete?'champion':''}">
    ${complete?'<div class="cup" aria-hidden="true"></div>':''}
    ${heading(title,seriesName(s),won?'trophy':'clock')}
    <div class="bigtime">${clockText(elapsed)}</div>
    <div class="finish-tag">${icon(won?'star':'flag')}${ribbon}
      ${lead!==undefined?`<span class="${lead<=0?'faster':'later'}">${secs(lead)} s</span>`:''}</div>
    <div class="legs">${COURSES.map(c=>row(c.id,rounds[c.id],won&&c.id===rounds.length)).join('')}</div>
    <p>${s.notice||subtitle}</p>
    <nav>${complete?`<div class="victory-actions">${cta('tour',next)}${btn('encore','25 m encore','up')}</div>`:cta('tour',next)}
      <div class="actions">${won?btn('splits-last','Splits','clock')+btn('watch-last','Replay','play'):btn('series','Series','trophy')}
        ${btn('home','Menu','home')}</div>
    </nav>
  </article>`
}
