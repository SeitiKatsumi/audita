import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import { statementSheet, cardSheet } from '../services/compact-audit.mjs';
import { buildCalculationReport } from '../services/jec-petition.service.mjs';
import { createLawyerQueueService } from '../services/lawyer-queue.service.mjs';

test('extrato mantém nomes distintos, mesmo com o tipo colado à descrição',()=>{
  const items=['Debito recorrenteProtecao Financeira / Perda de Renda','Seguro Vida <A>','Tarifa Pacote C']
    .map(description=>({description,label:'Outros',date:'2025-03-02',amount:10,interest:1,correction:0}));
  const html=statementSheet(buildCalculationReport({items}));
  assert.match(html,/Proteção Financeira \/ Perda de Renda/);
  assert.match(html,/Seguro Vida &lt;A&gt;/);
  assert.match(html,/Tarifa Pacote C/);
  assert.match(html,/4\.463,00/);
});

test('cartão discrimina o IOF simples e exclui lançamentos fora da apuração',()=>{
  const html=cardSheet({fees:[{label:'Tarifa X',date:'2025-01-01',included:true,amount:10,iof:1},
    {label:'Seguro excluído',included:false}],operations:[],totals:{simple:11,double:21,iof:1,projectedClaim:4421,moralDamages:4400}});
  assert.match(html,/Tarifa X.*11,00.*21,00/);
  assert.doesNotMatch(html,/Seguro excluído/);
});

test('o laudo isolado copia só o intervalo gravado pelo servidor',async()=>{
  const doc=await PDFDocument.create();
  for (const width of [300,310,320,330]) doc.addPage([width,400]);
  const reportPages={start:1,count:2};
  const row={pdf:await doc.save(),claimant:{analysisSummary:{reportPages}}};
  const queue=createLawyerQueueService({getDb:()=>({dbReady:true,pool:{query:async()=>({rows:[row]})}})});
  const read=()=>queue.customerReport({id:1,tenant_id:1},'00000000-0000-4000-8000-000000000001',true);
  assert.deepEqual((await PDFDocument.load(await read())).getPages().map(p=>p.getWidth()),[310,320]);
  reportPages.count=4;
  await assert.rejects(read(),{status:422});
});
