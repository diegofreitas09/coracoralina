const el=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text||''});
export function cardDocument(doc,records,year,portalUrl){
 doc.title='Meu Cora · Cartões de acesso';
 doc.documentElement.lang='pt-BR';
 const style=doc.createElement('style');style.textContent=`
 @page{size:A4 landscape;margin:9mm}*{box-sizing:border-box}body{margin:0;color:#102f50;font:10pt Arial,sans-serif}
 .sheet{width:278mm;display:grid;grid-template-columns:repeat(2,139mm);grid-auto-rows:63mm;break-after:page}.sheet:last-child{break-after:auto}
 article{border:0.25mm dashed #596b77;padding:4mm 6mm;break-inside:avoid;overflow-wrap:anywhere}
 header{font-weight:bold;border-bottom:1mm solid #e9be45;padding-bottom:1mm}h2{font-size:13pt;margin:2mm 0 1mm}p{margin:1mm 0}
 code{font:10pt monospace}footer{margin-top:2mm;font-size:8pt}
 `;doc.head.append(style);doc.body.replaceChildren();
 const line=(parent,tag,text)=>{const node=doc.createElement(tag);node.textContent=text;parent.append(node);return node;};
 let sheet;
 records.forEach(({student,password},index)=>{
  if(index%6===0){sheet=doc.createElement('section');sheet.className='sheet';doc.body.append(sheet);}
  const card=doc.createElement('article');sheet.append(card);line(card,'header','Meu Cora · Colégio Cora Coralina');
  line(card,'h2',student.name);line(card,'p',student.className+' · '+year);
  line(card,'p','Login: '+student.email);line(line(card,'p','Senha individual: '),'code',password);
  line(card,'footer','Acesse Família e Aluno em '+portalUrl);
 });
}
export function printCards(records,year){
 if(!records.length)return;
 const page=window.open('','_blank');if(!page)throw Error('Permita a abertura da janela de impressão.');
 page.opener=null;cardDocument(page.document,records,year,location.origin+location.pathname);page.focus();page.print();
}
export function mountBatch(area,students,year,call,session,onIssued){
 const details=el('details'),summary=el('summary','Imprimir acessos em massa'),scope=el('select'),mode=el('select'),generate=el('button','Preparar cartões'),print=el('button','Imprimir cartões preparados'),status=el('p'),errors=el('ul');
 scope.add(new Option('Todas as turmas',''));for(const c of [...new Set(students.map(s=>s.className))].sort())scope.add(new Option(c,c));
 mode.add(new Option('Primeiros acessos e cartões desta sessão','first'));mode.add(new Option('Incluir acessos já emitidos, gerando novas senhas','all'));
 const label=(name,control)=>{const l=el('label',name+' ');l.append(control);return l;};
 for(const b of [generate,print]){b.type='button';b.className='cp-btn';}
 let ready=[];status.setAttribute('role','status');print.disabled=true;
 const clear=()=>{ready=[];errors.replaceChildren();status.textContent='';print.disabled=true;};
 scope.onchange=mode.onchange=clear;
 generate.onclick=async()=>{
  const eligible=students.filter(s=>(!scope.value||s.className===scope.value)&&['ativo','confirmado','rematrícula confirmada'].includes(String(s.status).trim().toLowerCase())).sort((a,b)=>a.className.localeCompare(b.className,'pt-BR',{numeric:true})||a.name.localeCompare(b.name,'pt-BR'));
  const targets=eligible.filter(s=>session.has(s.id)||!s.issued||mode.value==='all');
  const resets=targets.filter(s=>s.issued&&!session.has(s.id)).length;
  if(resets&&!confirm('Redefinir a senha de '+resets+' aluno(s) com acesso já emitido? A senha anterior deixará de funcionar.'))return;
  clear();generate.disabled=scope.disabled=mode.disabled=true;let failed=0;
  try{for(const [index,s] of targets.entries()){
   if(!details.isConnected)break;
   status.textContent='Preparando '+(index+1)+' de '+targets.length+'…';
   try{
    if(!session.has(s.id)){const response=await call({operation:s.issued?'student-password':'student-first-access',studentId:s.id});onIssued(s,response.password);}
    ready.push({student:s,password:session.get(s.id)});
   }catch(e){failed++;errors.append(el('li',s.name+' · '+e.message));}
  }}finally{generate.disabled=scope.disabled=mode.disabled=false;print.disabled=!ready.length;
   status.textContent=ready.length+' cartão(ões) preparado(s) · '+Math.ceil(ready.length/6)+' folha(s) · '+(eligible.length-targets.length)+' já emitido(s) fora do lote · '+failed+' falha(s).';}
 };
 print.onclick=()=>{try{printCards(ready.map(r=>({...r,password:session.get(r.student.id)})).filter(r=>r.password),year);}catch(e){status.textContent=e.message;}};
 details.append(summary,label('Turma',scope),label('Emissão',mode),generate,print,status,errors);area.prepend(details);
}
