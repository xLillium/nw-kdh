import { $,paintIcons } from './ui/icons'
import { Game } from './Game'
import { createSeededRandom } from './utils/random'
import { coverAssets } from './utils/resources'

if(import.meta.env.MODE==='portable')coverAssets()
paintIcons()
const random=createSeededRandom(355)
for(let i=0;i<42;i++){
  const fleck=document.createElement('i')
  fleck.style.cssText='left:'+(random()*110-14)+'%;animation-duration:'+(random()*14+8)+'s;animation-delay:-'+random()*25+'s'
  $('dust').appendChild(fleck)
}
const game=new Game()
const params=new URLSearchParams(location.search)
if(params.has('inspect')||import.meta.env.DEV&&params.has('test')){
  Object.assign(window,{__THREE_GAME_DIAGNOSTICS__:{
    get renderer(){return game.arena?.gfx.stats()??null},
    get state(){return game.inspect()},
  }})
}
if(import.meta.env.DEV&&new URLSearchParams(location.search).has('test')){
  Object.assign(window,{game})
}
