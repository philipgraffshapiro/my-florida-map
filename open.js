'use strict';
async function openGuide() {
  const status=document.querySelector('p');
  const token=new URLSearchParams(location.hash.slice(1)).get('open');
  if(!/^[A-Za-z0-9_-]{43}$/.test(token||''))return;
  status.textContent='Opening your map…';
  try {
    const raw=Uint8Array.from(atob(token.replaceAll('-','+').replaceAll('_','/')+'='),c=>c.charCodeAt(0));
    const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
    const file=document.body.dataset.file;
    if(!/^[0-9a-f]{24}\.bin$/.test(file))throw Error();
    const response=await fetch(file,{credentials:'omit',referrerPolicy:'no-referrer'});
    if(!response.ok)throw Error();
    const bytes=new Uint8Array(await response.arrayBuffer());
    const plain=await crypto.subtle.decrypt({
      name:'AES-GCM',iv:bytes.subarray(0,12),additionalData:new TextEncoder().encode('guide-v1')
    },key,bytes.subarray(12));
    const stream=new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'));
    const doc=await new Response(stream,{headers:{'Content-Type':'text/html;charset=utf-8'}}).blob();
    const frame=document.createElement('iframe');
    frame.title='Florida Field Guide';
    frame.allow="geolocation 'self'";
    frame.referrerPolicy='no-referrer';
    const url=URL.createObjectURL(doc);
    frame.addEventListener('load',()=>{
      URL.revokeObjectURL(url);
      status.remove();
    },{once:true});
    frame.src=url;
    document.body.append(frame);
  }catch(error){
    status.textContent=error.name==='OperationError'?'Use your complete private link.':'Could not load your map. Check your connection and reload.';
  }
}
addEventListener('hashchange',()=>location.reload());
void openGuide();
