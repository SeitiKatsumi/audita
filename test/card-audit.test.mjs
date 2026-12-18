import assert from 'node:assert/strict';
import test from 'node:test';
import {parseCardStatements, calculateCardAudit, isCardFee} from '../services/card-audit.mjs';
import {createItauRefundService} from '../services/itau-refund.service.mjs';
import {cardAuditHtml} from '../services/card-audit-html.mjs';

test('tarifas, serviços, assistências e seguros exigem seleção do titular',()=>{
  for (const s of ['Anuidade', 'Emissão de cartão','2ª via do cartão','Pacote de serviços', 'Manutenção de conta',
    'Tarifa de saque','Tarifa de transferência','Avaliação emergencial de crédito','Tarifa de uso do crédito emergencial',
    'SMS','Serviços de SMS','Alertas','Seguro prestamista','Proteção financeira','Assistência residencial','Assistência veicular',
    'Clube de benefícios','Tarifa administrativa','Serviços de terceiros','Tarifa de processamento','Tarifa de cobrança',
    'Tarifa de inatividade','Fatura protegida','Outros serviços']) assert.ok(isCardFee(s),s);
  for (const s of ['Compra seguro','Estorno de seguro','Pagamento da fatura','Tarifa estornada','IOF rotativo','Supermercado']) assert.ok(!isCardFee(s),s);
  const txt='Vencimento: 10/01/2025\nTotal a pagar R$ 600,00\n12/12Seguro R$ 10,00\n12/12Seguro R$ 10,00\nTarifa de saque R$ 50,00';
  const p=parseCardStatements([[txt,txt]]);
  assert.equal(p.fees.length,2);
  assert.equal(p.fees[0].date,'2024-12-12');
  assert.equal(calculateCardAudit(p,[],{}).totals.simple,0);
  assert.equal(calculateCardAudit(p,[p.fees[1].id],{}).totals.simple,10);
  assert.throws(()=>calculateCardAudit(p,['invalid'],{}),/stale_selection/);
});

test('rateia uma vez, compara juros, multa e teto por operação, sem somar os excessos',()=>{
  const p=parseCardStatements([[
    'Vencimento: 10/04/2025\nTotal a pagar R$ 100,00\n06/04Tarifa de crédito emergencial R$ 10,00',
    'Vencimento: 10/05/2025\nTotal a pagar R$ 300,00\n10/04Saldo financiado rotativo 30 dias R$ 100,00\n08/05Juros do rotativo R$ 110,00\n08/05Multa rotativo R$ 4,00\n08/05Juros de mora rotativo R$ 2,00\n08/05IOF rotativo R$ 1,00'
  ]]);
  const audit=calculateCardAudit(p,[p.fees[0].id],{revolving:{'2025-04':10}});
  const op=audit.operations[0];
  assert.equal(op.principal,90);
  assert.equal(op.capExcess,14.4);
  assert.equal(op.rateExcess,91.8);
  assert.equal(op.excess,91.8);
  assert.equal(audit.totals.allocated,11.7);
  assert.equal(audit.totals.simple,113.5);
  assert.equal(audit.totals.double,227);
  assert.equal(audit.totals.claim,null);
  assert.equal(calculateCardAudit(p,[],{}).operations[0].excess,null);
});

test('parcelas com quadro ativo, sem confundir proposta, abatimento ou parcela faltante',()=>{
  const files=[['Vencimento: 10/01/2025\nTotal a pagar R$ 120,00',
    'Vencimento: 10/02/2025\n10/01Crédito por parcelamento da faturaR$ 100,00\nSeus parcelamentos de fatura ativos\nJuros e encargosIOF\nJaneiro/20251 de 2R$ 20,00R$ 1,00R$ 71,00',
    'Vencimento: 10/03/2025\nSeus parcelamentos de fatura ativos\nJuros e encargosIOF\nJaneiro/20252 de 2R$ 10,00R$ 1,00R$ 61,00',
    'Vencimento: 10/04/2025\nTotal a pagar R$ 85,00\nAté - R$ 367,71 de ajuste por teto de juros.']];
  const rates={installment:{'2025-01':10}};
  const a=calculateCardAudit(parseCardStatements(files),[],rates);
  assert.equal(a.operations[0].expected,15);
  assert.equal(a.totals.excess,15);
  assert.equal(a.totals.claim,30);
  assert.equal(a.totals.undisputed,85);
  assert.match(cardAuditHtml(a),/25478/);
  files[0].splice(2,1);
  const partial=calculateCardAudit(parseCardStatements(files),[],rates);
  assert.equal(partial.operations[0].excess,null);
  assert.equal(partial.totals.claim,null);
});

test('uma fatura do Mercado Pago não segue para a petição do Itaú',async()=>{
  const service=createItauRefundService({aiAnalyzer:()=>assert.fail('não enviar à IA do Itaú')});
  const text='Fatura • Acesse o app Mercado Pago\nVencimento: 10/01/2025\n06/01Tarifa de crédito emergencialR$ 14,90';
  const result=await service.analyze({buffer:Buffer.from(text),mimeType:'text/plain',fileName:'fatura.txt'});
  assert.equal(result.cardReviewRequired,true);
  const p=parseCardStatements([[text]]);
  const audit=calculateCardAudit(p,[p.fees[0].id],{});
  const auth={tenantId:1,userId:10};
  const saved=service.saveCardReview({audit,issuer:'Mercado Pago',sources:[{name:'fatura.txt',base64:Buffer.from(text).toString('base64')}],...auth});
  assert.ok(service.getCase(saved.id,{...auth,userId:20}).forbidden);
  assert.ok(service.getCase(saved.id,{...auth,tenantId:2}).forbidden);
  assert.ok(service.updateCase(saved.id,{},auth).forbidden);
  assert.equal(service.getCase(saved.id,auth).case.cardAudit.totals.simple,14.9);
});
