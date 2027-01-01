const element=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
export async function showDashboard(api,year,scope){
 const dialog=element('dialog');dialog.style.cssText='width:min(95vw,58rem);max-height:85vh;overflow:auto;border-radius:14px;padding:1.5rem';
 const close=element('button','Fechar'),refresh=element('button','Atualizar'),title=element('h2','Painel de acessos'),status=element('p','Consultando registros…'),profile=element('select'),group=element('select'),search=element('input'),content=element('div');
 const label=(name,input)=>{const node=element('label',name+' ');node.append(input);return node;};
 const groupLabel=label('Turma',group);profile.add(new Option('Alunos','students'));profile.add(new Option('Professores','teachers'));
 if(scope){profile.value=scope;title.textContent=scope==='teachers'?'Acessos dos professores':'Acessos dos alunos';}
 search.type='search';status.setAttribute('role','status');content.style.overflowX='auto';
 dialog.append(close,title,...(scope?[]:[label('Perfil',profile)]),groupLabel,label('Pesquisar nome',search),refresh,status,content);
 document.body.append(dialog);dialog.showModal();close.onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
 let data;const formatter=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Fortaleza',dateStyle:'short',timeStyle:'short'});
 function draw(){
  if(!data)return;
  const student=profile.value==='students';groupLabel.hidden=!student;
  const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const rows=data[profile.value].filter(r=>(!student||!group.value||r.group===group.value)&&norm(r.name).includes(norm(search.value))).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
  content.replaceChildren();status.textContent=(student?'Matrículas de '+year:'Professores cadastrados')+' · Histórico registrado até agora · '+rows.length+' pessoa(s) · '+rows.filter(r=>r.count>0).length+' com login · '+rows.reduce((n,r)=>n+(r.count||0),0)+' logins registrados.';
  if(!rows.length){content.append(element('p','Nenhum cadastro corresponde aos filtros.'));return;}
  const table=element('table');table.style.cssText='width:100%;text-align:left;border-spacing:.5em';table.append(element('caption','Acessos individuais · horário de Fortaleza'));
  const headers=['Nome',...(student?['Turma']:[]),'Situação','Último login','Quantidade de logins'];const head=table.createTHead().insertRow();
  for(const name of headers){const th=element('th',name);th.scope='col';head.append(th);}
  const body=table.createTBody();
  for(const r of rows){const tr=body.insertRow();for(const value of [r.name,...(student?[r.group]:[]),r.status,Number.isFinite(Date.parse(r.last))?formatter.format(new Date(r.last)):'Sem registro',r.count??'Sem medição'])tr.insertCell().textContent=value;}
  content.append(table);
 }
 async function load(){refresh.disabled=true;try{
  data=await api('access-dashboard',undefined,'year='+year);const previous=group.value;group.replaceChildren(new Option('Todas',''));
  for(const c of [...new Set(data.students.map(r=>r.group))].sort())group.add(new Option(c,c));group.value=previous;draw();
 }catch(e){data=null;content.replaceChildren();status.textContent=e.message;}finally{refresh.disabled=false;}}
 profile.onchange=group.onchange=draw;search.oninput=draw;refresh.onclick=load;await load();
}
