'use strict';
async function readGuideFile(file,key,context) {
  if(!/^[0-9a-f]{24}\.bin$/.test(file))throw Error();
  const response=await fetch(file,{credentials:'omit',referrerPolicy:'no-referrer'});
  if(!response.ok)throw Error();
  const bytes=new Uint8Array(await response.arrayBuffer());
  const plain=await crypto.subtle.decrypt({
    name:'AES-GCM',iv:bytes.subarray(0,12),additionalData:new TextEncoder().encode(context)
  },key,bytes.subarray(12));
  const stream=new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).blob();
}

async function readDocument(key) {
  const {file,update}=document.body.dataset;
  const base=await readGuideFile(file,key,'guide-v1');
  const type='text/html;charset=utf-8';
  if(!update)return base.slice(0,base.size,type);
  // The authenticated table lists, piece by piece: how much new text comes first, and
  // which unchanged part of the saved map follows it.
  const change=await readGuideFile(update,key,'guide-update-v2:'+file);
  const count=new DataView(await change.slice(0,4).arrayBuffer()).getUint32(0),head=4+count*12;
  const table=new DataView(await change.slice(4,head).arrayBuffer()),parts=[];
  let at=head;
  for(let row=0;row<count*12;row+=12){
    const added=table.getUint32(row),from=table.getUint32(row+4),length=table.getUint32(row+8);
    if(at+added>change.size||from+length>base.size)throw Error();
    parts.push(change.slice(at,at+added),base.slice(from,from+length));
    at+=added;
  }
  if(at!==change.size)throw Error();
  return new Blob(parts,{type});
}

async function openGuide() {
  const status=document.querySelector('p');
  const token=new URLSearchParams(location.hash.slice(1)).get('open');
  if(!/^[A-Za-z0-9_-]{43}$/.test(token||''))return;
  status.textContent='Opening your map…';
  try {
    const raw=Uint8Array.from(atob(token.replaceAll('-','+').replaceAll('_','/')+'='),c=>c.charCodeAt(0));
    const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
    const doc=await readDocument(key);
    const frame=document.createElement('iframe');
    frame.title='Florida Field Guide';
    frame.allow="geolocation 'self'";
    frame.referrerPolicy='no-referrer';
    const url=URL.createObjectURL(doc);
    frame.addEventListener('load',()=>{
      URL.revokeObjectURL(url);
      status.remove();
    },{once:true});
    // The inner guide understands map positions. Pass only fixed public
    // views, never the private opening token or arbitrary fragment text.
    const view=new URLSearchParams(location.hash.slice(1)).get('view');
    let position='';
    if(view==='everglades')position='#lat=25.52&lng=-81.08&z=9&region=South+Florida&types=paddle&q=Everglades+National+Park';
    if(view==='south')position='#lat=26.2&lng=-80.93&z=8&region=South+Florida&types=beach,paddle&board=round';
    if(view==='matheson')position='#lat=25.6788&lng=-80.2601&z=16&region=South+Florida&types=paddle&q=Matheson+Hammock&place=matheson-hammock-paddle';
    frame.src=url+position;
    document.body.append(frame);
  }catch(error){
    status.textContent=error.name==='OperationError'?'Use your complete private link.':'Could not load your map. Check your connection and reload.';
  }
}
addEventListener('hashchange',()=>location.reload());
void openGuide();
