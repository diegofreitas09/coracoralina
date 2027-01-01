const chunk=512*1024;
const size=n=>n<1048576?Math.max(1,Math.round(n/1024))+' KB':(n/1048576).toLocaleString('pt-BR',{maximumFractionDigits:1})+' MB';
const node=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text||''});
function encode(blob){
 return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(Error('Falha ao ler o arquivo.'));reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(blob);});
}
export function fileEditor(form,existing,api){
 const entries=[...(existing||[])];
 for(const section of form.querySelectorAll('[data-material-kind]')){
  const kind=section.dataset.materialKind,picker=section.querySelector('input[type=file]'),list=section.querySelector('ul');
  const draw=()=>{list.replaceChildren();for(const f of entries.filter(f=>f.kind===kind)){
   const li=node('li'),remove=node('button','Remover');remove.type='button';remove.setAttribute('aria-label','Remover '+f.name);
   remove.onclick=()=>{entries.splice(entries.indexOf(f),1);draw();};li.append(node('span',f.name+' · '+size(f.size)),remove);list.append(li);
  }};
  picker.onchange=()=>{for(const file of picker.files){
   if(!/\.(pdf|png)$/i.test(file.name)||file.size>15*1048576||!file.size){picker.setCustomValidity('Escolha PDF ou PNG de até 15 MB.');picker.reportValidity();picker.setCustomValidity('');continue;}
   entries.push({file,name:file.name,size:file.size,type:/\.pdf$/i.test(file.name)?'application/pdf':'image/png',kind});
  }picker.value='';draw();};draw();
 }
 return async status=>{
  for(const f of entries.filter(f=>!f.id)){
   const {id}=await api('upload-lesson-file',{step:'start',name:f.name,size:f.size,type:f.type,kind:f.kind});
   for(let offset=0;offset<f.size;offset+=chunk){
    status.textContent='Enviando '+f.name+' · '+Math.floor(offset*100/f.size)+'%';
    await api('upload-lesson-file',{step:'part',id,index:offset/chunk,bytes:await encode(f.file.slice(offset,offset+chunk))});
   }
   await api('upload-lesson-file',{step:'finish',id});f.id=id;
  }
  status.textContent='Salvando aula…';return entries.map(f=>f.id);
 };
}
export function addDownloads(container,files,read){
 for(const f of files||[]){
  const row=node('div'),btn=node('button','Baixar '+f.name),state=node('small',size(f.size));row.className='mc-material-row';btn.type='button';state.setAttribute('role','status');
  btn.onclick=async()=>{btn.disabled=true;
   try{const bytes=[];for(let offset=0;offset<f.size;offset+=chunk){
    state.textContent='Baixando · '+Math.floor(offset*100/f.size)+'%';
    const part=await read(f.id,offset/chunk);bytes.push(Uint8Array.from(atob(part.bytes),c=>c.charCodeAt(0)));
   }
   const blob=new Blob(bytes,{type:f.type});if(blob.size!==f.size)throw Error('Download incompleto.');
   const url=URL.createObjectURL(blob),a=node('a');a.href=url;a.download=f.name;container.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);state.textContent='Arquivo disponível para salvar';
   }catch(e){state.textContent=e.message;}finally{btn.disabled=false;}
  };row.append(btn,state);container.append(row);
 }
}
