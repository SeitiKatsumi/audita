import { cardPetitionText, petitionSource } from '../services/jec-petition-itau-final.mjs';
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

test('modelos de 20/12 separam o acordo do Itaú e a revisão de juros dos demais bancos',()=>{
  for (const issuer of ['Itaú','Banco Itau Unibanco S.A.', 'Itaucard', 'Banco Itaucard S.A.']) {
    const draft=cardPetitionText(sample(issuer));
    assert.match(petitionSource(issuer), /ITAU FINALIZADA/);
    assert.match(draft,/DE Gama\/DF\nFórum Des\. José Fernandes de Andrade/);
    assert.match(draft,/III\.I\. DA INOPONIBILIDADE DO ACORDO COLETIVO/);
    assert.equal(draft.match(/^Imagem [123]:/gm)?.length,3);
    assert.doesNotMatch(draft,/III\.VII\. DOS JUROS|\{\{|undefined/);
  }
  for (const issuer of ['Santander','Mercado Pago','Cartão de crédito','Banco do Brasil','Bradesco']) {
    const draft=cardPetitionText(sample(issuer));
    assert.match(petitionSource(issuer), /TODOS BANCOS/);
    assert.match(draft,/DE Gama\/DF\nFórum Des\. José Fernandes de Andrade/);
    assert.match(draft,/III\.VII\. DOS JUROS E ENCARGOS COBRADOS ACIMA DO LIMITE LEGAL/);
    assert.match(draft,/III\.X\. DA CORREÇÃO MONETÁRIA/);
    assert.match(draft,/a revisão dos juros remuneratórios/);
    assert.match(draft,/Dá-se à causa o valor de R\$ 4\.440,50/);
    assert.doesNotMatch(draft,/ITAÚ|ITAUCARD|Imagem [123]:|Subcláusula 9\.1\.1|\{\{|undefined|tutela de urgência/i);
  }
  assert.equal(identifyCardIssuer([['Itaú Unibanco S.A.']]),'Itaú');
  assert.equal(identifyCardIssuer([['Itaucard']]),'Itaú');
  assert.equal(identifyCardIssuer([['Fatura Santander\nPagamento a Banco Itaú']]),'Cartão de crédito');
});

test('minuta parcial conserva pendências sem criar valor de causa ou pedido de dano moral',()=>{
  for (const issuer of ['Itaú','Santander']) {
    const c=sample(issuer,true);
    c.analysisSummary.values.moralDamages=0;
    const draft=cardPetitionText(c);
    assert.match(draft,/Valor da causa pendente/);
    assert.match(draft,/02\/2026/);
    assert.match(draft,/levantamento integral/);
    assert.match(draft,/a\) a dispensa da sessão/);
    assert.ok(draft.includes(issuer === 'Itaú' ? 'alíneas “d” e “e” do capítulo anterior' : 'alíneas “c” e “d” do capítulo anterior'));
    assert.doesNotMatch(draft,/\. DO DANO MORAL|indenização por dano moral, em valor|undefined|\{\{/);
  }
});
