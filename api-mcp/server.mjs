// Task Handler MCP server — zero-dependency JSON-RPC 2.0 over stdio (MCP-compatible)
// Backend: Firestore REST. Auth: TASK_HANDLER_ID_TOKEN (Firebase ID token of signed-in team user).
// Public web apiKey identifies project only; Firestore rules require authenticated user.
import readline from 'node:readline';
import fs from 'node:fs';
const cfg=JSON.parse(fs.readFileSync(new URL('../firebase-config.json',import.meta.url)));
const BASE=`https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/(default)/documents`;
const TOKEN=process.env.TASK_HANDLER_ID_TOKEN||'';
async function fsReq(method,path,body){
  const r=await fetch(`${BASE}${path}${path.includes('?')?'&':'?'}key=${cfg.apiKey}`,{method,headers:{'Content-Type':'application/json',...(TOKEN?{Authorization:`Bearer ${TOKEN}`}:{})},body:body?JSON.stringify(body):undefined});
  const t=await r.text(); let j; try{j=JSON.parse(t)}catch{j={raw:t}}
  if(!r.ok) throw new Error(`Firestore ${r.status}: ${t.slice(0,300)}${TOKEN?'':' — set TASK_HANDLER_ID_TOKEN (Firebase ID token) first'}`);
  return j;
}
const S=v=>({stringValue:String(v??'')}), N=v=>({integerValue:String(parseInt(v||0))}), T=()=>({timestampValue:new Date().toISOString()});
function un(doc){const o={id:doc.name.split('/').pop()};for(const[k,v]of Object.entries(doc.fields||{}))o[k]=v.stringValue??v.integerValue??v.timestampValue??v.booleanValue??null;return o}
async function list(coll,limit=50){const j=await fsReq('GET',`/${coll}?pageSize=${limit}`);return (j.documents||[]).map(un)}
async function create(coll,fields){return un(await fsReq('POST',`/${coll}`,{fields}))}
async function patch(coll,id,fields){const mask=Object.keys(fields).map(k=>`updateMask.fieldPaths=${k}`).join('&');return un(await fsReq('PATCH',`/${coll}/${id}?${mask}`,{fields}))}
const tools=[
 {name:'list_tickets',description:'List Task Handler tickets',inputSchema:{type:'object',properties:{limit:{type:'number'}}}},
 {name:'create_ticket',description:'Create ticket',inputSchema:{type:'object',required:['title'],properties:{title:{type:'string'},assignee:{type:'string'},channel:{type:'string'},guideline:{type:'string'}}}},
 {name:'update_ticket_status',description:'Update ticket status/progress',inputSchema:{type:'object',required:['id','status'],properties:{id:{type:'string'},status:{type:'string',enum:['Running','Wait for Review','Finished','Published','Close']},progress:{type:'number'}}}},
 {name:'submit_ticket',description:'Submit work link, sets Wait for Review',inputSchema:{type:'object',required:['id','link'],properties:{id:{type:'string'},link:{type:'string'}}}},
 {name:'poke',description:'Poke assignee on ticket',inputSchema:{type:'object',required:['ticketId','to'],properties:{ticketId:{type:'string'},to:{type:'string'},from:{type:'string'}}}},
 {name:'send_chat',description:'Send group chat message',inputSchema:{type:'object',required:['text'],properties:{text:{type:'string'},author:{type:'string'}}}},
 {name:'list_chat',description:'List recent group chat',inputSchema:{type:'object',properties:{limit:{type:'number'}}}}];
async function call(name,a={}){
 switch(name){
  case 'list_tickets': return list('tickets',a.limit||50);
  case 'create_ticket': return create('tickets',{title:S(a.title),assignee:S(a.assignee||'Nil'),channel:S(a.channel||'Other'),guideline:S(a.guideline||''),status:S('Running'),progress:N(0),createdAt:T()});
  case 'update_ticket_status': {const f={status:S(a.status),updatedAt:T()}; if(a.progress!=null)f.progress=N(a.progress); return patch('tickets',a.id,f)}
  case 'submit_ticket': return patch('tickets',a.id,{submitLink:S(a.link),status:S('Wait for Review'),updatedAt:T()});
  case 'poke': {const p=await create('pokes',{ticketId:S(a.ticketId),to:S(a.to),from:S(a.from||'agent'),createdAt:T()}); await create('messages',{text:S(`👉 Poke ${a.to} — ticket ${a.ticketId}`),author:S(a.from||'agent'),createdAt:T()}); return p}
  case 'send_chat': return create('messages',{text:S(a.text),author:S(a.author||'agent'),createdAt:T()});
  case 'list_chat': return list('messages',a.limit||50);
  default: throw new Error('unknown tool '+name);
 }
}
const rl=readline.createInterface({input:process.stdin});
rl.on('line',async line=>{ if(!line.trim())return; let m; try{m=JSON.parse(line)}catch{return}
 const reply=(result)=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:m.id,result})+'\n');
 const err=(code,message)=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:m.id,error:{code,message}})+'\n');
 try{
  if(m.method==='initialize') reply({protocolVersion:m.params?.protocolVersion||'2024-11-05',capabilities:{tools:{}},serverInfo:{name:'task-handler-mcp',version:'0.1.0'}});
  else if(m.method==='notifications/initialized'){}
  else if(m.method==='tools/list') reply({tools});
  else if(m.method==='tools/call'){const r=await call(m.params.name,m.params.arguments||{}); reply({content:[{type:'text',text:JSON.stringify(r,null,2)}]})}
  else if(m.method==='ping') reply({});
  else err(-32601,'method not found: '+m.method);
 }catch(e){ if(m.method==='tools/call') reply({isError:true,content:[{type:'text',text:String(e.message||e)}]}); else err(-32000,String(e.message||e)); }
});
