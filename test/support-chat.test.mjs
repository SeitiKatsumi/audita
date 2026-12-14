import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {createGeneralChatStorage} from '../services/general-chat-storage.service.mjs';
import {createGeneralChatService} from '../services/general-chat.service.mjs';
import {createSupportChatService,urgentLegalRisk} from '../services/support-chat.service.mjs';

test('encaminhamento excepcional, consentimento, atribuição exclusiva e mensagens privadas', async t=>{
  for(const text of ['Quero falar com um advogado agora','Meu plano vence hoje','O que é uma intimação?',
    'Se eu tiver uma audiência amanhã, o que faço?', 'Não tenho prazo judicial hoje', 'Tenho audiência cancelada hoje',
    'Recebi hoje uma intimação para uma audiência daqui a dois meses','Recebi uma intimação hoje, o que é isso?',
    'Preciso da certidão hoje', 'Me dê um exemplo de recurso judicial para amanhã']) assert.equal(urgentLegalRisk(text),false,text);
  for(const text of ['Meu imóvel vai a leilão amanhã','Tenho 24 horas para apresentar defesa','Minha audiência começa agora'])
    assert.equal(urgentLegalRisk(text),true,text);
  const root=await mkdtemp(join(tmpdir(),'audita-support-')),pool=new PGlite();
  t.after(async()=>{await pool.close();await rm(root,{recursive:true,force:true});});
  const schema=await readFile(new URL('../db/schema.sql',import.meta.url),'utf8');
  await pool.exec(`CREATE TABLE audita_users(id bigint primary key); INSERT INTO audita_users VALUES(1),(2),(3),(4);
    CREATE TABLE audita_tenants(id bigint primary key); INSERT INTO audita_tenants VALUES(1),(2);`);
  await pool.exec(schema.slice(schema.indexOf('CREATE TABLE IF NOT EXISTS audita_support_chats'),schema.indexOf('CREATE TABLE IF NOT EXISTS audita_lawyer_jobs')));
  const auth={tenantId:1,user:{id:1,role:'member'}}, lawyer={tenantId:2,user:{id:3,role:'lawyer'}}, other={tenantId:2,user:{id:4,role:'lawyer'}};
  const storage=createGeneralChatStorage({root,env:{AUDITA_CHAT_DOCUMENTS_ENCRYPTION_KEY:'fictional-test-key'.repeat(4)}});
  const support=createSupportChatService({storage,getDb:()=>({pool,dbReady:true})});
  const client={responses:{create:async function*({instructions}){
    for(const item of ['contato@audita.com.br','/#analise-de-socios','/#planos','/#processos-judiciais','Premium'])assert.ok(instructions.includes(item));
    yield {type:'response.completed',response:{status:'completed',output_text:'Resposta de teste.',output:[]}};
  }}};
  const chat=createGeneralChatService({storage,support,client}),threadId=randomUUID();
  const ask=content=>chat.run(auth,{threadId,support:true,requestId:randomUUID(),messages:[{role:'user',content}]});
  const refer=body=>chat.changeThread(auth,threadId,'refer',body);
  assert.equal((await ask('Quais são os planos?')).offer,null);
  await assert.rejects(refer({consent:true,replyId:'inventado'}),{statusCode:409});
  const {offer}=await ask('Recebi uma intimação e meu prazo para recorrer termina amanhã.');
  assert.ok(offer);
  await assert.rejects(refer({replyId:offer}),{statusCode:409});
  const consent={consent:true,replyId:offer};
  await assert.rejects(chat.changeThread({...auth,tenantId:2},threadId,'refer',consent),{statusCode:404});
  const {id,status}=await refer(consent);
  assert.equal(status,'queued');
  assert.equal((await refer(consent)).id,id);
  await assert.rejects(ask('Outra dúvida'),{code:'support_started'});
  await assert.rejects(chat.changeThread(auth,threadId,'delete'),{code:'support_open'});
  await assert.rejects(support.inbox(auth.user),{statusCode:403});
  const inbox=await support.inbox(lawyer.user);
  assert.equal(inbox.length,1);
  assert.deepEqual(Object.keys(inbox[0]).sort(),['id','status','updatedAt']);
  const staff=(who,action,body)=>support.conversation(who,id,action,body,true);
  await assert.rejects(staff(lawyer,'read'),{statusCode:404});
  const taken=await staff(lawyer,'claim');
  assert.equal(taken.transcript.length,4);
  assert.deepEqual(Object.keys(taken.transcript[0]).sort(),['content','createdAt','role']);
  await assert.rejects(staff(other,'claim'),{statusCode:409});
  await assert.rejects(staff(other,'read'),{statusCode:404});
  for(const wrong of [{...auth,tenantId:2},{...auth,user:{id:2}}])
    await assert.rejects(support.conversation(wrong,id,'read'),{statusCode:404});
  const reply={requestId:randomUUID(),content:'Texto privado do advogado'};
  await staff(lawyer,'reply',reply);
  await staff(lawyer,'reply',reply);
  const {handoff}=await chat.getThread(auth,threadId);
  assert.equal(handoff.replies.length,1);
  assert.equal(handoff.replies[0].content,reply.content);
  await support.conversation(auth,id,'reply',{requestId:randomUUID(),content:'Texto do cliente'});
  assert.deepEqual((await staff(lawyer,'read')).replies.map(m=>m.role),['lawyer','user']);
  assert.doesNotMatch(JSON.stringify((await pool.query('SELECT * FROM audita_support_chats')).rows),/Texto|intimação/);
  await assert.rejects(staff(lawyer,'close',{replyCount:1}),{statusCode:409});
  assert.equal((await staff(lawyer,'close',{replyCount:2})).status,'closed');
  await assert.rejects(support.conversation(auth,id,'reply',{...reply,requestId:randomUUID()}),{statusCode:409});
});
