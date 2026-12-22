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
  assert.match(html,/Tarifa X.*11,00.*10,00/);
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

test('parecer precede a memória, discrimina quatro pedidos e mantém o simples fora do total',()=>{
  const html=statementSheet(buildCalculationReport({items:[{date:'2025-01-01',description:'Seguro Vida',amount:100,interest:1,correction:0.01}]}));
  assert.match(html,/a\) Restituição[\s\S]+b\) Repetição[\s\S]+c\) Perdas[\s\S]+Fundamentação do valor-base[\s\S]+d\) Totalização[\s\S]+Memória de Cálculo Discriminada/);
  assert.match(html,/quatro mil seiscentos e um reais e um centavo/);
  assert.doesNotMatch(html,/break-before:page/);
});

test('cartão separa atualização da tarifa e dos encargos no vencimento',()=>{
  const html=cardSheet({fees:[{label:'Tarifa individual',included:true,date:'2025-01-01',amount:10,interest:1,iof:0}],
    operations:[{pending:true}],totals:{simple:11,double:22,moralDamages:4400,projectedClaim:4422,iof:0},
    adjustment:{asOf:'2025-03-01',estimatedInterest:0.21,monetaryAdjustment:0.1,adjustedDouble:22.31,projected:4422.31,
      items:[{date:'2025-01-01',label:'Tarifa individual',interest:0.20,correction:0.1},
        {date:'2025-02-01',label:'Encargos proporcionais',interest:0.01,correction:0}]}});
  assert.match(html,/Tarifa individual.*11,30.*11,00/);
  assert.match(html,/Atualização: Encargos proporcionais.*0,01/);
  assert.match(html,/class="total".*11,31.*11,00/);
});

test('modelo financeiro separa o acréscimo da repetição e identifica o cliente sem inserir marcação',()=>{
  const r=buildCalculationReport({items:[{date:'2025-03-05',description:'Seguro A',amount:89.90,interest:38.66,correction:12.28}]});
  const html=statementSheet(r,'Cliente <Teste>');
  assert.match(html,/Cliente &lt;Teste&gt;/);
  assert.match(html,/Fundamentação Legal e Normativa[\s\S]*Memória de Cálculo[\s\S]*Resumo Executivo e Conclusão/);
  assert.match(html,/Seguro A<\/td><td>89,90<\/td><td>38,66<\/td><td>12,28<\/td><td>140,84<\/td><td>89,90/);
  assert.match(html,/4\.630,74/);
  assert.match(statementSheet(r),/class="blank"/);
});
