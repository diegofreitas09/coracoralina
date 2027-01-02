const el=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text||''});
function photo(src){
 const img=el('img');img.src=src;img.alt='';img.width=60;img.height=80;img.style.objectFit='cover';return img;
}
export async function mountProfile(host,api,student=false,onSaved=()=>{}){
 const profile=await api('teacher-portrait');
 if(!profile.eligible||!host.isConnected)return;
 const box=el('details'),title=el('summary',student?'Minha foto de aluno':'Minha foto de professor'),status=el('p'),preview=el('div');
 box.className='mc-portrait-card';preview.className='mc-portrait-frame';box.open=!profile.photo;status.setAttribute('role','status');
 const input=el('input');input.type='file';input.accept='image/*';input.setAttribute('capture','user');input.hidden=true;
 const gallery=el('input');gallery.type='file';gallery.accept='image/*';gallery.hidden=true;
 const button=(text,fn)=>{const b=el('button',text);b.type='button';b.onclick=fn;return b;};
 let saved=profile.photo,pending=null;onSaved(saved);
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
   saved=value;onSaved(saved);pending=null;draw();status.textContent=value?'Foto salva.':'Foto removida.';
  }catch(e){status.textContent=e.message;}finally{controls.forEach(b=>b.disabled=false);}
 }
 const save=button('Salvar foto',()=>persist(pending)),remove=button('Remover foto',()=>persist(null));
 input.onchange=()=>select(input.files[0]);gallery.onchange=()=>select(gallery.files[0]);
 box.append(title,el('p',student?'Você pode tirar ou escolher uma foto para os professores da sua turma reconhecerem você.':'Cadastre uma foto 3×4 para os alunos reconhecerem você. Ela aparece no quadro da escola e nos horários das suas turmas para alunos e famílias.'),preview,input,gallery,button('Tirar foto',()=>input.click()),button('Escolher da galeria',()=>gallery.click()),save,remove,status);
 draw();host.append(box);
}
export function familySchedule(section,student){
 const data=student.schedule;
 if(!data?.lessons?.length){section.append(el('p',student.scheduleUnavailable?'Horário indisponível no momento.':'A grade desta turma ainda não tem aulas publicadas.'));return;}
 const names=['Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira'];
 const weekday=new Intl.DateTimeFormat('en-US',{weekday:'short',timeZone:'America/Fortaleza'}).format(new Date());
 let day=Math.max(0,['Mon','Tue','Wed','Thu','Fri'].indexOf(weekday));
 const colors=['#286298','#23705d','#966315','#745393','#9b4e4b'];
 const controls=el('div'),page=el('section');
 controls.className='mc-day-selector';controls.setAttribute('role','group');controls.setAttribute('aria-label','Escolher dia da semana');
 page.className='mc-week-card mc-daily';page.setAttribute('aria-live','polite');
 const buttons=names.map((name,index)=>{
  const button=el('button',name.split('-')[0]);button.type='button';button.style.setProperty('--day-color',colors[index]);
  button.onclick=()=>{day=index;draw();};controls.append(button);return button;
 });
 section.append(controls,page);
 let start=null;
 page.addEventListener('pointerdown',event=>{if(event.isPrimary&&event.button===0)start={x:event.clientX,y:event.clientY,id:event.pointerId};});
 page.addEventListener('pointercancel',()=>{start=null;});
 page.addEventListener('pointerup',event=>{
  if(!start||event.pointerId!==start.id)return;
  const dx=event.clientX-start.x,dy=event.clientY-start.y;start=null;
  if(Math.abs(dx)<45||Math.abs(dx)<1.5*Math.abs(dy))return;
  day=Math.max(0,Math.min(4,day+(dx<0?1:-1)));draw();
 });
 const time=n=>String(Math.floor(n/60)).padStart(2,'0')+'h'+String(n%60).padStart(2,'0');
 function draw(){
  page.replaceChildren(el('h3',names[day]),el('small',student.className+' · '+(day+1)+' de 5'));
  const lessons=data.lessons.filter(l=>l.day===day).sort((a,b)=>a.start-b.start);
  if(!lessons.length)page.append(el('p','Sem aulas neste dia.'));
  lessons.forEach((lesson,i)=>{const teacher=data.teachers[lesson.groupKey],row=el('article');
   if(teacher?.photo)row.append(photo(teacher.photo));
   row.append(el('small',(i+1)+'ª aula · '+time(lesson.start)+' – '+time(lesson.end)),el('strong',lesson.subject),el('span',teacher?.name||'Professor a definir'));page.append(row);});
  page.style.setProperty('--day-color',colors[day]);
  buttons.forEach((button,index)=>button.setAttribute('aria-pressed',String(index===day)));
 }
 draw();
}
