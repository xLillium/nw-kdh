/** Hosted installations stream assets as usual. The portable build also
 * carries a small, same-document archive. Decode a file only on first use
 * and keep the resulting blob URL for the lifetime of this page. */
const local=new Map<string,string>()
export function resource(key:string) {
  const prior=local.get(key)
  if(prior)return prior
  const tag=document.getElementById('rush:'+key)
  if(!tag)return new URL(key,document.baseURI).href
  const binary=atob(tag.textContent||'')
  const bytes=new Uint8Array(binary.length)
  for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i)
  const url=URL.createObjectURL(new Blob([bytes],{type:tag.dataset.mime}))
  local.set(key,url)
  tag.remove()
  return url
}

export function coverAssets() {
  // The source is set first to avoid decoding the wide image on a phone.
  for(const node of document.querySelectorAll<HTMLElement>('[data-cover]')){
    node.setAttribute(node.tagName==='SOURCE'?'srcset':'src',resource(node.dataset.cover!))
  }
}
