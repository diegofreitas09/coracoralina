// Aviso institucional autorizado pela Coordenação, com publicação idempotente.
export const MANUAL_NOTICE_ID='cora-manual-professor-2027-atualizado-20261222';
const MARKER='cora-manual-professor-2027-aviso-publicado-20261222';
const NOTICE={id:MANUAL_NOTICE_ID,title:'Manual do Professor 2027 atualizado!',
 body:'Professores, o Manual do Professor 2027 foi atualizado com as novas diretrizes de elaboração das avaliações AP2 e AD, quadros por segmento e orientações para os modelos ENEM e UECE. Acesse a aba Manual do Professor no Cora Connect, consulte a versão atualizada e baixe o PDF. Os pontos pendentes de validação estão identificados no documento. Coordenação Pedagógica.',
 type:'Informativo',publishAt:'2026-12-22T08:00',expiresAt:'',eventDate:'',leadDays:0};
export async function publishManualNotice(store){
 if(await store.get(MARKER,{type:'json',consistency:'strong'}))return;
 for(const year of [2027,2026]){
  let done=false;
  for(let attempt=0;attempt<4&&!done;attempt++){
   const current=await store.getWithMetadata('published-'+year,{type:'json',consistency:'strong'});
   if(!current?.data)throw Error('Publicação de '+year+' indisponível');
   const notices=Array.isArray(current.data.notices)?current.data.notices:[];
   if(notices.some(n=>n.id===MANUAL_NOTICE_ID)){done=true;break}
   const result=await store.setJSON('published-'+year,{...current.data,notices:[{...NOTICE},...notices],updatedAt:new Date().toISOString()},{onlyIfMatch:current.etag});
   done=Boolean(result.modified);
  }
  if(!done)throw Error('Publicação concorrente do aviso do manual '+year);
 }
 await store.setJSON(MARKER,{at:new Date().toISOString(),id:MANUAL_NOTICE_ID},{onlyIfNew:true});
}
