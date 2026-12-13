const paths={
  train:'M5 18V5Q5 2 12 2T19 5V18ZM5 11H19M6 6H18M12 6V11M8 14.5h.02M16 14.5h.02M8 18 5 22M16 18 19 22M7 20.5H17',
  fast:'M2 4H8L15 12L8 20H2L9 12ZM11 4H17L24 12L17 20H11L18 12Z',
  play:'M5 3V21L21 12Z',
  pause:'M5.2 4H10V20H5.2ZM14 4H18.8V20H14Z',
  up:'M3 14 12 5 21 14M3 20 12 11 21 20',
  down:'M3 5 12 14 21 5M3 11 12 20 21 11',
  left:'M15.5 4 7.5 12 15.5 20',
  right:'M8.5 4 16.5 12 8.5 20',
  arrow:'M4 12H20M12 4 20 12 12 20',
  back:'M20 12H4M12 20 4 12 12 4',
  x:'M5 5 19 19M19 5 5 19',
  check:'M3 12 9 18 21 6',
  bolt:'M13 1 2 14H10L8 23 22 9H14L17 1Z',
  star:'M12 0C11.3 8.1 8.1 11.3 0 12 8.1 12.7 11.3 15.9 12 24 12.7 15.9 15.9 12.7 24 12 15.9 11.3 12.7 8.1 12 0Z',
  volume:'M3 9H7L12 4V20L7 15H3ZM15.7 8.4Q19 12 15.7 15.6M18.5 5.3Q25 12 18.5 18.7',
  muted:'M3 9H7L12 4V20L7 15H3ZM16 9 22 15M22 9 16 15',
  full:'M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15',
  exit:'M9 3V9H3M21 9H15V3M15 21V15H21M3 15H9V21',
  grid:'M8 3V21M16 3V21M3 8H21M3 16H21',
  move:'M2 12H22M5 9 2 12 5 15M19 9 22 12 19 15M12 2V22M9 5 12 2 15 5M9 19 12 22 15 19',
  lens:'M21 12A9 9 0 1 0 3 12A9 9 0 1 0 21 12ZM6 5.4 12 8.8 18 5.4M12 8.8V15.2M12 15.2 6 18.6M12 15.2 18 18.6',
  video:'M3 6H14V18H3ZM14 10 21 6V18L14 14',
  download:'M4 16V21H20V16M12 3V16M7 11 12 16 17 11',
  undo:'M9 4 3 10 9 16M3 10H15Q21 10 21 16V19',
  eye:'M2 12Q12 -3 22 12 12 27 2 12ZM15 12A3 3 0 1 1 9 12A3 3 0 1 1 15 12Z',
  cog:'M10 2H14L14.6 4.4 17 5.5 19.5 4.7 21.7 8.1 20 10.1V13.8L21.7 15.9 19.6 19.2 17 18.5 14.6 19.6 14 22H10L9.4 19.6 7 18.5 4.4 19.2 2.3 15.9 4 13.8V10.1L2.3 8.1 4.5 4.7 7 5.5 9.4 4.4ZM15.3 12A3.3 3.3 0 1 0 8.7 12A3.3 3.3 0 1 0 15.3 12Z',
  trophy:'M6 3H18V8C18 12 15 15 12 15S6 12 6 8ZM6 5H2V7Q2 12 7 12M18 5H22V7Q22 12 17 12M12 15V18M7 21H17L15 18H9Z',
  courses:'M2 6 8 3 16 6 22 3V18L16 21 8 18 2 21ZM8 3V18M16 6V21',
  pad:'M7 6H17Q21 6 22 14L22.5 17Q22.2 21 19 19L15.5 15.5H8.5L5 19Q1.8 21 1.5 17L2 14Q3 6 7 6ZM5 11H9M7 9V13M15 12H15.2M18 10H18.2',
  flag:'M5 22V2M5 3C10 0 14 7 21 3V14C14 18 10 11 5 14',
  clock:'M20 13.5A8 8 0 1 0 4 13.5 8 8 0 1 0 20 13.5ZM12 6V2M9 2H15M20 5 18 7M12 14 15 10',
  replay:'M3 10A9 9 0 1 1 4 17M3 4V10H9',
  home:'M2 11 12 3 22 11M5 9V21H10V15H14V21H19V9',
  camera:'M3 7H7L9 4H15L17 7H21Q22 7 22 9V18Q22 20 20 20H4Q2 20 2 18V9Q2 7 3 7ZM16 13A4 4 0 1 0 8 13 4 4 0 1 0 16 13Z',
  time:'M21 12A9 9 0 1 0 3 12 9 9 0 1 0 21 12ZM12 6V12L16 14',
  finger:'M6.5 12.1 9 15V5A1.7 1.7 0 0 1 12.4 5V11L18.6 12.5Q21 13 20.5 16L19 22H9L3.8 15Q2.7 12.3 6.5 12.1ZM5.25 8.6A6 6 0 1 1 16.1 8.6',
  slide:'M3 20H21M3 14H13L16 9 21 14M4 6 12 12M20 5A2 2 0 1 0 16 5A2 2 0 1 0 20 5Z',
  run:'M5 19H9L12 13 15 14 14 20M12 13 14 8 10 7 7 10M14 8 17 12 21 11M19 4A1.6 1.6 0 1 0 15.8 4 1.6 1.6 0 1 0 19 4ZM2 14H7M3 6H6',
  wave:'M1 12Q4 6 7 12T13 12 19 12 25 12',
}
export type Icon=keyof typeof paths
export function icon(name:Icon) {
  const solid=['bolt','play','pause','fast','star'].includes(name)
  return '<svg aria-hidden="true" focusable="false" class="glyph" viewBox="0 0 24 24" '+
    (solid?'fill="currentColor"':'fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"')+
    '><path d="'+paths[name]+'"/></svg>'
}
export const $=<T extends HTMLElement=HTMLElement>(id:string) => document.getElementById(id) as T
export const text=(node:HTMLElement,v:string)=>{
  if(node.textContent!==v)node.textContent=v
}
export const n2=(n:number)=>String(n).padStart(2,'0')
export function paintIcons(){
  document.querySelectorAll<HTMLElement>('[data-i]').forEach(n=>{n.innerHTML=icon(n.dataset.i as Icon)})
}
