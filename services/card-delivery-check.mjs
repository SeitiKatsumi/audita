import { randomUUID } from 'node:crypto';
import { createLawyerQueueService, requireLawyer } from './lawyer-queue.service.mjs';

// Conferência do próprio advogado. Não grava aceite, não expõe o caso a outra
// sessão e usa as mesmas consultas da fila e dos downloads, sem fazer COMMIT.
export async function checkCardDelivery({pool, profileEncryptionKey}, actor, packet) {
  requireLawyer(actor);
  if (!packet.legalProvider || String(packet.legalProvider.lawyerUserId)!==String(actor.id) ||
      packet.claimant.module!=='card' || packet.acceptance) {
    throw Object.assign(new Error('Conferência indisponível.'),{status:403});
  }
  const conn=await pool.connect();
  let released=false;
  try {
    await conn.query('BEGIN');
    const q=createLawyerQueueService({getDb:()=>({pool:conn,dbReady:true,profileEncryptionKey})});
    const job=await q.submit(actor,{...packet,key:'preview:'+randomUUID(),
      acceptance:{id:randomUUID(),accepted:false,preview:true}});
    const find=async()=> (await q.list(actor)).find(item=>item.id===job.id);
    const waiting=await find();
    if (waiting?.status!=='queued' || waiting.can_review) throw new Error('Fila inesperada.');
    await q.claim(actor,job.id);
    const owned=await find();
    if (!owned?.mine || !owned.can_review || owned.status!=='claimed') throw new Error('Atribuição inesperada.');
    const files={};
    for (const name of ['report','agreement','powerOfAttorney','draft','source-0']) {
      const {bytes}=await q.document(actor,job.id,name);
      if (!bytes.length) throw new Error('Documento vazio.');
      if (name==='source-0' && !Buffer.from(bytes).equals(Buffer.from(packet.sources[0].base64,'base64'))) throw new Error('Anexo divergente.');
      files[name]=bytes.length;
    }
    await conn.query('ROLLBACK');
    released=true;
    if ((await conn.query('SELECT 1 FROM audita_lawyer_jobs WHERE id=$1',[job.id])).rows.length) throw new Error('Conferência não revertida.');
    return {queued:waiting.status,assigned:owned.status,canReview:owned.can_review,
      summary:owned.card_summary,files,rolledBack:true};
  } finally {
    try { if (!released) await conn.query('ROLLBACK'); }
    finally {conn.release(!released);}
  }
}
