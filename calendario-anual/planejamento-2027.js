/* Cora Connect · planejamento 2027. Editor da Gestão e portfólio gerado da versão atual. */
(()=>{
'use strict';
const cats={evento:'Evento',feriado:'Feriado',ferias:'Férias/recesso',formacao:'Formação',revisao:'Revisão',AP2:'AP2',AD:'AD',US:'UECE',ENEM:'ENEM',SAE_DIGITAL:'SAE Digital',recomposicao:'AR / Recomposição',entrega:'Entrega'};
const statuses={registrado:'Registrado',definido_coordenacao:'Definido pela coordenação',aprovado:'Aprovado',proposta_acordada:'Proposta acordada',sugerido:'Sugerido',inferido:'Inferido',intervalo_inferido:'Intervalo inferido',fim_pendente:'Fim pendente',fim_a_validar:'Fim a validar',a_validar:'A validar',pendente:'Pendente'};
const months=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=d=>d?String(d).slice(8,10)+'/'+String(d).slice(5,7):'A definir';
const period=e=>e.inicio===e.fim?fmt(e.inicio):fmt(e.inicio)+' – '+fmt(e.fim);
const ordered=a=>[...a].sort((x,y)=>(x.inicio||'9999').localeCompare(y.inicio||'9999')||x.titulo.localeCompare(y.titulo,'pt-BR'));
const isApproved=s=>['registrado','definido_coordenacao','aprovado'].includes(s);
const opts=(o,v)=>Object.entries(o).map(([k,n])=>'<option value="'+esc(k)+'" '+(k===String(v??'')?'selected':'')+'>'+esc(n)+'</option>').join('');
const clone=p=>JSON.parse(JSON.stringify(p));
const fixNames=p=>{if(!p)return p;const q=clone(p);for(const e of q.eventos||[]){if(e.categoria==='US')e.titulo=String(e.titulo||'Simulado US').replace(/Simulado\s+US(?:\s*\(modelo UECE\))?/gi,'Simulado – Modelo UECE');if(e.observacao)e.observacao=e.observacao.replace(/\bUS\b/g,'UECE');}return q;};
const notice='As datas poderão ser ajustadas conforme orientação da Coordenação Pedagógica.';
const emailNote='Fundamental (anos iniciais e finais): coordenacaofundamentalcora@gmail.com · Ensino Médio: coordenacaomediocora@gmail.com';
const descriptions='AP2: Avaliações Parciais 2. AD: Avaliações Diagnósticas. AR: Avaliação de Recomposição. Simulado – Modelo UECE e ENEM: 3ª série, presenciais à tarde, duas aplicações. SAE Digital: on-line em casa durante a revisão das ADs, sem impacto na carga horária presencial.';
const printStyle='@page{size:A4 landscape;margin:12mm}*{box-sizing:border-box}body{margin:0;color:#051830;font:13px Arial,sans-serif;background:#fff}h1,h2,h3{margin:0 0 12px}h1{font-size:42px}h2{font-size:25px}p{line-height:1.45}header{background:#051830;color:#fff;border-bottom:5px solid #FFC600;padding:18px 24px;display:flex;align-items:center;gap:18px;margin-bottom:18px}header img{width:58px;height:70px;object-fit:contain}header small{color:#FFC600}footer{margin-top:18px;border-top:2px solid #FFC600;padding-top:8px;font-size:11px;color:#334155}.page{break-after:page;min-height:175mm;padding:0;position:relative}.page:last-child{break-after:auto}.cover{background:#051830;color:#fff;padding:42px;display:flex;flex-direction:column;justify-content:center;min-height:180mm;border-bottom:12px solid #FFC600}.cover img{width:115px;height:145px;object-fit:contain;margin-bottom:20px}.year{font-size:75px;color:#FFC600;font-weight:800}table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:12px;margin-bottom:14px}th{background:#103B92;color:#fff;text-align:left}th,td{padding:7px 8px;border:1px solid #d6dce7;vertical-align:top;overflow-wrap:anywhere}tbody tr:nth-child(even){background:#f2f5fa}tr{break-inside:avoid}ul{padding-left:20px}li{margin:5px 0}.grid{display:grid;grid-template-columns:repeat(7,1fr);gap:3px;margin:0 0 12px}.grid b,.grid span{padding:5px 8px;background:#eef2f8;text-align:center}.grid b{background:#103B92;color:white}.grid .marked{border-bottom:3px solid #FFC600;font-weight:700}.grid .weekend{color:#61718a}.stagecards{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:10px 0 18px}.stagecards div{padding:12px;background:#eef2f8;border-top:4px solid #103B92}.stagecards strong{font-size:19px;display:block;margin:5px 0}.muted{font-size:11px;color:#52637a}.toolbar{padding:12px;background:#eef2f8;position:sticky;top:0;z-index:3}.toolbar button{padding:10px 20px;background:#103B92;color:white;border:0;border-radius:5px;cursor:pointer}@media print{.toolbar{display:none}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}';
function printPlan(plan,logo,kind='folder',projects=[]){
 const win=window.open('','_blank');if(!win)throw Error('Autorize a abertura de uma nova janela para imprimir o folder.');
 const mark=logo?'<img alt="Brasão Cora Coralina" src="'+esc(logo)+'">':'';
 const head=t=>'<header>'+mark+'<div><small>COLÉGIO CORA CORALINA · COORDENAÇÃO PEDAGÓGICA</small><h2>'+esc(t)+' | 2027</h2></div></header>';
 const foot=()=>'<footer>'+esc(notice)+' · Cora Connect</footer>';
 const page=(title,body)=>'<section class="page">'+head(title)+body+foot()+'</section>';
 const rows=ordered(plan.eventos||[]).filter(e=>e.categoria!=='etapa');
 const table=arr=>'<table><thead><tr><th style="width:17%">Período</th><th style="width:14%">Categoria</th><th style="width:41%">Atividade / orientação</th><th>Situação</th></tr></thead><tbody>'+arr.map(e=>'<tr><td>'+esc(period(e))+'</td><td>'+esc(cats[e.categoria]||e.categoria)+'</td><td><b>'+esc(e.titulo)+'</b>'+(e.observacao?'<br><span class="muted">'+esc(e.observacao)+'</span>':'')+'</td><td>'+esc(statuses[e.status]||'A validar')+'</td></tr>').join('')+'</tbody></table>';
 const stageCards='<div class="stagecards">'+plan.etapas.map(s=>'<div><b>'+s.etapa+'ª ETAPA</b><strong>'+fmt(s.inicio)+' – '+fmt(s.fim)+'</strong><small>'+esc(s.fim_avaliacoes&&!s.fim?'Última AD: '+fmt(s.fim_avaliacoes):statuses[s.status_fim]||'A validar')+'</small></div>').join('')+'</div>';
 const deliver=rows.filter(e=>e.categoria==='entrega');
 const deliveries=page('Entrega de avaliações',stageCards+table(deliver)+'<h3>E-mails institucionais</h3><p>'+esc(emailNote)+'</p><p>As diretrizes para a elaboração de itens encontram-se no Manual do Professor. Identificar os arquivos com etapa, série, disciplina e professor.</p>');
 const assessmentRows=rows.filter(e=>['AP2','AD','recomposicao','revisao','US','ENEM','SAE_DIGITAL'].includes(e.categoria));
 const activities=page('Calendário de atividades',stageCards+'<p>'+esc(descriptions)+'</p>'+table(assessmentRows.filter(e=>['AP2','AD','recomposicao'].includes(e.categoria))));
 let body='';
 if(kind==='atividades')body=activities;
 else if(kind==='entregas')body=deliveries;
 else{
  body='<section class="page cover">'+mark+'<small>COLÉGIO CORA CORALINA · COORDENAÇÃO PEDAGÓGICA</small><h1>Calendário<br>Pedagógico</h1><div class="year">2027</div><p>Planejamento anual | Corpo docente e Gestão</p><p>'+esc(notice)+'</p></section>';
  body+=page('Apresentação e sumário','<p>Planejamento institucional do trabalho pedagógico, com etapas, avaliações, projetos e atividades escolares. As datas sujeitas à confirmação estão identificadas.</p><h3>Conteúdo</h3><ol><li>Etapas e avaliações</li><li>Simulados – Modelo UECE, ENEM e SAE Digital</li><li>Calendário mensal — janeiro a dezembro</li><li>Entregas, observações e contracapa</li></ol>'+stageCards);
  body+=activities;
  body+=page('Simulados e revisões','<p>'+esc(descriptions)+'</p>'+table(assessmentRows.filter(e=>['US','ENEM','SAE_DIGITAL','revisao'].includes(e.categoria))));
  for(let m=1;m<=12;m++){
   const prefix='2027-'+String(m).padStart(2,'0'),start=prefix+'-01',end=prefix+'-'+String(new Date(2027,m,0).getDate()).padStart(2,'0');
   const list=rows.filter(e=>e.inicio&&e.inicio<=end&&(e.fim||e.inicio)>=start);
   const first=new Date(2027,m-1,1).getDay(),last=new Date(2027,m,0).getDate();
   const grid='<div class="grid">'+['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].map(x=>'<b>'+x+'</b>').join('')+Array.from({length:42},(_,i)=>{const d=i-first+1;if(d<1||d>last)return '<span>&nbsp;</span>';const iso=prefix+'-'+String(d).padStart(2,'0');const marked=list.some(e=>e.dias_explicitos?.length?e.dias_explicitos.includes(iso):e.inicio<=iso&&(e.fim||e.inicio)>=iso);return '<span class="'+(marked?'marked ':'')+([0,6].includes(i%7)?'weekend':'')+'">'+d+'</span>'}).join('')+'</div>';
   const themes=Array.isArray(projects[m-1])?projects[m-1]:[];
   body+=page(months[m-1],grid+(list.length?table(list):'<p>Sem atividades cadastradas neste mês.</p>')+(themes.length?'<h3>Projetos do mês</h3><ul>'+themes.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul>':''));
  }
  body+=deliveries;
  body+=page('Observações finais','<p>'+esc(notice)+'</p><p>14/05 reservado à OBA; não realizar UECE ou ENEM. UECE e ENEM são presenciais no contraturno da tarde. SAE Digital é on-line em casa. O cronograma de encerramento da 3ª série deve ser consultado nas atividades mensais; a Aula da Saudade, quando sem data, consta nos registros pendentes.</p><p>Não descontar aulas sem confirmar o impacto por turma e turno. As datas ainda pendentes devem ser definidas pela Coordenação.</p><h3>Registros pendentes de data</h3>'+table(rows.filter(e=>!e.inicio)));
  body+='<section class="page cover">'+mark+'<h2>Colégio Cora Coralina</h2><p>Coordenação Pedagógica · Cora Connect</p><div class="year">2027</div><p>'+esc(notice)+'</p></section>';
 }
 win.document.open();win.document.write('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Calendário Pedagógico Cora 2027</title><style>'+printStyle+'</style></head><body><div class="toolbar"><button type="button" onclick="window.print()">Imprimir / Salvar como PDF</button></div>'+body+'</body></html>');win.document.close();
}
function mountManagement({host,api,toast,logo,onSaved}){
 const box=document.createElement('details');box.className='cp-year-sync';box.id='coraPlan27Manager';box.innerHTML='<summary>Planejamento Pedagógico 2027 · edição, folder e publicação</summary><div style="padding:14px"><p>Base anual consolidada. Edite os registros nesta área e salve no servidor para disponibilizar na Agenda da Equipe. Datas propostas permanecerão sinalizadas.</p><button class="cp-btn gold" data-load>Carregar planejamento 2027</button><p data-msg role="status"></p><div data-editor></div></div>';
 host.append(box);
 let plan=null,expected=null,previous=null,busy=false,filter='';
 const msg=s=>box.querySelector('[data-msg]').textContent=s;
 const editor=box.querySelector('[data-editor]');
 function render(){
  const st=plan.etapas.map((s,i)=>'<tr><td><b>'+s.etapa+'ª</b></td><td><input type="date" data-stage="'+i+'" data-field="inicio" value="'+esc(s.inicio)+'"></td><td><input type="date" data-stage="'+i+'" data-field="fim" value="'+esc(s.fim)+'"></td><td><select data-stage="'+i+'" data-field="status_inicio">'+opts(statuses,s.status_inicio)+'</select></td><td><select data-stage="'+i+'" data-field="status_fim">'+opts(statuses,s.status_fim)+'</select></td></tr>').join('');
  const displayed=plan.eventos.filter(e=>e.categoria!=='etapa'&&(!filter||(filter==='pendente'?!e.inicio:e.categoria===filter)));
  const records=ordered(displayed).map(e=>'<tr data-row="'+esc(e.id)+'"><td><input data-field="titulo" value="'+esc(e.titulo)+'" maxlength="160" style="min-width:220px;width:100%"><select data-field="categoria">'+opts(cats,e.categoria)+'</select><select data-field="etapa">'+opts({'':'Geral','1':'1ª','2':'2ª','3':'3ª','4':'4ª'},e.etapa)+'</select></td><td><label>Início <input type="date" data-field="inicio" value="'+esc(e.inicio)+'"></label><label>Fim <input type="date" data-field="fim" value="'+esc(e.fim)+'"></label><label>Dias explícitos (ISO, vírgula) <input data-field="dias_explicitos" value="'+esc((e.dias_explicitos||[]).join(','))+'"></label></td><td><select data-field="status">'+opts(statuses,e.status)+'</select><textarea rows="2" data-field="observacao" style="width:100%">'+esc(e.observacao)+'</textarea><select data-field="impacto_aulas">'+opts({a_validar:'Impacto a validar',nenhum:'Sem impacto',sem_aula_prevista:'Sem aula prevista'},e.impacto_aulas)+'</select>'+(e.categoria==='entrega'?'<input data-field="deliveryTypes" value="'+esc(e.deliveryTypes)+'" placeholder="Tipos de avaliação">':'')+'</td><td><button type="button" class="cp-btn soft" data-remove="'+esc(e.id)+'">Excluir</button></td></tr>').join('');
  editor.innerHTML='<div style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0"><button class="cp-btn gold" data-save>Salvar e publicar 2027</button><button class="cp-btn soft" data-print="folder">Folder completo (PDF)</button><button class="cp-btn soft" data-print="atividades">Card de atividades</button><button class="cp-btn soft" data-print="entregas">Card de entregas</button><button class="cp-btn soft" data-add>+ Novo evento</button></div><p>'+esc(notice)+'</p><h3>Etapas letivas</h3><div style="overflow:auto"><table style="width:100%"><thead><tr><th>Etapa</th><th>Início</th><th>Término</th><th>Situação inicial</th><th>Situação final</th></tr></thead><tbody>'+st+'</tbody></table></div><p>Fim formal da 4ª etapa: '+fmt(plan.etapas[3].fim)+' · Última AD: '+fmt(plan.etapas[3].fim_avaliacoes)+'</p><label>Filtrar atividades <select data-filter>'+opts({'':'Todas',...cats,pendente:'Sem data definida'},filter)+'</select></label><p>'+displayed.length+' registro(s) na seleção · '+plan.eventos.filter(e=>e.categoria!=='etapa').length+' no total, além dos marcos de início/fim de etapas.</p><div style="overflow:auto;max-height:65vh"><table style="width:100%;border-collapse:collapse"><thead><tr><th>Atividade</th><th>Datas</th><th>Situação e observações</th><th>Ação</th></tr></thead><tbody>'+records+'</tbody></table></div>';
 }
 async function load(){
  if(busy)return;busy=true;msg('Consultando o servidor...');
  try{const response=await api('state',undefined,'year=2027');previous=response.publication||null;expected=previous?.updatedAt??null;
   if(previous?.planning2027){plan=fixNames(previous.planning2027);msg('Versão compartilhada carregada. Edite e publique para atualizar a Equipe.');onSaved?.(previous)}
   else{const r=await fetch('./planejamento-2027.json',{cache:'no-store'});if(!r.ok)throw Error('Base de 2027 indisponível');plan=fixNames(await r.json());msg('Base pronta para publicação. Registros anteriores e anos anteriores serão preservados.')}
   render();
  }catch(e){msg('Falha: '+e.message)}finally{busy=false}
 }
 box.querySelector('[data-load]').onclick=load;
 box.addEventListener('toggle',()=>{if(box.open&&!plan)void load()});
 editor.addEventListener('input',e=>{
  const el=e.target,f=el.dataset.field;if(!f||!plan)return;
  if(el.dataset.stage!==undefined){plan.etapas[Number(el.dataset.stage)][f]=el.value||null;return;}
  const row=el.closest('[data-row]');if(!row)return;const target=plan.eventos.find(x=>x.id===row.dataset.row);if(!target)return;
  target[f]=f==='dias_explicitos'?el.value.split(',').map(x=>x.trim()).filter(Boolean):f==='etapa'?Number(el.value)||null:['inicio','fim'].includes(f)?el.value||null:el.value;
 });
 editor.addEventListener('change',e=>{if(e.target.matches('[data-filter]')){filter=e.target.value;render()}});
 editor.addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b||!plan||busy)return;
  if(b.dataset.print){try{printPlan(plan,logo(),b.dataset.print,previous?.projects||plan.projects||[])}catch(error){toast(error.message)}return}
  if(b.hasAttribute('data-add')){plan.eventos.push({id:'NOVO-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),titulo:'Novo evento',categoria:'evento',inicio:null,fim:null,status:'pendente',observacao:'',etapa:null,impacto_aulas:'a_validar'});filter='';render();return}
  if(b.dataset.remove){if(confirm('Excluir este registro do planejamento? A alteração será efetivada ao publicar.')){plan.eventos=plan.eventos.filter(x=>x.id!==b.dataset.remove);render()}return}
  if(!b.hasAttribute('data-save'))return;
  if(!confirm('Salvar a versão atual do planejamento 2027 no servidor e disponibilizar na Agenda dos professores? O primeiro aviso será enviado pela central de notificações. As propostas continuarão identificadas.'))return;
  busy=true;b.disabled=true;msg('Salvando e publicando...');
  try{
   const prev=previous||{};
   const payload={year:2027,events:prev.events||[],notices:prev.notices||[],projects:prev.projects||[],config:prev.config||{defaultLeadDays:3},planning2027:plan,planningExpected:expected};
   if(Array.isArray(prev.birthdays))payload.birthdays=prev.birthdays;
   const res=await api('publish',payload);
   const check=await api('state',undefined,'year=2027');
   if(!check.publication?.planning2027||check.publication.updatedAt!==res.updatedAt)throw Error('Publicação enviada, mas não foi possível confirmar a versão. Recarregue antes de repetir.');
   previous=check.publication;expected=previous.updatedAt;plan=fixNames(previous.planning2027);render();
   const stats=res.push||{};msg('✓ Planejamento publicado e confirmado: '+res.counts.events+' eventos na agenda. Notificação: '+(stats.registered?stats.sent+' envio(s) aceito(s) de '+stats.registered+' dispositivo(s) inscrito(s).':'sem novos envios aceitos nesta operação; o comunicado fica na central de avisos.'));
   toast('Planejamento 2027 salvo no servidor.');onSaved?.(previous);
  }catch(err){msg('Não foi possível confirmar a publicação: '+err.message)}finally{busy=false;b.disabled=false}
 });
}
function mountTeacher({host,plan,logo,toast,projects=[]}){plan=fixNames(plan);
 if(!plan){host.textContent='O planejamento detalhado ainda não foi publicado pela Gestão.';return}
 const stages=plan.etapas.map(s=>'<div class="cp-paper"><b>'+s.etapa+'ª etapa</b><p>'+fmt(s.inicio)+' – '+fmt(s.fim)+(s.fim_avaliacoes&&!s.fim?' · Última AD: '+fmt(s.fim_avaliacoes):'')+'</p><small>'+esc(statuses[s.status_fim]||'A validar')+'</small></div>').join('');
 const row=e=>'<article class="cp-list-entry"><time>'+esc(period(e))+'</time><div><strong>'+esc(e.titulo)+'</strong><span class="cp-tag">'+esc(cats[e.categoria]||e.categoria)+'</span><span class="cp-tag">'+esc(statuses[e.status]||'A validar')+'</span>'+(e.observacao?'<p>'+esc(e.observacao)+'</p>':'')+'</div></article>';
 host.innerHTML='<h2>Planejamento pedagógico 2027</h2><p>'+esc(notice)+'</p><div class="cp-list">'+stages+'</div><div class="cg-toolbar"><button class="cp-btn gold" data-print="folder">Folder completo (PDF)</button><button class="cp-btn soft" data-print="atividades">Card de atividades</button><button class="cp-btn soft" data-print="entregas">Card de entrega</button></div><p>'+esc(descriptions)+'</p><label>Filtrar por mês <select data-month><option value="">Ano completo</option>'+months.map((m,i)=>'<option value="'+(i+1)+'">'+m+'</option>').join('')+'<option value="pendente">Sem data definida</option></select></label><div class="cp-list" data-list></div>';
 const update=()=>{const m=host.querySelector('[data-month]').value;host.querySelector('[data-list]').innerHTML=ordered(plan.eventos.filter(e=>!m||(m==='pendente'?!e.inicio:e.inicio&&Number(e.inicio.slice(5,7))<=Number(m)&&Number((e.fim||e.inicio).slice(5,7))>=Number(m)))).map(row).join('')||'<p>Sem registros nesta seleção.</p>'};
 host.querySelector('[data-month]').onchange=update;update();
 host.querySelectorAll('[data-print]').forEach(b=>b.onclick=()=>{try{printPlan(plan,logo(),b.dataset.print,projects)}catch(e){toast(e.message)}});
}
window.CoraPlanning2027={mountManagement,mountTeacher};
})();
