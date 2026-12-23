import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildChargeCompletionMarkup} from '../charge-analysis.js';
const id = '00000000-0000-4000-8000-000000000001';
test('completion shows the saved amounts, partial coverage and original private PDF without new generation', () => {
  const html = buildChargeCompletionMarkup({ id, analysisSummary: {
    documentCount: 2, disputedCount: 3, totalDisputed: 150, documentaryCoverage: 'partial',
    values: { updatedPrincipal: 180, doubleWithAdjustments: 330, damagesAmount: 0, estimatedClaimValue: 510 },
  } });
  assert.match(html, /Sua solicitação está completa/);
  assert.match(html, /O advogado responsável/);
  assert.match(html, /Resumo da análise/);
  assert.match(html, /Apuração parcial/);
  assert.match(html, /R\$\s*150,00/); assert.match(html, /R\$\s*510,00/); assert.match(html, /R\$\s*0,00/);
  assert.match(html, new RegExp('<iframe[^>]+src="/api/jec/petitions/' + id + '/pdf"'));
  assert.match(html, /download=1/); assert.match(html, /target="_blank" rel="noopener noreferrer"/);
  assert.match(html, /não é um protocolo judicial/);
  assert.doesNotMatch(html, /\/prepare|\/submit|Abrir portal oficial/);
});
test('old jobs retain the PDF link without inventing a monetary summary; invalid identifiers never become URLs', () => {
  const legacy = buildChargeCompletionMarkup({ id });
  assert.match(legacy, /detalhes desta solicitação/); assert.match(legacy, /<iframe/); assert.doesNotMatch(legacy, /R\$/);
  const unsafe = buildChargeCompletionMarkup({ id: '<img src=x onerror=alert(1)>' });
  assert.doesNotMatch(unsafe, /<img|<iframe|href=/); assert.match(unsafe, /&lt;img/);
});
test('owner PDF route only reads persisted bytes, authenticates the session and prohibits caching', () => {
  const server = readFileSync(new URL('../server.mjs', import.meta.url), 'utf8');
  const start = server.indexOf('const customerPetitionPdf =');
  const end = server.indexOf('if (pathname === "/api/jec/petitions/prepare"', start);
  const route = server.slice(start, end);
  assert.ok(start > 0 && end > start);
  assert.match(route, /getSessionUser\(request\)/); assert.match(route, /lawyerQueue.customerReport/);
  assert.match(route, /private, no-store/); assert.match(route, /SAMEORIGIN/);
  assert.match(route, /attachment.*inline/);
  assert.doesNotMatch(route, /createJecPetitionPdf|generateFromCaseData|\.submit\(/);
});

test('cartão separa máximo condicional, juros e total nominal sem somar duas vezes', async () => {
  const {cardSummary} = await import('../services/card-petition.mjs');
  const {cardInterestOnly} = await import('../services/card-adjustment.mjs');
  const audit = {automatic:true, invoices:[{month:'2025-01'}], operations:[],
    fees:[{label:"Seguro",included:true,date:'2025-01-01',amount:100,month:'2025-01'}],
    totals:{simple:100,double:200,moralDamages:4400,projectedClaim:4600,claim:4600},
    prepayments:[{difference:1300}]};
  const partial = cardInterestOnly(audit,'2025-02-01');
  assert.equal(partial.projected,4601.02);
  assert.equal(cardInterestOnly(audit,'2024-12-01'),null);
  const summary = cardSummary(audit);
  assert.equal(summary.simulation.projection,7200);
  assert.equal(summary.values.claim,4600);
  const html = buildChargeCompletionMarkup({id,analysisSummary:summary},true);
  assert.match(html,/7\.200,00/);
  assert.match(html,/IPCA pendente/);
  audit.adjustment = {...partial, monetaryAdjustment:2, adjustedDouble:203.02, projected:4603.02};
  const full = buildChargeCompletionMarkup({id,analysisSummary:cardSummary(audit)},true);
  assert.match(full,/4\.603,02/);
  assert.doesNotMatch(full,/IPCA pendente/);
});

test('conclusão destaca a projeção salva antes da base, sem somar os cenários', () => {
  const summary = {
    adjustment: {projected:5124.14, adjustedDouble:724.14, monetaryAdjustment:15.67, estimatedInterest:43.30},
    simulation: {tier:{id:'itau-cobrancas-faixa-2'}, projection:10178.19, moral:4400,
      pending:true, advances:true, credits:true, indexed:true}
  };
  const render = () => buildChargeCompletionMarkup({id, analysisSummary:summary}, true);
  const html = render();
  assert.match(html,/charge-completion-total"><dt>Projeção condicional da prévia<\/dt><dd>[^<]*10\.178,19/);
  assert.equal(html.split('10.178,19').length, 2);
  assert.match(html,/10\.178,19.*parcelamentos.*quitações antecipadas.*origem dos créditos.*5\.124,14/s);
  assert.equal(html.split('charge-completion-total').length, 2);
  delete summary.simulation;
  assert.match(render(),/charge-completion-total"><dt>Pedido base[^<]*<\/dt><dd>[^<]*5\.124,14/);
});
