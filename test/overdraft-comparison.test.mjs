import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCardStatements,calculateCardAudit} from '../services/card-audit.mjs';
import {fetchOverdraftRates} from '../services/card-rates.mjs';
import {overdraftComparison} from '../services/overdraft-comparison.mjs';
import {cardSheet} from '../services/compact-audit.mjs';

test('SGS 25463 inclui o histórico anterior a cinco anos e repete a consulta após falha',async()=>{
  const calls=[];
  const fetchImpl=async url=>{
    calls.push(url);
    if (calls.length===1) throw Error('offline');
    return Response.json([{data:'01/06/2018',valor:'11,28'},{data:'01/07/2018',valor:'11.22'}]);
  };
  assert.deepEqual(await fetchOverdraftRates({fetchImpl}),{});
  const rates=await fetchOverdraftRates({fetchImpl});
  assert.deepEqual(rates,{'2018-06':11.28,'2018-07':11.22});
  assert.equal(await fetchOverdraftRates({fetchImpl}),rates);
  assert.equal(calls.length,2);
  assert.match(calls[0],/sgs\.25463.*dataInicial=01\/01\/2011/);
});

function sample(person='PF') {
  const text=`Extrato conta corrente ${person}
Período de juros: 30/04/2025 a 01/05/2025
Limite contratado: 500,00
Taxa mensal: 10% a.m.
30/04/2025 Saldo anterior -80,00
30/04/2025 Tarifa de serviço -20,00 -100,00
01/05/2025 Saque -100,00 -200,00
02/05/2025 Juros limite -1,00`;
  const parsed=parseCardStatements([[text]]);
  const audit=calculateCardAudit(parsed,parsed.fees.map(f=>f.id),{});
  return {parsed,audit};
}

test('duas competências ponderadas pelo saldo diário, taxa original preservada e sem duplicar juros',()=>{
  const {parsed,audit}=sample();
  const before=structuredClone(audit.totals);
  const c=overdraftComparison(parsed,audit,{'2025-04':3,'2025-05':6},[{data:'01/05/2025',valor:10}],'2025-06-01');
  assert.equal(c.rows[0].rate,10);
  assert.equal(audit.statementCharges.rows[0].rate,8);
  assert.deepEqual(c.totals,{paid:1,contract:1,market:0.5,difference:0.5,overlap:0.31,additional:0.19});
  assert.equal(c.update.correction,0.02);
  assert.equal(c.update.simple,0.21);
  assert.equal(c.update.double,0.42);
  audit.statementCharges.comparison=c;
  const html=cardSheet(audit);
  assert.match(html,/SGS 25463/);
  assert.match(html,/04: 3,00%<br>05: 6,00%/);
  assert.match(html,/10,00%/);
  assert.deepEqual(audit.totals,before);
});

test('lacuna na série exclui todo o ciclo e não cria diferença fictícia',()=>{
  const {parsed,audit}=sample();
  const c=overdraftComparison(parsed,audit,{'2025-05':6});
  assert.deepEqual(c.missing,['2025-04']);
  assert.equal(c.rows.length,0);
  audit.statementCharges.comparison=c;
  assert.match(cardSheet(audit),/Série indisponível em 04\/2025/);
  const pj=sample('PJ');
  assert.equal(overdraftComparison(pj.parsed,pj.audit,{'2025-04':3,'2025-05':6}),null);
});

test('diferença negativa ou inteiramente coberta pela base não gera restituição',()=>{
  const {parsed,audit}=sample();
  for(const rate of [9,11]) {
    const c=overdraftComparison(parsed,audit,{'2025-04':rate,'2025-05':rate});
    assert.equal(c.totals.additional,0);
    assert.equal(c.update,undefined);
  }
});
