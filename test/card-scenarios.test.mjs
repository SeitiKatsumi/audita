import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateCardAudit, parseCardStatements} from '../services/card-audit.mjs';
import {cardScenarios} from '../services/card-scenarios.mjs';
import {cardClaimCents, cardReviewResponse, simulateCardAdjustment} from '../services/card-adjustment.mjs';
import {cardAuditHtml} from '../services/card-audit-html.mjs';

const statement = `Fatura
Vencimento: 10/02/2026
05/01Crédito por parcelamento da faturaR$ 100,00
05/01Pagamento da fatura de janeiro/2026Parcela 1 de 3R$ 61,00
05/01Parcela da fatura de janeiro/2026Parcela 2 de 3R$ 61,00
05/01Parcela da fatura de janeiro/2026Parcela 3 de 3R$ 61,00
02/02Pagamento da antecipação do parcelamento de faturaR$ 55,00
02/02Desconto por antecipação do parcelamento de faturaR$ 6,00
03/02Tarifa de crédito emergencialR$ 10,00
Seus parcelamentos de fatura ativos
Fatura Parcela Juros e encargos IOF Valor da parcela
Janeiro/2026 2 de 3 R$ 15,00 R$ 1,00 R$ 61,00`;
function run(text=statement,rate=10) {
  const parsed = parseCardStatements([[...text.split("\f")]]);
  return calculateCardAudit(parsed,parsed.fees.map(f=>f.id),{installment:{'2026-01':rate}});
}

test('a hipótese adicional usa o saldo amortizado e não altera o caso nem o checkout',()=>{
  const audit=run();
  assert.equal(audit.operations[0].excess,null);
  assert.equal(audit.prepayments[0].difference,5);
  assert.equal(audit.totals.simple,10);
  const base = structuredClone(audit);
  base.prepayments=[];
  for (const item of [audit,base]) {
    item.automatic=true;
    item.adjustment=simulateCardAdjustment(item,[{data:'01/02/2026',valor:'1'}],'2026-02-28');
  }
  const s=cardScenarios(audit);
  assert.equal(s.additional,5);
  assert.equal(s.extraUpdate,0.08);
  assert.equal(s.projection,Number((base.adjustment.projected+10.08).toFixed(2)));
  assert.equal(cardClaimCents(audit),cardClaimCents(base));
  assert.deepEqual(audit.totals,base.totals);
  assert.equal(audit.totals.claim,null);
  assert.equal(cardReviewResponse(audit,{id:'x'},false).audit.prepayments,undefined);
  assert.match(cardAuditHtml(audit),/Antecipações com vínculo provável/);
});

test('sem ligação unívoca, sem média ou sem diferença não há acréscimo',()=>{
  for(const text of [
    statement.replace('R$ 6,00','R$ 7,00'),
    statement.replace('02/02Desconto','01/02Desconto'),
    statement.replace('02/02Desconto','02/02/2025Desconto'),
    statement.replace('Pagamento da fatura','Outra descrição'),
    statement.replace('1 de 3','1 de 4'),
    statement.replace('15,00','13,00'),
    statement.replace('3 de 3R','4 de 3R'),
    statement.replace('encargos IOF','encargos'),
    statement+'\n02/02EstornoR$ 10,00',
    statement+'\n02/02Desconto por antecipação do parcelamento de faturaR$ 6,00',
    statement+'\nJaneiro/2026 2 de 3 R$ 15,00 R$ 1,00 R$ 61,00'
  ]) assert.equal(run(text).prepayments.length,0,text);
  for (const rate of [null,16]) assert.equal(run(statement,rate).prepayments.length,0);
});

test('alertas de periodicidade respeitam o limite de 30 dias, sem nova soma',()=>{
  for(const issuer of ['Itaú','Mercado Pago','Banco Exemplo']) {
    const audit=run('Fatura '+issuer+'\n01/01/2026 AVAL.EMERG.CRÉDITO R$ 12,00\n30/01/2026 Tarifa de crédito de emergência R$ 12,00\n01/03/2026 Crédito emergencial R$ 12,00');
    const s=cardScenarios(audit);
    assert.deepEqual(s.alerts.map(r=>r.days),[29]);
    assert.equal(s.projection,4472);
    assert.equal(s.baseProjection,s.projection);
    assert.equal(s.cap,null);
    assert.equal(s.indexed,false);
    assert.doesNotMatch(cardAuditHtml(audit),/antecipações com vínculo provável|\bNaN\b|undefined/i);
    audit.fees[0].included=false;
    assert.equal(cardScenarios(audit).alerts.length,0);
  }
});

test('créditos sem vínculo só admitem uma variante separada, sem remover estornos',()=>{
  const original=run(), pending=run(statement+'\n04/02Crédito concedidoR$ 3,00');
  assert.equal(pending.prepayments.length,0);
  assert.equal(pending.totals.simple,0);
  assert.deepEqual(pending.creditReview.totals, original.totals);
  assert.equal(pending.creditReview.prepayments.length,1);
  assert.match(cardAuditHtml(pending),/Hipótese alternativa/);
  for (const suffix of ['EstornoR$ 3,00','Crédito concedidoR$ 10,00','Crédito concedido de seguroR$ 3,00']) {
    const result=run(statement+'\n04/02'+suffix);
    assert.equal(result.prepayments.length,0);
    assert.equal(result.creditReview,undefined);
  }
  const mixed=run(statement+'\n04/02Crédito concedidoR$ 3,00\n04/02EstornoR$ 2,00');
  assert.equal(mixed.creditReview,undefined);
});

test('correção de créditos sem vínculo independe da base cobrada no checkout',()=>{
  const audit=run(statement+'\n04/02Crédito concedidoR$ 3,00\fVencimento: 10/03/2026\n02/03Tarifa avulsaR$ 15,00');
  const rates=[{data:'01/02/2026',valor:'1'},{data:'01/03/2026',valor:'0'}];
  audit.adjustment=simulateCardAdjustment(audit,rates,'2026-03-25');
  assert.equal(audit.totals.simple,15);
  assert.equal(audit.creditReview.totals.simple,25);
  assert.ok(audit.adjustment.creditAdjustment.prepayments);
  assert.equal(cardClaimCents(audit),Math.round(audit.adjustment.projected*100));
  assert.equal(cardScenarios(audit).extra.length,0);
  assert.equal(audit.creditReview.prepayments.length,1);
  assert.equal(cardReviewResponse(audit,{id:'exemplo'},false).audit.creditReview,undefined);
});
