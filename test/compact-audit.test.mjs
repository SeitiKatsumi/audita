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
  assert.match(html,/a\) Restituição[\s\S]+b\) Repetição[\s\S]+c\) R\$ 4\.400,00<\/strong> — Valor de referência para perdas e danos, distinto dos lançamentos bancários \(arts\. 186, 402, 403 e 927 do CC\)\.[\s\S]+Memória de Cálculo Discriminada/);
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
  const conclusion=html.split('Resumo Executivo e Conclusão')[1];
  assert.ok(conclusion.includes('um lançamento em 05/03/2025'));
  assert.ok(conclusion.includes('Rubrica analisada — Seguro A'));
  assert.ok(conclusion.includes('4.630,74</b>'));
  assert.doesNotMatch(conclusion,/projeção condicional/i);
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
  assert.doesNotMatch(html,/Como calculamos a diferença|Esse acréscimo depende/);
  assert.ok(memory.includes('Origem do acréscimo líquido'));
  assert.ok(html.includes('2. Resultado da conferência financeira.'));
  audit.adjustment.estimatedInterest=43.43;
  audit.adjustment.adjustedDouble=724.27;
  audit.adjustment.projected=5124.27;
  audit.adjustment.pendingMaximum={previous:5804.92,increase:4374.18,projection:10179.10};
  const revised=cardSheet(audit);
  assert.doesNotMatch(revised,/O valor depende|análise jurídica|pode aumentar|se as revisões|requerer|confira|talvez|sugerid|hipótese da simulação/i);
  assert.match(revised,/Premissa do cálculo ampliado/);
  const conclusion=revised.split('Resumo Executivo e Conclusão')[1];
  assert.ok(conclusion.includes('5.183,37 ao acréscimo líquido de R$ 4.995,73'));
  assert.ok(conclusion.includes('10.179,10</b> (dez mil cento e setenta e nove reais e dez centavos)'));
  assert.ok(conclusion.includes('dedução de R$ 0,23'));
  assert.match(revised,/segunda incidência[^<]*<\/td><td>R\$ -43,43/);
  assert.match(revised,/IPCA · dedução[^<]*<\/td><td>R\$ -15,67/);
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
  assert.match(closing,/Total do cenário revisado[\s\S]+10\.178,19[\s\S]+antecipações e dos parcelamentos/);
  assert.equal(closing.split('R$').length,2);
});

test('concilia os três subtotais com a base, sem somar créditos ou indenização duas vezes',()=>{
  const audit={automatic:true,operations:[],fees:[{date:'2025-01-01',label:'Tarifa',included:true,amount:332.47,iof:0.23}],
    totals:{simple:332.70,iof:0.23,double:665.17,moralDamages:4400,projectedClaim:5065.17,claim:null},
    creditReview:{rows:[{month:'2025-01',amount:177.24}],fees:[],operations:[],
      totals:{simple:986.15,double:1971.83,iof:0.47,moralDamages:4400},
      prepayments:[{difference:234.81},{difference:87.11},{difference:136.96}]},
    adjustment:{estimatedInterest:43.30,monetaryAdjustment:15.67,projected:5124.14,
      creditAdjustment:{estimatedInterest:150,monetaryAdjustment:55.84,prepayments:{interest:40,correction:7.27}},
      pendingMaximum:{previous:7542.70,increase:2635.49,projection:10178.19,rows:[
        ['2024-03',67.85,8.13,20.96,0],['2024-08',44.04,4.40,11.17,0],
        ['2024-10',571.44,50.79,133.52,0],['2024-12',316.37,24.09,67.62,8.78],
        ['2025-01',146.10,10.65,30.50,9.16]
      ].map(([month,nominal,correction,interest,counted])=>({month,nominal,doubled:2*nominal,correction,interest,counted}))}}};
  const html=cardSheet(audit);
  const item=html.split('2. Resultado da conferência financeira.')[1].split('3. Identificação')[0];
  assert.ok(item.includes('revisão de indébitos e juros'));
  for (const value of ['43,30','1.394,56','965,03','2.635,49','4.995,08']) assert.ok(item.includes(value));
  const summary=html.split('Origem do acréscimo líquido')[1].split('</table>')[0];
  for (const amount of ['1.394,56','965,03','2.635,49','4.995,08']) assert.ok(summary.includes(amount));
  assert.match(html,/1.145,80.*2.291,60.*98,06.*263,77.*17,94.*2.635,49/);
  assert.match(html,/1.971,83.*205,84.*-783,11/);
  assert.doesNotMatch(html,/não conciliada/);
});

test('PDF mostra todos os SCP por data e página, sem somar abatimentos pendentes',()=>{
  const fees=Array.from({length:13},(_,i)=>({
    date:new Date(Date.UTC(2023,i,10)).toISOString().slice(0,10),page:i+1,file:1,
    label:i?'SCP COMPLETO - TESTE':'S.C.P. COMPLETO',amount:i===12?21.44:19.49,
    selected:true,included:i>=4,pending:i<4?'Possível abatimento.':undefined
  })).reverse();
  const html=cardSheet({fees,operations:[],totals:{simple:177.36,double:354.72,iof:0,moralDamages:4400,projectedClaim:4754.72}});
  const inventory=html.split('<section class="inventory">')[1].split('</section>')[0];
  assert.ok(inventory.includes('SCP Completo<small>10/01/2023 a 10/01/2024</small></td><td>13</td><td>R$ 255,32'));
  assert.ok(inventory.includes('9 · R$ 177,36'));
  assert.ok(inventory.includes('4 · R$ 77,96'));
  assert.equal(inventory.match(/Abatimento não conciliado/g).length,4);
  assert.ok(inventory.indexOf('10/01/2023')<inventory.indexOf('10/01/2024'));
  assert.ok(inventory.includes('<td>13</td><td class="ok">'));
});
