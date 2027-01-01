const el=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text||''});
function photo(src){
 const img=el('img');img.src=src;img.alt='';img.width=60;img.height=80;img.style.objectFit='cover';return img;
}
export async function mountProfile(host,api,student=false){
 const profile=await api('teacher-portrait');
 if(!profile.eligible||!host.isConnected)return;
 const box=el('details'),title=el('summary',student?'Minha foto de aluno':'Minha foto de professor'),status=el('p'),preview=el('div');
 box.className='mc-portrait-card';preview.className='mc-portrait-frame';box.open=!profile.photo;status.setAttribute('role','status');
 const input=el('input');input.type='file';input.accept='image/*';input.setAttribute('capture','user');input.hidden=true;
 const gallery=el('input');gallery.type='file';gallery.accept='image/*';gallery.hidden=true;
 const button=(text,fn)=>{const b=el('button',text);b.type='button';b.onclick=fn;return b;};
 let saved=profile.photo,pending=null;
 function draw(){
  preview.replaceChildren();if(pending||saved){const image=photo(pending||saved);image.alt=pending?'Prévia da foto de perfil':'Foto de perfil atual';preview.append(image);}else{preview.innerHTML='<svg aria-hidden="true" viewBox="0 0 48 64" fill="none" stroke="currentColor" stroke-width="2"><circle cx="24" cy="22" r="8"/><path d="M7 54c0-19 34-19 34 0"/></svg>';}
  save.hidden=!pending;remove.hidden=!saved;
 }
 async function select(file){
  if(!file)return;
  try{
   const url=URL.createObjectURL(file),img=new Image();
   try{img.src=url;await img.decode();
    const w=Math.min(img.width,img.height*0.75),h=w/0.75,c=el('canvas');c.width=180;c.height=240;
    c.getContext('2d').drawImage(img,(img.width-w)/2,(img.height-h)/2,w,h,0,0,180,240);
    pending=c.toDataURL('image/jpeg',0.75);
   }finally{URL.revokeObjectURL(url);}
   status.textContent='Confira o enquadramento antes de salvar.';draw();
  }catch{status.textContent='Não foi possível abrir a foto. Escolha outra imagem.';}
  input.value='';gallery.value='';
 }
 async function persist(value){
  const controls=[...box.querySelectorAll('button')];controls.forEach(b=>b.disabled=true);
  try{const r=await api('teacher-portrait',{photo:value});if(!r.ok)throw Error('Acesso indisponível.');
   saved=value;pending=null;draw();status.textContent=value?'Foto salva.':'Foto removida.';
  }catch(e){status.textContent=e.message;}finally{controls.forEach(b=>b.disabled=false);}
 }
 const save=button('Salvar foto',()=>persist(pending)),remove=button('Remover foto',()=>persist(null));
 input.onchange=()=>select(input.files[0]);gallery.onchange=()=>select(gallery.files[0]);
 box.append(title,el('p',student?'Você pode tirar ou escolher uma foto para os professores da sua turma reconhecerem você.':'Cadastre uma foto 3×4 para os alunos reconhecerem você. Ela aparece no quadro da escola e nos horários das suas turmas para alunos e famílias.'),preview,input,gallery,button('Tirar foto',()=>input.click()),button('Escolher da galeria',()=>gallery.click()),save,remove,status);
 draw();host.append(box);
}
export function familySchedule(section,student){
 if(student.scheduleUnavailable){section.append(el('p','Horário indisponível no momento.'));return;}
 const data=student.schedule;if(!data)return;
 const details=el('details');details.className='mc-week-card';details.append(el('summary','Horário semanal de 2027 · '+student.className));
 const time=n=>String(Math.floor(n/60)).padStart(2,'0')+'h'+String(n%60).padStart(2,'0');
 for(const [day,name] of ['Segunda','Terça','Quarta','Quinta','Sexta'].entries()){
  details.append(el('h4',name+'-feira'));
  const lessons=data.lessons.filter(l=>l.day===day);
  if(!lessons.length)details.append(el('p','Sem aulas'));
  for(const lesson of lessons){
   const teacher=data.teachers[lesson.groupKey],row=el('article');row.className='ch-lesson';
   if(teacher?.photo)row.append(photo(teacher.photo));
   row.append(el('small',time(lesson.start)+' – '+time(lesson.end)),el('strong',lesson.subject),el('span',teacher?.name||'Professor a definir'));details.append(row);
  }
 }
 section.append(details);
}
