import test from 'node:test';
import assert from 'node:assert/strict';
import {buildChargeCalculationSnapshot} from '../charge-calculation.js';
import {buildCalculationReport} from '../services/jec-petition.service.mjs';
import {statementSheet} from '../services/compact-audit.mjs';
import {fetchCardRates} from '../services/card-rates.mjs';

const index=(data,valor)=>({data,valor});
const calculate=(date,ipcaRates)=>buildChargeCalculationSnapshot({
  candidates:[{date,amount:100,answer:'not_recognized'}]
},{asOf:'2026-05-15',ipcaRates});
test('IPCA zero numérico é válido e a deflação reduz o principal',()=>{
  const result=calculate('2026-03-01',[index('01/03/2026',0),index('01/04/2026','-0,50')]);
  assert.equal(result.correctionAvailable,true);
  assert.equal(result.monetaryAdjustment,-0.5);
  assert.equal(result.estimatedInterest,2.46);
  assert.equal(result.estimatedClaimValue,4601.96);
});
test('índice faltante, vencido ou conflitante e data futura não liberam apuração',()=>{
  const april=index('01/04/2026',0.3);
  for(const rates of [[april],[index('01/02/2026',0.1)],[april,index('01/04/2026',0.4),index('01/03/2026',0)]]){
    assert.equal(calculate('2026-03-01',rates).correctionAvailable,false);
  }
  assert.equal(calculate('2026-05-16',[april]).correctionAvailable,false);
  assert.equal(calculate('2026-05-02',[april]).correctionAvailable,true);
});
test('relatório rejeita diferença de um centavo em colunas e total',()=>{
  const r=buildCalculationReport(calculate('2026-04-01',[index('01/04/2026',1)]));
  assert.throws(()=>statementSheet({...r,principal:100.01}),/column_mismatch/);
  assert.throws(()=>statementSheet({...r,estimatedClaimValue:r.estimatedClaimValue+0.01}),/total_mismatch/);
  assert.match(statementSheet(r),/memory td\+td\{border-left/);
});
test('uma consulta sem taxas não congela o próximo cálculo',async()=>{
  let calls=0;
  const fetchImpl=async()=>Response.json(++calls<=2?[]:[index('01/01/2026','1.12')]);
  await fetchCardRates({fetchImpl});
  const rates=await fetchCardRates({fetchImpl});
  assert.equal(rates.installment['2026-01'],1.12);
  assert.equal(rates.revolving['2026-01'],1.12);
});
