/** Deliberate source-image crop: no identity is inferred from the selected portrait. */
export async function mountCrop(container, source, onSelect) {
  const img=new Image();img.src=source;await img.decode();
  const canvas=document.createElement('canvas');canvas.width=Math.min(900,img.naturalWidth);canvas.height=canvas.width*img.naturalHeight/img.naturalWidth;
  canvas.className='crop-canvas';canvas.setAttribute('aria-label','Screenshot crop area. Drag to select a portrait, or adjust the selection using the sliders below.');
  container.append(canvas);const ctx=canvas.getContext('2d');
  const controls=document.createElement('div');controls.className='crop-sliders';
  controls.innerHTML=['Left','Top','Width','Height'].map((name,i)=>`<label>${name}<input aria-label="Crop ${name.toLowerCase()}" type="range" min="${i>1?5:0}" max="100" value="${[20,5,60,45][i]}" /></label>`).join('');container.append(controls);
  const ranges=[...controls.querySelectorAll('input')];let box={x:.2,y:.05,w:.6,h:.45},start=null;
  function draw(){ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);ctx.fillStyle='#050900aa';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.save();ctx.beginPath();ctx.rect(box.x*canvas.width,box.y*canvas.height,box.w*canvas.width,box.h*canvas.height);ctx.clip();ctx.drawImage(img,0,0,canvas.width,canvas.height);ctx.restore();ctx.strokeStyle='#d5f950';ctx.lineWidth=3;ctx.strokeRect(box.x*canvas.width,box.y*canvas.height,box.w*canvas.width,box.h*canvas.height);}
  const point=e=>{const r=canvas.getBoundingClientRect();return{x:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))};};
  canvas.onpointerdown=e=>{start=point(e);canvas.setPointerCapture(e.pointerId);};
  canvas.onpointermove=e=>{if(!start)return;const p=point(e);box={x:Math.min(p.x,start.x),y:Math.min(p.y,start.y),w:Math.abs(p.x-start.x),h:Math.abs(p.y-start.y)};ranges.forEach((r,i)=>r.value=Object.values(box)[i]*100);draw();};
  canvas.onpointerup=()=>{start=null;};ranges.forEach(r=>r.oninput=()=>{const [x,y,w,h]=ranges.map(r=>Number(r.value)/100);box={x:Math.min(x,.95),y:Math.min(y,.95),w:Math.min(w,1-x),h:Math.min(h,1-y)};draw();});
  const button=document.createElement('button');button.className='primary';button.textContent='Use selected portrait';button.onclick=()=>{if(box.w<.025||box.h<.025)return;const output=document.createElement('canvas');output.width=Math.round(box.w*img.naturalWidth);output.height=Math.round(box.h*img.naturalHeight);output.getContext('2d').drawImage(img,box.x*img.naturalWidth,box.y*img.naturalHeight,output.width,output.height,0,0,output.width,output.height);onSelect({image:output.toDataURL('image/png'),name:'Portrait from your screenshot',source:'source-crop',bounds:box,imageCredit:'Cropped from your uploaded screenshot'});};container.append(button);draw();
}
