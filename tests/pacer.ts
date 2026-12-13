import { type Control, type Run } from '../src/run/Run'
import { isRun, isSwing, RUSH_GATES, swingAt } from '../src/run/courses'
import { TUCK_END } from '../src/run/swing'

/** Reproducible all-input pace setter used only for tests and capture. */
export function pace(r:Run, bias=0,skip=false,pump=false,mega=false):Control {
  const c:Control={run:1,jump:false,steer:0,slide:false,boost:false}
  const e=r.e,m=r.mark
  if(r.status==='ground'){
    if(mega&&r.chooseLane)c.steer=-1
    if(e.kind==='rush')c.slide=RUSH_GATES.some(g=>r.s-e.edge>g-3&&r.s-e.edge<g+1.9)
    if(e.kind==='turnstiles'||r.door){
      const {key,hot,progress}=r.timing
      c.jump=key==='jump'&&hot&&progress>(r.door?.45:.626)-.081*bias
      c.slide=key==='slide'&&hot&&progress>.634-.076*bias
    }
    if(e.kind==='log'&&r.s>=e.edge)c.steer=r.x+.09*r.vx>.085?-1:r.x+.09*r.vx<-.085?1:0
    if(e.kind==='bridge'){
      c.boost=skip&&r.skipOpen&&r.timing.progress>.202
      c.jump=r.timing.hot&&r.timing.progress>=.544-bias*.112
    }
    if(!isRun(e)&&!r.armed&&r.canJump)c.jump=r.distance<=(r.onPad?.68:1.04)+bias
  } else if(r.wallPrompt) c.jump=r.timing.hot&&r.timing.progress>.642
  else if(r.status==='hold'&&m) {
    if(r.ride){
      const {key,progress,hot,label}=r.timing
      if(m.hold==='tank'){
        c.steer=r.x+.09*r.vx>.085?-1:r.x+.09*r.vx<-.085?1:0
        c.jump=hot&&progress>=.875-.097*bias
      }else if(m.hold==='board'){
        c.steer=r.lean>.18?1:r.lean<-.18?-1:0
        c.jump=key==='jump'&&hot&&progress>=.948-bias*.049
      }else if(m.hold==='pipe')c.jump=key==='jump'&&hot&&progress>=.423-bias*.055
      else if(label==='Power pull')c.jump=pump&&hot&&progress>=.633-.071*bias
      else c.jump=key==='jump'&&hot&&progress>=.949-.061*bias
    }
    if(m.hold==='mantle')c.jump=!r.armed&&r.holdTime>.24
    if(m.hold==='post'){
      const {progress,hot}=r.timing
      c.jump=hot&&progress>=.49-.04*bias&&progress<=.568
      if(skip&&r.skipOpen&&progress>=.329-.047*bias)c.boost=true
    }
    if(isSwing(m)){
      const {progress}=swingAt(m,r.swingTime)
      c.slide=pump&&progress<TUCK_END
      c.jump=progress>=.408-bias*.04
    }
    if(m.hold==='glider'){
      c.slide=r.carriage.progress<.513
      c.jump=r.carriage.progress>=.769-bias*.061
    }
    if(m.hold==='ladder') c.jump=r.holdTime>.18&&r.pull<.008
    if(m.hold==='chimney') c.jump=r.climbBeat.peak||r.climbBeat.open&&r.climbBeat.phase>.708-bias*.16
    if(m.hold==='spider'||m.hold==='ledge') c.jump=(r.s-m.s)/m.span>.922-bias*.09
    if(r.turning){
      const {progress,hot,key}=r.timing
      c.jump=key==='jump'&&hot&&progress>=.49-.05*bias&&progress<=.576
    }
    if(m.hold==='rope')c.jump=r.raised>m.rise-.36||Math.floor(r.holdTime*120)%57===0
    if(m.hold==='side')c.jump=(r.s-m.s)/m.span>.795-bias*.15
  }
  return c
}
