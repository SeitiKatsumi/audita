import {randomUUID} from 'node:crypto';
import {analysisQuote} from '../analysis-segments.js';
import {sealIr,openIr,irKey,requireIr as check} from './ir-exemption-domain.mjs';
import {hashDocument,maskDocument} from './audit.service.mjs';
import {certificateQuote,CERTIFICATE_PRICE_MULTIPLIER} from '../certificate-selection.js';
import {hasUnlimitedAccess} from './complimentary-access.mjs';

export {CERTIFICATE_PRICE_MULTIPLIER,certificateQuote};
export const certificatePriceCents=cost=>{
  const cents=Math.round(Number(cost)*100);
  check(typeof cost==='number'&&Number.isSafeInteger(cents)&&cents>=0&&cents<=500000,'invalid_certificate_price','Seleção inválida.',400);
  return certificateQuote([cost]).amountCents;
};

// Orders reuse audit JSON; keep the encrypted request for manual recovery after provider interruption.
export function createCertificateOrderService({getDb,checkout,checkoutReady=()=>true,startAudit,getPricing=async()=>undefined,env=process.env,now=()=>Date.now()}){
  const key=()=>irKey(env.AUDITA_PROFILE_ENCRYPTION_KEY);
  const testBypassEnabled=()=>env.AUDITA_CERTIFICATE_TEST_BYPASS_ENABLED==='true';
  const canTestBypass=o=>testBypassEnabled()&&(o.flow||'certificates')==='certificates';
  function db(){const d=getDb();check(d?.dbReady&&d.pool&&key(),'certificate_storage_unavailable','O armazenamento seguro está indisponível.',503);return d.pool;}
  const signed=a=>check(a?.tenantId&&a?.user?.id&&!a.unauthorized,'authentication_required','Entre para continuar.',401);
  const seal=(id,value)=>sealIr(value,key(),'certificate-order:'+id);
  const open=(id,value)=>openIr(value,key(),'certificate-order:'+id);
  async function owned(a,id){signed(a);check(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id)),'certificate_order_not_found','Pedido não encontrado.',404);const row=(await db().query('SELECT public_id,request_payload FROM audita_audits WHERE public_id=$1 AND tenant_id=$2 AND requested_by_user_id=$3',[id,a.tenantId,a.user.id])).rows[0];check(row?.request_payload?.certificateOrder,'certificate_order_not_found','Pedido não encontrado.',404);return row.request_payload.certificateOrder;}
  const publicOrder=(id,o,a)=>({orderId:id,status:o.status,pack:o.pack||0,amountCents:o.amountCents,baseCents:o.baseCents,discountCents:o.discountCents,subscriber:o.subscriber,flow:o.flow||'certificates',segment:o.segment||'analise-vendedor',documentCount:o.documentCount,consultaId:o.status==='started'?id:null,testBypassAvailable:canTestBypass(o)&&o.status==='pending',testBypassed:o.testBypassed===true,complimentary:o.complimentary===true,complimentaryAvailable:hasUnlimitedAccess(a)&&o.status==='pending',...(o.status==='pending'&&o.checkout?{checkoutUrl:o.checkout.url}:{})});
  async function update(a,id,o){await db().query("UPDATE audita_audits SET request_payload=jsonb_set(request_payload,'{certificateOrder}',$4::jsonb),updated_at=NOW() WHERE public_id=$1 AND tenant_id=$2 AND requested_by_user_id=$3",[id,a.tenantId,a.user.id,JSON.stringify(o)]);}
  async function balance(a){
    if(!a?.tenantId||!a.user?.id||a.unauthorized||!getDb()?.dbReady)return 0;
    const {rows}=await db().query('SELECT COALESCE(sum(remaining),0) AS n FROM audita_analysis_packs WHERE tenant_id=$1 AND user_id=$2 AND remaining>0 AND revoked_at IS NULL',[a.tenantId,a.user.id]);
    return Number(rows[0].n);
  }
  async function create(a,body,{providerCostBrl,costs=[providerCostBrl],subscriber=false,complimentary=false,documentCount,chargedStates,pack=0,redemptionId}){
    signed(a);check(Array.isArray(costs)&&costs.length>0&&costs.length<=300,'invalid_certificate_price','Seleção inválida.',400);
    costs.forEach(source=>certificatePriceCents(typeof source==='number'?source:source.costBrl));
    const fields=body.extraFields,market=fields.sellerFlow==='seller'&&fields.sellerStates?.length;
    check(!pack || (market && !complimentary && market===1 && [1,50,100].includes(pack)),'invalid_analysis_pack','Confira a modalidade selecionada.',400);
    const redeem=pack===1;
    const pricing=await getPricing(),id=redeem?redemptionId:randomUUID();
    if(redeem){
      check(typeof id==='string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(id),'invalid_redemption','Reabra sua análise.',400);
      const prior=await db().query('SELECT request_payload FROM audita_audits WHERE public_id=$1 AND tenant_id=$2 AND requested_by_user_id=$3',[id,a.tenantId,a.user.id]);
      if(prior.rows.length){
        const existing=prior.rows[0].request_payload.certificateOrder;
        check(existing?.pack===1,'invalid_redemption','Reabra sua análise.',409);
        return existing.status==='paid'?collect(a,id,{}):publicOrder(id,existing,a);
      }
    }
    const quote=market?analysisQuote(fields.sellerSegment,chargedStates??market,subscriber,pricing,pack):certificateQuote(costs,subscriber,pricing);
    if(complimentary)quote.amountCents=0;
    const order={...quote,pricingSnapshot:pricing,status:quote.amountCents?'pending':'paid',complimentary,flow:body.extraFields.sellerFlow||'certificates',segment:body.extraFields.sellerSegment||'analise-vendedor',documentCount,createdAt:now(),encryptedBody:seal(id,body)};
    // Reserva e pedido na mesma instrução: uma repetição do UUID nunca debita duas vezes.
    const reserve=redeem?`WITH used AS (
      UPDATE audita_analysis_packs SET remaining=remaining-1 WHERE order_id=(
        SELECT order_id FROM audita_analysis_packs WHERE tenant_id=$2 AND user_id=$3 AND remaining>0 AND revoked_at IS NULL
        ORDER BY created_at,order_id LIMIT 1 FOR UPDATE
      ) AND remaining>0 AND revoked_at IS NULL RETURNING order_id
    )`:'';
    const saved=await db().query(`${reserve} INSERT INTO audita_audits(public_id,tenant_id,requested_by_user_id,document_type,tipo_documento,document_hash,documento_hash,document_masked,subject_name,status,authorization_confirmed,request_payload)
      SELECT $1,$2,$3,$4,$4,$5,$5,$6,$7,'pending',true,$8::jsonb ${redeem?"|| jsonb_build_object('analysisPackOrder',used.order_id) FROM used":""} RETURNING public_id`,[id,a.tenantId,a.user.id,body.tipoDocumento,hashDocument(a.tenantId,body.documento),maskDocument(body.tipoDocumento,body.documento),body.extraFields.stateCourtFields.fullName,JSON.stringify({sellerFlow:order.flow,sellerSegment:order.segment,fontes:body.fontes,certificateOrder:order})]);
    check(saved.rows.length,'analysis_balance_empty','Não há saldo disponível para esta análise.',409);
    if(!order.amountCents)return collect(a,id,{});
    if(canTestBypass(order)&&!checkoutReady())return publicOrder(id,order);
    order.checkout=await checkout(a,{id,amountCents:order.amountCents,flow:order.flow,segment:order.segment,pack});
    check(order.checkout?.id&&/^https:\/\/checkout\.stripe\.com\//.test(order.checkout.url),'certificate_checkout_invalid','Não foi possível abrir o pagamento.',502);
    await update(a,id,order);return publicOrder(id,order);
  }
  async function get(a,id){const o=await owned(a,id);return publicOrder(id,o,a);}
  async function waive(a,id,request={}){
    signed(a);check(hasUnlimitedAccess(a),'certificate_complimentary_required','Este acesso não permite dispensar o pagamento.',403);
    const order=await owned(a,id);
    if(['started','starting'].includes(order.status))return publicOrder(id,order,a);
    if(order.status==='paid')return collect(a,id,request);
    check(order.status==='pending','certificate_waiver_unavailable','Este pedido precisa de conferência antes de continuar.',409);
    const marked=await db().query(`UPDATE audita_audits SET request_payload=jsonb_set(request_payload,'{certificateOrder}',
      (request_payload->'certificateOrder') || $4::jsonb),updated_at=NOW()
      WHERE public_id=$1 AND tenant_id=$2 AND requested_by_user_id=$3 AND request_payload->'certificateOrder'->>'status'='pending' RETURNING public_id`,
      [id,a.tenantId,a.user.id,JSON.stringify({status:'paid',complimentary:true,waivedAt:now(),waivedBy:a.user.id})]);
    return marked.rows.length?collect(a,id,request):get(a,id);
  }
  async function testBypass(a,id,request={}){
    signed(a);check(testBypassEnabled(),'certificate_test_bypass_disabled','O bypass de teste não está habilitado neste ambiente.',403);
    const order=await owned(a,id);
    check((order.flow||'certificates')==='certificates','certificate_test_bypass_unavailable','O bypass de teste está disponível somente para emissão de certidões.',409);
    if(['started','starting'].includes(order.status))return publicOrder(id,order);
    if(order.status==='paid')return collect(a,id,request);
    check(order.status==='pending','certificate_test_bypass_unavailable','Este pedido precisa de conferência antes de continuar.',409);
    const marked=await db().query(`UPDATE audita_audits SET request_payload=jsonb_set(request_payload,'{certificateOrder}',
      (request_payload->'certificateOrder') || $4::jsonb),updated_at=NOW()
      WHERE public_id=$1 AND tenant_id=$2 AND requested_by_user_id=$3 AND request_payload->'certificateOrder'->>'status'='pending' RETURNING public_id`,
      [id,a.tenantId,a.user.id,JSON.stringify({status:'paid',testBypassed:true,testBypassedAt:now(),testBypassedBy:a.user.id})]);
    return marked.rows.length?collect(a,id,request):get(a,id);
  }
  async function collect(a,id,request){
    const order=await owned(a,id);if(order.status==='started')return publicOrder(id,order);
    check(order.status==='paid','certificate_payment_pending','Aguardando confirmação do pagamento.',409);
    const claim=await db().query("UPDATE audita_audits SET request_payload=jsonb_set(request_payload,'{certificateOrder,status}','\"starting\"'),updated_at=NOW() WHERE public_id=$1 AND tenant_id=$2 AND requested_by_user_id=$3 AND request_payload->'certificateOrder'->>'status'='paid' RETURNING public_id",[id,a.tenantId,a.user.id]);
    if(!claim.rows.length)return get(a,id);
    try{
      const result=await startAudit({...request,body:open(id,order.encryptedBody)},{consultaId:id,paidCertificateOrder:true,authContext:a});
      check(result?.consultaId===id,'certificate_collection_failed','Não foi possível iniciar a emissão. Contate a equipe.',503);
      order.status='started';order.startedAt=now();await update(a,id,order);return publicOrder(id,order);
    }catch(error){
      const count=(await db().query('SELECT count(*) AS count FROM audita_audit_executions WHERE audit_id=(SELECT id FROM audita_audits WHERE public_id=$1)',[id])).rows[0].count;
      // ponytail: never repeat provider calls after an ambiguous start; the team checks that order.
      order.status=Number(count)?'review_required':'paid';await update(a,id,order);throw error;
    }
  }
  async function paymentEvent(event){
    const s=event?.data?.object,m=s?.metadata||{};
    if(event.type==='charge.refunded' && s.amount_refunded>0){
      const row=await owned({tenantId:Number(m.audita_tenant_id),user:{id:Number(m.audita_user_id)}},m.certificate_order_id);
      if(row.pack>1&&s.amount_refunded>=row.amountCents)await db().query(`INSERT INTO audita_analysis_packs(order_id,tenant_id,user_id,quantity,remaining,revoked_at)
        VALUES($1,$2,$3,$4,0,NOW()) ON CONFLICT(order_id) DO UPDATE SET revoked_at=NOW()`,
        [m.certificate_order_id,m.audita_tenant_id,m.audita_user_id,row.pack]);
      return {tenantId:Number(m.audita_tenant_id)};
    }
    if(!['checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.async_payment_failed','checkout.session.expired'].includes(event.type))return {ignored:true,reason:'certificate_event_not_used'};
    const a={tenantId:Number(m.audita_tenant_id),user:{id:Number(m.audita_user_id)}},id=m.certificate_order_id,o=await owned(a,id);
    check(o.checkout?.id===s.id&&s.mode==='payment'&&s.currency==='brl'&&s.amount_total===o.amountCents,'certificate_payment_mismatch','Pagamento não corresponde ao pedido.',400);
    if(['started','starting','review_required'].includes(o.status))return {tenantId:a.tenantId};
    if(o.status==='paid'){await collect(a,id,{});return {tenantId:a.tenantId};}
    if(['checkout.session.expired','checkout.session.async_payment_failed'].includes(event.type)){
      await db().query("UPDATE audita_audits SET request_payload=jsonb_set(request_payload,'{certificateOrder,status}',$4::jsonb),updated_at=NOW() WHERE public_id=$1 AND tenant_id=$2 AND requested_by_user_id=$3 AND request_payload->'certificateOrder'->>'status'='pending'",[id,a.tenantId,a.user.id,JSON.stringify(event.type.endsWith('expired')?'expired':'failed')]);
      return {tenantId:a.tenantId};
    }
    if(s.payment_status!=='paid')return {ignored:true,reason:'certificate_payment_pending',tenantId:a.tenantId};
    if(o.pack>1){
      const grant=await db().query(`INSERT INTO audita_analysis_packs(order_id,tenant_id,user_id,quantity,remaining)
        VALUES($1,$2,$3,$4::integer,$4::integer-1) ON CONFLICT(order_id) DO UPDATE SET order_id=EXCLUDED.order_id RETURNING revoked_at`,[id,a.tenantId,a.user.id,o.pack]);
      if(grant.rows[0].revoked_at)return {ignored:true,reason:'pack_refunded'};
    }
    const marked=await db().query("UPDATE audita_audits SET request_payload=jsonb_set(jsonb_set(request_payload,'{certificateOrder,status}','\"paid\"'),'{certificateOrder,paidAt}',$4::jsonb),updated_at=NOW() WHERE public_id=$1 AND tenant_id=$2 AND requested_by_user_id=$3 AND request_payload->'certificateOrder'->>'status' IN ('pending','expired','failed') RETURNING public_id",[id,a.tenantId,a.user.id,JSON.stringify(now())]);
    if(marked.rows.length)await collect(a,id,{});return {tenantId:a.tenantId};
  }
  return {balance,create,get,collect,paymentEvent,testBypass,waive,testBypassEnabled,pricing:getPricing,ready:()=>Boolean(getDb()?.dbReady&&key())};
}
