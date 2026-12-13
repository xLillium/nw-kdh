import { clamp,smooth } from '../../src/run/courses'

/** One screen of motion type. No replacement artwork or graded stills. */
export async function titles() {
  const logo=new Image()
  logo.src='/art/mark.webp'
  await Promise.all([logo.decode(),document.fonts.load('italic 800 72px Sprint'),document.fonts.load('800 32px "Archivo Variable"')])
  return (g:CanvasRenderingContext2D,beat:number)=>{
    const {width:w,height:h}=g.canvas
    const vertical=w<h
    if(beat<89)return
    const u=smooth(clamp((beat-89.59)/1.41))
    const y=vertical?h*.764:h*.49
    const x=vertical?w*.5:w*.281
    const width=(vertical?w*.785:w*.462)
    const height=width*logo.height/logo.width
    const veil=vertical?g.createLinearGradient(0,.39*h,0,h):g.createLinearGradient(0,0,.62*w,0)
    veil.addColorStop(vertical?1:0,'#06021bef')
    veil.addColorStop(.51,'#0e04279b')
    veil.addColorStop(vertical?0:1,'#0e042700')
    g.save()
    g.globalAlpha=u
    g.fillStyle=veil;g.fillRect(0,0,w,h)
    g.translate(x-(1-u)*width*.259,y+(1-u)*height*.096)
    const punch=.91+.09*u+.034*Math.sin(u*Math.PI)
    g.scale(punch,punch)
    g.drawImage(logo,-width*.5,-height*.5,width,height)
    g.rotate(-.07)
    g.textAlign='center'
    g.fillStyle='#ffdc70'
    g.letterSpacing=(width*.005)+'px'
    g.font='800 '+(width*.035)+'px "Archivo Variable"'
    g.fillText('SEOUL   /   NIGHT SERIES',0,height*.574,width*.83)
    g.restore()
  }
}
