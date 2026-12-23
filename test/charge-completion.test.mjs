import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildChargeCompletionMarkup} from '../charge-analysis.js';
const id = '00000000-0000-4000-8000-000000000001';
test('conclusão do extrato mostra apenas o principal e preserva o PDF privado', () => {
  const html = buildChargeCompletionMarkup({ id, analysisSummary: {
    documentCount: 2, disputedCount: 3, totalDisputed: 150, documentaryCoverage: 'partial',
    values: { updatedPrincipal: 180, doubleWithAdjustments: 330, damagesAmount: 0, estimatedClaimValue: 510 },
  } });
  assert.match(html, /Sua solicitação está completa/);
  assert.match(html, /O advogado responsável/);
  assert.match(html, /Valor principal<\/dt><dd>R\$\s*180,00/);
  assert.equal(html.split('R$').length,2);
  assert.doesNotMatch(html,/Resumo da análise|danos|indenização/i);
  assert.match(html, new RegExp('<iframe[^>]+src="/api/jec/petitions/' + id + '/pdf"'));
  assert.match(html, /download=1/); assert.match(html, /target="_blank" rel="noopener noreferrer"/);
  assert.match(html, /não é um protocolo judicial/);
  assert.doesNotMatch(html, /\/prepare|\/submit|Abrir portal oficial/);
});
test('old jobs retain the PDF link without inventing a monetary summary; invalid identifiers never become URLs', () => {
  const legacy = buildChargeCompletionMarkup({ id });
  assert.doesNotMatch(legacy, /Valor principal/); assert.match(legacy, /<iframe/); assert.doesNotMatch(legacy, /R\$/);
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

test('cartão exibe só o principal com a atualização disponível', async () => {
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
  assert.ok(html.includes(summary.interestOnly.adjustedDouble.toLocaleString('pt-BR',{minimumFractionDigits:2})));
  assert.equal(html.split('R$').length,2);
  audit.adjustment = {...partial, monetaryAdjustment:2, adjustedDouble:203.02, projected:4603.02};
  const full = buildChargeCompletionMarkup({id,analysisSummary:cardSummary(audit)},true);
  assert.ok(full.includes('203,02'));
  assert.equal(full.split('R$').length,2);
});

test('conclusão oculta projeções e danos morais e aceita o principal nominal como alternativa', () => {
  const check = (html,amount) => {
    assert.ok(html.includes('Valor principal'));
    assert.ok(html.includes(amount));
    assert.equal(html.split('R$').length,2);
    assert.doesNotMatch(html,/Resumo da análise|dano moral|danos morais|Projeção condicional|cenário|IPCA/i);
  };
  const summary = {
    adjustment: {projected:5124.14, adjustedDouble:724.14, monetaryAdjustment:15.67, estimatedInterest:43.30},
    simulation: {tier:{id:'itau-cobrancas-faixa-2'}, projection:10178.19, moral:4400,
      pending:true, advances:true, credits:true, indexed:true}
  };
  const render = () => buildChargeCompletionMarkup({id, analysisSummary:summary}, true);
  check(render(),'724,14');
  delete summary.adjustment;
  summary.values = {double:665.17,claim:5065.17,moralDamages:4400};
  check(render(),'665,17');
  delete summary.values.double;
  assert.doesNotMatch(render(),/Valor principal|R\$/);
});
