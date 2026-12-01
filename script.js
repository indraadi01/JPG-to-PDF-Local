/* Image to PDF: client-side only, no external libraries or server upload. */
'use strict';
const $ = id => document.getElementById(id);
const selected = [];
let busy = false;
let outputBlob = null;
const els = {input:$('fileInput'),drop:$('dropZone'),list:$('fileList'),count:$('fileCount'),pageSize:$('pageSize'),orientation:$('orientation'),margin:$('margin'),quality:$('quality'),qualityLabel:$('qualityLabel'),convert:$('convertBtn'),progress:$('progressArea'),progressText:$('progressText'),progressPct:$('progressPct'),progressBar:$('progressBar'),progressDetail:$('progressDetail'),result:$('resultArea'),resultText:$('resultText'),download:$('downloadBtn'),error:$('errorArea')};
const formatSize = bytes => bytes < 1048576 ? `${(bytes/1024).toFixed(1)} KB` : `${(bytes/1048576).toFixed(1)} MB`;
const isImage = file => file && (/\.(jpe?g|png|webp)$/i.test(file.name) || ['image/jpeg','image/png','image/webp'].includes(file.type));
function setError(message){els.error.textContent=message;els.error.hidden=!message;}
function resetResult(){outputBlob=null;els.result.hidden=true;els.progress.hidden=true;setError('');}
function renderFiles(){els.list.replaceChildren();selected.forEach((file,index)=>{const row=document.createElement('div');row.className='file-entry';const emoji=document.createElement('span');emoji.className='file-emoji';emoji.textContent='🖼️';const info=document.createElement('div');info.className='file-info';const name=document.createElement('div');name.className='file-name';name.textContent=file.name;const size=document.createElement('div');size.className='file-size';size.textContent=formatSize(file.size);info.append(name,size);const remove=document.createElement('button');remove.className='remove-btn';remove.type='button';remove.textContent='×';remove.title='Hapus gambar';remove.setAttribute('aria-label',`Hapus ${file.name}`);remove.disabled=busy;remove.addEventListener('click',()=>{selected.splice(index,1);resetResult();renderFiles();});row.append(emoji,info,remove);els.list.append(row);});els.count.textContent=selected.length?`${selected.length} gambar dipilih`:'Belum ada gambar';els.convert.disabled=busy||selected.length===0;}
function addFiles(files){if(busy)return;let invalid=0;for(const file of files){if(!isImage(file)){invalid++;continue;}if(!selected.some(f=>f.name===file.name&&f.size===file.size&&f.lastModified===file.lastModified))selected.push(file);}resetResult();renderFiles();if(invalid)setError(`${invalid} file dilewati karena format tidak didukung.`);}
els.drop.addEventListener('click',()=>{if(!busy)els.input.click();});els.drop.addEventListener('keydown',event=>{if((event.key==='Enter'||event.key===' ')&&!busy){event.preventDefault();els.input.click();}});
els.input.addEventListener('change',event=>{addFiles([...event.target.files]);event.target.value='';});
for(const name of ['dragenter','dragover'])els.drop.addEventListener(name,event=>{event.preventDefault();if(!busy)els.drop.classList.add('drag-over');});
for(const name of ['dragleave','drop'])els.drop.addEventListener(name,event=>{event.preventDefault();els.drop.classList.remove('drag-over');});
els.drop.addEventListener('drop',event=>addFiles([...event.dataTransfer.files]));
els.quality.addEventListener('input',()=>{els.qualityLabel.textContent=`${els.quality.value}%`;});
function progress(pct,text,detail=''){const val=Math.max(0,Math.min(100,Math.round(pct)));els.progressBar.style.width=`${val}%`;els.progressPct.textContent=`${val}%`;els.progressText.textContent=text;els.progressDetail.textContent=detail;}
function loadImage(file){return new Promise((resolve,reject)=>{const url=URL.createObjectURL(file);const img=new Image();img.onload=()=>{URL.revokeObjectURL(url);resolve(img);};img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error(`Tidak dapat membaca gambar ${file.name}.`));};img.src=url;});}
function canvasToJpeg(canvas,quality){return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Gagal memproses gambar.')),'image/jpeg',quality));}
function concatBytes(parts){const total=parts.reduce((n,p)=>n+p.length,0);const out=new Uint8Array(total);let offset=0;for(const part of parts){out.set(part,offset);offset+=part.length;}return out;}
const enc = new TextEncoder();
function makePdf(pages){
 const objects=[];const add=(bytes)=>{objects.push(bytes);return objects.length;};
 const textObj=s=>enc.encode(s);
 const catalogId=add(null), pagesId=add(null);const pageIds=[];
 for(const page of pages){
  const imageId=add(concatBytes([textObj(`<< /Type /XObject /Subtype /Image /Width ${page.imgW} /Height ${page.imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.length} >>\nstream\n`),page.jpeg,textObj('\nendstream')]));
  const content=`q\n${page.drawW.toFixed(3)} 0 0 ${page.drawH.toFixed(3)} ${page.x.toFixed(3)} ${page.y.toFixed(3)} cm\n/Im0 Do\nQ\n`;
  const contentBytes=enc.encode(content);const contentId=add(concatBytes([textObj(`<< /Length ${contentBytes.length} >>\nstream\n`),contentBytes,textObj('endstream')]));
  const pageId=add(textObj(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${page.w.toFixed(3)} ${page.h.toFixed(3)}] /Resources << /XObject << /Im0 ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`));pageIds.push(pageId);
 }
 objects[catalogId-1]=textObj(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
 objects[pagesId-1]=textObj(`<< /Type /Pages /Count ${pageIds.length} /Kids [${pageIds.map(id=>`${id} 0 R`).join(' ')}] >>`);
 const chunks=[enc.encode('%PDF-1.4\n%âãÏÓ\n')];const offsets=[0];let length=chunks[0].length;
 for(let i=0;i<objects.length;i++){offsets.push(length);const chunk=concatBytes([textObj(`${i+1} 0 obj\n`),objects[i],textObj('\nendobj\n')]);chunks.push(chunk);length+=chunk.length;}
 const xrefOffset=length;let xref=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`;for(let i=1;i<offsets.length;i++)xref+=`${String(offsets[i]).padStart(10,'0')} 00000 n \n`;
 chunks.push(enc.encode(`${xref}trailer\n<< /Size ${objects.length+1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`));return new Blob([concatBytes(chunks)],{type:'application/pdf'});
}
function pageDimensions(imageW,imageH,pageSize,orientation){
 if(pageSize==='fit'){return {w:imageW*72/96,h:imageH*72/96};}
 let w=pageSize==='letter'?612:595.276,h=pageSize==='letter'?792:841.89;
 const landscape=orientation==='landscape'||(orientation==='auto'&&imageW>imageH);
 if(orientation==='portrait'){return {w:Math.min(w,h),h:Math.max(w,h)};}
 if(landscape)return {w:Math.max(w,h),h:Math.min(w,h)};
 return {w:Math.min(w,h),h:Math.max(w,h)};
}
async function convert(){if(busy||!selected.length)return;busy=true;resetResult();renderFiles();els.progress.hidden=false;progress(0,'Menyiapkan gambar…');const files=[...selected];const pages=[];const quality=Number(els.quality.value)/100;const marginMm=Number(els.margin.value);const marginPt=marginMm*72/25.4;let failures=[];
 try{
  for(let i=0;i<files.length;i++){
   const file=files[i];let canvas;
   try{
    const img=await loadImage(file);const maxSide=12000;let scale=Math.min(1,maxSide/Math.max(img.naturalWidth,img.naturalHeight));const width=Math.max(1,Math.round(img.naturalWidth*scale)),height=Math.max(1,Math.round(img.naturalHeight*scale));
    canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw new Error('Canvas tidak tersedia di browser ini.');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,width,height);ctx.drawImage(img,0,0,width,height);
    const jpegBlob=await canvasToJpeg(canvas,quality);const jpeg=new Uint8Array(await jpegBlob.arrayBuffer());const page=pageDimensions(width,height,els.pageSize.value,els.orientation.value);const safeMargin=els.pageSize.value==='fit'?0:Math.min(marginPt,page.w/4,page.h/4);const availableW=page.w-safeMargin*2,availableH=page.h-safeMargin*2;const factor=Math.min(availableW/width,availableH/height);const drawW=width*factor,drawH=height*factor;
    pages.push({jpeg,imgW:width,imgH:height,w:page.w,h:page.h,drawW,drawH,x:(page.w-drawW)/2,y:(page.h-drawH)/2});
   }catch(err){failures.push(`${file.name}: ${err.message||String(err)}`);}finally{if(canvas){canvas.width=0;canvas.height=0;}}
   progress(5+80*(i+1)/files.length,'Mengolah gambar…',`${file.name} · ${i+1} dari ${files.length}`);
  }
  if(!pages.length)throw new Error(`Tidak ada gambar yang berhasil diproses. ${failures.join(' | ')}`);
  progress(90,'Menyusun dokumen PDF…',`${pages.length} halaman siap dibuat.`);outputBlob=makePdf(pages);progress(100,'Selesai!',`${pages.length} halaman berhasil digabungkan.`);els.result.hidden=false;els.resultText.textContent=`${pages.length} gambar berhasil digabungkan menjadi PDF. Ukuran file: ${formatSize(outputBlob.size)}.${failures.length?` ${failures.length} gambar gagal diproses.`:''}`;if(failures.length)setError('Beberapa gambar gagal diproses: '+failures.join(' | '));
 }catch(err){setError(`Konversi gagal: ${err.message||String(err)}`);els.progress.hidden=true;}
 finally{busy=false;renderFiles();}
}
els.convert.addEventListener('click',convert);
els.download.addEventListener('click',()=>{if(!outputBlob)return;const url=URL.createObjectURL(outputBlob);const link=document.createElement('a');link.href=url;link.download='hasil_gambar_ke_pdf.pdf';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);});
renderFiles();
