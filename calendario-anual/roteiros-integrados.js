/* Interface integrada de Roteiros — Gestão e Equipe Pedagógica. */
(() => {
 'use strict';
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v||''))?v.slice(8,10)+'/'+v.slice(5,7)+'/'+v.slice(0,4):'A definir';
 const unique=(a)=>[...new Set(a)];
 const inst=new WeakMap();
 const types=['AP2','AD','AR','RECUPERAÇÃO','SONDAGEM','2ª CHAMADA','SIMULADO SAE','OUTRA'];
 const opt=(items,chosen,placeholder='Selecione')=>'<option value="">'+esc(placeholder)+'</option>'+items.map(s=>'<option '+(s===chosen?'selected ':'')+'value="'+esc(s)+'">'+esc(s)+'</option>').join('');
 const label=(name,value,type='text',required=false)=>'<label>'+esc(name)+'<input name="'+esc(value)+'" type="'+type+'" '+(required?'required ':'')+'maxlength="180"></label>';
 const blank=()=>({book:'',unit:'',chapter:'',theme:'',pages:''});
 const keyText=x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase();
 const idFor=x=>[x.stage,keyText(x.assessment),keyText(x.grade),keyText(x.subject)==='EDUACAO FISICA'?'EDUCACAO FISICA':keyText(x.subject)].join('|');
 const byDate=(a,b)=>a.date.localeCompare(b.date)||a.grade.localeCompare(b.grade,'pt-BR')||(a.order||0)-(b.order||0);
 const safeFileName=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/gi,'_').replace(/^_+|_+$/g,'').slice(0,70);
 const sourceUrl='https://docs.google.com/spreadsheets/d/1Jiy-g9kC7BJ6lR5Hh5cfgBJSAHmdZDS2BwjqIr0WOOc/edit';
 function currentGrade(s){return s.grade||s.types?.grades?.[10]||'6º ano'}
 function gradeOptions(s){return opt(s.types?.grades||[],currentGrade(s))}
 function subjectList(s){return s.types?.subjectsByGrade?.[currentGrade(s)]||[]}
 function currentSubject(s){return subjectList(s).includes(s.subject)?s.subject:subjectList(s)[0]||''}
 const stageSelect=stage=>[1,2,3,4].map(n=>'<option '+(Number(stage)===n?'selected ':'')+'value="'+n+'">'+n+'ª etapa</option>').join('');
 function api(s,body,params=''){return s.api('roteiros',body,'year='+s.year+(params?'&'+params:''))}
 async function fetchData(s){const answer=await api(s,undefined);
  s.demoAccount=answer.demoAccount===true;s.teamReviews=answer.teamReviews||[];s.types=answer.types;s.profileSegments=answer.profileSegments||[];s.people=answer.people||[];s.assignments=answer.assignments||[];s.documents=answer.documents||[];
  s.plans=answer.plans||[];s.scheduleRevision=answer.scheduleRevision||'';if(!s.planId&&s.plans.length)s.planId=s.plans[0].id;s.schedule=answer.schedule||[];s.composite=answer.composite||[];s.loaded=true;
  s.workspaceId=answer.workspaceId||'';s.orders=answer.orders||{};s.savedGrades=answer.selectedGrades||null;s.templates=answer.templates||[];s.teacherLinks=answer.teacherLinks||[];s.vacancies=answer.vacancies||[];
  s.canvaReport=answer.canvaReport||null;s.canvaSource=answer.canvaSource||null;
  if(!s.grade)s.grade=s.role==='equipe'&&s.assignments.length?s.assignments[0].grade:'6º ano';
  s.subject=currentSubject(s);
 }
 function statusBadge(status){
  const txt={rascunho:'Rascunho salvo',enviado:'Enviado · aguardando coordenação',aprovado:'Entregue com sucesso · aprovado',devolvido:'Correção solicitada',
   'referencia-historica':'Referência 2026','modelo-canva-pendente':'Modelo Canva para revisar'}[status]||'Não iniciado';
  return '<span class="cr-status '+esc(status||'')+'">'+esc(txt)+'</span>';
 }
 const alert=s=>s.message?'<div class="cr-feedback" role="status">'+esc(s.message)+'</div>':'';
 function header(s){return '<header class="cr-heading"><div><small>COLÉGIO CORA CORALINA · '+(s.role==='gestao'?'GESTÃO':'EQUIPE PEDAGÓGICA')+'</small>'+
   '<h2>Roteiros das avaliações</h2><p>Livro → Unidade → Capítulo → Temas → Páginas. Organização anual integrada.</p>'+(s.demoAccount?'<p><strong>Conta de teste da Coordenação:</strong> as turmas, disciplinas e envios não contam nos registros oficiais.</p>':'')+'</div>'+
   '<label class="cr-year">Ano do roteiro<select id="crWorkYear">'+opt(Array.from({length:10},(_,i)=>String(2026+i)),String(s.year))+'</select></label></header>'}
 function selectedSegments(s){
  if(s.selfSegments)return s.selfSegments;
  const config=s.types.segments||{};
  return unique([...s.profileSegments.filter(x=>config[x]),...Object.keys(config).filter(segment=>s.assignments.some(x=>config[segment].includes(x.grade)))]);
 }
 function selfAssignmentForm(s){
  const chosen=s.gradeDraft||s.savedGrades||unique(s.assignments.map(x=>x.grade)),items=s.selfPending||s.assignments,config=s.types.subjectsByGrade||{};
  const subjects=unique((s.savedGrades||[]).flatMap(g=>config[g]||[])).sort((a,b)=>a.localeCompare(b,'pt-BR')),subject=s.selfSubject||'',checked=s.selfSelectedGrades||[],eligible=(s.savedGrades||[]).filter(g=>(config[g]||[]).includes(subject));
  return '<section class="cr-card"><h3>1. Cadastrar minhas turmas · '+s.year+'</h3><fieldset class="cr-segments"><legend>Turmas em que leciono</legend>'+
   (s.types.grades||[]).map(g=>'<label><input type="checkbox" data-register-grade="'+esc(g)+'" '+(chosen.includes(g)?'checked':'')+'> '+esc(g)+'</label>').join('')+'</fieldset><button id="crSaveGrades" class="cr-btn primary" type="button">Salvar minhas turmas</button>'+
   (s.savedGrades?'<p>✓ Turmas salvas. Cadastre as disciplinas.</p>':'<p>Salve as turmas antes de cadastrar disciplinas.</p>')+'</section>'+
   (s.savedGrades?'<section class="cr-card"><h3>2. Cadastrar disciplinas por turma</h3><label>Disciplina<select id="crSelfSubject">'+opt(subjects,subject,'Escolha a disciplina')+'</select></label>'+
   '<fieldset class="cr-segments"><legend>Turmas desta disciplina</legend>'+(eligible.length?eligible.map(g=>'<label><input type="checkbox" data-self-grade="'+esc(g)+'" '+(checked.includes(g)?'checked':'')+'> '+esc(g)+'</label>').join(''):'<p>Selecione uma disciplina.</p>')+'</fieldset>'+
   '<button type="button" id="crSelfAll" class="cr-btn" '+(!eligible.length?'disabled':'')+'>Selecionar / desmarcar todas</button> <button type="button" id="crSelfAdd" class="cr-btn secondary-action" '+(!checked.length?'disabled':'')+'>+ Adicionar outra disciplina</button>'+
   '<h4>Minhas atribuições</h4>'+items.map((x,i)=>'<p>'+esc(x.grade)+' · '+esc(x.subject)+' <button type="button" data-self-remove="'+i+'">Retirar</button></p>').join('')+
   '<button type="button" id="crSelfSave" class="cr-btn primary">Salvar disciplinas</button></section>':'');
 }
 function pendingSelection(s){
  const result=[...(s.selfPending||s.assignments)],subject=s.selfSubject||'';
  for(const grade of (s.selfSelectedGrades||[]))if((s.types.subjectsByGrade[grade]||[]).includes(subject)&&!result.some(x=>x.grade===grade&&x.subject===subject))result.push({grade,subject});
  return result;
 }
 function teacherForm(s){
  const grades=unique(s.assignments.map(x=>x.grade)),chosen=grades.includes(s.grade)?s.grade:grades[0];
  if(!s.savedGrades||!chosen||!s.assignments.every(x=>s.savedGrades.includes(x.grade)))return '<div class="cr-empty"><strong>Você ainda não possui turmas e disciplinas vinculadas.</strong><p>Cadastre suas séries e disciplinas acima para começar.</p></div>';
  s.grade=chosen;
  const subs=unique(s.assignments.filter(a=>a.grade===chosen).map(a=>a.subject)),subject=subs.includes(s.subject)?s.subject:subs[0];s.subject=subject;
  const id=idFor({grade:chosen,subject,assessment:s.assessment||'AP2',stage:s.stage||1});
  const doc=s.documents.find(x=>idFor(x)===id)||null;
  const template=s.templates.find(x=>idFor(x)===id)||null;
  const parts=s.editorParts||doc?.blocks||[blank()];
  const original=s.editorSourceText??doc?.sourceText??template?.rawText??'';
  const list=s.assignments.flatMap(a=>[1,2,3,4].flatMap(stage=>['AP2','AD'].map(assessment=>({...a,stage,assessment})))).concat(s.documents).filter((x,i,arr)=>arr.findIndex(y=>idFor(y)===idFor(x))===i).map(x=>s.documents.find(d=>idFor(d)===idFor(x))||x).sort((a,b)=>Number(a.stage)-Number(b.stage)||a.assessment.localeCompare(b.assessment)||a.grade.localeCompare(b.grade,'pt-BR'));
  return '<div class="cr-grid"><section class="cr-card"><h3>3. Gerar / editar roteiro</h3><p class="cr-help">Os roteiros do ano anterior e do acervo Canva são referências para revisão. Escolha a etapa, o modelo da prova e confira o texto antes de enviar. Os campos abaixo permitem detalhar livro, unidade, capítulo, temas e páginas.</p>'+
   '<div class="cr-actions">'+[1,2,3,4].map(n=>'<button type="button" data-choose-stage="'+n+'" class="cr-btn '+(Number(s.stage)===n?'primary':'')+'">'+n+'ª etapa</button>').join('')+'</div><form id="crEditorForm"><div class="cr-fields">'+
   '<label>Série/turma<select id="crGrade">'+opt(grades,chosen)+'</select></label>'+
   '<label>Disciplina<select id="crSubject">'+opt(subs,subject)+'</select></label>'+
   '<label>Etapa<select id="crStage">'+stageSelect(s.stage||1)+'</select></label>'+
   '<label>Modelo de avaliação<select id="crAssessment">'+opt(s.types?.tests||types,s.assessment||'AP2')+'</select></label></div>'+
   '<div class="cr-canva-source"><div class="cr-source-heading"><strong>Roteiro de referência para '+s.year+'</strong>'+
   (template?'<small>'+esc(template.sourceType==='planilha-historica'?'Planilha histórica':template.sourceType==='ano-anterior'?'Roteiro do ano anterior':'Canva')+' · referência de '+(template.sourceYear||template.year||2026)+(template.sourcePage?' · página '+template.sourcePage:'')+' · revisar para '+s.year+'</small>':
    '<small>Não há modelo histórico para esta combinação. Comece um roteiro novo.</small>')+
   '</div><label>Texto completo para conferência e edição<textarea id="crCanvaText" rows="9" maxlength="9000" placeholder="O roteiro do Canva aparecerá aqui quando existir nesta etapa e disciplina.">'+esc(original)+'</textarea></label>'+
   '<p>Não é necessário reescrever o texto. Confira e ajuste o roteiro herdado; ele não será enviado automaticamente.</p></div>'+
   '<div class="cr-editor-title"><h4>Detalhamento por unidade/capítulo (opcional para o texto original revisado)</h4><button type="button" class="cr-small" id="crAddBlock">+ Acrescentar capítulo</button></div>'+
   '<div id="crBlocks">'+parts.map((b,i)=>'<fieldset class="cr-block"><legend>Item '+(i+1)+'</legend>'+
   '<label>1. Livro ou material didático<input name="book" maxlength="100" value="'+esc(b.book)+'" placeholder="Ex.: Livro 1 · SAE Digital"></label>'+
   '<label>2. Unidade<input name="unit" maxlength="160" value="'+esc(b.unit)+'" placeholder="Ex.: Unidade 2 — Ciências humanas"></label>'+
   '<label>3. Capítulo<input name="chapter" maxlength="180" value="'+esc(b.chapter)+'" placeholder="Ex.: Capítulo 3 — O mundo moderno"></label>'+
   '<label>4. Temas e assuntos<textarea name="theme" maxlength="900" rows="3" placeholder="Escreva os conteúdos, habilidades e orientações para estudar.">'+esc(b.theme)+'</textarea></label>'+
   '<label>5. Páginas<input name="pages" maxlength="150" value="'+esc(b.pages)+'" placeholder="Ex.: páginas 18 a 26; exercícios 1 a 8"></label>'+
   '<button class="cr-remove" type="button" data-remove-block="'+i+'">Remover este item</button></fieldset>').join('')+'</div>'+
   '<label>Observação adicional (opcional)<textarea name="instructions" id="crInstructions" rows="2" maxlength="1800">'+esc(s.editorInstructions??doc?.instructions??'')+'</textarea></label>'+
   '<label class="cr-source-confirm"><input type="checkbox" id="crConfirmCanva"> Conferi o conteúdo, as páginas e a etapa e autorizo o envio deste roteiro à Gestão.</label>'+
   '<div class="cr-actions"><button class="cr-btn" id="crSaveDraft" type="submit" data-submit-status="rascunho">Salvar rascunho</button>'+
   '<button class="cr-btn primary" type="submit" data-submit-status="enviado">'+(doc&&doc.status!=='rascunho'?'Salvar e reenviar à Coordenação':'Salvar e enviar à Coordenação')+'</button></div>'+
   '<p class="cr-help">Status atual: '+statusBadge(doc?.status||(template?'modelo-canva-pendente':''))+
   ' · O conteúdo do Canva é uma proposta de roteiro até o professor salvar, enviar e a Gestão aprovar.</p></form>'+
   '<div class="cr-source"><button type="button" id="crLoadLegacy" class="cr-small">Consultar modelo histórico de 2026</button>'+
   '<p>A referência antiga não substitui o conteúdo revisado. A autoria de 2026 não está identificada na planilha.</p><div id="crLegacyView"></div></div></section>'+
   '<section class="cr-card"><h3>4. Minha linha do tempo</h3><div class="cr-mini-list">'+(list.length?list.map(x=>
    '<div><strong>'+esc(x.grade)+' · '+esc(x.subject)+'</strong><small>'+x.stage+'ª etapa · '+esc(x.assessment)+' · '+fmt(x.updatedAt?.slice(0,10))+'</small>' +statusBadge(x.status)+(x.reviewNote?'<p>'+esc(x.reviewNote)+'</p>':'')+(x.history?.length?'<details><summary>Histórico</summary>'+x.history.map(h=>'<p>'+fmt(h.at?.slice(0,10))+' · '+statusBadge(h.status)+' '+esc(h.note||'')+'</p>').join('')+'</details>':'')+'<button class="cr-btn secondary-action" data-open-task="'+esc(idFor(x))+'">Abrir roteiro</button></div>').join(''):'<p>Nenhum roteiro salvo. Comece pelo formulário.</p>')+
    '</div><div class="cr-notice">A Coordenação recebe automaticamente o roteiro enviado. Se precisar corrigir, salve e reenvie. Um roteiro aprovado voltará para conferência quando for alterado.</div></section></div>';
 }
 function activePlan(s){return (s.plans||[]).find(p=>p.id===s.planId)}
 function planRows(s){return (s.composite||[]).filter(r=>r.planId===s.planId)}
 function planDays(start,end){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(start||'')||!/^\d{4}-\d{2}-\d{2}$/.test(end||'')||end<start)return [];
  const dates=[];for(let d=Date.parse(start+'T12:00:00Z');d<=Date.parse(end+'T12:00:00Z')&&dates.length<62;d+=86400000)dates.push(new Date(d).toISOString().slice(0,10));return dates;
 }
 function workingDays(start,end){return planDays(start,end).filter(d=>![0,6].includes(new Date(d+'T12:00:00Z').getUTCDay()))}
 function calendarDates(s,d){const rows=window.CoraAssessments?.get?.(s.year)?.items?.find(r=>Number(r.stage)===Number(d.stage))?.items||[];const matches=rows.filter(r=>keyText(r.kind||r.title).split(/[^A-Z0-9]+/).includes(keyText(d.assessment)));const x=matches.length===1?matches[0]:null;d.calendarSource=!!(x&&x.start?.startsWith(s.year+'-')&&x.end?.startsWith(s.year+'-'));d.start=d.calendarSource?x.start:'';d.end=d.calendarSource?x.end:''}
 function slots(d){const dates=workingDays(d.start,d.end);return Array.from({length:Math.max(4,dates.length,d.orderDays?.length||0)},(_,i)=>dates[i]||'')}
 function loadOrder(s,d){d.orderDays=(s.orders?.[d.grade+'|'+d.assessment]||[[],[],[],[]]).map(day=>[...day]);while(d.orderDays.length<4)d.orderDays.push([])}
 function storageKey(s){return s.workspaceId?'cora-roteiros-workspace-v1/'+encodeURIComponent(s.workspaceId)+'/'+s.year:''}
 function persist(s){try{const key=storageKey(s);if(key)localStorage.setItem(key,JSON.stringify({planId:s.planId,planDraft:s.role==='gestao'?s.planDraft:null,grade:s.grade,subject:s.subject,stage:s.stage,assessment:s.assessment,gradeDraft:s.gradeDraft,selfPending:s.selfPending,selfSubject:s.selfSubject,selfSelectedGrades:s.selfSelectedGrades}))}catch{}}
 function restore(s){try{const key=storageKey(s),v=key?JSON.parse(localStorage.getItem(key)||'null'):null;if(v){for(const k of ['grade','subject','stage','assessment','gradeDraft','selfPending','selfSubject','selfSelectedGrades'])if(v[k]!=null)s[k]=v[k];if(s.role==='gestao'){if(s.plans.some(p=>p.id===v.planId))s.planId=v.planId;if(v.planDraft?.orderDays)s.planDraft=v.planDraft;}}}catch{}}
 function dayChoices(subjects,days,i){
  const taken=new Set(days.flatMap((day,j)=>j===i?[]:day));
  return subjects.filter(subject=>!taken.has(subject)||(days[i]||[]).includes(subject));
 }
 function chooseDaySubject(days,i,subject,checked){
  if(!Number.isInteger(i)||i<0||i>=62)return false;
  if(checked&&days.some((day,j)=>j!==i&&day.includes(subject)))return false;
  while(days.length<=i)days.push([]);
  const row=days[i],at=row.indexOf(subject);
  if(checked&&at<0)row.push(subject);
  if(!checked&&at>=0)row.splice(at,1);
  return true;
 }
 function weekday(date){return date?new Date(date+'T12:00:00Z').toLocaleDateString('pt-BR',{weekday:'long',timeZone:'UTC'}):''}
 function dayEditor(s,d,i,date,subjects){
  const chosen=d.orderDays[i]||[],available=dayChoices(subjects,d.orderDays,i),open=(s.openDays||[0]).includes(i);
  return '<details class="cr-day-card" data-day-panel="'+i+'" '+(open?'open':'')+'><summary><span><strong>Dia '+(i+1)+' · '+(date?esc(weekday(date))+' · '+fmt(date):'Data a definir')+'</strong><small>'+chosen.length+' selecionada(s)'+(chosen.length?' · '+esc(chosen.join(' / ')):'')+'</small></span><span class="cr-day-count">'+chosen.length+'</span></summary><div class="cr-day-content"><p>Marque as disciplinas na ordem de aplicação. As escolhidas nos outros dias não aparecem aqui.</p>'+
   '<div class="cr-day-choices">'+(available.length?available.map(subject=>{const j=chosen.indexOf(subject);return '<label class="cr-day-choice '+(j>=0?'selected':'')+'"><input type="checkbox" data-choose-day="'+i+'" data-choose-subject="'+esc(subject)+'" '+(j>=0?'checked':'')+'><span>'+esc(subject)+'</span>'+(j>=0?'<b class="cr-choice-order">'+(j+1)+'º</b>':'')+'</label>'}).join(''):'<p>Nenhuma disciplina disponível para este dia.</p>')+'</div>'+
   (chosen.length?'<h4>Ordem das provas</h4><ol class="cr-day-order">'+chosen.map((subject,j)=>'<li><span>'+esc(subject)+'</span><div><button type="button" class="cr-order-btn" data-plan-move="'+i+':'+j+'" data-dir="-1" '+(j===0?'disabled':'')+' aria-label="Subir '+esc(subject)+'">↑</button><button type="button" class="cr-order-btn" data-plan-move="'+i+':'+j+'" data-dir="1" '+(j===chosen.length-1?'disabled':'')+' aria-label="Descer '+esc(subject)+'">↓</button></div></li>').join('')+'</ol>':'')+'</div></details>';
 }
 function previewInput(s){
  const d=s.planDraft;
  if(!d)return {plan:activePlan(s),rows:planRows(s)};
  const dates=slots(d),docs=s.documents||[];
  const rows=d.orderDays.flatMap((day,i)=>day.map((subject,j)=>{
   const row={grade:d.grade,assessment:d.assessment,stage:d.stage,date:dates[i]||'',day:i+1,order:j,subject};
   const existing=(s.composite||[]).find(r=>idFor(r)===idFor(row));
   const candidates=docs.filter(x=>idFor(x)===idFor(row)&&['aprovado','enviado'].includes(x.status)).sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')));
   const doc=candidates.find(x=>x.status==='aprovado')||candidates[0]||null;
   return {...row,roteiro:doc||existing?.roteiro||null,template:doc?null:existing?.template,legacy:doc?null:existing?.legacy,condition:doc?(doc.status==='aprovado'?'aprovado':'aguardando-conferencia'):(existing?.condition||'sem-roteiro')};
  }));
  return {plan:d,rows};
 }
 function previewPanel(s){
  const {plan,rows}=previewInput(s);
  return '<section class="cr-card cr-paper-section"><h3>Prévia visual do PDF</h3><p>Confira a distribuição de datas, disciplinas, margens, espaçamento e paginação antes de receber os roteiros. Esta é uma prévia interna, não o documento final.</p>'+
   (!plan||!rows.length?'<div class="cr-empty">Marque ao menos uma disciplina para visualizar o modelo.</div>':
    '<div class="cr-preview-toolbar"><button type="button" id="crPreviewPrev" class="cr-btn" aria-label="Página anterior">← Anterior</button><span id="crPreviewPage" aria-live="polite">Página 1</span><button type="button" id="crPreviewNext" class="cr-btn" aria-label="Próxima página">Próxima →</button></div><div id="crPaperPreview" class="cr-paper-preview" aria-label="Prévia da página do PDF"></div><div class="cr-actions"><button id="crDownloadPreview" type="button" class="cr-btn secondary-action">Baixar PDF de prévia</button></div>')+'</section>';
 }
 // O brasão oficial já está incorporado em school-brand.js (sem dependência externa).
 let brandLogoPromise=null;
 function loadBrandLogo(){
  if(brandLogoPromise)return brandLogoPromise;
  const src=window.CORA_SCHOOL_LOGO||window.CORA_STUDIO_ASSETS?.logo;
  if(!src)return Promise.reject(Error('Logo oficial indisponível. Atualize o aplicativo.'));
  brandLogoPromise=new Promise((resolve,reject)=>{
   const img=new Image();
   img.onload=()=>img.naturalWidth&&img.naturalHeight?resolve(img):reject(Error('Logo oficial inválida.'));
   img.onerror=()=>reject(Error('Não foi possível carregar a logo oficial.'));
   img.src=src;
  }).catch(e=>{brandLogoPromise=null;throw e});
  return brandLogoPromise;
 }
 async function drawPreview(s){
  const target=s.host.querySelector('#crPaperPreview');if(!target)return;
  try{
   const {plan,rows}=previewInput(s),brandLogo=await loadBrandLogo();
   if(s.host.querySelector('#crPaperPreview')!==target)return;
   s.previewCanvases=makePages({...s,composite:rows,outputPlan:plan,preview:true,brandLogo});
   showPreviewPage(s);
  }catch(e){if(s.host.querySelector('#crPaperPreview')===target)target.textContent='Não foi possível renderizar a prévia: '+(e.message||'erro desconhecido');}
 }
 function showPreviewPage(s){
  const target=s.host.querySelector('#crPaperPreview'),pages=s.previewCanvases||[];if(!target||!pages.length)return;
  s.previewIndex=Math.max(0,Math.min(pages.length-1,s.previewIndex||0));
  const canvas=pages[s.previewIndex];canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Página '+(s.previewIndex+1)+' do PDF de prévia');
  target.replaceChildren(canvas);
  s.host.querySelector('#crPreviewPage').textContent='Página '+(s.previewIndex+1)+' de '+pages.length;
  s.host.querySelector('#crPreviewPrev').disabled=s.previewIndex===0;s.host.querySelector('#crPreviewNext').disabled=s.previewIndex===pages.length-1;
 }
 async function downloadPreview(s){
  try{const {plan,rows}=previewInput(s);if(!plan||!rows.length)return;
   if(!window.CoraPDF?.fromCanvases)throw Error('Gerador PDF indisponível. Atualize o aplicativo.');
   const brandLogo=await loadBrandLogo(),pages=makePages({...s,composite:rows,outputPlan:plan,preview:true,brandLogo});
   download(window.CoraPDF.fromCanvases(pages,{title:'Prévia interna de roteiro Cora '+s.year}),'PREVIA_Cora_'+safeFileName(plan.grade+'_'+plan.assessment+'_'+plan.stage+'_etapa_'+s.year)+'.pdf');
  }catch(e){err(s,e)}
 }
 function planBuilder(s){
  const d=s.planDraft;
  const selection='<section class="cr-card"><div class="cr-actions"><h3>Cronogramas por série</h3><button id="crNewPlan" class="cr-btn primary">Criar novo roteiro</button></div><label>Roteiro em acompanhamento<select id="crPlanSelect">'+
   '<option value="">Selecione</option>'+(s.plans||[]).map(p=>'<option value="'+esc(p.id)+'" '+(p.id===s.planId?'selected':'')+'>'+esc(p.grade+' · '+p.assessment+' · '+p.stage+'ª etapa · '+fmt(p.start)+' a '+fmt(p.end))+'</option>').join('')+'</select></label>'+
   (activePlan(s)?'<button id="crEditPlan" class="cr-btn">Editar período e disciplinas</button>':'')+'</section>';
  if(!d)return selection;
  const dates=slots(d),subjects=s.types.subjectsByGrade[d.grade]||[];
  return selection+'<section class="cr-card"><h3>'+ (d.id?'Editar':'Criar novo')+' roteiro</h3><div class="cr-fields">'+
   '<label>Série<select id="crPlanGrade">'+opt(s.types.grades,d.grade)+'</select></label><label>Modalidade de prova<select id="crPlanTest">'+opt(s.types.tests,d.assessment)+'</select></label><label>Etapa<select id="crPlanStage">'+stageSelect(d.stage)+'</select></label>'+
   '<label>Início<input id="crPlanStart" type="date" min="'+s.year+'-01-01" max="'+s.year+'-12-31" value="'+esc(d.start)+'"></label><label>Fim<input id="crPlanEnd" type="date" min="'+s.year+'-01-01" max="'+s.year+'-12-31" value="'+esc(d.end)+'"></label></div>'+
   '<p>'+(d.calendarSource?'Período preenchido pelo calendário; pode ser alterado.':'Período editável. Organize os dias mesmo sem datas definidas.')+'</p>'+
   '<p class="cr-help">Abra cada dia para escolher várias disciplinas de uma vez. Não é necessário clicar em adicionar.</p>'+dates.map((date,i)=>dayEditor(s,d,i,date,subjects)).join('')+
   '<div class="cr-help">'+d.orderDays.flat().length+' disciplina(s) distribuída(s) · '+subjects.filter(x=>!d.orderDays.flat().includes(x)).length+' ainda disponíveis.</div>'+
   '<button id="crSaveOrder" class="cr-btn secondary-action">Salvar ordem padrão das provas</button>'+
   '<div class="cr-actions"><button id="crSavePlan" class="cr-btn primary">Salvar cronograma e acompanhar envios</button><button id="crCancelPlan" class="cr-btn">Cancelar edição</button></div></section>';
 }
 function progressData(s){
  const rows=planRows(s),tasks=[],seen=new Set(),unassigned=[];
  for(const row of rows){
   const owners=(s.assignments||[]).filter(a=>a.items.some(x=>x.grade===row.grade&&x.subject===row.subject));
   if(!owners.length&&!unassigned.some(x=>idFor(x)===idFor(row)))unassigned.push(row);
   for(const owner of owners){
    const key=owner.teacher.id+'|'+idFor(row);if(seen.has(key))continue;seen.add(key);
    const doc=s.documents.find(d=>d.authorId===owner.teacher.id&&idFor(d)===idFor(row));
    tasks.push({teacher:owner.teacher,row,status:doc?.status||'nao-enviado'});
   }
  }
  const pending=tasks.filter(x=>!['enviado','aprovado'].includes(x.status));
  return {rows,tasks,unassigned,pending,teachers:unique(pending.map(x=>x.teacher.id)).length};
 }
 function progressView(s){
  if(!activePlan(s))return '<section class="cr-card">Crie ou selecione um roteiro para acompanhar os professores.</section>';
  const p=progressData(s),ready=p.rows.length&&p.rows.every(x=>x.condition==='aprovado')&&p.tasks.every(x=>x.status==='aprovado')&&!p.unassigned.length;
  return '<section class="cr-card"><h3>Andamento dos roteiros</h3><div class="cr-progress-grid">'+[
   [p.tasks.length,'Entregas previstas'],[p.teachers,'Professores com envio pendente'],[p.tasks.filter(x=>x.status==='enviado').length,'Aguardando análise'],[p.tasks.filter(x=>x.status==='aprovado').length,'Aprovados'],[p.unassigned.length,'Disciplinas sem professor vinculado']].map(([n,t])=>'<div><strong>'+n+'</strong><span>'+t+'</span></div>').join('')+'</div><p>'+(ready?'Conteúdos aprovados: encaminhe o roteiro consolidado para a equipe conferir.':'Acompanhe abaixo os envios e as correções pendentes.')+'</p>'+
   '<ul>'+p.pending.map(x=>'<li><b>'+esc(x.teacher.name)+'</b> · '+esc(x.row.subject)+' · '+(x.status==='devolvido'?'Devolvido para correção':x.status==='rascunho'?'Rascunho, ainda não enviado':'Não enviado')+'</li>').join('')+p.unassigned.map(x=>'<li>'+esc(x.subject)+' · aguardando autocadastro de um professor nesta série.</li>').join('')+'</ul><p class="cr-help">Os números consideram as disciplinas deste cronograma e os vínculos salvos pelos professores. Atualização automática a cada 30 segundos fora da edição.</p></section>';
 }
 function documentList(s){
  const docs=s.documents.filter(d=>d.status!=='rascunho').slice().sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
  return '<section class="cr-card"><h3>Roteiros recebidos dos professores · ano completo</h3>'+
   '<p class="cr-help">Aprovar permite a inclusão no material final. Devolver solicita correções mantendo a autoria e o histórico do roteiro.</p>'+
   (docs.length?'<div class="cr-documents">'+docs.map(d=>'<article><div class="cr-document-top"><div><strong>'+esc(d.grade)+' · '+esc(d.subject)+'</strong>'+
    '<small>'+esc(d.authorName)+' · '+d.stage+'ª etapa · '+esc(d.assessment)+'</small></div>'+statusBadge(d.status)+'</div>'+
    '<details><summary>Ver roteiro completo</summary>'+d.blocks.map(b=>
     '<div class="cr-doc-block"><b>Livro:</b> '+esc(b.book)+'<p><b>Unidade:</b> '+esc(b.unit)+'</p>'+
     '<p><b>Capítulo:</b> '+esc(b.chapter)+'</p><p><b>Temas:</b> '+esc(b.theme)+'</p><p><b>Páginas:</b> '+esc(b.pages)+'</p></div>').join('')+
    (d.sourceText?'<div class="cr-doc-block"><b>Texto do roteiro revisado:</b><pre class="cr-legacy">'+esc(d.sourceText)+'</pre></div>':'')+
    (d.instructions?'<p>Observações: '+esc(d.instructions)+'</p>':'')+'</details>'+
    '<div class="cr-actions">'+(d.status==='enviado'?'<button data-review="aprovado" data-author="'+esc(d.authorId)+'" data-doc="'+esc(d.id)+'" data-revision="'+d.revision+'" class="cr-btn primary">Aprovar</button>':'')+
    (d.status==='enviado'||d.status==='aprovado'?'<button data-review="devolvido" data-author="'+esc(d.authorId)+'" data-doc="'+esc(d.id)+'" data-revision="'+d.revision+'" class="cr-btn">Devolver</button>':'')+'</div></article>').join('')+'</div>':'<div class="cr-empty">Ainda não há roteiros digitados por professores neste ano.</div>')+
   '</section>';
 }
 function selectedReview(s){return (s.teamReviews||[]).find(r=>r.plan.id===s.planId)}
 function reviewManager(s){
  const plan=activePlan(s);if(!plan)return '';
  const p=progressData(s),record=selectedReview(s),canSend=!s.planDraft&&p.rows.length&&p.rows.every(r=>r.condition==='aprovado')&&p.tasks.every(t=>t.status==='aprovado')&&!p.unassigned.length;
  const approved=record?.responses.filter(x=>x.status==='ok').length||0,total=record?.responses.length||0;
  return '<section class="cr-card cr-team-review"><h3>Conferência final pela equipe</h3><p>'+esc(plan.grade)+' · '+esc(plan.assessment)+' · '+plan.stage+'ª etapa</p>'+
   (record?'<div class="cr-review-total"><strong>'+approved+' / '+total+' OK</strong><span>'+esc(record.stale?'Versão alterada — reenviar para nova conferência':record.ready?'Liberado para as famílias':'Aguardando os retornos da equipe')+'</span></div><p>Encaminhado em '+fmt(record.sentAt?.slice(0,10))+'</p><div class="cr-review-people">'+record.responses.map(p=>'<div><strong>'+esc(p.name)+'</strong><span class="cr-status '+(p.status==='ok'?'aprovado':p.status==='ajuste'?'devolvido':'enviado')+'">'+(p.status==='ok'?'✓ OK':p.status==='ajuste'?'Solicitou ajuste':'Aguardando OK')+'</span>'+(p.at?'<small>'+fmt(p.at.slice(0,10))+'</small>':'')+(p.note?'<p>'+esc(p.note)+'</p>':'')+'</div>').join('')+'</div>':'<p>Depois de aprovar todos os roteiros individuais, envie a versão consolidada aos professores vinculados à série.</p>')+
   '<div class="cr-actions"><button type="button" id="crSendTeamReview" class="cr-btn primary" '+(!canSend||record&&!record.stale?'disabled':'')+'><span aria-hidden="true">➤</span> '+(record?.stale?'Reenviar versão atual à equipe':'Encaminhar roteiro à equipe')+'</button></div>'+
   '<p class="cr-help">O PDF e o PNG finais só serão liberados quando todos confirmarem a mesma versão. Mudanças de conteúdo, cronograma ou equipe exigem nova conferência.</p></section>';
 }
 function reviewTeacher(s){
  const records=s.teamReviews||[];if(!records.length)return '';
  return '<section class="cr-card cr-team-review"><h3>Roteiros consolidados para conferir · '+s.year+'</h3><p>Confira o documento completo da sua série antes de confirmar.</p>'+records.map(r=>{
   const own=r.responses[0],id=esc(r.plan.id),version=esc(r.version),locked=r.stale;
   return '<article class="cr-review-item"><h4>'+esc(r.plan.grade)+' · '+esc(r.plan.assessment)+' · '+r.plan.stage+'ª etapa</h4><p>'+fmt(r.plan.start)+' a '+fmt(r.plan.end)+'</p>'+
    '<span class="cr-status '+(locked?'devolvido':own?.status==='ok'?'aprovado':own?.status==='ajuste'?'devolvido':'enviado')+'">'+(locked?'Versão anterior · aguarde reenvio':own?.status==='ok'?'✓ OK registrado':own?.status==='ajuste'?'Ajuste solicitado':'Aguardando sua conferência')+'</span>'+
    (own?.note?'<p>'+esc(own.note)+'</p>':'')+
    '<details><summary>Conferir datas, disciplinas e conteúdos</summary>'+r.rows.map(row=>'<div class="cr-review-content"><strong>'+fmt(row.date)+' · '+esc(row.subject)+'</strong><pre class="cr-legacy">'+esc(row.roteiro?.sourceText||row.roteiro?.blocks?.map(b=>[b.book,b.unit,b.chapter,b.theme,b.pages].filter(Boolean).join(' · ')).join('\n')||'')+'</pre>'+(row.roteiro?.instructions?'<p>'+esc(row.roteiro.instructions)+'</p>':'')+'</div>').join('')+'</details>'+
    '<div class="cr-actions"><button class="cr-btn secondary-action" data-team-pdf="'+id+'">Abrir PDF para conferência</button></div>'+
    (!locked?'<label class="cr-review-check"><input type="checkbox" data-team-confirm="'+id+'"> Conferi a versão consolidada e as informações estão corretas.</label><div class="cr-actions"><button class="cr-btn primary" data-team-answer="ok" data-team-id="'+id+'" data-team-version="'+version+'">✓ Dar OK</button><button class="cr-btn secondary-action" data-team-answer="ajuste" data-team-id="'+id+'" data-team-version="'+version+'">Solicitar ajuste</button></div>':'')+'</article>';
  }).join('')+'</section>';
 }
 function composeView(s){
  const list=planRows(s),pending=list.filter(x=>x.condition!=='aprovado'),finalReady=!!selectedReview(s)?.ready&&!s.planDraft;
  const ref=s.year===2026?'<p class="cr-help">O roteiro de 2026 pode aparecer apenas como referência histórica, nunca como material aprovado sem conferência da Gestão.</p>':'';
  return '<section class="cr-card"><div class="cr-preview-head"><div><h3>Arquivo definitivo para as famílias</h3><p>Roteiros agrupados automaticamente por data, série e disciplina.</p></div>'+
   '<div class="cr-actions"><label class="cr-page-label">Página PNG <input id="crPngPage" type="number" min="1" max="100" value="'+(s.pngPage||1)+'"></label><button class="cr-btn" id="crExportPNG" '+(!finalReady?'disabled':'')+'>Baixar PNG definitivo</button><button class="cr-btn primary" id="crExportPDF" '+(!finalReady?'disabled':'')+'>Baixar PDF definitivo</button></div></div>'+
   '<p class="cr-help">'+list.length+' disciplina(s) programada(s) · '+pending.length+' pendência(s). '+(finalReady?'Versão confirmada por toda a equipe.':'Aguardando aprovação individual e conferência coletiva.')+'</p>'+ref+
   '<div class="cr-preview-list">'+(list.length?list.slice().sort(byDate).map(row=>
    '<article class="cr-preview-item"><div><time>'+fmt(row.date)+'</time><strong>'+esc(row.grade)+' · '+esc(row.subject)+'</strong><span>'+esc(row.assessment)+' · '+row.stage+'ª etapa</span></div>'+
     statusBadge(row.roteiro?.status||(row.template?'modelo-canva-pendente':row.legacy?.status)||'')+
     (row.roteiro?.sourceText?'<pre class="cr-legacy">'+esc(row.roteiro.sourceText)+'</pre>':
      row.roteiro?.blocks?.length?'<div class="cr-preview-text">'+row.roteiro.blocks.map(b=>
      '<p><b>Livro:</b> '+esc(b.book)+' | <b>Unidade:</b> '+esc(b.unit)+' | <b>Capítulo:</b> '+esc(b.chapter)+
      '<br><b>Temas:</b> '+esc(b.theme)+' | <b>Páginas:</b> '+esc(b.pages)+'</p>').join('')+'</div>':
      row.template?'<div class="cr-preview-text"><b>Modelo Canva · página '+row.template.sourcePage+' · aguardando revisão</b>'+
       '<pre class="cr-legacy">'+esc(row.template.rawText)+'</pre></div>':
      row.legacy?'<pre class="cr-legacy">'+esc(row.legacy.legacyText)+'</pre>':
      '<p class="cr-missing">Aguardando envio e aprovação do professor vinculado à disciplina.</p>')+
    '</article>').join(''):'<div class="cr-empty">Cadastre o cronograma acima para formar os roteiros automaticamente.</div>')+'</div>'+
    '</section>';
 }
function annualProgress(s){
 const people=(s.people||[]).filter(p=>['Professor','Coordenação'].includes(p.profile)&&p.status!=='Desativado');
 const rows=people.map(p=>{
  const items=(s.assignments||[]).find(a=>a.teacher.id===p.id)?.items||[],docs=(s.documents||[]).filter(d=>d.authorId===p.id);
  const tasks=items.flatMap(a=>[1,2,3,4].flatMap(stage=>['AP2','AD'].map(assessment=>({...a,stage,assessment}))));
  const pending=tasks.filter(t=>!docs.some(d=>idFor(d)===idFor(t)&&['enviado','aprovado'].includes(d.status)));
  return {person:p,items,docs,tasks,pending};
 });
 return {rows,registered:rows.filter(r=>r.items.length).length,expected:rows.reduce((n,r)=>n+r.tasks.length,0),pending:rows.reduce((n,r)=>n+r.pending.length,0)};
}
function annualView(s){
 const p=annualProgress(s),all=p.rows.flatMap(r=>r.docs);
 const vacancies=s.vacancies||[];
 return '<section class="cr-card"><h3>Acompanhamento anual da equipe · '+s.year+'</h3><p>Independente dos cronogramas. Modelos históricos não contam como envios. Previsão: AP2 e AD das quatro etapas por atribuição.</p><div class="cr-progress-grid">'+[
 [p.registered,'Professores com turmas'],[p.rows.length-p.registered,'Sem atribuições'],[all.filter(d=>d.status==='rascunho').length,'Rascunhos'],[all.filter(d=>d.status==='enviado').length,'Enviados para análise'],[all.filter(d=>d.status==='aprovado').length,'Aprovados'],[all.filter(d=>d.status==='devolvido').length,'Devolvidos'],[p.pending,'Entregas previstas pendentes']].map(([n,t])=>'<div><strong>'+n+'</strong><span>'+t+'</span></div>').join('')+'</div>'+
 (s.year>=2027?'<details open><summary>Disciplinas em aberto · '+vacancies.length+'</summary>'+(vacancies.length?vacancies.map(v=>'<p>'+esc(v.grade)+' · '+esc(v.subject)+' — aguardando professor</p>').join(''):'<p>Todas as vagas previstas possuem vínculo ativo.</p>')+'</details>':'')+
 p.rows.map(r=>'<details><summary>'+esc(r.person.name)+' · '+r.items.length+' vínculo(s) · '+r.pending.length+' pendência(s)</summary>'+
 (r.items.length?r.items.map(a=>'<p><strong>'+esc(a.grade)+' · '+esc(a.subject)+'</strong></p>'+[1,2,3,4].map(stage=>'<p>'+stage+'ª etapa · '+['AP2','AD'].map(assessment=>esc(assessment)+' '+statusBadge(r.docs.find(d=>idFor(d)===idFor({...a,stage,assessment}))?.status)).join(' · ')+'</p>').join('')).join(''):'<p>Professor ainda não confirmou turmas e disciplinas neste ano.</p>')+'</details>').join('')+'</section>';
}
function managerForm(s){return documentList(s)+reviewManager(s)+planBuilder(s)+previewPanel(s)+progressView(s)+annualView(s)+'<div class="cr-grid">'+composeView(s)+'</div>'}
 function render(s){
  const previousDays=[...s.host.querySelectorAll('[data-day-panel]')];if(previousDays.length)s.openDays=previousDays.filter(el=>el.open).map(el=>Number(el.dataset.dayPanel));
  s.host.innerHTML=header(s)+alert(s)+(s.role==='gestao'?managerForm(s):reviewTeacher(s)+selfAssignmentForm(s)+teacherForm(s))+
   '<footer class="cr-footer"><button type="button" id="crReload" class="cr-small">Atualizar dados</button>'+
   '<small>Acesso restrito · salvamento no servidor · fontes históricas somente para conferência.</small></footer>';
  bind(s);persist(s);if(s.role==='gestao')drawPreview(s);
 }
 function readBlocks(form){return [...form.querySelectorAll('.cr-block')].map(el=>{
  const get=name=>el.querySelector('[name="'+name+'"]')?.value||'';
  return {book:get('book'),unit:get('unit'),chapter:get('chapter'),theme:get('theme'),pages:get('pages')};
 })}
 function readPartForm(s){const el=s.host.querySelector('#crEditorForm');if(!el)return;
  s.editorParts=readBlocks(el);s.editorInstructions=el.querySelector('#crInstructions')?.value||'';
  s.editorSourceText=el.querySelector('#crCanvaText')?.value||'';
 }
 function changeGrade(s,key,subKey){const select=s.host.querySelector('#'+key);if(!select)return;
  s.grade=select.value;s.subject=subjectList(s)[0]||'';
  const other=s.host.querySelector('#'+subKey);
  if(other)other.innerHTML=opt(subjectList(s),s.subject);
 }
 function send(s,operation,body){return api(s,{operation,...body})}
 async function reload(s){s.message='';await fetchData(s);s.pendingAssignments=null;s.pendingSchedule=null;s.editorParts=null;s.editorInstructions=null;s.editorSourceText=null;render(s)}
 function err(s,error){s.message=error?.message||'Não foi possível salvar os dados.';render(s)}
 function bind(s){
  const $=q=>s.host.querySelector(q);
  $('#crReload')?.addEventListener('click',()=>void reload(s).catch(e=>err(s,e)));
  $('#crWorkYear')?.addEventListener('change',async e=>{
   persist(s);s.year=Number(e.target.value);s.gradeDraft=null;s.savedGrades=null;s.loaded=false;s.grade='';s.subject='';s.selfPending=null;s.selfSegments=null;s.selfGrades={};s.selfSubjects={};s.selfSubject='';s.selfSelectedGrades=[];s.planDraft=null;s.planId='';s.pendingSchedule=null;s.pendingAssignments=null;s.editorParts=null;s.editorSourceText=null;s.editorInstructions=null;
   try{await fetchData(s);restore(s);render(s)}catch(e){err(s,e)}
  });
  if(s.role==='equipe'){
   s.host.querySelectorAll('[data-team-pdf]').forEach(btn=>btn.onclick=async()=>{try{const record=s.teamReviews.find(r=>r.plan.id===btn.dataset.teamPdf);if(!record)return;const brandLogo=await loadBrandLogo();const pages=makePages({...s,composite:record.rows,outputPlan:record.plan,brandLogo,preview:true});if(!window.CoraPDF?.fromCanvases)throw Error('Gerador PDF indisponível.');download(window.CoraPDF.fromCanvases(pages,{title:'Roteiro para conferência da equipe'}),'CONFERENCIA_'+safeFileName(record.plan.grade+'_'+record.plan.assessment+'_'+record.plan.stage)+'.pdf');}catch(e){err(s,e)}});
   s.host.querySelectorAll('[data-team-answer]').forEach(btn=>btn.onclick=async()=>{
    const {teamAnswer:status,teamId:planId,teamVersion:version}=btn.dataset;
    const confirmed=[...s.host.querySelectorAll('[data-team-confirm]')].find(el=>el.dataset.teamConfirm===planId)?.checked===true;
    if(status==='ok'&&!confirmed){s.message='Marque a confirmação de que conferiu o roteiro consolidado.';readPartForm(s);render(s);return}
    const note=status==='ajuste'?prompt('Qual ajuste precisa ser feito no roteiro?'):'';
    if(status==='ajuste'&&!note?.trim())return;
    btn.disabled=true;try{readPartForm(s);await send(s,'respondTeamReview',{planId,version,status,note,confirmed});await fetchData(s);s.message=status==='ok'?'Seu OK foi registrado e enviado à Coordenação.':'Sua solicitação de ajuste foi encaminhada.';render(s)}catch(e){err(s,e)}finally{btn.disabled=false}
   });
   s.host.querySelectorAll('[data-register-grade]').forEach(box=>box.onchange=()=>{s.gradeDraft=[...s.host.querySelectorAll('[data-register-grade]:checked')].map(x=>x.dataset.registerGrade);persist(s)});
   $('#crSaveGrades')?.addEventListener('click',async()=>{try{const grades=s.gradeDraft||s.savedGrades||unique(s.assignments.map(x=>x.grade));await send(s,'saveGrades',{grades});s.gradeDraft=null;s.selfPending=s.assignments.filter(a=>grades.includes(a.grade));s.selfSubject='';s.selfSelectedGrades=[];await fetchData(s);s.message='Turmas salvas. Agora cadastre as disciplinas.';render(s)}catch(e){err(s,e)}});
   s.host.querySelectorAll('[data-open-task]').forEach(btn=>btn.onclick=()=>{const [stage,assessment,grade,subject]=btn.dataset.openTask.split('|');const item=s.assignments.find(a=>keyText(a.grade)===grade&&keyText(a.subject)===subject);if(!item)return;if(s.editorParts&&!confirm('Descartar alterações não salvas?'))return;Object.assign(s,{stage:Number(stage),assessment,grade:item.grade,subject:item.subject,editorParts:null,editorSourceText:null,editorInstructions:null});render(s);s.host.querySelector('#crEditorForm')?.scrollIntoView?.({behavior:'smooth'})});
   $('#crSelfSubject')?.addEventListener('change',e=>{readPartForm(s);s.selfSubject=e.target.value;s.selfSelectedGrades=[];render(s)});
   s.host.querySelectorAll('[data-self-grade]').forEach(box=>box.onchange=()=>{readPartForm(s);s.selfSelectedGrades=[...s.host.querySelectorAll('[data-self-grade]:checked')].map(x=>x.dataset.selfGrade);render(s)});
   $('#crSelfAll')?.addEventListener('click',()=>{readPartForm(s);const eligible=(s.savedGrades||[]).filter(g=>s.types.subjectsByGrade[g].includes(s.selfSubject));s.selfSelectedGrades=(s.selfSelectedGrades||[]).length===eligible.length?[]:eligible;render(s)});
   $('#crSelfAdd')?.addEventListener('click',()=>{readPartForm(s);s.selfPending=pendingSelection(s);s.selfSubject='';s.selfSelectedGrades=[];render(s)});
   s.host.querySelectorAll('[data-self-remove]').forEach(btn=>btn.onclick=()=>{readPartForm(s);s.selfPending=(s.selfPending||s.assignments).filter((_,i)=>i!==Number(btn.dataset.selfRemove));render(s)});
   $('#crSelfSave')?.addEventListener('click',async()=>{
    const items=pendingSelection(s).filter(a=>(s.savedGrades||[]).includes(a.grade)),segments=Object.keys(s.types.segments).filter(segment=>items.some(a=>s.types.segments[segment].includes(a.grade)));const first=items.find(a=>a.subject===s.selfSubject&&(s.selfSelectedGrades||[]).includes(a.grade))||items[0];
    try{await send(s,'selfAssign',{items,segments});s.selfPending=null;s.selfSegments=null;s.selfSubject='';s.selfSelectedGrades=[];s.editorParts=null;s.editorSourceText=null;s.editorInstructions=null;await fetchData(s);if(first){s.grade=first.grade;s.subject=first.subject;}s.message='Disciplinas salvas em '+s.year+'. Confira e edite o modelo abaixo.';render(s);s.host.querySelector('#crEditorForm')?.scrollIntoView?.({behavior:'smooth',block:'start'})}catch(e){err(s,e)}
   });
   s.host.querySelectorAll('[data-choose-stage]').forEach(btn=>btn.onclick=()=>{s.stage=Number(btn.dataset.chooseStage);s.editorParts=null;s.editorInstructions=null;s.editorSourceText=null;render(s)});
   $('#crGrade')?.addEventListener('change',()=>{readPartForm(s);s.grade=$('#crGrade').value;s.subject='';s.editorParts=null;s.editorInstructions=null;s.editorSourceText=null;render(s)});
   $('#crSubject')?.addEventListener('change',()=>{s.subject=$('#crSubject').value;s.editorParts=null;s.editorInstructions=null;s.editorSourceText=null;render(s)});
   $('#crStage')?.addEventListener('change',()=>{s.stage=Number($('#crStage').value);s.editorParts=null;s.editorInstructions=null;s.editorSourceText=null;render(s)});
   $('#crAssessment')?.addEventListener('change',()=>{s.assessment=$('#crAssessment').value;s.editorParts=null;s.editorInstructions=null;s.editorSourceText=null;render(s)});
   $('#crAddBlock')?.addEventListener('click',()=>{readPartForm(s);s.editorParts.push(blank());render(s)});
   s.host.querySelectorAll('[data-remove-block]').forEach(b=>b.onclick=()=>{
    readPartForm(s);if(s.editorParts.length>1)s.editorParts.splice(Number(b.dataset.removeBlock),1);render(s);
   });
   const form=$('#crEditorForm');
   if(form)form.querySelectorAll('[data-submit-status]').forEach(btn=>btn.onclick=()=>{form.dataset.status=btn.dataset.submitStatus});
   form?.addEventListener('submit',async event=>{
    event.preventDefault();const button=event.submitter,status=button?.dataset.submitStatus||form.dataset.status||'rascunho';
    const confirmed=s.host.querySelector('#crConfirmCanva')?.checked===true;
    readPartForm(s);
    if(status==='enviado'&&!confirmed){
     s.message='Antes de encaminhar, confirme que revisou o roteiro e suas páginas.';render(s);return;
    }
    const input={year:s.year,grade:s.grade,subject:s.subject,assessment:s.assessment||'AP2',stage:s.stage||1,
     blocks:s.editorParts,instructions:s.editorInstructions,sourceText:s.editorSourceText,
     confirmed:status==='enviado'&&confirmed,status};
    const old=s.documents.find(x=>idFor(x)===idFor(input));input.revision=old?.revision||0;
    if(old?.status==='aprovado'){if(!confirm('A alteração substituirá a versão aprovada e exigirá nova conferência da Coordenação. Continuar?'))return;input.reopenApproved=true;}
    try{const receipt=await send(s,'save',{document:input});s.message=status==='enviado'?(old?'Roteiro atualizado e reenviado à Coordenação.':'Roteiro encaminhado à Coordenação, identificado com seu nome.'):'Rascunho salvo na sua conta.';
     if(status==='enviado')s.message+=' Ano '+s.year+' · '+input.grade+' · '+input.subject+' · revisão '+receipt.document.revision+'.';
     try{await fetchData(s)}catch{s.message+=' Atualização do painel pendente.';}s.editorParts=null;s.editorInstructions=null;s.editorSourceText=null;render(s);}
    catch(e){s.message=e.message;render(s)}
   });
   $('#crLoadLegacy')?.addEventListener('click',async()=>{
    readPartForm(s);
    const params=new URLSearchParams({mode:'legacy',stage:String(s.stage||1),grade:s.grade,subject:s.subject,assessment:s.assessment||'AP2'});
    try{const result=await api(s,undefined,params.toString());
     const target=$('#crLegacyView');if(!target)return;const ref=result.reference?.[0];
     target.innerHTML=ref?'<p>Referência histórica: '+esc(ref.sourceTab)+' · '+esc(ref.sourceCell)+'</p>'+
       '<pre class="cr-legacy">'+esc(ref.legacyText)+'</pre>'+
       '<button type="button" id="crUseLegacy" class="cr-small">Copiar texto como esboço (revisar)</button>':
       '<p>Nenhum modelo histórico localizado para esta combinação.</p>';
     $('#crUseLegacy')?.addEventListener('click',()=>{
      const first=s.editorParts?.[0]||blank();first.theme=ref.legacyText.slice(0,900);
      s.editorParts=[first,...(s.editorParts||[]).slice(1)];render(s);s.message='';
     });
    }catch(e){s.message=e.message;render(s)}
   });
  }else{
   $('#crSendTeamReview')?.addEventListener('click',async()=>{if(!confirm('Encaminhar a versão consolidada para todos os professores vinculados à série?'))return;const btn=$('#crSendTeamReview');btn.disabled=true;try{await send(s,'sendTeamReview',{planId:s.planId});await fetchData(s);s.message='Roteiro encaminhado à equipe. Acompanhe os OKs individuais.';render(s)}catch(e){err(s,e)}finally{btn.disabled=false}});
   $('#crNewPlan')?.addEventListener('click',()=>{const d={grade:'6º ano',assessment:'AP2',stage:1,start:'',end:'',items:[]};calendarDates(s,d);loadOrder(s,d);s.planDraft=d;render(s)});
   $('#crPlanSelect')?.addEventListener('change',e=>{s.planId=e.target.value;s.planDraft=null;render(s)});
   $('#crEditPlan')?.addEventListener('click',()=>{const d={...activePlan(s)};const rows=s.schedule.filter(x=>x.planId===s.planId);const dates=workingDays(d.start,d.end);d.orderDays=Array.from({length:Math.max(4,dates.length)},(_,i)=>rows.filter(r=>r.date===dates[i]).sort((a,b)=>a.order-b.order).map(r=>r.subject));if(rows.some(r=>!dates.includes(r.date))){s.message='Há provas em fim de semana. Edição bloqueada para preservar as datas.';render(s);return;}s.planDraft=d;render(s)});
   $('#crCancelPlan')?.addEventListener('click',()=>{s.planDraft=null;render(s)});
   for(const [id,key] of [['crPlanGrade','grade'],['crPlanTest','assessment'],['crPlanStage','stage'],['crPlanStart','start'],['crPlanEnd','end']])$('#'+id)?.addEventListener('change',e=>{
    const d=s.planDraft;if(d.id&&['grade','assessment','stage'].includes(key)){s.message='Para mudar série, modalidade ou etapa, crie um novo roteiro.';render(s);return;}
    d[key]=key==='stage'?Number(e.target.value):e.target.value;
    if(key==='grade'||key==='assessment'){loadOrder(s,d);calendarDates(s,d)}else if(key==='stage'){calendarDates(s,d)}else d.calendarSource=false;render(s);
   });
   s.host.querySelectorAll('[data-choose-day]').forEach(box=>box.onchange=()=>{
    const i=Number(box.dataset.chooseDay),subject=box.dataset.chooseSubject,d=s.planDraft;
    if(!(s.types.subjectsByGrade[d.grade]||[]).includes(subject))return;
    if(!chooseDaySubject(d.orderDays,i,subject,box.checked)){box.checked=false;s.message='Disciplina já selecionada em outro dia.';}
    render(s);
    [...s.host.querySelectorAll('[data-choose-day]')].find(el=>Number(el.dataset.chooseDay)===i&&el.dataset.chooseSubject===subject)?.focus?.({preventScroll:true});
   });
   s.host.querySelectorAll('[data-plan-move]').forEach(btn=>btn.onclick=()=>{const [i,j]=btn.dataset.planMove.split(':').map(Number),rows=s.planDraft.orderDays[i],k=j+Number(btn.dataset.dir);if(k>=0&&k<rows.length)[rows[j],rows[k]]=[rows[k],rows[j]];render(s)});
   $('#crSaveOrder')?.addEventListener('click',async()=>{try{const d=s.planDraft;await send(s,'saveOrder',{grade:d.grade,assessment:d.assessment,days:d.orderDays,baseRevision:s.scheduleRevision});await fetchData(s);s.message='Ordem padrão salva para esta série e modalidade.';render(s)}catch(e){err(s,e)}});
   $('#crSavePlan')?.addEventListener('click',async()=>{try{const d=s.planDraft,dates=slots(d);if(!d.start||!d.end||d.end<d.start||d.orderDays.some((day,i)=>day.length&&!dates[i]))throw Error('Defina um período com dias suficientes para todas as disciplinas.');const items=d.orderDays.flatMap((day,i)=>day.map(subject=>({date:dates[i],subject})));const result=await send(s,'savePlan',{plan:{...d,items},baseRevision:s.scheduleRevision});s.planId=result.planId;s.planDraft=null;await fetchData(s);s.message='Cronograma e ordem das provas salvos.';render(s)}catch(e){err(s,e)}});
   s.host.querySelectorAll('[data-review]').forEach(btn=>btn.onclick=async()=>{
    const {review,author,doc,revision}=btn.dataset;
    const note=review==='devolvido'?prompt('Orientações para o professor corrigir o roteiro:'):'';
    if(review==='devolvido'&&note===null)return;
    if(review==='aprovado'&&!confirm('Aprovar este roteiro para a organização destinada às famílias?'))return;
    try{await send(s,'review',{authorId:author,documentId:doc,revision:Number(revision),status:review,reviewNote:note});
     s.message='Situação do roteiro atualizada.';await fetchData(s);render(s)}catch(e){err(s,e)}
   });
   $('#crPreviewPrev')?.addEventListener('click',()=>{s.previewIndex=(s.previewIndex||0)-1;showPreviewPage(s)});
   $('#crPreviewNext')?.addEventListener('click',()=>{s.previewIndex=(s.previewIndex||0)+1;showPreviewPage(s)});
   $('#crDownloadPreview')?.addEventListener('click',()=>downloadPreview(s));
   $('#crPngPage')?.addEventListener('change',e=>{s.pngPage=Math.max(1,Math.min(100,Number(e.target.value)||1))});
   $('#crExportPNG')?.addEventListener('click',()=>exportFile(s,'png'));
   $('#crExportPDF')?.addEventListener('click',()=>exportFile(s,'pdf'));
  }
 }
 function wrap(ctx,text,maxWidth){
  const lines=[];for(const par of String(text||'').split(/\r?\n/)){
   let cur='';for(const w of par.split(/\s+/).filter(Boolean)){
    const candidate=cur?cur+' '+w:w;
    if(ctx.measureText(candidate).width>maxWidth&&cur){lines.push(cur);cur=w;}else cur=candidate;
   }
   lines.push(cur);
  }return lines;
 }
 function makePages(s){
  const W=1190,H=1684,M=52,R=W-M,U=W-M*2,G=20,C=(U-G)/2,BOTTOM=H-104,pages=[];
  // Paleta clara institucional de app-experience.css, independente do modo escuro.
  const blue='#173d62',navy='#0c223c',gold='#dabb76',cream='#fffdf8',rule='#e3e9ef',ink='#233348',muted='#66768a',paleBlue='#eef3f9';
  const assessmentNames={AP2:'AVALIAÇÃO PARCIAL 2 — AP2',AD:'AVALIAÇÃO DIAGNÓSTICA — AD',AR:'AVALIAÇÃO DE RECOMPOSIÇÃO — AR',AP1:'AVALIAÇÃO PARCIAL 1 — AP1','RECUPERAÇÃO':'AVALIAÇÃO DE RECUPERAÇÃO'};
  const entries=(s.composite||[]).filter(x=>x.date||(s.preview&&x.day)).slice().sort((a,b)=>a.grade.localeCompare(b.grade,'pt-BR')||(s.preview&&a.day&&b.day?a.day-b.day||(a.order||0)-(b.order||0):byDate(a,b)));
  const groupKey=r=>[r.grade,r.assessment,r.stage].join('|'),dayKey=r=>r.date||('day-'+r.day);
  const dateLabel=r=>r.date?fmt(r.date):'A definir';
  const sets=new Map();
  for(const row of entries){const key=groupKey(row);if(!sets.has(key))sets.set(key,[]);sets.get(key).push(row)}
  if(!sets.size)sets.set('empty',[]);
  let ctx,y,meta,continuation=false;
  const font=(size,bold=false)=>{ctx.font=(bold?'bold ':'')+size+'px Arial'};
  const txt=(str,x,baseline,size=20,bold=false,color=ink)=>{font(size,bold);ctx.fillStyle=color;ctx.fillText(String(str??''),x,baseline)};
  const rect=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)};
  const center=(str,x,baseline,size=20,bold=false,color=ink)=>{font(size,bold);txt(str,x-ctx.measureText(String(str??'')).width/2,baseline,size,bold,color)};
  const lines=(str,width,size=20,bold=false)=>{font(size,bold);const result=[];for(const row of wrap(ctx,String(str??''),width)){if(ctx.measureText(row).width<=width){result.push(row);continue}let run='';for(const ch of row){if(run&&ctx.measureText(run+ch).width>width){result.push(run);run=ch}else run+=ch}if(run)result.push(run)}return result};
  const page=()=>{
   const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;ctx=canvas.getContext('2d');pages.push(canvas);
   rect(0,0,W,H,'#ffffff');rect(0,0,W,10,navy);rect(0,10,W,4,gold);
   const logo=s.brandLogo,logoBox={x:M,y:22,w:125,h:132},mid=W/2;
   // Reserva simétrica dos dois lados: o brasão à esquerda nunca desloca o eixo central do título.
   const headerWidth=U-2*(logo?logoBox.w+20:0);
   if(logo){
    const lw=logo.naturalWidth||logo.width,lh=logo.naturalHeight||logo.height;
    if(lw>0&&lh>0){
     const factor=Math.min(logoBox.w/lw,logoBox.h/lh),dw=lw*factor,dh=lh*factor;
     ctx.drawImage(logo,logoBox.x+(logoBox.w-dw)/2,logoBox.y+(logoBox.h-dh)/2,dw,dh);
    }
   }
   center('COLÉGIO CORA CORALINA',mid,40,21,true,blue);
   const title=assessmentNames[meta.assessment]||String(meta.assessment||'ROTEIRO DAS AVALIAÇÕES').toUpperCase();
   let titleSize=44;font(titleSize,true);while(titleSize>20&&ctx.measureText(title).width>headerWidth){titleSize--;font(titleSize,true)}
   center(title,mid,84,titleSize,true,navy);
   center([meta.grade?.toUpperCase(),s.year,meta.stage?meta.stage+'ª ETAPA':''].filter(Boolean).join('  ·  '),mid,118,26,true,blue);
   if(meta.start||meta.end)center('PERÍODO: '+fmt(meta.start)+' A '+fmt(meta.end),mid,145,19,false,muted);
   rect(M,163,U,3,gold);
   y=185;
   if(continuation){center('ROTEIRO DE ESTUDOS · CONTINUAÇÃO',W/2,y+14,16,true,muted);y+=28}
  };
  const next=()=>{continuation=true;page()};
  const ensure=h=>{if(y+h>BOTTOM)next()};
  const groupsFor=rows=>{const groups=new Map();for(const row of rows){const key=dayKey(row);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row)}return [...groups.values()]};
  function summary(groups){
   const tableW=Math.round(U*.78),tableX=(W-tableW)/2,dateW=Math.round(tableW*.29),headH=30;
   const tableTitle=()=>{center('DATA / DISCIPLINAS',W/2,y+18,18,true,navy);y+=25;rect(tableX,y,tableW,headH,gold);center('DATA',tableX+dateW/2,y+21,17,true,navy);center('DISCIPLINAS',tableX+dateW+(tableW-dateW)/2,y+21,17,true,navy);y+=headH;};
   tableTitle();
   for(let n=0;n<groups.length;n++){
    const group=groups[n],first=group[0],subjects=lines(group.map(r=>r.subject).join('  ·  '),tableW-dateW-22,17,true),height=Math.max(38,subjects.length*20+10);
    if(y+height>BOTTOM){next();tableTitle()}
    rect(tableX,y,tableW,height,n%2?'#fffdf8':'#f5ecd6');rect(tableX+dateW,y,1,height,'#dfcca3');
    const dateCenter=tableX+dateW/2,subjectCenter=tableX+dateW+(tableW-dateW)/2;
    center(dateLabel(first),dateCenter,y+(first.date?15:height/2+5),16,true,navy);
    if(first.date)center(weekday(first.date),dateCenter,y+31,13,false,muted);
    subjects.forEach((line,k)=>center(line,subjectCenter,y+(height-subjects.length*20)/2+16+k*20,17,true,ink));
    rect(tableX,y+height-1,tableW,1,'#dfcca3');y+=height;
   }
   y+=16;
  }
  const bodyLines=(row,width)=>{
   const data=[];const add=(value,size=19,bold=false,color=ink)=>{if(!value)return;for(const line of lines(value,width-22,size,bold))data.push({text:line,size,bold,color,h:size+5})};
   const doc=row.roteiro;
   if(doc?.sourceText)add(doc.sourceText);
   else if(doc?.blocks?.length){for(const b of doc.blocks){for(const [label,value] of [['Livro',b.book],['Unidade',b.unit],['Capítulo',b.chapter],['Temas',b.theme],['Páginas',b.pages]])if(value)add(label+': '+value)}}
   else if(row.template){add('MODELO CANVA · REVISAR',16,true,'#946227');add(row.template.rawText)}
   else if(row.legacy){add('REFERÊNCIA 2026 · REVISAR',16,true,'#946227');add(row.legacy.legacyText)}
   else{add('CONTEÚDO A INSERIR',17,true,muted);add('Livro / Unidade: __________________',17,false,muted);add('Capítulo / Temas: __________________',17,false,muted);add('Páginas: _________________________',17,false,muted)}
   if(doc?.instructions)add('Orientações: '+doc.instructions);
   if(row.condition!=='aprovado'&&doc)add('Aguardando aprovação',16,true,'#946227');
   return data;
  };
  function dayHeading(group,continued=false){
   const first=group[0],left=first.date?dateLabel(first)+' · '+weekday(first.date):'Data a definir';
   const subjectLines=lines(group.map(r=>r.subject).join(' · '),U-340,16,true),h=Math.max(43,subjectLines.length*20+12);
   rect(M,y,U,h,'#eef3f9');rect(M,y,5,h,blue);rect(M,y+h-1,U,1,gold);
   txt(left+(continued?' (cont.)':''),M+12,y+24,17,true,blue);
   subjectLines.forEach((line,k)=>txt(line,M+335,y+20+k*20,16,true,blue));y+=h+7;
  }
  function pair(group,rows,fullWidth=false){
   const widths=rows.map(()=>fullWidth?U:C);
   const cols=rows.map((row,k)=>({row,width:widths[k],x:M+k*(C+G),items:bodyLines(row,widths[k]),offset:0,started:false}));
   let firstPart=true;
   while(cols.some(c=>!c.started||c.offset<c.items.length)){
    const active=cols.filter(c=>!c.started||c.offset<c.items.length);
    const heads=active.map(c=>lines(c.row.subject+(c.started?' (cont.)':''),c.width-22,22,true));
    const titleHeight=Math.max(...heads.map(a=>a.length*26))+12;
    if(y+titleHeight+32>BOTTOM){next();dayHeading(group,true);continue}
    const available=BOTTOM-y-titleHeight-10;
    const segments=active.map((c,k)=>{let h=0,end=c.offset;while(end<c.items.length&&h+c.items[end].h<=available){h+=c.items[end].h;end++}return {c,head:heads[k],start:c.offset,end,h}});
    if(segments.some(a=>a.end===a.start&&a.c.offset<a.c.items.length)){next();dayHeading(group,true);continue}
    const blockHeight=titleHeight+Math.max(28,...segments.map(a=>a.h))+10;
    for(const a of segments){
     const {c,head,start,end}=a;rect(c.x,y,c.width,blockHeight,cream);rect(c.x,y,c.width,3,gold);rect(c.x,y+blockHeight-1,c.width,1,rule);
     head.forEach((str,k)=>txt(str,c.x+10,y+27+k*26,22,true,blue));
     let yy=y+titleHeight+3;
     for(const item of c.items.slice(start,end)){txt(item.text,c.x+10,yy+item.size,item.size,item.bold,item.color);yy+=item.h}
     c.started=true;c.offset=end;
    }
    y+=blockHeight+9;
    if(cols.some(c=>c.offset<c.items.length)){next();dayHeading(group,true)}
    firstPart=false;
   }
  }
  for(const rows of sets.values()){
   const plan=s.outputPlan||{},first=rows[0]||{};
   meta={grade:plan.grade||first.grade,assessment:plan.assessment||first.assessment,stage:plan.stage||first.stage,start:plan.start||rows.find(r=>r.date)?.date,end:plan.end||[...rows].reverse().find(r=>r.date)?.date};
   continuation=false;page();
   if(!rows.length){txt('Nenhuma avaliação programada.',M,y+28,24,true,blue);continue}
   const groups=groupsFor(rows);summary(groups);
   for(const group of groups){
    const firstPair=group.slice(0,2);
    const headH=Math.max(43,lines(group.map(r=>r.subject).join(' · '),U-340,16,true).length*20+12);
    const minimum=headH+7+Math.max(...firstPair.map(r=>lines(r.subject,(firstPair.length===1?U:C)-22,22,true).length*26))+55;
    ensure(minimum);dayHeading(group);
    for(let k=0;k<group.length;k+=2){const pairRows=group.slice(k,k+2);
     const need=Math.max(...pairRows.map(r=>lines(r.subject,(pairRows.length===1?U:C)-22,22,true).length*26))+55;
     if(y+need>BOTTOM){next();dayHeading(group,true)}
     pair(group,pairRows,pairRows.length===1);
    }
    y+=5;
   }
  }
  for(let n=0;n<pages.length;n++){
   ctx=pages[n].getContext('2d');
   if(s.preview){rect(M,H-100,U,23,'#fff2dd');center('PRÉVIA PARA CONFERÊNCIA · NÃO DISTRIBUIR',W/2,H-83,14,true,'#925b27')}
   rect(0,H-72,W,72,navy);rect(0,H-72,W,3,gold);
   center('COLÉGIO CORA CORALINA',W/2,H-50,15,true,gold);
   center('(85) 99866-0085  ·  @COLEGIO_CORA_CORALINA',W/2,H-30,16,true,'#ffffff');
   center('PÁGINA '+(n+1)+' / '+pages.length,W/2,H-10,12,false,'#e3e9ef');
  }
  return pages;
 }
 function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),40000)}
 async function exportFile(s,kind){
  const record=selectedReview(s);
  if(!record?.ready||s.planDraft){s.message='Aguarde o OK de todos os professores na versão atual.';render(s);return}
  try{
   const final=await send(s,'finalTeamReview',{planId:s.planId,version:record.version}),plan=final.plan,base='Cora_Roteiro_'+safeFileName(plan.grade+'_'+plan.assessment+'_'+plan.stage+'_etapa_'+s.year);
   const brandLogo=await loadBrandLogo(),list=makePages({...s,composite:final.rows,outputPlan:plan,brandLogo,preview:false});
   if(kind==='pdf'){
    if(!window.CoraPDF?.fromCanvases)throw Error('Gerador PDF indisponível. Atualize o aplicativo.');
    download(window.CoraPDF.fromCanvases(list,{title:'Roteiros de Avaliações Cora '+s.year}),base+'.pdf');
    s.message='PDF com '+list.length+' página(s) preparado.';render(s);
   }else{
    const index=Math.max(0,Math.min(list.length-1,Number(s.pngPage||1)-1));
    list[index].toBlob(blob=>{if(blob)download(blob,base+'_pagina_'+(index+1)+'.png');else{s.message='Não foi possível gerar PNG.';render(s)}},'image/png');
    s.pngPage=index+1;
    s.message='PNG da página '+(index+1)+'/'+list.length+' gerado. O PDF reúne todas as páginas.';
    render(s);
   }
  }catch(e){s.message=e.message;render(s)}
 }
 async function mount({role,host,year,api:callApi}={}){
  if(!host||typeof callApi!=='function')return;
  if(inst.get(host)?.year===year&&inst.get(host)?.loaded)return;
  if(inst.get(host)?.timer)clearInterval(inst.get(host).timer);
  const s={role,host,year,api:callApi,grade:'',subject:'',stage:1,assessment:'AP2',message:'',loaded:false,
   assignments:[],documents:[],schedule:[],composite:[],people:[],templates:[],teacherLinks:[],editorSourceText:null};inst.set(host,s);
  host.innerHTML='<div class="cr-loading">Carregando roteiros e vínculos pedagógicos...</div>';
  try{await fetchData(s);restore(s);render(s);if(role==='gestao'){s.timer=setInterval(async()=>{if(!host.isConnected){clearInterval(s.timer);return;}if(s.planDraft||document.hidden||s.refreshing)return;s.refreshing=true;try{await fetchData(s);render(s)}catch{}finally{s.refreshing=false}},30000);}else{s.timer=setInterval(async()=>{if(!host.isConnected){clearInterval(s.timer);return;}if(document.hidden||s.refreshing)return;const panel=host.querySelector('.cr-team-review');if(panel?.contains(document.activeElement)||panel?.querySelector('details[open]')||host.querySelector('#crEditorForm')?.contains(document.activeElement))return;s.refreshing=true;try{const answer=await api(s,undefined);const next=answer.teamReviews||[];if(JSON.stringify(next)!==JSON.stringify(s.teamReviews||[])){readPartForm(s);s.teamReviews=next;render(s)}}catch{}finally{s.refreshing=false}},30000);}}catch(e){host.innerHTML='<div class="cr-error">Não foi possível acessar os roteiros: '+esc(e.message)+
   '<p>Confirme seu login individual e atualize a página.</p></div>'}
 }
 window.CoraRoteiros={mount,makePages,compositionKey:idFor,progressData,annualProgress,planDays,dayChoices,chooseDaySubject,previewInput,loadBrandLogo};
})();