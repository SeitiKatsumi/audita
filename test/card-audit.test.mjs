import assert from 'node:assert/strict';
import test from 'node:test';
import {parseCardStatements, calculateCardAudit, isCardFee} from '../services/card-audit.mjs';
import {createItauRefundService, ITAU_CANDIDATE_CATALOG} from '../services/itau-refund.service.mjs';
import {cardReviewResponse, simulateCardAdjustment} from '../services/card-adjustment.mjs';
import {identifyCardIssuer, cardSummary} from '../services/card-petition.mjs';
import {cardAuditHtml} from '../services/card-audit-html.mjs';
import {prepareJecPetition} from '../services/jec-petition.service.mjs';

test('reconhece o catálogo Itaú e as famílias de tarifas sem incluir compras e transferências', () => {
  for (const item of ITAU_CANDIDATE_CATALOG) {
    for (const label of [item.label, ...item.aliases]) assert.ok(isCardFee(label), label);
  }
  const charges = ['Anuidade de cartão', 'Emissão e segunda via de cartão', 'Pacotes de serviços bancários',
    'Tarifas de manutenção de conta', 'Tarifas de saque e transferências', 'Tarifas de avaliação emergencial de crédito',
    'Serviços de SMS e alertas', 'Seguros e proteções financeiras', 'Assistências residenciais e veiculares',
    'Clubes de benefícios', 'Tarifas administrativas', 'Serviços de terceiros', 'Tarifas de processamento e cobrança',
    'Outras cobranças sem autorização', 'Perda de renda', 'Taxa de saque', 'Taxa de transferência',
    'ITAU SEG AP PF', 'SISDEB ITAU SEGUROS', 'PAGAM CONTRATO', 'ITAÚ VIDA'];
  const other = ['Saque no caixa', 'Transferência via Pix', 'Compra de seguro', 'Pagamento da fatura'];
  const lines = [...charges, ...other].map(label => '01/04/2025 ' + label + ' R$ 1,00');
  const parsed = parseCardStatements([['Vencimento: 10/04/2025\nTotal a pagar R$ 90,00\n' + lines.join('\n')]]);
  assert.deepEqual(parsed.fees.map(f => f.label), charges);
  assert.equal(calculateCardAudit(parsed, [], {}).totals.simple, 0);
  const selected = calculateCardAudit(parsed, parsed.fees.map(f => f.id), {});
  assert.equal(selected.totals.simple, charges.length);
  assert.equal(selected.items.find(item => item.label === 'Seguros e proteções').simple, 7);
});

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
  const unselected=calculateCardAudit(p,[],{}).totals;
  assert.equal(unselected.simple,0);
  assert.equal(unselected.moralDamages,0);
  assert.equal(unselected.projectedClaim,null);
  assert.equal(unselected.claim,null);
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
  assert.equal(op.date, '2025-04-10');
  assert.equal(op.entries[0].due, '2025-05-10');
  assert.equal(op.entries[0].date, '2025-05-08');
  assert.deepEqual(op.adjustments, [{month:'2025-05', due:'2025-05-10', allocated:11.7, excess:91.8}]);
  assert.equal(op.principal,90);
  assert.equal(op.original,100);
  assert.deepEqual(op.deducted,{interest:11,fine:.4,late:.2,iof:.1});
  assert.equal(op.fineExcess,1.8);
  assert.equal(audit.items.reduce((sum,i)=>sum+Math.round(i.double*100),0),22690);
  assert.deepEqual(audit.items.filter(i=>i.singleOnly),[{label:'IOF proporcional',simple:.1,double:.1,singleOnly:true}]);
  const html=cardAuditHtml(audit);
  assert.ok(html.includes('Projeção parcial (2 + 3)<strong class="">R$ 4.626,90</strong>'));
  assert.match(html,/Rateio a deduzir/);
  assert.match(html,/IOF proporcional · simples<\/td><td>0,10<\/td><td>0,10/);
  assert.match(html,/21,70<\/td><td>43,30/);
  assert.match(html,/Projeção parcial<\/td><td>4\.513,50<\/td><td>4\.626,90/);
  assert.match(html,/Valor da causa para revisão · Pendente/);
  assert.match(html,/10,00% ao mês · 213,84% ao ano equivalente/);
  assert.match(html,/Critério aplicado · Média do BCB e multa excedente/);
  assert.equal(op.capExcess,14.4);
  assert.equal(op.rateExcess,91.8);
  assert.equal(op.excess,91.8);
  assert.equal(audit.totals.allocated,11.7);
  assert.equal(audit.totals.simple,113.5);
  assert.equal(audit.totals.double,226.9);
  assert.equal(audit.totals.iof,.1);
  assert.equal(audit.totals.moralDamages,4400);
  assert.equal(audit.totals.projectedClaim,4626.9);
  assert.equal(audit.totals.claim,null);
  assert.equal(calculateCardAudit(p,[],{}).operations[0].excess,null);
});

test('IOF simples por tarifa, critério por operação e dano moral único no total',()=>{
  const parsed=parseCardStatements([[
    'Vencimento: 10/04/2025\nTotal a pagar R$ 100,00\n06/04Tarifa de saque R$ 5,00\n07/04Seguro R$ 5,00',
    'Vencimento: 10/05/2025\nTotal a pagar R$ 300,00\n10/04Saldo financiado rotativo 30 dias R$ 100,00\n08/05Juros do rotativo R$ 110,00\n08/05IOF rotativo R$ 0,50',
    'Vencimento: 10/06/2025\nTotal a pagar R$ 45,00'
  ]]);
  for(const [rate,criterion] of [[110,'cap'],[100,'tie']]) {
    const a=calculateCardAudit(parsed,parsed.fees.map(f=>f.id),{revolving:{'2025-04':rate}});
    assert.equal(a.operations[0].criterion,criterion);
    assert.equal(a.totals.excess,9);
    assert.equal(a.totals.iof,.05);
    assert.equal(a.totals.double,60.05);
    assert.equal(a.totals.claim,4460.05);
    assert.equal(a.totals.undisputed,45);
    const html=cardAuditHtml(a);
    assert.match(html,/10,53<\/td><td>21,03/);
    assert.match(html,/10,52<\/td><td>21,02/);
  }
});

test('parcelas com quadro ativo, sem confundir proposta, abatimento ou parcela faltante',()=>{
  const files=[['Vencimento: 10/01/2025\nTotal a pagar R$ 120,00',
    'Vencimento: 10/02/2025\nTotal a pagar R$ 71,00\n10/01Crédito por parcelamento da faturaR$ 100,00\nSeus parcelamentos de fatura ativos\nJuros e encargosIOF\nJaneiro/20251 de 2R$ 20,00R$ 1,00R$ 71,00',
    'Vencimento: 10/03/2025\nTotal a pagar R$ 61,00\nSeus parcelamentos de fatura ativos\nJuros e encargosIOF\nJaneiro/20252 de 2R$ 10,00R$ 1,00R$ 61,00',
    'Vencimento: 10/04/2025\nTotal a pagar R$ 85,00\nAté - R$ 367,71 de ajuste por teto de juros.']];
  const rates={installment:{'2025-01':10}};
  const a=calculateCardAudit(parseCardStatements(files),[],rates);
  assert.equal(a.operations[0].expected,15);
  assert.equal(a.operations[0].date, '2025-01-10');
  assert.deepEqual(a.operations[0].entries.map(e => e.due), ['2025-02-10', '2025-03-10']);
  assert.deepEqual(a.operations[0].adjustments, [
    {month:'2025-02', due:'2025-02-10', allocated:0, excess:5},
    {month:'2025-03', due:'2025-03-10', allocated:0, excess:10},
  ]);
  assert.equal(a.totals.excess,15);
  assert.equal(a.totals.double,30);
  assert.equal(a.totals.claim,4430);
  assert.equal(a.totals.projectedClaim,a.totals.claim);
  assert.match(cardAuditHtml(a),/Valor da causa para revisão · R\$ 4\.430,00/);
  assert.equal(a.totals.undisputed,85);
  assert.match(cardAuditHtml(a),/25478/);
  files[0].splice(2,1);
  const partial=calculateCardAudit(parseCardStatements(files),[],rates);
  assert.equal(partial.operations[0].excess,null);
  assert.equal(partial.operations[0].adjustments[0].excess, null);
  assert.equal(partial.totals.claim,null);
  assert.equal(partial.totals.undisputed,null);
  assert.deepEqual(partial.missingMonths,['2025-03']);
});

test('parcelamentos simultâneos usam o maior excesso de cada operação, sem reunir os principais', () => {
  const parsed = parseCardStatements([[
    'Vencimento: 10/01/2025\nTotal a pagar R$ 100,00',
    'Vencimento: 10/02/2025\nTotal a pagar R$ 200,00\n10/01Crédito por parcelamento da fatura R$ 100,00\nSeus parcelamentos de fatura ativos\nJuros e encargos IOF\nJaneiro/2025 1 de 2 R$ 80,00 R$ 1,00 R$ 131,00',
    'Vencimento: 10/03/2025\nTotal a pagar R$ 300,00\n10/02Crédito por parcelamento da fatura R$ 150,00\nSeus parcelamentos de fatura ativos\nJuros e encargos IOF\nJaneiro/2025 2 de 2 R$ 40,00 R$ 1,00 R$ 91,00\nFevereiro/2025 1 de 1 R$ 30,00 R$ 1,00 R$ 181,00',
  ]]);
  const audit = calculateCardAudit(parsed, [], {installment: {'2025-01': 75, '2025-02': 10}});
  const [first, second] = audit.operations;
  assert.equal(first.capExcess, 20);
  assert.equal(first.rateExcess, 7.5);
  assert.equal(first.criterion, 'cap');
  assert.deepEqual(first.adjustments.map(a => a.excess), [0, 20]);
  assert.equal(second.capExcess, 0);
  assert.equal(second.rateExcess, 15);
  assert.equal(second.criterion, 'rate');
  assert.deepEqual(second.adjustments.map(a => a.excess), [15]);
  assert.equal(audit.totals.excess, 35);
  assert.equal(audit.totals.claim, null);
});

test('o rateio mensal fecha em centavos com os encargos deduzidos e o excesso em cada critério', () => {
  const parsed = parseCardStatements([[
    'Vencimento: 10/01/2025\nTotal a pagar R$ 300,00\n09/01Seguro R$ 100,00',
    'Vencimento: 10/02/2025\nTotal a pagar R$ 200,00\n10/01Crédito por parcelamento da fatura R$ 100,00\nSeus parcelamentos de fatura ativos\nJuros e encargos IOF\nJaneiro/2025 1 de 2 R$ 80,02 R$ 1,00 R$ 131,02',
    'Vencimento: 10/03/2025\nTotal a pagar R$ 300,00\nSeus parcelamentos de fatura ativos\nJuros e encargos IOF\nJaneiro/2025 2 de 2 R$ 40,00 R$ 1,00 R$ 91,00',
  ]]);
  const cents = n => Math.round(n * 100);
  for (const rate of [10, 75]) {
    const {operations:[op]} = calculateCardAudit(parsed, [parsed.fees[0].id], {installment: {'2025-01': rate}});
    assert.equal(op.adjustments.reduce((s,a) => s + cents(a.allocated), 0),
      Object.values(op.deducted).reduce((s,value) => s + cents(value), 0));
    assert.equal(op.adjustments.reduce((s,a) => s + cents(a.excess), 0), cents(op.excess));
  }
});

test('IOF sem título exige confirmação em parcela posterior, total dos juros e amortização integral',()=>{
  const files=[
    'Vencimento: 10/01/2025\nTotal a pagar R$ 120,00',
    'Vencimento: 10/02/2025\nTotal a pagar R$ 61,00\n10/01Crédito por parcelamento da faturaR$ 100,00\n10/01Parcela da fatura de janeiro/2025Parcela 1 de 2R$ 61,00\nSeus parcelamentos de fatura ativos\nFatura Parcela Juros e encargos Valor da parcela\nJaneiro/20251 de 2R$ 15,00R$ 1,00R$ 61,00\nValor total de juros e encargos de operações de crédito: R$ 15,00',
    'Vencimento: 10/03/2025\nTotal a pagar R$ 61,00\nSeus parcelamentos de fatura ativos\nJuros e encargosIOF\nJaneiro/20252 de 2R$ 5,00R$ 1,00R$ 61,00',
  ];
  const audit=pages=>calculateCardAudit(parseCardStatements([pages]),[],{installment:{'2025-01':5}});
  const a=audit(files),op=a.operations[0];
  assert.equal(op.entries.length,2);
  assert.ok(op.iofInferred && op.entries[0].iofInferred && !op.entries[1].iofInferred);
  assert.equal(op.iof,2);
  assert.equal(op.excess,12.25);
  assert.equal(a.totals.claim,null);
  assert.equal(a.totals.undisputed,null);
  for (const tweak of [['100,00','105,00'],[': R$ 15,00',': R$ 11,00'],['1,00R$','1,07R$'],['IOF','']]) {
    const b=audit(files.map(s=>s.replace(...tweak)));
    assert.equal(b.operations[0].excess,null);
    assert.equal(b.operations[0].iofInferred,false);
  }
});

test('créditos, estornos e descontos sinalizados não se tornam tarifas nem liberam os totais finais',()=>{
  const start='Vencimento: 10/03/2025\nTotal a pagar R$ 90,00\n02/03Seguro R$ 10,00\n';
  for(const line of ['03/03Estorno de seguroR$ 10,00','03/03Seguro R$ -10,00','03/03Tarifa −R$ 10,00','03/03Seguro R$ 10,00 C','03/03Seguro R$ (10,00)','03/03Abatimento de seguro R$ 10,00']){
    const parsed=parseCardStatements([[start+line]]);
    const a=calculateCardAudit(parsed,parsed.fees.map(f=>f.id),{});
    assert.equal(a.fees.length,1,line);
    assert.equal(a.fees[0].included,false,line);
    assert.ok(a.invoices[0].credit);
    assert.equal(a.totals.simple,0);
    assert.equal(a.totals.undisputed,null);
    assert.equal(a.totals.claim,null);
  }
});

test('páginas e lançamentos repetidos não multiplicam a cobrança. Faturas de cartões diferentes são rejeitadas',()=>{
  const page='Cartão final 1234\nVencimento: 10/01/2025\nTotal a pagar R$ 50,00\n01/01Tarifa R$ 5,00';
  const p=parseCardStatements([[page,page],[page+'\n01/01TARIFA R$ 5,00']]);
  const a=calculateCardAudit(p,p.fees.map(f=>f.id),{});
  assert.equal(a.fees.filter(f=>f.included).length,1);
  const html=cardAuditHtml(a);
  assert.match(html,/Conferência por fatura/);
  assert.match(html,/Marcados com pendência · fora dos totais/);
  assert.match(html,/Total considerado<\/td><td>5,00/);
  assert.equal(a.totals.simple,5);
  assert.equal(a.totals.claim,null);
  assert.equal(a.totals.undisputed,null);
  assert.throws(()=>parseCardStatements([[page],[page.replace('final 1234','**** 9876')]]),/multiple_cards/);
  assert.throws(()=>parseCardStatements([[page,page.replace('10/01','11/01')]]),/multiple_cards/);
});

test('datas impossíveis, lançamentos fora do ciclo e totais ausentes exigem conferência',()=>{
  const page='Vencimento: 10/03/2025\nTotal a pagar R$ 100,00\n01/03Seguro R$ 5,00';
  for(const change of [['10/03','31/02'],['01/03','31/02'],['01/03','15/03'],['01/03','01/04'],['Total a pagar','Simulação']]){
    const p=parseCardStatements([[page.replace(...change)]]);
    const a=calculateCardAudit(p,p.fees.map(f=>f.id),{});
    assert.ok(a.warnings.length);
    assert.equal(a.totals.claim,null);
    assert.equal(a.totals.undisputed,null);
    if(change[0]==='01/03') assert.equal(a.fees[0].included,false);
  }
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
  const automatic = {...audit,automatic:true};
  const makeCase = () => service.saveCardReview({audit:automatic,issuer:'Mercado Pago',
    sources:[{name:'fatura.txt',base64:Buffer.from(text).toString('base64')}],...auth});
  const first = makeCase(), second = makeCase();
  assert.equal(first.selection,undefined);
  assert.equal(first.candidates[0].answer,'pending');
  assert.match(cardAuditHtml(automatic),/Simulação automática/);
  assert.equal(cardSummary(automatic).automatic,true);
  const prepared = prepareJecPetition({caseData:first,claimant:{},uf:'SP',city:'São Paulo',contractMode:'success'});
  assert.ok(!prepared.missingFields.includes('disputedCharge'));
  assert.ok(prepared.missingFields.includes('fullName'));
  assert.deepEqual(cardReviewResponse(automatic,first,false).audit.fees,[]);
  assert.ok((await service.selectContract([first.id,second.id],auth,'success')).invalid);
  assert.ok((await service.selectContract([first.id],{...auth,userId:20},'success')).invalid);
  assert.ok((await service.selectContract([first.id],auth,'success')).access.entitled);
  assert.equal(service.getCase(first.id,auth).case.selection.mode,'success');
  assert.ok((await service.selectContract([first.id],auth,'fixed')).invalid);
  await service.selectContract([second.id],auth,'fixed',async()=>({unavailable:true}));
  assert.equal(service.getCase(second.id,auth).case.selection,undefined);
  await service.selectContract([second.id],auth,'fixed',async()=>({url:'https://example.test/'}));
  assert.equal(service.getCase(second.id,auth).case.selection.entitled,false);
  assert.ok((await service.selectContract([second.id],auth,'success')).invalid);
});

test('Itaú reúne seguros e tarifas para revisão. Extrato e fatura respeitam o sinal de débito', async()=>{
  const service=createItauRefundService({aiAnalyzer:()=>assert.fail('não enviar à IA')});
  for (const [header, sign] of [['Extrato Itaú','-'],['Fatura Itaú','']]) {
    const text=header+'\n02/02/2025 Seguro prestamista '+sign+'R$ 20,00\n03/02/2025 Pacote de serviços '+sign+'R$ 15,50\n04/02/2025 Estorno de tarifa R$ 9,00';
    const result=await service.analyze({buffer:Buffer.from(text),mimeType:'text/plain',fileName:'cartao.txt'});
    assert.equal(result.cardReviewRequired,true);
    assert.equal(identifyCardIssuer([[text]]),'Itaú');
    const parsed=parseCardStatements([[text]]);
    assert.equal(parsed.fees.length,2);
    assert.equal(calculateCardAudit(parsed,parsed.fees.map(f=>f.id),{}).totals.fees,35.5);
  }
  const itauInvoice='Fatura Itaú\nVencimento: 06/02/2025\n01/02 Seguro prestamista R$ 20,00';
  const invoice=await service.analyze({buffer:Buffer.from(itauInvoice),mimeType:'text/plain',fileName:'itau.txt'});
  assert.equal(invoice.cardReviewRequired,true);
  assert.equal(parseCardStatements([['Extrato Itaú\n1-2-2025;Tarifa de saque;-15,00']]).fees[0].date,'2025-02-01');
  assert.equal(parseCardStatements([['Fatura Itaú\n02/02/2025 Seguro prestamista -R$ 20,00']]).fees.length,0);
});

test('atualização por data preserva IOF simples, memória nominal, sigilo do cálculo e pendências',()=>{
  const audit={
    issuer:'Itaú', invoiceCount:1, invoices:[{month:'2025-02'}], missingMonths:[], warnings:[],
    fees:[{label:'Seguro <b>',month:'2025-02',included:true,amount:100,selected:true,date:'2025-01-01',interest:3}],
    operations:[{excess:5, adjustments:[{due:'2025-02-01',allocated:4,excess:5}]}],
    totals:{simple:109,double:217,claim:null,projectedClaim:4617,moralDamages:4400}
  };
  const rates=[{data:'01/01/2025',valor:'1.00'},{data:'01/02/2025',valor:'2.00'}];
  const asOf='2025-03-01';
  assert.equal(simulateCardAdjustment(audit,[],asOf),null);
  assert.equal(simulateCardAdjustment(audit,rates.slice(1),asOf),null);
  assert.equal(simulateCardAdjustment(audit,rates,'2025-06-01'),null);
  assert.equal(simulateCardAdjustment(audit,rates,'2025-01-15'),null);
  const adj=simulateCardAdjustment(audit,rates,asOf);
  assert.equal(adj.monetaryAdjustment,3.2);
  assert.equal(adj.items.length,3);
  assert.equal(adj.projected,4617+adj.monetaryAdjustment+adj.estimatedInterest);
  assert.equal(audit.totals.claim,null);
  audit.adjustment=adj;
  assert.equal(cardSummary(audit).adjustment.items,undefined);
  const saved={id:'id',cardAudit:audit,sourceHashes:['interno']};
  const client=cardReviewResponse(audit,saved,false);
  assert.equal(client.tier.id,'itau-cobrancas-faixa-1');
  assert.equal(client.partial,true);
  assert.equal(client.audit.operationCount,1);
  assert.equal(client.audit.fees[0].amount,100);
  assert.doesNotMatch(JSON.stringify(client),/interest|interno|totals|excess|projected|cardAudit|adjustment/);
  assert.equal(cardReviewResponse(audit,saved,true).audit.adjustment,adj);
  const parsed=parseCardStatements([['Fatura Itaú\n01/01/2025 Seguro <b> R$ 100,00']]);
  const report=calculateCardAudit(parsed,[parsed.fees[0].id],{});
  report.adjustment=simulateCardAdjustment(report,rates,asOf);
  const html=cardAuditHtml(report);
  assert.match(html,/Simulação de atualização para revisão/);
  assert.match(html,/Seguro &lt;b&gt;/);
  assert.doesNotMatch(html,/Seguro <b>/);
});

test('fatura separa serviços, tarifas e pagamentos de contas sem tarifa identificada', () => {
  const charges = ['SCP completo', 'S.C.P. COMPLETO', 'Anuidade', 'Seguro Prestamista',
    'Tarifas de saques à vista', 'TAR SAQUE A VISTA', 'Saque à vista - tarifa', 'TARIF PGTO CONTAS',
    'Taxa de pagamento de contas', 'Pagamento de contas - tarifa', '2ªVIA CARTAO'];
  assert.equal(isCardFee('SCP completo estornado'), false);
  const review = ['Pagamentos de contas', 'PGTO. CONTA'];
  const other = ['Saque à vista', 'Pagamento de conta de luz', 'SCP loja', 'SCP completo cancelado',
    'Tarifa de saque cashback', 'Transferência Pix'];
  const lines = [...charges, ...review, ...other].map(label => '02/04/2025 ' + label + ' R$ 2,50');
  const parsed = parseCardStatements([['Vencimento: 10/04/2025\nTotal a pagar R$ 100,00\n' + lines.join('\n')]]);
  assert.deepEqual(parsed.fees.map(f => f.label), [...charges, ...review]);
  assert.deepEqual(parsed.fees.filter(f => f.pending).map(f => f.label), review);
  const audit = calculateCardAudit(parsed, parsed.fees.map(f => f.id), {});
  assert.equal(audit.totals.simple, charges.length * 2.5);
  assert.equal(audit.items.find(item => item.label === 'Seguros e proteções').simple, 2.5);
});

test('Santander separa o folheto da fatura, preserva pagamentos e confere abatimentos',()=>{
  const offer='Santander\nVeja uma sugestão de Parcelamento de Fatura\nValor desta fatura Parcelas Mensais fixas\nTotal a Pagar R$ 550,00';
  const bill='Esta é a fatura do seu cartão Santander\nCartão final 1234\nVencimento 10/04/2025\nTotal a Pagar R$ 100,00';
  const pages=[offer,bill,'01/04PAGAMENTO DE FATURA-INTERNET -70,00\n02/04 SCP COMPLETO -MAR/25 10,00',
    offer,bill.replace('10/04','10/05'),'01/05 DEB. AUTOM. DE FATURA EM C/ -100,00\n02/05 Tarifa mensal 9,00\n03/05 Estorno de tarifa -9,00'];
  const parsed=parseCardStatements([pages]);
  assert.deepEqual([...parsed.invoices.values()].map(i=>i.total),[10000,10000]);
  assert.deepEqual([...parsed.invoices.values()].map(i=>i.payments[0].value),[7000,10000]);
  assert.equal(parsed.credits.length,1);
  const a=calculateCardAudit(parsed,parsed.fees.map(f=>f.id),{});
  assert.deepEqual(a.fees.map(f=>[f.page,f.included]),[[3,true],[6,false]]);
  assert.throws(()=>parseCardStatements([[bill,offer,bill.replace('1234','9876')]]),/multiple_cards/);
  assert.throws(()=>parseCardStatements([[bill,bill.replace('100,00','150,00')]]),/multiple_cards/);
});

test('Santander: estorno de compra e contratação de parcelamento não abatem SCP ou anuidade',()=>{
  const header='Esta é a fatura do seu cartão Santander\nVencimento 10/04/2025\nTotal a Pagar R$ 500,00\n';
  const run=lines=>{
    const parsed=parseCardStatements([[header+lines+'\n20/03 SCP COMPLETO- MAR/25 19,49\n22/03 ANUIDADE DIFERENCIADA 33,25']]);
    return calculateCardAudit(parsed,parsed.fees.map(f=>f.id),{});
  };
  for (const lines of ['05/03 LOJA *TESTE 19,49\n05/03LOJA *TESTE -19,49','01/03 CONTRATACAO PARC AUTOMATICO -136,03']) {
    const result=run(lines);
    assert.equal(result.totals.simple,52.74);
    assert.equal(result.invoices[0].credit,true);
  }
  for (const lines of ['05/03 LOJA *TESTE 19,49\n06/03LOJA *TESTE -19,49','05/03 LOJA *TESTE 19,49\n05/03LOJA *TESTE -19,49\n05/03LOJA *TESTE -19,49','21/03 ESTORNO SCP COMPLETO -19,49','20/03 SCP COMPLETO- MAR/25 -19,49']) {
    assert.equal(run(lines).fees.find(f=>f.label.includes('SCP')).included,false);
  }
});
