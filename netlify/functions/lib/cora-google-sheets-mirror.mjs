// Espelho secundário. Autoridade de contas e logins: Netlify Blobs / Gestão.
// Requer CORA_GOOGLE_SERVICE_ACCOUNT_JSON (segredo em env do Netlify) e compartilhamento
// da planilha existente com o e-mail da conta de serviço no Google Workspace/Sheets.
import { createSign, randomBytes, createHash } from 'node:crypto';
import { getStore } from '@netlify/blobs';

const TARGET_SHEET='1tnOgWrN04AMiK88lkCCePeP3iOJ0AHnbN_91SpK5kyA';
const AUDIT_TAB='Auditoria de Logins';
const HEADER=['E-mail de acesso','Nome do colaborador','Situação','Data de ativação',
 'Primeiro acesso monitorado','Último acesso','Quantidade de acessos'];
const statusDb=()=>getStore('cora-calendar-google-mirror-status-v1');
const isConfigured=()=>Boolean(process.env.CORA_GOOGLE_SERVICE_ACCOUNT_JSON?.trim());
const safeDate=iso=>{
 if(!iso||!Number.isFinite(Date.parse(iso)))return '';
 return new Date(iso).toLocaleString('pt-BR',{timeZone:'America/Fortaleza',dateStyle:'short',timeStyle:'short'});
};
const encode=obj=>Buffer.from(JSON.stringify(obj)).toString('base64url');
const safeError=e=>String(e?.message||e||'Erro desconhecido').slice(0,280)
 .replace(/(?:Bearer|token|private_key|password|secret)\s*[:=]?\s*\S+/gi,'[redigido]');
async function oauthToken(scope='https://www.googleapis.com/auth/spreadsheets'){
 let c;try{c=JSON.parse(process.env.CORA_GOOGLE_SERVICE_ACCOUNT_JSON||'{}')}
 catch{throw Error('Credencial da conta de serviço Google inválida.')}
 if(!c.client_email||!c.private_key)throw Error('Conta de serviço Google incompleta.');
 const now=Math.floor(Date.now()/1000);
 const assertion=encode({alg:'RS256',typ:'JWT'})+'.'+encode({
  iss:c.client_email,scope,
  aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3300
 });
 const signer=createSign('RSA-SHA256');signer.update(assertion);signer.end();
 const signature=signer.sign(c.private_key.replace(/\\n/g,'\n')).toString('base64url');
 const body=new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',
   assertion:assertion+'.'+signature});
 const response=await fetch('https://oauth2.googleapis.com/token',{
  method:'POST',body,signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw Error('Não foi possível autenticar a conta de serviço Google (HTTP '+response.status+').');
 const data=await response.json();
 if(typeof data.access_token!=='string')throw Error('Google OAuth não devolveu token válido.');
 return data.access_token;
}
async function sheetsCall(token,url,options={}){
 const r=await fetch(url,{
  ...options,
  headers:{Authorization:'Bearer '+token,Accept:'application/json',...(options.body?{'Content-Type':'application/json'}:{})},
  signal:AbortSignal.timeout(10000)
 });
 if(!r.ok)throw Error('Falha ao atualizar Google Sheets (HTTP '+r.status+'). Verifique API e compartilhamento com a conta de serviço.');
 return r.json();
}
const base=id=>'https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(id);
export async function mirrorStatus(){
 const entry=await statusDb().get('status',{type:'json',consistency:'strong'})||{};
 return {configured:isConfigured(),lastSuccessAt:entry.lastSuccessAt||'',
  lastAttemptAt:entry.lastAttemptAt||'',lastError:entry.lastError||'',rows:entry.rows||0};
}
export async function syncEmployeesToSheets(members){
 // A aplicação funciona normalmente quando a planilha não está configurada.
 if(!isConfigured())return {configured:false,synced:false,reason:'Credenciais Google ainda não configuradas no servidor.'};
 const started=new Date().toISOString();
 const db=statusDb();
 try{
  if(!Array.isArray(members))throw Error('Relatório da Gestão inválido.');
  const token=await oauthToken(),spreadsheetId=process.env.CORA_GOOGLE_SHEET_ID?.trim()||TARGET_SHEET;
  const metadata=await sheetsCall(token,base(spreadsheetId)+'?fields=sheets(properties(sheetId,title,gridProperties(rowCount)))');
  const tab=metadata.sheets?.find(s=>s.properties?.title===AUDIT_TAB)?.properties;
  if(!tab)throw Error('Aba Auditoria de Logins não existe na planilha autorizada.');
  let rowCount=Math.max(1,Number(tab.gridProperties?.rowCount)||1);
  const minimum=members.length+1;
  if(minimum>rowCount){
   await sheetsCall(token,base(spreadsheetId)+':batchUpdate',{method:'POST',body:JSON.stringify({
    requests:[{appendDimension:{sheetId:tab.sheetId,dimension:'ROWS',length:minimum-rowCount}}]
   })});
   rowCount=minimum;
  }
  const values=[HEADER,...members.map(m=>[
   String(m.email||''),String(m.name||''),String(m.status||''),safeDate(m.activatedAt),
   safeDate(m.firstAccessAt),safeDate(m.lastLogin),
   Number.isSafeInteger(m.accessCount)?m.accessCount:''
  ])];
  while(values.length<rowCount)values.push(['','','','','','','']);
  const range=encodeURIComponent("'"+AUDIT_TAB+"'!A1:G"+rowCount);
  await sheetsCall(token,base(spreadsheetId)+'/values/'+range+'?valueInputOption=RAW',{
   method:'PUT',body:JSON.stringify({range:"'"+AUDIT_TAB+"'!A1:G"+rowCount,
    majorDimension:'ROWS',values})
  });
  const now=new Date().toISOString();
  await db.setJSON('status',{lastSuccessAt:now,lastAttemptAt:now,lastError:'',rows:members.length});
  return {configured:true,synced:true,lastSuccessAt:now,rows:members.length};
 }catch(e){
  const err=safeError(e);
  // Nunca suspender login ou bloquear professor porque um serviço externo falhou.
  await db.setJSON('status',{...(await db.get('status',{type:'json',consistency:'strong'})||{}),
    lastAttemptAt:started,lastError:err});
  return {configured:true,synced:false,error:err};
 }
}

export async function readFamilyAgendaRows(){
 const ranges=['Alunos!A2:H',"'Vínculos familiares'!A2:D",'Destinatários!A2:E','Agendas!A2:U'];
 const query=new URLSearchParams();
 for(const range of ranges)query.append('ranges',range);
 const result=await sheetsCall(await oauthToken(),base('1CAAoGA3fPO3YzOXGoZk4HjMU1sJlBMFhvz0PiZCDZLA')+'/values:batchGet?'+query);
 return result.valueRanges.map(range=>range.values||[]);
}

const familyBook='1CAAoGA3fPO3YzOXGoZk4HjMU1sJlBMFhvz0PiZCDZLA';
const textRow=values=>({values:values.map(v=>({userEnteredValue:{stringValue:String(v??'')}}))});
async function familyBatch(requests){
 return sheetsCall(await oauthToken(),base(familyBook)+':batchUpdate',{method:'POST',body:JSON.stringify({requests})});
}
export async function appendFamilyActivity(row){
 await familyBatch([{appendCells:{sheetId:1,rows:[textRow(row)],fields:'userEnteredValue'}}]);
}
export async function publishFamilyActivity(rowNumber,recipients,stamp){
 const status={updateCells:{start:{sheetId:1,rowIndex:rowNumber-1,columnIndex:9},rows:[textRow(['publicada','Gestão',stamp])],fields:'userEnteredValue'}};
 await familyBatch([{appendCells:{sheetId:8,rows:recipients.map(textRow),fields:'userEnteredValue'}},status]);
}

export async function updateLessonRows(changes){
 await familyBatch(changes.map(({index,row})=>({updateCells:{start:{sheetId:1,rowIndex:index+1,columnIndex:0},rows:[textRow(row)],fields:'userEnteredValue'}})));
}

export async function familyAccessRows(){
 const data=await sheetsCall(await oauthToken(),base(familyBook)+'/values/'+encodeURIComponent('Acessos!A2:I'));
 return data.values||[];
}
export async function recordFamilyEvents(rows){
 if(rows.length)await familyBatch([{appendCells:{sheetId:9,rows:rows.map(textRow),fields:'userEnteredValue'}}]);
}
export async function publishFamilyItem(row,audience){
 await familyBatch([{appendCells:{sheetId:1,rows:[textRow(row)],fields:'userEnteredValue'}},{appendCells:{sheetId:8,rows:audience.map(textRow),fields:'userEnteredValue'}}]);
}


export async function updateEnrollment(index,fields){
 const data=Object.entries(fields).map(([column,value])=>({range:'Alunos!'+column+(index+2),values:[[value]]}));
 await sheetsCall(await oauthToken(),base(familyBook)+'/values:batchUpdate',{method:'POST',body:JSON.stringify({valueInputOption:'RAW',data})});
}
export async function issueStudentPassword(student,index,firstOnly=false) {
 const email=String(student[3]).trim().toLowerCase();
 if(!/^[^\s@]+@[^\s@]+$/.test(email))throw Error('Login inválido');
 const uid=student[6]||'aluno-'+createHash('sha256').update(email).digest('hex');
 const stop=message=>{throw Object.assign(new Error(message),{cardMessage:message});};
 const token=await oauthToken('https://www.googleapis.com/auth/identitytoolkit https://www.googleapis.com/auth/userinfo.email').catch(()=>stop('Emissão interrompida na autenticação da conta de serviço Google.'));
 const endpoint='https://identitytoolkit.googleapis.com/v1/projects/meu-cora-519100/accounts:';
 const post=(method,body)=>fetch((method?endpoint+method:endpoint.slice(0,-1)),{
  method:'POST', headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
  body:JSON.stringify(body),signal:AbortSignal.timeout(8000)
 });
 const password=randomBytes(12).toString('base64url');
 if(!student[6]){
  const created=await post('',{localId:uid,email,password});
  if(created.ok){
   if((await created.json()).localId!==uid)throw Error('Identificador divergente');
   await updateEnrollment(index,{G:uid,H:'Ativo'});return password;
  }
  if(firstOnly)throw Error('Conta já existente ou emissão indisponível');
  // Recupera somente a identidade determinística criada para o mesmo login.
 }
 const lookup=await post('lookup',{localId:[uid]});
 if(!lookup.ok){
  const body=await lookup.json().catch(()=>null);
  const code=[body?.error?.details?.[0]?.reason,body?.error?.message,body?.error?.status]
   .find(value=>typeof value==='string'&&/^[A-Z][A-Z_]{2,63}$/.test(value));
  if(code==='INSUFFICIENT_PERMISSION'||code==='PERMISSION_DENIED'){
   const principal=JSON.parse(process.env.CORA_GOOGLE_SERVICE_ACCOUNT_JSON).client_email;
   stop('Consulta recusada no projeto meu-cora-519100. Verifique no IAM a permissão firebaseauth.users.get para '+principal+' ('+code+').');
  }
  stop('Firebase recusou a consulta da conta do aluno (HTTP '+lookup.status+(code?' · '+code:'')+').');
 }
 const account=(await lookup.json()).users?.[0];
 if(!account)stop('O identificador da matrícula não foi localizado no Firebase.');
 if(account.disabled)stop('A conta do aluno está desativada no Firebase.');
 if(account.localId!==uid || account.email?.toLowerCase()!==email)stop('O login ou identificador da matrícula diverge do cadastro no Firebase.');
 const update=await post('update',{localId:uid,password});
 if(!update.ok)stop('Firebase recusou a atualização da senha (HTTP '+update.status+').');
 if(!student[6])await updateEnrollment(index,{G:uid,H:'Ativo'});
 return password;
}

// Fila durável de versões: uma falha no Sheets não apaga o envio do professor.
const archiveTab='Histórico de roteiros';
const archiveQueue=()=>getStore({name:'cora-roteiros-planilha-v1',consistency:'strong'});
export async function queueGuideValidation(id,fields){
 const key=createHash('sha256').update(id).digest('hex');
 await archiveQueue().setJSON(key,{key,fields});
}
export async function flushGuideValidations(){
 const queue=archiveQueue(),{blobs}=await queue.list({paginate:false});
 if(!blobs.length)return;
 const token=await oauthToken(),url=base(process.env.CORA_GOOGLE_SHEET_ID?.trim()||TARGET_SHEET);
 const meta=await sheetsCall(token,url+'?fields=sheets(properties(title))');
 if(!meta.sheets.some(s=>s.properties.title===archiveTab)){
  await sheetsCall(token,url+':batchUpdate',{method:'POST',body:JSON.stringify({requests:[{addSheet:{properties:{title:archiveTab}}}]})});
 }
 const range=r=>url+'/values/'+encodeURIComponent("'"+archiveTab+"'!"+r);
 await sheetsCall(token,range('A1:J1')+'?valueInputOption=RAW',{method:'PUT',body:JSON.stringify({values:[['Registro','Data','Ano','Turma','Etapa','Avaliação','Disciplina','Responsável','Validação','Conteúdo']]})});
 const ids=new Set(((await sheetsCall(token,range('A2:A'))).values||[]).flat());
 for(const {key} of blobs.slice(0,20)){
  const entry=await queue.get(key,{type:'json'});if(!entry)continue;
  if(!ids.has(key))await sheetsCall(token,range('A:J')+':append?valueInputOption=RAW',{method:'POST',body:JSON.stringify({values:[[key,...entry.fields]]})});
  await queue.delete(key);
 }
}
