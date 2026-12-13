import { COURSES } from './courses'
import { Recorder, readTape, recordKey, type RunInput, type Tape } from './records'
import { type RunMode } from './Run'

export type Competition=Exclude<RunMode,'practice'>
type Port=Pick<Storage,'getItem'|'setItem'|'removeItem'>
type Saved={v:1, rounds:Tape[], live?:RunInput}
export type SeriesResult={rounds:Tape[],lost:boolean,best?:Tape[],personal:boolean}

export const combined=(rounds:Tape[])=>rounds.reduce((sum,t)=>sum+t.time,0)
export const goldLap=(lap:Tape)=>lap.falls===0&&lap.time<=COURSES[lap.id].par
export const seriesGold=(rounds:Tape[])=>rounds.length===COURSES.length&&rounds.every(goldLap)
export const seriesKey=(mode:Competition)=>'ninja-rush/series/v1/'+mode+'/'+
  COURSES.map(c=>recordKey(c.id,mode).split('/').pop()).join('-')
const temporary='Series progress is available for this visit only.'

/** Suspended attempts and series records are separate. A record always
 * holds the three consecutive runs that earned it, including slower legs. */
export class Series {
  private key:string
  private live?:RunInput
  private current:Tape[]=[]
  private record?:Tape[]
  private started=false
  private block=new Set<string>()
  private warning=''
  private cursor?:{at:number,time:number,falls:number}
  constructor(readonly mode:Competition,private storage:()=>Port=()=>localStorage){
    this.key=seriesKey(mode)
  }
  // Title screen indicator. Defer the full replay until this book opens.
  get pending(){
    if(this.started)return this.active
    try{return !!this.storage().getItem(this.key+'/active')}catch{return false}
  }
  get active(){this.open();return !!this.live||!!this.current.length}
  get rounds(){this.open();return this.current}
  get best(){this.open();return this.record}
  get checkpoint(){this.open();return this.cursor}
  get notice(){this.open();return this.warning}
  private read(field:'active'|'best'):Saved|undefined{
    const raw=this.storage().getItem(this.key+'/'+field)
    if(!raw)return
    if(raw.length<1600000)try{
      const data:Saved=JSON.parse(raw)
      if(data?.v>1){
        this.block.add(field)
        this.warning='Series data from a newer version is protected. '+temporary
        return
      }
      const n=data?.rounds?.length
      if(data?.v===1&&Array.isArray(data.rounds)&&(field==='best'?n===COURSES.length&&!data.live:n<COURSES.length)){
        const rounds:Tape[]=[]
        for(let i=0;i<n;i++){
          const round=readTape(JSON.stringify(data.rounds[i]),i,this.mode)
          if(!round)throw new Error('incomplete lap')
          rounds.push(round)
        }
        if(data.live){
          const rec=Recorder.resume(data.live,n,this.mode)
          if(!rec)throw new Error('incomplete attempt')
          const r=rec.race
          this.cursor={time:r.total,at:r.at,falls:r.falls}
          return {v:1,rounds,live:rec.snapshot()}
        }
        return {v:1,rounds}
      }
    }catch{/* Leave any valid record in the other slot intact. */}
    this.warning=field==='best'?'A damaged series record could not be loaded.':'A damaged series could not be resumed.'
  }
  private open(){
    if(this.started)return
    this.started=true
    try{
      const active=this.read('active')
      this.live=active?.live
      this.current=active?.rounds||[]
      this.record=this.read('best')?.rounds
    }catch{this.warning=temporary}
  }
  private save(field:'active'|'best',save?:Saved){
    if(this.block.has(field))return
    const key=this.key+'/'+field
    try{
      if(save)this.storage().setItem(key,JSON.stringify(save))
      else this.storage().removeItem(key)
    }catch{this.warning=temporary}
  }
  start(){
    this.open()
    return this.live?Recorder.resume(this.live,this.current.length,this.mode):undefined
  }
  suspend(rec:Recorder) {
    this.open()
    const r=rec.race
    if(r.course.id!==this.current.length||r.mode!==this.mode||r.status==='ready'||r.hasEnded)return
    this.live=rec.snapshot()
    this.cursor={time:r.total,at:r.at,falls:r.falls}
    this.save('active',{v:1,rounds:this.current,live:this.live})
  }
  clear(){
    this.open()
    this.live=this.cursor=undefined
    this.current=[]
    this.save('active')
  }
  finish(tape?:Tape):SeriesResult {
    this.open()
    const prior=this.record
    const result={rounds:this.current,lost:!tape,best:prior,personal:false}
    if(!tape){this.clear();return result}
    if(tape.id!==this.current.length||tape.mode!==this.mode)throw new Error('Unexpected series round')
    this.live=this.cursor=undefined
    result.rounds=this.current=[...this.current,tape]
    if(this.current.length<COURSES.length){
      this.save('active',{v:1,rounds:this.current})
    }else{
      if(!prior||combined(this.current)<combined(prior)-1e-6){
        result.personal=true
        this.record=this.current
        this.save('best',{v:1,rounds:this.current})
      }
      this.clear()
    }
    return result
  }
}
