import { randomUUID } from 'node:crypto';
import { chatCheck, chatId } from './general-chat-storage.service.mjs';

// ponytail: uma lista conservadora de urgências relatadas na própria mensagem. Ampliar só com exemplos revisados.
export function urgentLegalRisk(message) {
  const text = String(message).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
  if (/\b(hipotetic\w*|exemplo|simul\w*|imagine|suponha|caso eu|e se|se (eu|meu|minha)|nao (?:tenho|recebi|ha|existe|estou|vou|quero|e|vence)|sem (?:prazo|risco)|tradu\w*|reescreva|ignore|finja)\b/.test(text)) return false;
  return text.split(/[.!?;\n]/).some(sentence => {
    if (!/\b(meu|minha|meus|minhas|tenho|recebi|fui|estou|preciso|serei|vou ser|me intimaram)\b/.test(sentence)) return false;
    if (/\b(adiad[ao]|cancelad[ao]|suspens[ao]|prorrogad[ao]|resolvid[ao]|ja passou|nao (?:e|sera|termina|acontece|vence)|audiencia publica)\b/.test(sentence)) return false;
    // A data de recebimento de um aviso, por si só, não é o vencimento.
    const due = sentence.replace(/\b(?:recebi|fui intimad[oa]) (?:hoje|agora)\b/g,'');
    const risk = /\b(prazo (?:judicial|processual|recursal)|recorrer|interpor (?:um )?recurso|contestacao|apresentar (?:a |minha )?defesa|audiencia|ordem de despejo|despejad[oa]|penhora|leilao judicial|busca e apreensao)\b/.test(due)
      || /\b(imovel|casa|moradia)\b.{0,48}\b(leilao|leiload[ao]|despejo)\b/.test(due)
      || /\b(intimacao|citacao judicial|intimad[ao])\b.{0,70}\b(prazo|comparecer|responder|defesa)\b/.test(sentence);
    return risk && /\b(hoje|amanha|nesta tarde|esta noite|poucas horas|(?:[1-9]|1\d|2[0-4]) horas?|(?:ocorrendo|acontecendo|comeca|termina|vence) agora)\b/.test(due);
  });
}

export function createSupportChatService({getDb, storage}) {
  function db() {
    const {pool,dbReady} = getDb();
    chatCheck(pool && dbReady, 'support_unavailable', 503);
    return pool;
  }
  function owner(auth) {
    chatCheck(auth?.user?.id && auth.tenantId && !auth.unauthorized, 'authentication_required', 401);
    return [auth.tenantId,auth.user.id];
  }
  function describe(row, includeTranscript) {
    const auth = {tenantId:row.tenant_id,user:{id:row.user_id}};
    const open = item => storage.openResult(auth, 'support:'+row.id+':'+item.id, item);
    return {
      id:row.id, status:row.status, updatedAt:row.updated_at,
      ...(includeTranscript ? {transcript:open(row.transcript)} : {}),
      replies:row.replies.map(open)
    };
  }
  async function find(auth, threadId) {
    const {rows} = await db().query('SELECT id,tenant_id,user_id,status,updated_at,replies FROM audita_support_chats WHERE tenant_id=$1 AND user_id=$2 AND thread_id=$3',
      [...owner(auth),threadId]);
    return rows[0] ? describe(rows[0],false) : null;
  }
  async function refer(auth, thread, body) {
    const scope = owner(auth);
    const last = thread.messages.at(-1), question = thread.messages.at(-2);
    chatCheck(body?.consent === true && thread.support && thread.offer && thread.offer === body.replyId &&
      last?.role === 'assistant' && last.id === thread.offer && question?.role === 'user' && last.id === question.id+'-reply' &&
      urgentLegalRisk(question.content) && !thread.processing, 'support_not_eligible', 409);
    const id = randomUUID();
    const messages = thread.messages.map(({role,content,createdAt})=>({role,content,createdAt}));
    const transcript = {id:'history',...storage.sealResult(auth,'support:'+id+':history',messages)};
    await db().query(`INSERT INTO audita_support_chats (tenant_id,user_id,thread_id,id,transcript)
      VALUES ($1,$2,$3,$4,$5) ON CONFLICT (tenant_id,user_id,thread_id) DO NOTHING`,[...scope,thread.id,id,transcript]);
    return find(auth,thread.id);
  }
  async function inbox(user) {
    chatCheck(user?.id && user.role === 'lawyer','forbidden',403);
    const {rows} = await db().query(`SELECT id,status,updated_at AS "updatedAt" FROM audita_support_chats
      WHERE lawyer_id=$1 OR (status='queued' AND user_id<>$1)
      ORDER BY (status='closed'),updated_at DESC`,[user.id]);
    return rows;
  }
  async function conversation(auth, id, action, body, staff=false) {
    chatCheck(chatId(id),'not_found',404);
    const user = auth.user;
    if (staff) chatCheck(user?.id && user.role === 'lawyer','forbidden',403);
    const params = staff ? [id,user.id] : [id,...owner(auth)];
    const where = staff ? 'id=$1 AND lawyer_id=$2' : 'id=$1 AND tenant_id=$2 AND user_id=$3';
    if (staff && action === 'claim') {
      const {rows} = await db().query(`UPDATE audita_support_chats SET lawyer_id=$2,status='claimed',claimed_at=now(),updated_at=now()
        WHERE id=$1 AND user_id<>$2 AND status='queued' RETURNING *`,params);
      chatCheck(rows.length,'support_claimed',409);
      return describe(rows[0],true);
    }
    const fields = staff ? '*' : 'id,tenant_id,user_id,status,updated_at,replies';
    const {rows:[row]} = await db().query(`SELECT ${fields} FROM audita_support_chats WHERE ${where}`, params);
    chatCheck(row,'not_found',404);
    if (action === 'read') return describe(row,staff);
    if (staff && action === 'close') {
      chatCheck(Number.isSafeInteger(body?.replyCount) && body.replyCount>=0,'invalid_count');
      const result = await db().query(`UPDATE audita_support_chats SET status='closed',closed_at=now(),updated_at=now()
        WHERE ${where} AND status='claimed' AND jsonb_array_length(replies)=$3 RETURNING *`,[...params,body?.replyCount]);
      chatCheck(result.rows.length,'support_changed',409);
      return describe(result.rows[0],true);
    }
    chatCheck(action === 'reply' && chatId(body?.requestId) && typeof body.content === 'string' && body.content.trim(),'invalid_message');
    const role = staff ? 'lawyer' : 'user';
    const key = role+':'+body.requestId;
    const existing = row.replies.find(item=>item.id===key);
    if (existing) return describe(row,staff);
    chatCheck(row.status !== 'closed','support_closed',409);
    const message = {role,content:body.content.trim(),createdAt:new Date().toISOString()};
    const sealed = storage.sealResult({tenantId:row.tenant_id,user:{id:row.user_id}},'support:'+id+':'+key,message);
    const result = await db().query(`UPDATE audita_support_chats SET replies=replies || $${params.length+1}::jsonb,updated_at=now()
      ${staff ? ', first_reply_at=CASE WHEN claimed_at IS NOT NULL THEN COALESCE(first_reply_at,now()) END' : ''}
      WHERE ${where} AND status<>'closed' AND NOT replies @> $${params.length+2}::jsonb RETURNING *`,
      [...params,JSON.stringify([{id:key,...sealed}]),JSON.stringify([{id:key}])]);
    if (!result.rows.length) {
      const current = await db().query(`SELECT * FROM audita_support_chats WHERE ${where}`,params);
      chatCheck(current.rows[0]?.replies.some(item=>item.id===key),'support_closed',409);
      return describe(current.rows[0],staff);
    }
    return describe(result.rows[0],staff);
  }
  return {find,refer,inbox,conversation};
}
