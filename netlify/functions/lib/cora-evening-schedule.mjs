export function nextTeachingDate(day,events){
 const d=new Date(day+'T12:00:00Z');const friday=d.getUTCDay()===5;d.setUTCDate(d.getUTCDate()+(friday?3:1));
 const date=d.toISOString().slice(0,10),weekday=d.getUTCDay()-1;
 if(date<'2027-01-19'||date>'2027-12-31'||weekday<0||weekday>4)return null;
 if(events.some(e=>e.date===date&&/feriado|recesso|sem aula|não letivo|férias/i.test([e.type,e.title].join(' '))))return null;
 return {date,weekday,friday};
}
const time=n=>String(Math.floor(n/60)).padStart(2,'0')+'h'+String(n%60).padStart(2,'0');
export function eveningLists(schedule,weekday){
 const groups=new Map(schedule.groups.map(g=>[g.key,g])),classes=new Map(),teachers=new Map();
 for(const l of schedule.lessons.filter(l=>l.day===weekday).sort((a,b)=>a.start-b.start)){
  const c=schedule.classes[l.classId],g=groups.get(l.groupKey);
  if(!c)continue;
  const list=classes.get(c)||[],slot=list.length+1+'ª aula · '+time(l.start)+'–'+time(l.end)+' · '+l.subject;
  list.push(slot+' · '+(g?.name||'Professor a definir'));classes.set(c,list);
  if(g?.assignedId){const t=teachers.get(g.assignedId)||[];t.push(slot+' · '+c);teachers.set(g.assignedId,t);}
 }
 return {classes,teachers};
}
