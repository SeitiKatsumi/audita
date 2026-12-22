import test from 'node:test';
import {buildCardReviewMarkup} from '../charge-analysis.js';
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

const incompleteSchedule = `Resumo da fatura
Vencimento: 10/01/2026
Total R$ 140,00
\fVencimento: 10/02/2026
10/01Pagamento da fatura de janeiro/2026R$ 40,00
10/01Crédito por parcelamento da faturaR$ 100,00
10/01Parcela da fatura de janeiro/2026Parcela 1 de 2R$ 60,00
\fVencimento: 10/03/2026
10/01Parcela da fatura de janeiro/2026Parcela 2 de 2R$ 60,00`;

test('fluxo pendente usa os vencimentos reais sem transformar a comparação em valor da causa',()=>{
  const audit=run(incompleteSchedule);
  const [r]=audit.pendingInstallments;
  assert.equal(r.inferred,false);
  assert.equal(r.total,120);
  assert.equal(r.reference,Math.round(20000 / (1.1**(-31/30)+1.1**(-59/30)))/100);
  assert.equal(audit.totals.simple,0);
  assert.equal(audit.operations[0].excess,null);
  assert.equal(cardScenarios(audit).projection,0);
  assert.match(cardAuditHtml(audit),/Total bruto sob investigação/);
  assert.equal(cardReviewResponse(audit,{id:'x'},false).audit.pendingInstallments,undefined);
  const estimate=run(incompleteSchedule.replace('10/01Crédito por parcelamento da faturaR$ 100,00',''));
  assert.equal(estimate.pendingInstallments[0].inferred,true);
  assert.equal(estimate.pendingInstallments[0].principal,100);
  assert.equal(estimate.operations[0].original,null);
});

test('comparação bruta preserva sinais e exclui planos incompletos, estornos e antecipações',()=>{
  assert.ok(run(incompleteSchedule,25).pendingInstallments[0].difference < 0);
  for(const text of [
    incompleteSchedule.replace('140,00','139,00'),
    incompleteSchedule.replace('2 de 2','3 de 3'),
    incompleteSchedule.replace('10/03','10/04'),
    incompleteSchedule+'\n02/03EstornoR$ 2,00',
    incompleteSchedule+'\n10/01Pagamento da antecipação do parcelamento de faturaR$ 4,00',
    incompleteSchedule.replace('10/01Crédito','09/01Pagamento da faturaR$ 5,00\n10/01Crédito')
  ]) assert.equal(run(text).pendingInstallments,undefined);
  assert.equal(run(incompleteSchedule,null).pendingInstallments,undefined);
  assert.equal(run().pendingInstallments,undefined);
});

test('mudança da numeração exige entrada igual e aparece na conferência',()=>{
  const text=incompleteSchedule.replace('140,00','160,00').replace(' 40,00',' 60,00')
    .replace('2 de 2','3 de 3').replace('10/01Parcela da fatura de janeiro/2026Parcela 3','09/01Parcela da fatura de janeiro/2026Parcela 3');
  const result=run(text);
  assert.equal(result.pendingInstallments[0].changed,true);
  assert.deepEqual(result.pendingInstallments[0].otherDates,['2026-01-09']);
  assert.match(cardAuditHtml(result),/A numeração muda/);
  assert.equal(result.totals.simple,0);
});

const maximumRates=['01','02','03'].map(m=>({data:'01/'+m+'/2026',valor:'1'}));
const chargedPlan=incompleteSchedule+'\n01/03Tarifa avulsaR$ 8,00';

test('simulação máxima distribui o dobro e atualiza o nominal uma vez sem mudar a contratação',()=>{
  const audit=run(chargedPlan);
  const original=structuredClone(audit);
  delete original.pendingInstallments;
  original.adjustment=simulateCardAdjustment(original,maximumRates,'2026-03-31');
  audit.adjustment=simulateCardAdjustment(audit,maximumRates,'2026-03-31');
  const m=audit.adjustment.pendingMaximum;
  assert.equal(m.nominal,audit.pendingInstallments[0].difference);
  assert.equal(m.doubled,2*m.nominal);
  const a=Math.round(m.nominal*50)/100,b=Number((m.nominal-a).toFixed(2));
  const r=n=>Math.round(n*100)/100;
  assert.equal(m.correction,r(r(a*0.0201)+r(b*0.01)));
  assert.equal(m.interest,r(r(a*0.01*49/30.4375)+r(b*0.01*21/30.4375)));
  assert.equal(m.projection,r(original.adjustment.projected+m.doubled+m.interest+m.correction));
  assert.equal(m.projection,r(m.material+m.moral));
  assert.equal(cardClaimCents(audit),cardClaimCents(original));
  assert.deepEqual(audit.totals,original.totals);
  const html=cardAuditHtml(audit);
  const cover=html.split('<h2 class="nominal">')[0];
  assert.match(cover,/Simulação máxima condicional/);
  assert.match(cover,/O recebimento não é garantido/);
  for (const value of [m.material,m.moral,m.projection,m.previous,m.increase]) {
    assert.ok(cover.includes('R$ '+value.toLocaleString('pt-BR',{minimumFractionDigits:2})));
  }
  assert.doesNotMatch(cover,/Projeção parcial/);
  assert.doesNotMatch(cardAuditHtml(original),/Simulação máxima condicional/);
  assert.equal(cardReviewResponse(audit,{id:'x'},false).audit.adjustment,undefined);
});

test('a simulação deduz o rateio anterior com IOF simples e sua atualização',()=>{
  const audit=run(chargedPlan);
  const op=audit.operations[0];
  op.adjustments[0].allocated=1;
  op.deducted.interest=0.9;
  op.deducted.iof=0.1;
  audit.totals.simple+=1;
  audit.totals.double+=1.9;
  const a=simulateCardAdjustment(audit,maximumRates,'2026-03-31');
  const m=a.pendingMaximum;
  assert.equal(m.allocated,1);
  assert.equal(m.counted,1.94);
  assert.equal(m.increase,Number((m.doubled+m.correction+m.interest-m.counted).toFixed(2)));
  assert.equal(m.previous,a.projected);
  op.deducted.iof=0;
  assert.equal(simulateCardAdjustment(audit,maximumRates,'2026-03-31').pendingMaximum,undefined);
});

test('omitir a hipótese sem série completa, com datas futuras, operação repetida ou sem aumento',()=>{
  const adjust=subject=>simulateCardAdjustment(subject,maximumRates,'2026-03-31');
  const audit=run(chargedPlan);
  assert.equal(simulateCardAdjustment(audit,maximumRates.slice(2),'2026-03-31').pendingMaximum,undefined);
  assert.equal(adjust(run(chargedPlan,25)).pendingMaximum,undefined);
  const repeat=structuredClone(audit);
  repeat.pendingInstallments.push(repeat.pendingInstallments[0]);
  assert.equal(adjust(repeat).pendingMaximum,undefined);
  audit.operations[0].entries[1].due='2026-04-10';
  assert.equal(adjust(audit).pendingMaximum,undefined);
});

test('prévia usa o cenário condicional do PDF e mantém a faixa original para contratação',()=>{
  const plan=chargedPlan.replace(/(\d+),00/g,(_,n)=>Number(n)*100+',00').replace('avulsaR$ 800,00','avulsaR$ 2.500,00');
  const audit=run(plan);
  audit.automatic=true;
  audit.adjustment=simulateCardAdjustment(audit,maximumRates,'2026-03-31');
  const claim=cardClaimCents(audit);
  const saved={id:'teste'};
  for (const issuer of ['Banco Exemplo','Mercado Pago']) {
    audit.issuer=issuer;
    const preview=cardReviewResponse(audit,saved,false);
    assert.equal(preview.tier.id,'itau-cobrancas-faixa-1');
    assert.equal(preview.simulation.tier.id,'itau-cobrancas-faixa-2');
    assert.equal(preview.simulation.pending,true);
    assert.equal(preview.simulation.credits,false);
    assert.equal(preview.simulation.advances,false);
    assert.equal(preview.simulation.indexed,true);
    assert.doesNotMatch(JSON.stringify(preview),/projection|moral|pendingMaximum|adjustment|totals/);
    const html=buildCardReviewMarkup(preview);
    assert.match(html,/Você tem para receber entre <span class="charge-result-amount">R\$ 10 mil e R\$ 20 mil<\/span>/);
    assert.doesNotMatch(html,/estimativa inicial|R\$ 2\.999|cenário mais favorável/i);
    assert.match(html,/diferenças dos parcelamentos/);
    assert.match(html,/juros e dano moral\. Não há garantia de recebimento\./);
    assert.doesNotMatch(html,/hipotético/i);
    assert.match(html,/view-itau-options/);
    assert.doesNotMatch(html,/card-pdf|quitação|origem dos créditos/);
    const authorized=cardReviewResponse(audit,saved,true);
    assert.equal(authorized.simulation.projection,audit.adjustment.pendingMaximum.projection);
    const staffHtml=buildCardReviewMarkup(authorized);
    assert.match(staffHtml,/Projeção condicional de/);
    assert.doesNotMatch(staffHtml,/hipotético/i);
    assert.equal(cardClaimCents(audit),claim);
  }
  assert.equal(cardReviewResponse(audit,null,false).simulation,undefined);
  audit.automatic=false;
  assert.equal(cardReviewResponse(audit,saved,false).simulation,undefined);
});

test('prévia distingue antecipações e créditos sem somar hipóteses alternativas',()=>{
  const audit=run(statement+'\n04/02Crédito concedidoR$ 3,00\fVencimento: 10/03/2026\n02/03Tarifa avulsaR$ 15,00');
  audit.automatic=true;
  audit.adjustment=simulateCardAdjustment(audit,maximumRates,'2026-03-31');
  const saved={id:'teste'};
  const response=cardReviewResponse(audit,saved,true);
  const expected=cardScenarios({...audit.creditReview,adjustment:audit.adjustment.creditAdjustment});
  assert.equal(response.simulation.projection,expected.projection);
  assert.equal(response.simulation.credits,true);
  assert.equal(response.simulation.advances,true);
  assert.equal(response.simulation.pending,false);
  const html=buildCardReviewMarkup({...response,access:{mode:'success'}});
  assert.doesNotMatch(html,/estimativa inicial|nessa mesma faixa/i);
  assert.match(html,/quitações antecipadas e a origem dos créditos/);
  assert.match(html,/start-recovery/);
  assert.doesNotMatch(html,/view-itau-options/);
  delete audit.adjustment.creditAdjustment;
  assert.equal(cardReviewResponse(audit,saved,false).simulation,undefined);
});

test('prévia respeita limites da faixa, falta de aumento e hipóteses nominais',()=>{
  const audit=run();
  audit.automatic=true;
  const saved={id:'teste'};
  const preview=()=>cardReviewResponse(audit,saved,false);
  assert.equal(preview().simulation.indexed,false);
  assert.equal(preview().simulation.advances,true);
  assert.equal(preview().simulation.credits,false);
  for (const [extra,id] of [[2790,1],[2790.01,2],[7790,2],[7790.01,3],[13790,3]]) {
    audit.prepayments[0].difference=extra;
    const result=preview();
    assert.equal(result.simulation.tier.id,'itau-cobrancas-faixa-'+id);
    const heading=buildCardReviewMarkup(result).match(/class="charge-result-amount">([^<]+)/);
    assert.equal(heading?.[1],['R$ 2.999 e R$ 10 mil','R$ 10 mil e R$ 20 mil','R$ 20 mil e R$ 32 mil'][id-1]);
  }
  audit.prepayments[0].difference=13790.01;
  assert.equal(preview().simulation.aboveCents,3200000);
  assert.doesNotMatch(buildCardReviewMarkup(preview()),/receber entre|cenário mais favorável/i);
  assert.match(buildCardReviewMarkup(preview()),/Acima de R\$\s*32\.000,00/);
  audit.prepayments=[];
  assert.equal(preview().simulation,undefined);
  assert.doesNotMatch(buildCardReviewMarkup(preview()),/cenário mais favorável/i);
});
