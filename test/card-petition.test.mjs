import test from 'node:test';
import assert from 'node:assert/strict';
import { identifyCardIssuer, cardSummary, cardPetition } from '../services/card-petition.mjs';

function sample(issuer, partial = false) {
  const audit = {
    issuer, creditPartner:issuer==='Mercado Pago', invoiceCount:2,
    invoices:[{month:'2026-01'},{month:'2026-03'}],
    fees:[{included:true,month:'2026-01',label:'Tarifa {XYZ}\\field'},{included:false,label:'NaoContestada'}],
    items:[{label:'IOF proporcional',simple:0.50,double:0.50,singleOnly:true}],
    operations:[{excess:15,pending:false},{pending:partial}],missingMonths:partial?['2026-02']:[],
    totals:{simple:20.50,double:40.50,moralDamages:4400,projectedClaim:4440.50,
      claim:partial?null:4440.50,undisputed:partial?null:100}
  };
  return {analysisSummary:cardSummary(audit), fullName:'Cliente Modelo',city:'Teste',uf:'DF',
    judicialDistrict:'Gama',rg:'000',document:'00000000000',nationality:'brasileira',profession:'Exemplo',
    maritalStatus:'solteira',email:'cliente@example.test',phone:'0000',address:'Rua de Teste',postalCode:'00000000'};
}

test('separa emissores sem confundir compra em loja com o emissor da fatura',()=>{
  assert.equal(identifyCardIssuer([['Fatura Itaú\nMercado Pago*Loja']]),'Itaú');
  assert.equal(identifyCardIssuer([['Cartão de crédito Mercado Pago']]),'Mercado Pago');
  assert.equal(identifyCardIssuer([['Compra Mercado Pago*Loja']]),'Cartão de crédito');
  assert.throws(()=>identifyCardIssuer([['App Mercado Pago'],['Fatura Itaucard']]),{code:'multiple_cards'});
});

test('minuta de Mercado Pago separa o parceiro, o IOF e o dano moral, respeita pendências e escapa RTF',()=>{
  const draft=cardPetition(sample('Mercado Pago',true)).toString('ascii');
  for(const part of ['MERCADO PAGO','10.573.521/0001-91','Mercado Cr','02/2026','4.440,50','40,50','20,50',
    '4.400,00','0,50','PENDENTE','Gama','Tarifa \\{XYZ\\}\\\\field'])assert.ok(draft.includes(part),part);
  assert.doesNotMatch(draft,/NaoContestada|\\pict|undefined|Banco Ita|Ita\\u250/);
  assert.ok(!cardPetition(sample('Cartão de crédito')).includes('10.573.521/0001-91'));
});

test('cartão Itaú usa a petição revisada com imagens e memória de cálculo',()=>{
  const draft=cardPetition(sample('Itaú')).toString('ascii');
  assert.equal(draft.match(/\\pict\\jpegblip/g)?.length,3);
  for (const part of ['Gama','4.440,50','4.400,00','40,50','100,00'])assert.ok(draft.includes(part),part);
  assert.doesNotMatch(draft,/undefined|NaN|10\.573\.521/);
});
