export type RunnerAction =
  | 'idle' | 'run' | 'jump' | 'fall' | 'land' | 'slide' | 'vault' | 'mantle'
  | 'wall' | 'kick' | 'dash' | 'grapple' | 'climb' | 'finish' | 'buzzer'
  | 'hang' | 'salmon' | 'rope' | 'balance' | 'spider' | 'ledge' | 'poise' | 'chimney'
  | 'barrel' | 'brachiate' | 'lift'

export type Grip = { x: number, y: number, z: number }

export type RunnerPose = {
  action: RunnerAction
  /** Elapsed seconds in this state. */
  time: number
  /** 0..1 for a one-shot or progress around the current support cycle. */
  phase: number
  speed: number
  vy: number
  /** Sign of the wall or previous wall. Negative on the athlete's left. */
  side: number
  steer: number
  flow: number
  slope: number
  /** Ground rise per metre along the course's world X axis. */
  bank?: number
  /** Distance along the row of spinning rollers, starting at its near edge. */
  rollers?: number
  /** Forward progress relative to the moving surface of a suspended ball. */
  bridge?:number
  /** Forward shoe offset on a freely rolling barrel. */
  barrel?:number
  /** Positive on ascending steps, negative on descending ones and zero on a board. */
  flightOfSteps?:number
  railLean?:number
  railPitch?:number
  brace?:number
  peel?:number
  peelFrom?:{phase:number,side:number,lean:number,pitch:number,direction:number,grips:NonNullable<RunnerPose['grips']>,age:number}
  grounded: boolean
  /** Anatomical left and right handhold centres in world coordinates. */
  grips?: { left?: Grip, right?: Grip }
  /** Anticipate the next catch in the flight leading up to contact. */
  reach?: 'bar' | 'rope' | 'ledge' | 'spider' | 'wall' | 'mantle' | 'post' | 'chimney' | 'stair' | 'board' | 'tank'
  /** Angle at the instant of bar contact. A fixed ladder is zero. */
  catchAngle?: number
  catchWidth?:number
  /** Root at the next catch, in world space. A release accelerates before
   * it coasts, so mean flight speed alone cannot predict wrist contact. */
  arrival?: Grip
  /** Destination wall, distinct from the wall the athlete just kicked. */
  catchSide?: number
  /** Lost support. Prepare for the water instead of the next landing. */
  missed?: boolean
  /** Seconds relative to the crash-mat landing after a missed wall kick. */
  wallRebound?:number
  /** Seconds since the line took the athlete's weight on a tower slip. */
  belay?:number
  wallSlip?:number
  /** Radians. Positive when the feet swing in the direction of travel. */
  swing?: number
  /** Knee drive on sliding bars and pendulums, from relaxed to tucked. */
  tuck?: number
  /** Phase at the instant a free bar lifts from the first rack. */
  takeoffSwing?: {phase:number,tuck:number,time:number}
  /** Upper-body preload at the stripe on the end of a fingertip rail. */
  coil?:number
  /** Position of a just-released bar while the fingers peel away. */
  exit?: Grip & { angle:number, width:number, phase:number, tuck:number, loaded:number, bar?:boolean }
  /** Side of the rope chosen on the last stroke. */
  ropeExit?:{phase:number,side:number}
  /** Brace both feet off the panes before extending the arms to the bar. */
  shaftExit?:boolean
}
