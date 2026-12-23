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
  assert.match(html,/Tarifa X.*11,00.*11,00/);
  assert.doesNotMatch(html,/Seguro excluído|Como calculamos a diferença/);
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

test('parecer precede a memória, termina no item c e preserva o total no resumo',()=>{
  const html=statementSheet(buildCalculationReport({items:[{date:'2025-01-01',description:'Seguro Vida',amount:100,interest:1,correction:0.01}]}));
  assert.match(html,/a\) Restituição[\s\S]+b\) Repetição[\s\S]+c\) R\$ 4\.400,00<\/strong> — Perdas e danos \/ dano emergente decorrentes de débitos não autorizados \(arts\. 186, 402, 403 e 927 do CC\)\.[\s\S]+Memória de Cálculo Discriminada/);
  assert.doesNotMatch(html,/d\) Totalização/);
  assert.match(html,/Total geral apurado em auditoria.*4\.601,01/);
  assert.doesNotMatch(html,/break-before:page/);
});

test('cartão separa atualização da tarifa e dos encargos no vencimento',()=>{
  const html=cardSheet({fees:[{label:'Tarifa individual',included:true,date:'2025-01-01',amount:10,interest:1,iof:0}],
    operations:[{pending:true}],totals:{simple:11,double:22,moralDamages:4400,projectedClaim:4422,iof:0},
    adjustment:{asOf:'2025-03-01',estimatedInterest:0.21,monetaryAdjustment:0.1,adjustedDouble:22.31,projected:4422.31,
      items:[{date:'2025-01-01',label:'Tarifa individual',interest:0.20,correction:0.1},
        {date:'2025-02-01',label:'Encargos proporcionais',interest:0.01,correction:0}]}});
  assert.match(html,/Tarifa individual.*11,30.*11,30/);
  assert.match(html,/Atualização: Encargos proporcionais.*0,01/);
  assert.match(html,/class="total".*11,31.*11,31/);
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

test('encerramento mostra somente a projeção final e as condições da revisão',()=>{
  const audit={automatic:true,fees:[{date:"2025-01-01",label:"Tarifa",included:true,amount:332.47,iof:0.23}],operations:[],totals:{iof:0.23,simple:332.70,double:665.17,moralDamages:4400,projectedClaim:5065.17,claim:5065.17},
    prepayments:[{difference:340.32}],
    adjustment:{estimatedInterest:43.30,monetaryAdjustment:15.67,adjustedDouble:724.14,projected:5124.14,
      prepayments:{interest:0.01,correction:0}}};
  audit.adjustment.pendingMaximum={previous:5804.79,increase:4373.40,projection:10178.19};
  const html=cardSheet(audit);
  const cards=html.split('<div class="cards">')[1].split('<h2>')[0];
  assert.equal(cards.split('391,67').length,3);
  assert.match(cards,/10\.178,19/);
  const summary=html.split('<table class="summary">')[1].split('</table>')[0];
  assert.match(summary,/-0,23[\s\S]+4\.995,08[\s\S]+10\.178,19/);
  assert.match(html,/43,30.*15,67.*391,67.*391,67/);
  const memory=html.split('Memória de Cálculo Discriminada')[1].split('Resumo Executivo')[0];
  assert.match(memory,/A revisão das antecipações e dos parcelamentos/);
  assert.match(memory,/10\.178,19 − R\$ 5\.183,11 = <strong>R\$ 4\.995,08/);
  audit.adjustment.estimatedInterest=43.43;
  audit.adjustment.adjustedDouble=724.27;
  audit.adjustment.projected=5124.27;
  audit.adjustment.pendingMaximum={previous:5804.92,increase:4374.18,projection:10179.10};
  assert.match(cardSheet(audit),/10\.179,10 − R\$ 5\.183,37 = <strong>R\$ 4\.995,73/);
  const revised=cardSheet(audit);
  assert.match(revised,/segunda incidência[^<]*<\/td><td>R\$ -43,43/);
  assert.match(revised,/IPCA · retirar[^<]*<\/td><td>R\$ -15,67/);
  assert.match(revised,/Quitação antecipada.*680,64/);
  assert.match(revised,/sem discriminação por contrato disponível.*4\.374,18/);
  assert.doesNotMatch(revised,/não conciliada/);
  audit.pendingInstallments=[{month:'2025-01',rate:10,total:2300,reference:200}];
  audit.adjustment.pendingMaximum.rows=[{month:'2025-01',nominal:2100,doubled:4200,interest:160,correction:30,counted:15.82}];
  const detailed=cardSheet(audit);
  assert.match(detailed,/BCB 10% a.m.*4\.200,00/);
  assert.match(detailed,/dedução já incluída.*-15,82/);
  assert.doesNotMatch(detailed,/não conciliada|sem discriminação/);
  const closing=html.split('<section class="closing">')[1].split('</section>')[0];
  assert.match(closing,/Valor final estimado[\s\S]+10\.178,19[\s\S]+antecipações e dos parcelamentos/);
  assert.equal(closing.split('R$').length,2);
});
