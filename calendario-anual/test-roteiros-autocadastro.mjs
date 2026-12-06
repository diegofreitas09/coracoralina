import assert from 'node:assert/strict';
import {mock} from 'node:test';
const data=new Map();
const teacher={id:'test-teacher',name:'Docente Teste',email:'docente@example.test',profile:'Professor',segments:['Ensino Fundamental II'],status:'Ativo'};
mock.module('@netlify/blobs',{namedExports:{getStore:()=>({get:async key=>structuredClone(data.get(key)||null),setJSON:async(key,value)=>data.set(key,structuredClone(value))})}});
const testRoster=[teacher];
mock.module('../netlify/functions/lib/cora-team-auth.mjs',{namedExports:{listEmployees:async()=>({members:testRoster})}});
const {roteiroAction,departedTeacherIds}=await import('../netlify/functions/lib/cora-roteiros.mjs');
const call=(body,role='equipe',year=2027)=>{
 const url=new URL('https://escola.test/calendario-anual/api?action=roteiros&year='+year);
 return roteiroAction({role,member:role==='equipe'?teacher:null,url,request:new Request(url,{method:body?'POST':'GET',headers:{'x-cora-request':'portal'},...(body?{body:JSON.stringify(body)}:{})})});
};
assert.equal((await call({operation:'selfAssign',items:[{grade:'6º ano',subject:'INEXISTENTE'}]})).status,400);
assert.equal((await call({operation:'selfAssign',items:[{grade:'6º ano',subject:'GRAMÁTICA'},{grade:'1ª série',subject:'ARTE'}]})).ok,true);
let catalog=await call();
assert.equal(catalog.assignments.length,2);
assert.ok(catalog.templates.length>0);
assert.ok(catalog.templates.every(t=>t.subject==='GRAMÁTICA'||t.subject==='ARTE'));
assert.equal(catalog.documents.length,0,'Referência antiga não é envio no ano novo');
const model=catalog.templates.find(t=>t.grade==='6º ano'&&t.stage===1&&t.assessment==='AP2');
const submitted=await call({operation:'save',document:{...model,blocks:[{}],sourceText:model.rawText,confirmed:true,status:'enviado'}});
assert.equal(submitted.ok,true);
assert.equal(submitted.document.year,2027);
assert.equal(submitted.document.authorId,teacher.id);
assert.equal(submitted.document.sourceYear,2026);
assert.ok(submitted.document.sourcePage>0);
const sent=await call(undefined,'gestao');
assert.equal(sent.documents[0].status,'enviado');
const schedule=[{date:'2027-03-02',grade:'6º ano',subject:'MATEMÁTICA',assessment:'AP2',stage:1},{date:'2027-03-02',grade:'6º ano',subject:'GRAMÁTICA',assessment:'AP2',stage:1}];
assert.equal((await call({operation:'schedule',items:schedule},'gestao')).ok,true);
assert.equal((await call(undefined,'gestao')).composite[0].subject,'MATEMÁTICA','Respeitar ordem escolhida pela Gestão, não ordem alfabética');
assert.equal((await call({operation:'review',authorId:teacher.id,documentId:submitted.document.id,revision:submitted.document.revision,status:'aprovado'},'gestao')).ok,true);
assert.equal((await call(undefined,'gestao')).composite[1].condition,'aprovado');
assert.equal((await call({operation:'selfAssign',items:[{grade:'6º ano',subject:'GRAMÁTICA'}]},'equipe',2028)).ok,true);
catalog=await call(undefined,'equipe',2028);
assert.equal(catalog.templates.find(t=>t.grade==='6º ano'&&t.stage===1&&t.assessment==='AP2').sourceYear,2027);
assert.equal(catalog.documents.length,0);
console.log('PASSOU: autocadastro, isolamento por conta/ano, modelo anterior, envio identificado, recebimento, ordenação e aprovação; armazenamento simulado.');
const multi={operation:'selfAssign',segments:['Ensino Fundamental II','Ensino Médio'],items:[{grade:'7º ano',subject:'CIÊNCIAS'},{grade:'8º ano',subject:'CIÊNCIAS'},{grade:'1ª série',subject:'BIOLOGIA'},{grade:'3ª série',subject:'BIOLOGIA'}]};
assert.equal((await call(multi)).ok,true);
const multiSaved=await call();
assert.deepEqual(multiSaved.profileSegments,multi.segments);
assert.equal(multiSaved.assignments.length,4);
assert.ok(multiSaved.templates.every(x=>multi.items.some(a=>a.grade===x.grade&&a.subject===x.subject)));
assert.equal((await call({...multi,segments:['Ensino Fundamental II']})).status,400);
assert.equal((await call({...multi,items:[{grade:'7º ano',subject:'BIOLOGIA'}]})).status,400);
assert.equal(multiSaved.types.segments['Ensino Médio'].length,3);
assert.equal(multiSaved.types.segments['Ensino Fundamental II'].length,4);
console.log('PASSOU: dois segmentos, múltiplas turmas, disciplinas distintas e rejeição de combinação incompatível.');
// Gestão cria grupos independentes, mantém cronogramas antigos e protege edições concorrentes.
await call({operation:'selfAssign',segments:['Ensino Fundamental II'],items:[{grade:'6º ano',subject:'GRAMÁTICA'},{grade:'6º ano',subject:'MATEMÁTICA'}]},'equipe',2029);
const plan={grade:'6º ano',assessment:'AD',stage:4,start:'2029-11-19',end:'2029-11-23',items:[{date:'2029-11-19',subject:'MATEMÁTICA'},{date:'2029-11-19',subject:'GRAMÁTICA'}]};
assert.equal((await call({operation:'savePlan',plan},'equipe',2029)).status,403);
assert.equal((await call({operation:'savePlan',plan:{...plan,end:'2029-11-18'}},'gestao',2029)).status,400);
assert.equal((await call({operation:'savePlan',plan:{...plan,items:[{date:'2029-11-24',subject:'GRAMÁTICA'}]}},'gestao',2029)).status,400);
const created=await call({operation:'savePlan',plan,baseRevision:''},'gestao',2029);
assert.equal(created.ok,true);
let manager=await call(undefined,'gestao',2029);
assert.equal(manager.plans.length,1);
assert.equal(manager.composite[0].subject,'MATEMÁTICA');
assert.equal(manager.composite[0].planId,created.planId);
assert.equal((await call({operation:'savePlan',plan:{...plan,id:created.planId},baseRevision:''},'gestao',2029)).status,409);
const second={...plan,grade:'7º ano',items:[{date:'2029-11-20',subject:'CIÊNCIAS'}]};
assert.equal((await call({operation:'savePlan',plan:second,baseRevision:manager.scheduleRevision},'gestao',2029)).ok,true);
manager=await call(undefined,'gestao',2029);
assert.equal(manager.plans.length,2);
assert.equal(manager.schedule.length,3,'Um roteiro não pode apagar o de outra série');
import fs from 'node:fs';
import vm from 'node:vm';
const window={},written=[],drawn=[],fills=[];
const ctx={fillRect(x,y,w,h){fills.push({x,y,w,h,color:this.fillStyle})},drawImage(img,x,y,w,h){drawn.push({img,x,y,w,h})},fillText(text,x,y){written.push({text,x,y,font:this.font})},measureText(t){return {width:String(t).length*10}}};
const document={hidden:false,createElement:()=>({getContext:()=>ctx})};
vm.runInNewContext(fs.readFileSync(new URL('./roteiros-integrados.js',import.meta.url),'utf8'),{window,document,console,Image:class {naturalWidth=286;naturalHeight=358;set src(v){this.source=v;this.onload()}},setInterval:()=>1,clearInterval(){}});
const ui={...manager,planId:created.planId};
let progress=window.CoraRoteiros.progressData(ui);
assert.equal(progress.teachers,1,'Contar professor uma vez mesmo com duas disciplinas pendentes');
assert.equal(progress.pending.length,2);
assert.equal(progress.unassigned.length,0);
const source='Conteúdo de estudo revisado e confirmado para o roteiro da avaliação.';
for(const subject of ['MATEMÁTICA','GRAMÁTICA']){
 const result=await call({operation:'save',document:{grade:'6º ano',subject,stage:4,assessment:'AD',blocks:[{}],sourceText:source,confirmed:true,status:'enviado'}},'equipe',2029);
 assert.equal(result.ok,true);
 if(subject==='MATEMÁTICA'){
  const before=await call(undefined,'gestao',2029);
  assert.equal(window.CoraRoteiros.progressData({...before,planId:created.planId}).pending.length,1);
 }
 await call({operation:'review',authorId:teacher.id,documentId:result.document.id,revision:result.document.revision,status:'aprovado'},'gestao',2029);
}
manager=await call(undefined,'gestao',2029);progress=window.CoraRoteiros.progressData({...manager,planId:created.planId});
assert.equal(progress.pending.length,0);assert.equal(progress.rows.every(r=>r.condition==='aprovado'),true);
const otherId=manager.plans.find(p=>p.id!==created.planId).id;
assert.equal(window.CoraRoteiros.progressData({...manager,planId:otherId}).unassigned.length,1);
window.CoraRoteiros.makePages({year:2029,outputPlan:manager.plans.find(p=>p.id===created.planId),composite:progress.rows});
assert.ok(written.some(x=>x.text==='DATA / DISCIPLINAS'));
assert.ok(written.some(x=>x.text.includes('PERÍODO: 19/11/2029 A 23/11/2029')));
assert.ok(!written.some(x=>x.text.includes('7º ANO')),'Exportação selecionada não inclui outra série');
const host={innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[]};
await window.CoraRoteiros.mount({role:'gestao',host,year:2029,api:async()=>manager});
assert.ok(host.innerHTML.includes('Criar novo roteiro'));
assert.ok(host.innerHTML.includes('Professores com envio pendente'));
assert.ok(!host.innerHTML.includes('crSaveAssignments'));
console.log('PASSOU: criação por período, cronogramas independentes, concorrência, dashboard por professor, pendências sem vínculo, aprovação e exportação exclusiva por série.');

await call({operation:'selfAssign',items:[{grade:'6º ano',subject:'GEOGRAFIA'},{grade:'7º ano',subject:'GEOGRAFIA'}]},'equipe',2027);
const migration=await call(undefined,'equipe',2027);
assert.ok(migration.templates.some(t=>t.grade==='6º ano'&&t.subject==='GEOGRAFIA'&&t.stage===3&&t.assessment==='AP2'&&t.sourceType==='planilha-historica'));
const query=new URL('https://escola.test/calendario-anual/api?action=roteiros&year=2027&mode=template&grade=6%C2%BA+ano&subject=GEOGRAFIA&stage=3&assessment=AP2');
const historical=await roteiroAction({role:'equipe',member:teacher,url:query,request:new Request(query)});
assert.equal(historical.model.sourceYear,2026);
const annual=window.CoraRoteiros.annualProgress(await call(undefined,'gestao',2027));
assert.equal(annual.registered,1);
assert.equal(annual.expected,16);
assert.equal(annual.pending,16);
assert.ok(!migration.documents.some(d=>d.subject==='GEOGRAFIA'));
console.log('PASSOU: migração de referência, cadastro e painel anual.');

const vacancies=(await call(undefined,'gestao',2027)).vacancies;
assert.equal(vacancies.length,12);
assert.equal(vacancies.some(x=>x.subject==='QUÍMICA'),false);
for(const g of ['9º ano','1ª série','2ª série','3ª série']){
 for(const subject of ['FÍSICA','QUÍMICA','BIOLOGIA'])assert.ok(migration.types.subjectsByGrade[g].includes(subject));
 assert.ok(!migration.types.subjectsByGrade[g].includes('CIÊNCIAS'));
}
for(const g of ['6º ano','7º ano','8º ano']){
 assert.ok(migration.types.subjectsByGrade[g].includes('CIÊNCIAS'));
 assert.ok(!migration.types.subjectsByGrade[g].includes('FÍSICA'));
 assert.ok(migration.types.subjectsByGrade[g].includes('EDUCAÇÃO FÍSICA'));
}
const former=[{id:'m',name:'Mônica Silva',profile:'Professor'},{id:'g',name:'Mariana Santos',profile:'Professor'},{id:'e',name:'Emanuel Thiago Sousa',profile:'Professor'},{id:'other',name:'Emanuel José',profile:'Professor'}];
assert.deepEqual([...departedTeacherIds(former)].sort(),['e','g','m']);
assert.ok(!departedTeacherIds([...former,{id:'another',name:'Mônica Outra',profile:'Professor'}]).has('m'));
await call({operation:'selfAssign',items:[{grade:'6º ano',subject:'GRAMÁTICA'},{grade:'9º ano',subject:'FÍSICA'}]},'equipe',2027);
assert.equal((await call(undefined,'gestao',2027)).vacancies.length,11);
const original=(await call()).documents.find(d=>d.id===submitted.document.id);
const edit={...original,sourceText:'Novo conteúdo de Gramática revisado para o ano de 2027.',confirmed:true,status:'enviado'};
assert.equal((await call({operation:'save',document:edit})).status,409);
const reopened=await call({operation:'save',document:{...edit,reopenApproved:true}});
assert.equal(reopened.ok,true);
assert.equal(reopened.document.status,'enviado');
assert.equal(reopened.document.revision,original.revision+1);
assert.equal(reopened.document.reviewedAt,'');
assert.equal((await call(undefined,'gestao',2027)).documents.find(d=>d.id===original.id).status,'enviado');
console.log('PASSOU: catálogo por série, vagas, nomes de desligados não ambíguos e reenvio de roteiro aprovado.');

// Seleção múltipla com exclusividade entre dias; prévia antes de salvar ou receber envios.
const uiRules=window.CoraRoteiros;
const orderDays=[[],[],[],[]];
assert.equal(uiRules.chooseDaySubject(orderDays,0,'GRAMÁTICA',true),true);
assert.equal(uiRules.chooseDaySubject(orderDays,0,'MATEMÁTICA',true),true);
assert.equal(JSON.stringify(orderDays[0]),JSON.stringify(['GRAMÁTICA','MATEMÁTICA']));
assert.equal(uiRules.dayChoices(['GRAMÁTICA','MATEMÁTICA','HISTÓRIA'],orderDays,1).includes('MATEMÁTICA'),false);
assert.equal(uiRules.chooseDaySubject(orderDays,1,'MATEMÁTICA',true),false);
assert.equal(uiRules.chooseDaySubject(orderDays,0,'MATEMÁTICA',false),true);
assert.equal(uiRules.chooseDaySubject(orderDays,1,'MATEMÁTICA',true),true);
const draftPreview=uiRules.previewInput({year:2027,documents:[],composite:[],planDraft:{grade:'6º ano',assessment:'AP2',stage:1,start:'2027-03-01',end:'2027-03-05',orderDays}});
assert.equal(draftPreview.rows.length,2);assert.equal(draftPreview.rows[0].date,'2027-03-01');assert.equal(draftPreview.rows[1].date,'2027-03-02');assert.equal(draftPreview.rows[0].condition,'sem-roteiro');
written.length=0;
const previewPages=uiRules.makePages({year:2027,outputPlan:draftPreview.plan,composite:draftPreview.rows,preview:true});
assert.ok(previewPages.length>0);assert.ok(written.some(x=>x.text.includes('CONTEÚDO A INSERIR')));assert.ok(written.some(x=>x.text.includes('PRÉVIA PARA CONFERÊNCIA')));assert.ok(written.some(x=>x.text.includes('01/03/2027')));assert.ok(written.some(x=>x.text.includes('02/03/2027')));
console.log('PASSOU: exclusividade por dia, seleção múltipla e prévia PDF antes do envio.');

// Layout compacto: título por extenso, tabela, pares de colunas e contatos do Canva.
written.length=0;
const layoutDays=[['INTERPRETAÇÃO','PRODUÇÃO TEXTUAL'],['HISTÓRIA','GRAMÁTICA'],['CIÊNCIAS','GEOGRAFIA'],['INGLÊS','FILOSOFIA'],['MATEMÁTICA']];
const layoutInput=uiRules.previewInput({year:2027,documents:[],composite:[],planDraft:{grade:'6º ano',assessment:'AP2',stage:1,start:'2027-03-01',end:'2027-03-05',orderDays:layoutDays}});
const layoutPages=uiRules.makePages({year:2027,outputPlan:layoutInput.plan,composite:layoutInput.rows,preview:true});
assert.equal(layoutPages.length,1,'Nove disciplinas sem conteúdo devem caber em uma página');
assert.ok(written.some(x=>x.text==='AVALIAÇÃO PARCIAL 2 — AP2'));
assert.equal(written.filter(x=>x.text.includes('6º ANO')).length,1);
assert.ok(written.some(x=>x.text.includes('@COLEGIO_CORA_CORALINA')));
assert.ok(written.some(x=>x.text==='INTERPRETAÇÃO'&&x.x<595));assert.ok(written.some(x=>x.text==='PRODUÇÃO TEXTUAL'&&x.x>595));
written.length=0;
const longText=Array.from({length:240},(_,i)=>'Linha de conteúdo '+i+' com orientações e páginas.').join('\n');
const longRows=layoutInput.rows.map((row,i)=>i===0?{...row,roteiro:{sourceText:longText},condition:'aprovado'}:row);
const longPages=uiRules.makePages({year:2027,outputPlan:layoutInput.plan,composite:longRows,preview:true});
assert.ok(longPages.length>1);assert.ok(written.some(x=>x.text.includes('Linha de conteúdo 239')),'Não cortar conteúdo longo');
console.log('PASSOU: PDF compacto, rodapé oficial, colunas e paginação sem truncamento.');

// O mesmo brasão incorporado no portal deve ser carregado antes de prévia e exportação.
vm.runInNewContext(fs.readFileSync(new URL('./school-brand.js',import.meta.url),'utf8'),{window});
assert.ok(window.CORA_SCHOOL_LOGO.startsWith('data:image/jpeg;base64,'));
const brandLogo=await uiRules.loadBrandLogo();assert.equal(brandLogo.source,window.CORA_SCHOOL_LOGO);
assert.equal(await uiRules.loadBrandLogo(),brandLogo,'Reutilizar imagem carregada');
drawn.length=0;fills.length=0;
const brandedPages=uiRules.makePages({year:2027,outputPlan:layoutInput.plan,composite:layoutInput.rows,preview:true,brandLogo});
assert.equal(brandedPages.length,1);assert.equal(drawn.length,brandedPages.length);
assert.equal(drawn[0].img,brandLogo);assert.ok(drawn[0].x<200&&drawn[0].y<150);
assert.ok(Math.abs(drawn[0].w/drawn[0].h-brandLogo.naturalWidth/brandLogo.naturalHeight)<.001);
for(const color of ['#0c223c','#173d62','#dabb76','#fffdf8'])assert.ok(fills.some(x=>x.color===color),'Paleta oficial '+color);
drawn.length=0;
const brandedLong=uiRules.makePages({year:2027,outputPlan:layoutInput.plan,composite:longRows,brandLogo});
assert.equal(drawn.length,brandedLong.length,'Logo também nas páginas adicionais e versão definitiva');
console.log('PASSOU: brasão institucional, proporção, paleta oficial e PDF de uma página.');

// Informativo centralizado, logo sem cartão e modalidades completas.
for(const [assessment,expected] of [['AP2','AVALIAÇÃO PARCIAL 2 — AP2'],['AD','AVALIAÇÃO DIAGNÓSTICA — AD'],['AR','AVALIAÇÃO DE RECOMPOSIÇÃO — AR'],['RECUPERAÇÃO','AVALIAÇÃO DE RECUPERAÇÃO']]){
 written.length=0;fills.length=0;drawn.length=0;
 const rows=layoutInput.rows.map(r=>({...r,assessment}));
 uiRules.makePages({year:2027,outputPlan:{...layoutInput.plan,assessment},composite:rows,preview:true,brandLogo});
 assert.ok(written.some(x=>x.text===expected));
 const header=fills.find(x=>x.color==='#dabb76'&&x.h===30);assert.ok(header&&header.w<1000&&header.x>100);assert.equal(header.x+header.w/2,595);
 const footer=written.find(x=>x.text.includes('@COLEGIO_CORA_CORALINA'));assert.ok(Math.abs(footer.x+footer.text.length*5-595)<1);
 assert.equal(drawn.length,1);assert.ok(!fills.some(x=>x.color==='#ffffff'&&x.x===52&&x.y===22),'Sem cartão branco atrás do brasão');
}
assert.ok((await call(undefined,'gestao',2027)).types.tests.includes('RECUPERAÇÃO'));
console.log('PASSOU: modalidades, informativo dourado centralizado e rodapé centralizado.');

// Conferência coletiva: todos os professores da série, isolamento e bloqueio da versão alterada.
const secondTeacher={...teacher,id:'second',name:'Segundo Docente',email:'segundo@example.test'},outsider={...teacher,id:'outsider',name:'Outra Série',email:'outra@example.test'};
testRoster.push(secondTeacher,outsider);
const collectiveYear=2031;
const as=(person,body)=>{const url=new URL('https://escola.test/calendario-anual/api?action=roteiros&year='+collectiveYear);return roteiroAction({role:'equipe',member:person,url,request:new Request(url,{method:body?'POST':'GET',headers:{'x-cora-request':'portal'},...(body?{body:JSON.stringify(body)}:{})})})};
const managerCall=body=>call(body,'gestao',collectiveYear);
for(const [person,grade,subject] of [[teacher,'6º ano','GRAMÁTICA'],[secondTeacher,'6º ano','MATEMÁTICA'],[outsider,'7º ano','MATEMÁTICA']])assert.equal((await as(person,{operation:'selfAssign',items:[{grade,subject}]})).ok,true);
const collectivePlan={grade:'6º ano',assessment:'AP2',stage:1,start:'2031-03-03',end:'2031-03-07',items:[{date:'2031-03-03',subject:'GRAMÁTICA'},{date:'2031-03-04',subject:'MATEMÁTICA'}]};
const createdReviewPlan=await managerCall({operation:'savePlan',plan:collectivePlan,baseRevision:''});assert.equal(createdReviewPlan.ok,true);
const planId=createdReviewPlan.planId;
assert.equal((await managerCall({operation:'sendTeamReview',planId})).status,400);
for(const [person,subject] of [[teacher,'GRAMÁTICA'],[secondTeacher,'MATEMÁTICA']]){const sent=await as(person,{operation:'save',document:{grade:'6º ano',subject,assessment:'AP2',stage:1,sourceText:'Conteúdo confirmado para a série.',blocks:[{}],confirmed:true,status:'enviado'}});assert.equal(sent.ok,true);assert.equal((await managerCall({operation:'review',authorId:person.id,documentId:sent.document.id,revision:sent.document.revision,status:'aprovado'})).ok,true)}
const sentTeam=await managerCall({operation:'sendTeamReview',planId});assert.equal(sentTeam.ok,true);const version=sentTeam.review.version;assert.equal(sentTeam.review.responses.length,2);
assert.equal((await as(outsider)).teamReviews.length,0);assert.equal((await as(teacher)).teamReviews[0].rows.length,2);assert.equal((await as(teacher)).teamReviews[0].responses.length,1);
const ok={operation:'respondTeamReview',planId,version,status:'ok',confirmed:true};
assert.equal((await as(outsider,ok)).status,403);assert.equal((await as(teacher,ok)).ok,true);assert.equal((await managerCall({operation:'finalTeamReview',planId,version})).status,409);
assert.equal((await as(secondTeacher,{...ok,status:'ajuste',note:'Conferir páginas'})).ok,true);assert.equal((await managerCall({operation:'finalTeamReview',planId,version})).status,409);
assert.equal((await as(secondTeacher,ok)).ok,true);assert.equal((await managerCall({operation:'finalTeamReview',planId,version})).ok,true);
const managerState=await managerCall();assert.equal(managerState.teamReviews[0].ready,true);assert.equal(managerState.teamReviews[0].responses.filter(p=>p.status==='ok').length,2);
assert.equal((await managerCall({operation:'savePlan',plan:{...collectivePlan,id:planId,items:[{date:'2031-03-05',subject:'GRAMÁTICA'},{date:'2031-03-04',subject:'MATEMÁTICA'}]},baseRevision:managerState.scheduleRevision})).ok,true);
assert.equal((await managerCall({operation:'finalTeamReview',planId,version})).status,409);assert.equal((await managerCall()).teamReviews[0].stale,true);const resent=await managerCall({operation:'sendTeamReview',planId});assert.notEqual(resent.review.version,version);assert.ok(resent.review.responses.every(p=>p.status==='pendente'));
console.log('PASSOU: envio coletivo, retorno nominal, isolamento de série, revisão e bloqueio do PDF definitivo.');

// Um professor que salvou a turma mas ainda não vinculou sua disciplina também é destinatário.
assert.equal((await as(outsider,{operation:'saveGrades',grades:['6º ano','7º ano']})).ok,true);
assert.equal((await managerCall()).teamReviews[0].stale,true);
const thirdVersion=await managerCall({operation:'sendTeamReview',planId});assert.equal(thirdVersion.ok,true);assert.equal(thirdVersion.review.responses.length,3);assert.equal((await as(outsider)).teamReviews[0].version,thirdVersion.review.version);

// Cabeçalho centralizado na página, com brasão à esquerda e reserva simétrica.
for(const [assessment,expected] of [['AP2','AVALIAÇÃO PARCIAL 2 — AP2'],['AD','AVALIAÇÃO DIAGNÓSTICA — AD'],['AR','AVALIAÇÃO DE RECOMPOSIÇÃO — AR'],['RECUPERAÇÃO','AVALIAÇÃO DE RECUPERAÇÃO']]){
 written.length=0;drawn.length=0;
 const headerPages=uiRules.makePages({year:2027,outputPlan:{...layoutInput.plan,assessment},composite:layoutInput.rows.map(row=>({...row,assessment})),preview:true,brandLogo});
 assert.equal(headerPages.length,1);
 const header=written.filter(x=>x.y>=20&&x.y<=145);
 for(const label of ['COLÉGIO CORA CORALINA',expected,'6º ANO  ·  2027  ·  1ª ETAPA','PERÍODO: 01/03/2027 A 05/03/2027']){const item=header.find(x=>x.text===label);assert.ok(item,'Cabeçalho: '+label);assert.equal(item.x+item.text.length*5,595,'Eixo central da página');}
 const title=header.find(x=>x.text===expected);assert.ok(parseInt(title.font.replace('bold ',''),10)>=40,'Título maior e destacado');
 assert.ok(title.x>=drawn[0].x+drawn[0].w+10,'Título sem sobreposição ao brasão');
}
console.log('PASSOU: cabeçalho simétrico, títulos centralizados, brasão e paginação preservados.');

// Conta modelo não participa das atribuições ou aprovações reais.
const demoTeacher={...teacher,id:'demo-diego',name:'Diego Freitas',email:'demo@example.test'};testRoster.push(demoTeacher);
assert.equal((await as(demoTeacher,{operation:'selfAssign',items:[{grade:'6º ano',subject:'ARTE'}]})).ok,true);
assert.equal((await as(demoTeacher)).demoAccount,true);
assert.ok((await as(demoTeacher)).assignments.some(a=>a.subject==='ARTE'));
const withoutDemo=await managerCall();assert.ok(!withoutDemo.assignments.some(a=>a.teacher.id===demoTeacher.id));assert.ok(!withoutDemo.people.some(p=>p.id===demoTeacher.id));assert.equal(withoutDemo.teamReviews[0].responses.length,3);
{
const {reconcileResults2026}=await import('../netlify/functions/lib/cora-results-correction.mjs');
const resultsOriginal={events:[{id:'oficial-2026-12-08-05',date:'2026-12-08',title:'Reunião final e entrega de resultados'},{id:'other',date:'2026-12-08',title:'Feriado'}],notices:[]};
const resultsCorrected=reconcileResults2026(resultsOriginal,2026);assert.equal(resultsCorrected.events.length,2);const resultEvent=resultsCorrected.events.find(e=>e.id==='oficial-2026-12-08-05');assert.equal(resultEvent.date,'2026-12-09');assert.equal(resultEvent.time,'13:00');assert.equal(resultEvent.duration,240);assert.equal(resultsCorrected.notices[0].eventDate,'2026-12-09');assert.equal(reconcileResults2026(resultsCorrected,2026),resultsCorrected);assert.equal(reconcileResults2026(resultsOriginal,2027),resultsOriginal);
console.log('PASSOU: conta de teste isolada, retificação de resultados e aviso persistente.');

}
