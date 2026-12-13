import { CIRCUITS,clockText } from '../run/courses'
import { paceLabel,type Practice,type CuePress } from '../run/Practice'
import { btn, cta, heading } from './elements'
import { icon, n2 } from './icons'
import './practice.css'

export const lessonControls=`<div id="coach" hidden>
  <div id="demo-action" hidden></div>
  <div id="coach-strip">
    <button class="icon" data-go="leave" aria-label="Close demonstration" title="Close demonstration">${icon('x')}</button>
    <button data-go="tempo" aria-label="Change demo speed">${icon('time')}<strong id="tempo"></strong></button>
    <button data-go="route" id="route" aria-label="Switch demonstration">${icon('replay')}<strong></strong></button>
    <button class="cta" data-go="attempt"><strong id="try"></strong>${icon('fast')}</button>
  </div>
</div>`

const stamp=(p:Practice)=>CIRCUITS[p.stage].name+' <em></em> '+n2(p.at+1)
export function lessonPause(p:Practice){
  return `<article class="panel pause lesson-pause">
    ${heading(p.demo?'Demonstration':'Practice',stamp(p),'flag')}
    <h3>${p.scene.name}</h3>
    <p>${p.scene.story}</p>
    <nav>${cta('back',p.demo?'Resume demo':'Resume practice')}
      ${p.inRace?'':p.demo?btn('attempt','Try it','run'):btn('attempt','Retry obstacle','replay')+btn('show','Watch demo','play')}
      ${btn('tempo',(p.demo?'Demo':'Practice')+' speed · '+paceLabel(p.pace),'time')}
      ${btn('settings','Settings','cog')}
      ${btn('leave',p.inRace?'Back to run':'Exit to courses',p.inRace?'back':'courses')}
    </nav>
  </article>`
}

function timing(list:CuePress[]){
  if(!list.length)return ''
  return `<div class="practice-bars">${list.map((press,i)=>{
    const {zone,where,delta}=press
    const advice=delta<0?'Early':delta>0?'Late':'On beat'
    return `<div class="timing-bar ${delta===0?'spot':''}"><b>${n2(i+1)}<span>${press.label}</span></b>
      <span class="meter"><i style="left:${zone[0]*100}%;width:${(zone[1]-zone[0])*100}%"></i>
        <span style="left:${where*100}%"></span></span><strong>${advice}</strong></div>`
  }).join('')}</div>`
}
const launchTip=(p:Practice)=>{
  const a=p.attempt!
  const missed=a.presses.filter(m=>Math.abs(m.delta)>.001).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta))[0]
  if(missed)return 'On move '+(a.presses.indexOf(missed)+1)+', press a little '+(missed.delta>0?'earlier':'later')+' to hit the gold band.'
  if(a.detail?.tip)return a.detail.tip
  if(!a.presses.length)return p.scene.instruction
  if(p.choices.length>1&&!p.route&&!a.mega&&!a.detail&&!a.presses.some(c=>c.key==='boost'))return 'Clean rhythm. Watch the '+p.choices[1].name+' demo for another route.'
  return 'Every marked press landed in the target band.'
}
export function practiceFinish(p:Practice){
  const a=p.attempt!
  const perfect=a.total&&a.perfects===a.total
  return `<article class="panel practice-result">${heading(perfect?'Perfect clear':'Drill clear',stamp(p),'check')}
    <h3>${a.mega?'Mega Wall':p.scene.name}</h3>
    <div class="drill-times">
      <div>This run<strong>${clockText(a.time)}</strong></div>
      <div>Best at ${paceLabel(a.speed)}<strong>${clockText(a.best!)}</strong></div>
      <div>Streak<strong>×${a.streak}</strong></div>
    </div>
    ${a.detail?'<div class="drill-times technique">'+a.detail.items.map(([k,v])=>'<div>'+k+'<strong>'+v+'</strong></div>').join('')+'</div>':''}
    ${timing(a.presses)}
    <p>${launchTip(p)}</p>
    <div class="actions">${cta('attempt','Repeat')}${p.next?btn('onward','Next obstacle','right'):''}</div>
    <div class="actions minor">${btn('show','Demo','play')}${btn('tempo','Speed · '+paceLabel(p.speed),'time')}${btn('leave','Courses','courses')}</div>
  </article>`
}
