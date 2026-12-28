;(function installCoraHorarios(){
 'use strict';
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const clock=n=>String(Math.floor(n/60)).padStart(2,'0')+'h'+String(n%60).padStart(2,'0');
 const days=['Segunda','Terça','Quarta','Quinta','Sexta'];
 function nextLesson(data){
  const p=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Fortaleza',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date());
  const val=t=>p.find(x=>x.type===t)?.value||'';
  const day=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].indexOf(val('weekday')),minute=Number(val('hour'))*60+Number(val('minute'));
  return data.lessons.filter(l=>data.personalKeys.includes(l.groupKey)).map(l=>({...l,distance:(((l.day-day+7)%7)*1440+l.start-minute+10080)%10080})).filter(l=>l.distance>=0).sort((a,b)=>a.distance-b.distance)[0];
 }
 async function mount({host,api,role}){
  if(!host)return;
  host.innerHTML='<div class="ch-loading">Carregando horários de 2027…</div>';
  let data,view='class',classId=0,groupKey='',changes={},busy=false,query='',message='';
  const manager=role==='gestao';
  async function load(){
   try{
    data=await api('horarios-2027');
    view=data.personalKeys.length&&!manager?'mine':'class';
    groupKey=data.groups.find(g=>g.name)?.key||'';
    changes={};render();
   }catch(e){host.innerHTML='<div class="ch-error">Não foi possível carregar os horários. <button type="button" data-ch="retry">Tentar novamente</button></div>';host.querySelector('button').onclick=load;}
  }
  function displayGroup(key){return data.groups.find(g=>g.key===key)}
  function render(){
   if(!host.isConnected)return;
   const group=displayGroup(groupKey);
   const chosen=data.lessons.filter(l=>view==='class'?l.classId===classId:view==='mine'?data.personalKeys.includes(l.groupKey):displayGroup(l.groupKey)?.name===displayGroup(groupKey)?.name);
   const next=nextLesson(data);
   const banner=next&&!manager?'<div class="ch-next"><small>PRÓXIMO HORÁRIO SEMANAL</small><strong>'+esc(next.subject)+' · '+esc(data.classes[next.classId])+'</strong><span>'+days[next.day]+' · '+clock(next.start)+'–'+clock(next.end)+'</span></div>':'';
   const buttons=[['class','Por turma'],['teacher','Por professor'],...(data.personalKeys.length?[['mine','Meu horário']]:[])];
   const picker=view==='class'?'<label>Turma<select data-ch-select="class">'+data.classes.map((c,i)=>'<option value="'+i+'" '+(i===classId?'selected':'')+'>'+esc(c)+'</option>').join('')+'</select></label>':
    view==='teacher'?'<label>Professor<select data-ch-select="teacher">'+data.groups.filter((g,i,a)=>g.name&&a.findIndex(x=>x.name===g.name)===i).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')).map(g=>'<option value="'+esc(g.key)+'" '+(g.key===groupKey?'selected':'')+'>'+esc(g.name)+'</option>').join('')+'</select></label>':'';
   const portrait=g=>data.photos?.[g?.portraitId]?'<img alt="" width="60" height="80" src="'+esc(data.photos[g.portraitId])+'">':'';
   const roster=data.groups.filter(g=>g.name);
   const directory=manager?'<details><summary>Quadro de professores</summary>'+[...new Set(roster.map(g=>g.portraitId||g.name))].map(id=>{
    const groups=roster.filter(g=>(g.portraitId||g.name)===id);
    return '<article class="ch-lesson">'+portrait(groups[0])+'<strong>'+esc(groups[0].name)+'</strong><span>'+esc([...new Set(groups.flatMap(g=>g.subjects))].join(', '))+'</span><small>'+esc([...new Set(groups.flatMap(g=>g.classes))].join(' · '))+'</small></article>';
   }).join('')+'</details>':'';
   const grid=days.map((d,i)=>{
    const items=chosen.filter(l=>l.day===i).sort((a,b)=>a.start-b.start);
    return '<section class="ch-day"><h4>'+d+'-feira</h4>'+(items.length?items.map(l=>{
     const g=displayGroup(l.groupKey);
     const sub=view==='class'?(g?.name||'A cadastrar'):data.classes[l.classId];
     return '<article class="ch-lesson">'+portrait(g)+'<small>'+clock(l.start)+' – '+clock(l.end)+'</small><strong>'+esc(l.subject)+'</strong><span>'+esc(sub)+'</span></article>';
    }).join(''):'<p class="ch-empty">Sem aulas</p>')+'</section>';
   }).join('');
   const match=data.groups.filter(g=>(g.subjects.join(' ')+' '+g.classes.join(' ')+' '+g.name).toLowerCase().includes(query.toLowerCase()));
   const management=manager?'<details class="ch-manage"><summary>Associar professores às turmas</summary><p>Selecione uma conta já cadastrada na Gestão. Geografia, Física e Inglês começam sem professor atribuído.</p>'+
    '<label>Buscar turma ou disciplina<input data-ch-select="search" value="'+esc(query)+'" placeholder="Ex.: Geografia, 8º ano"></label>'+
    '<div class="ch-assign">'+match.map(g=>{
     const current=Object.prototype.hasOwnProperty.call(changes,g.key)?changes[g.key]:g.assignedId;
     return '<label><span><b>'+esc(g.subjects.join(' / '))+'</b><small>'+esc(g.classes.join(' · '))+'</small></span><select data-assign="'+esc(g.key)+'"><option value="" '+(!current&&!g.name?'selected':'')+'>A cadastrar</option>'+
      (!g.assignedId&&g.name?'<option value="original" '+(!current&&!Object.prototype.hasOwnProperty.call(changes,g.key)?'selected':'')+'>'+esc(g.name)+' · grade original</option>':'')+
      data.members.map(m=>'<option value="'+esc(m.id)+'" '+(current===m.id?'selected':'')+'>'+esc(m.name)+(m.status==='Ativo'?'':' · '+esc(m.status))+'</option>').join('')+'</select></label>';
    }).join('')+'</div><div class="ch-actions"><button type="button" data-ch="save" '+(busy||!Object.keys(changes).length?'disabled':'')+'>Salvar rascunho</button>'+
    '<button type="button" data-ch="publish" '+(busy||!data.hasDraft||Object.keys(changes).length?'disabled':'')+'>Publicar para equipe</button></div>'+
    '<p role="status">'+esc(message||(data.hasDraft?'Há um rascunho salvo.':'As alterações salvas ficam em rascunho até a publicação.'))+'</p></details>':'';
   host.innerHTML='<section class="ch"><header><small>QUADRO SEMANAL · 2027</small><h2>Horários de aula</h2><p>Fundamental II e Ensino Médio</p></header>'+
    banner+(data.personalKeys.length&&!manager?'<div class="ch-alert"><button type="button" data-ch="notify">Ativar avisos de aula nesta página</button><small>Avisos 10 minutos antes, enquanto a página estiver aberta.</small></div>':'')+'<div class="ch-tabs">'+buttons.map(([k,l])=>'<button type="button" data-view="'+k+'" aria-pressed="'+(view===k)+'">'+l+'</button>').join('')+'</div>'+
    (data.personalKeys.length===0&&!manager?'<p class="ch-note">Para consultar sua grade individual, entre com a conta pessoal vinculada pela Gestão.</p>':'')+
    '<div class="ch-picker">'+picker+'</div><h3>'+esc(view==='class'?data.classes[classId]:view==='mine'?'Meu horário':group?.name||'Professor')+'</h3><div class="ch-grid">'+grid+'</div>'+management+directory+'</section>';
   if(manager&&host.querySelector('.ch-manage')&&Object.keys(changes).length)host.querySelector('.ch-manage').open=true;
  }
  host.addEventListener('click',async e=>{
   const b=e.target.closest('button');if(!b||!host.contains(b))return;
   if(b.dataset.view){view=b.dataset.view;render();return;}
   if(b.dataset.ch==='notify'){
    if(!('Notification' in window)){message='Notificações indisponíveis neste navegador.';return;}
    const permission=await Notification.requestPermission();
    message=permission==='granted'?'Avisos ativados nesta página.':'Permissão não concedida.';
    if(permission==='granted'){
     const check=()=>{
      if(!host.isConnected||new Intl.DateTimeFormat('en-CA',{timeZone:'America/Fortaleza',year:'numeric'}).format(new Date())!=='2027')return;
      const p=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Fortaleza',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date());
      const val=t=>p.find(x=>x.type===t)?.value||'', day=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].indexOf(val('weekday')), minute=Number(val('hour'))*60+Number(val('minute'));
      data.lessons.filter(l=>data.personalKeys.includes(l.groupKey)&&l.day===day&&l.start>minute&&l.start-minute<=10).forEach(l=>{
       const key='cora-horario-aviso-'+new Date().toLocaleDateString('en-CA',{timeZone:'America/Fortaleza'})+'-'+l.classId+'-'+l.start;
       if(!sessionStorage.getItem(key)){try{new Notification('Cora Coralina · Próxima aula',{body:l.subject+' · '+data.classes[l.classId]+' às '+clock(l.start)});sessionStorage.setItem(key,'1')}catch{}}
      });
     };
     check();if(!host._chTimer)host._chTimer=setInterval(()=>{if(!host.isConnected){clearInterval(host._chTimer);return;}check()},30000);
    }
    b.parentElement.querySelector('small').textContent=message+' A página precisa permanecer aberta.';return;
   }
   if(!['save','publish'].includes(b.dataset.ch)||busy)return;
   const action=b.dataset.ch;
   if(action==='publish'&&!confirm('Publicar os horários e vínculos salvos para a equipe?'))return;
   busy=true;b.disabled=true;
   try{
    data=await api('horarios-2027',{action, ...(action==='save'?{assignments:changes}:{})});
    changes={};message=action==='save'?'Rascunho salvo.':'Horários publicados para a equipe.';
   }catch(err){message=err.message;}
   finally{busy=false;render();const details=host.querySelector('.ch-manage');if(details)details.open=true;}
  });
  host.addEventListener('change',e=>{
   const t=e.target;if(t.dataset.chSelect==='class'){classId=Number(t.value);render();}
   else if(t.dataset.chSelect==='teacher'){groupKey=t.value;render();}
   else if(t.dataset.assign&&manager){
    if(t.value==='original'){delete changes[t.dataset.assign];}
    else changes[t.dataset.assign]=t.value||null;
    message='Alterações ainda não salvas.';render();
   }
  });
  host.addEventListener('input',e=>{
   if(e.target.dataset.chSelect==='search'){
    query=e.target.value;const pos=e.target.selectionStart;render();
    const field=host.querySelector('[data-ch-select="search"]');field?.focus();if(field)field.setSelectionRange(pos,pos);
   }
  });
  await load();
 }
 window.CoraHorarios={mount};
})();