import { cardSimulation, cardInterestOnly } from './card-adjustment.mjs';
import { cardScenarios } from './card-scenarios.mjs';

const escape = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const number = value => Number.isFinite(value) ? value.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}) : '—';
const money = value => Number.isFinite(value) ? 'R$ '+number(value) : 'Pendente';
const date = iso => iso ? escape(iso).split('-').reverse().join('/') : '—';
const sum = values => values.reduce((n,v)=>n+Math.round((v ?? 0)*100),0)/100;

function currencyWords(value) {
  const cents = Math.round(value * 100);
  if (!Number.isSafeInteger(cents) || cents < 0 || cents >= 1e14) return '';
  const units = 'zero um dois três quatro cinco seis sete oito nove dez onze doze treze quatorze quinze dezesseis dezessete dezoito dezenove'.split(' ');
  const tens = 'vinte trinta quarenta cinquenta sessenta setenta oitenta noventa'.split(' ');
  const hundreds = 'cento duzentos trezentos quatrocentos quinhentos seiscentos setecentos oitocentos novecentos'.split(' ');
  function words(n) {
    if (n<20) return units[n];
    if (n===100) return 'cem';
    for (const [scale,one,many] of [[1e9,'um bilhão','bilhões'],[1e6,'um milhão','milhões'],[1000,'mil','mil']]) {
      if (n<scale) continue;
      const count=Math.floor(n/scale), rest=n%scale;
      const head=count===1 ? one : words(count)+' '+many;
      return head+(rest ? (rest<100 || (rest<1000 && rest%100===0) ? ' e ' : ' ')+words(rest) : '');
    }
    const factor=n<100 ? 10 : 100;
    const head=n<100 ? tens[Math.floor(n/10)-2] : hundreds[Math.floor(n/100)-1];
    return head+(n%factor ? ' e '+words(n%factor) : '');
  }
  const reais=Math.floor(cents/100), fraction=cents%100;
  return [
    (reais || !fraction) && words(reais)+(reais===1 ? ' real' : reais && reais%1e6===0 ? ' de reais' : ' reais'),
    fraction && words(fraction)+(fraction===1 ? ' centavo' : ' centavos')
  ].filter(Boolean).join(' e ');
}

function opinion([simple,double,damages,total], notes) {
  const amount = v => {
    const text=Number.isFinite(v) ? currencyWords(v) : '';
    return '<strong>'+money(v)+'</strong>'+(text ? ' ('+text+')' : '');
  };
  const basis = damages === 4400
    ? 'O modelo de referência informa 108 processos, 77 com valores indenizatórios expressos e 67 com dano moral quantificado. As médias informadas são R$ 4.402,83 para perdas e danos e R$ 4.440,30 para dano moral. A amostra não foi verificada nesta análise.'
    : 'O valor foi informado para esta simulação e depende da avaliação das circunstâncias do caso.';
  return `<section class="opinion">
    <h2>PARECER TÉCNICO E MINUTA DE PEDIDOS PARA PETIÇÃO INICIAL</h2>
    <ul>
      <li><strong>a) Restituição do principal atualizado:</strong> caso não seja acolhida a devolução em dobro, requerer a restituição simples dos pagamentos indevidos comprovados, no valor estimado de ${amount(simple)}. ${escape(notes)}</li>
      <li><strong>b) Repetição do indébito em dobro:</strong> requerer, como pedido principal, a devolução de ${amount(double)}, se comprovados os pagamentos indevidos e atendidos os requisitos do <a href="https://planalto.gov.br/ccivil_03/leis/l8078compilado.htm#art42">art. 42, parágrafo único, do CDC</a>, ressalvado o engano justificável.</li>
      <li><strong>c) Perdas e danos / Danos morais:</strong> se demonstrado o dano, requerer indenização estimada em ${amount(damages)}, sujeita à avaliação do caso concreto.
      <div class="basis"><strong>Fundamentação do valor-base:</strong> ${basis} Adota-se <strong>${money(damages)}</strong> como referência, sem garantia de recebimento.</div></li>
      <li><strong>d) Totalização do pedido:</strong> ${Number.isFinite(total) ? 'o pedido em dobro (b) e o dano moral sugerido (c) totalizam '+amount(total)+'.' : 'total pendente de apuração.'} O valor simples (a) é subsidiário e não integra essa soma.</li>
    </ul>
  </section>`;
}

function sheet({title,subtitle,values,notes,headers,rows,totals,summary,alternatives=[]}) {
  const labels = ['Simples','Em dobro','Dano moral¹','Total estimado'];
  const cells = values => values.map(v=>'<td>'+number(v)+'</td>').join('');
  return `<!doctype html><html lang="pt-BR"><meta charset="utf-8">
  <style>
  @page{size:A4;margin:13mm 14mm 17mm}
  *{box-sizing:border-box}
  body{margin:0;font:9.5pt/1.4 Arial,sans-serif;color:#23394e;font-variant-numeric:tabular-nums}
  header{padding:0 0 7px;border-top:3px solid #347e91}
  header b{display:block;color:#346781;font-size:8pt;letter-spacing:1.25px;margin:12px 0 6px}
  h1{font-size:18pt;line-height:1.15;font-weight:600;letter-spacing:-.5px;margin:0;color:#142e46;overflow-wrap:anywhere}
  p{margin:5px 0}
  header+p{color:#597083;margin:0 0 15px;font-size:9pt}
  header+p b,.cards+p b{font-weight:400}
  .cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border-block:1px solid #cfdde5;padding:12px 0}
  .cards div{border-left:1px solid #dae4eb;padding:0 12px;color:#50687c;font-size:8.2pt}
  .cards div:first-child{border:0;padding-left:0}
  .cards b{display:block;font-size:12pt;color:#173550;letter-spacing:-.3px;margin-top:3px;overflow-wrap:anywhere}
  .cards div:last-child,.cards div:last-child b{color:#086b70}
  .cards div:last-child b{font-size:13pt;line-height:1.28}
  .cards+p{font-size:8.3pt;color:#52697b;margin-top:7px}
  h2{font-size:10pt;letter-spacing:.2px;color:#163b56;margin:18px 0 6px;padding-bottom:5px;border-bottom:1px solid #a8c0ce;break-after:avoid}
  aside{break-inside:avoid;font-size:8.7pt;color:#536779}
  aside p{padding:3px 0;margin:0;border-bottom:1px solid #e8eef1;font-size:9.3pt;color:#2b455a}
  aside b{float:right;color:#1b364c}
  aside:first-of-type p:last-child,aside:first-of-type p:last-child b{font-weight:700;color:#086b70;border:0;padding-top:5px}
  aside:first-of-type p:last-child b{padding-top:0}
  .opinion ul{list-style:none;padding:0;margin:0;color:#2b3c4b;font-size:9.5pt;line-height:1.42}
  .opinion li{margin:8px 0;break-inside:avoid}
  strong{color:#173550}
  .opinion a{color:inherit;text-decoration:none}
  .basis{border-left:2px solid #6ca3ac;background:#f2f7f8;padding:8px 12px;margin:9px 0;color:#395468;font-size:8.8pt;border-radius:0 6px 6px 0}
  .memory h2{font-size:9.5pt}
  table{width:100%;border-collapse:collapse;font-size:8.2pt}
  thead{display:table-header-group;break-after:avoid;background:#e7eff4;color:#193e57}
  td,th{padding:4px;text-align:right;line-height:1.25}
  th{font-size:7.8pt;padding-block:7px}
  td{white-space:nowrap;border-bottom:1px solid #e1e9ee}
  td:nth-child(-n+2),th:nth-child(-n+2){text-align:left}
  td:nth-child(2){white-space:normal;overflow-wrap:anywhere;width:29%}
  tr{break-inside:avoid}
  tbody tr:nth-child(even){background:#f7fafb}
  tbody .total:last-child{break-before:avoid;color:#086468;font-weight:bold;background:#edf6f6}
  </style><header><b>IA AUDITA &nbsp; / &nbsp; RELATÓRIO TÉCNICO DE AUDITORIA FINANCEIRA</b><h1>${escape(title)}</h1></header>
  <p><b>${escape(subtitle)}</b></p><div class="cards">${labels.map((l,i)=>'<div>'+l+'<b>'+money(values[i])+'</b></div>').join('')}</div>
  <p><b>Total estimado = valor em dobro + dano moral sugerido. O valor simples é uma alternativa.</b></p>
  <aside><h2>RESUMO DOS PEDIDOS APURADOS</h2>
  ${summary.filter(Boolean).map(([label,value])=>'<p><b>'+money(value)+'</b>'+escape(label)+'</p>').join('')}
  <p><b>${money(values[3])}</b>TOTAL ESTIMADO</p></aside>
  ${opinion(values,notes)}
  <section class="memory">
  <h2>MEMÓRIA DE CÁLCULO DISCRIMINADA DA AUDITORIA (PARCELA POR PARCELA)</h2>
  <table><thead><tr><th>Data</th><th>Seguro, tarifa ou serviço</th>${headers.map(h=>'<th>'+h+'</th>').join('')}</tr></thead>
  <tbody>${rows.sort((a,b)=>String(a[0]).localeCompare(String(b[0]))).map(([d,name,...v])=>
  '<tr><td>'+date(d)+'</td><td>'+escape(name)+'</td>'+cells(v)+'</tr>').join('')}
  <tr class="total"><td>Total</td><td></td>${cells(totals)}</tr></tbody></table>
  </section>
  ${alternatives.length ? '<aside><h2>CENÁRIOS ALTERNATIVOS</h2>'+alternatives.map(([l,v])=>'<p><b>'+money(v)+'</b>'+escape(l)+'</p>').join('')+
  'Incluem o dano moral sugerido e dependem de comprovação. Não some os cenários.</aside>' : ''}

</html>`;
}

// Alguns PDFs unem a coluna "Tipo" à descrição do lançamento.
function statementName(item) {
  const name = (item.description || item.label || '').trim()
    .replace(/^d[eé]bito recorrente\s*(?=[a-zá-ú])/i, '')
    .replace(/^protecao financeira \/ perda de renda$/i, 'Proteção Financeira / Perda de Renda');
  return name || item.label || 'Descrição indisponível';
}

export function statementSheet(r) {
  const rows = r.items.map(i=>[i.date,statementName(i),i.amount,i.interest,i.correction,i.updatedPrincipal,i.doubleWithAdjustments]);
  const names = new Set(rows.map(row=>row[1]));
  return sheet({title:names.size===1 ? rows[0][1] : 'Auditoria de extrato',
    subtitle:rows.length+(rows.length===1 ? ' lançamento' : ' lançamentos')+(r.calculationAsOf ? '  •  Cálculo em '+date(r.calculationAsOf) : ''),
    values:[r.updatedPrincipal,r.doubleWithAdjustments,r.damagesAmount,r.estimatedClaimValue],
    notes:'Juros simples de 1% ao mês. '+(r.correctionAvailable ? 'Correção pelo IPCA.' : 'Correção monetária pendente ou parcial.'),
    summary:[['Débitos em dobro',r.principal*2],['Juros de atualização',r.interest],
      ['Correção monetária',r.correction],['Dano moral sugerido',r.damagesAmount]],
    headers:['Valor orig.','Juros (1%/mês)','Corr. mon.','Subtotal simples','Dobro (art. 42 CDC)'],rows,
    totals:[r.principal,r.interest,r.correction,r.updatedPrincipal,r.doubleWithAdjustments]});
}

export function cardSheet(audit) {
  const {totals:t,adjustment:a,operations,fees}=audit;
  const rows=fees.filter(f=>f.included).map(f=>{
    const charges=sum([f.interest,f.fine,f.late]);
    const simple=sum([f.amount,charges,f.iof]);
    return [f.date,f.label,f.amount,charges,f.iof,simple,sum([simple,simple,t.iof==null ? 0 : -(f.iof ?? 0)])];
  });
  for(const op of operations.filter(o=>o.excess>0 && !o.pending)) {
    rows.push([op.date || op.month,op.type==='revolving'?'Excesso no rotativo':'Excesso no parcelamento',op.excess,0,0,op.excess,2*op.excess]);
  }
  const update=a || cardInterestOnly(audit, undefined, true);
  const simpleTotal=update ? sum([t.simple,update.estimatedInterest,update.monetaryAdjustment]) : t.simple;
  const doubleTotal=update?.adjustedDouble ?? t.double;
  // As tarifas são atualizadas no lançamento. As diferenças e encargos têm vencimento próprio.
  const detail=update?.items || [];
  const feeCount=fees.filter(f=>f.included).length;
  const lines=rows.map(([d,name,base,charges,iof,simple,principal],i)=>{
    const item=i<feeCount ? detail[i] : null;
    const delta=sum([item?.interest,item?.correction]);
    return [d,name,base,charges,iof,item?.interest,a ? item?.correction : null,
      sum([simple,delta]),sum([principal,delta])];
  });
  for(const item of detail.slice(feeCount)){
    const delta=sum([item.interest,item.correction]);
    lines.push([item.date,'Atualização: '+item.label,null,null,null,item.interest,a ? item.correction : null,delta,delta]);
  }
  if(update && !detail.length){
    const delta=sum([update.estimatedInterest,update.monetaryAdjustment]);
    lines.push([update.asOf,'Atualização consolidada',null,null,null,update.estimatedInterest,update.monetaryAdjustment,delta,delta]);
  }
  const alternatives=[];
  const scenario=cardScenarios(audit);
  const nominal=t.projectedClaim ?? t.claim;
  if(update && Number.isFinite(nominal)) alternatives.push(['Pedido base antes da atualização',nominal]);
  const best=cardSimulation(audit,true);
  if(scenario.additional>0 && (!a || scenario.indexed)) alternatives.push(['Com revisão das antecipações',scenario.projection]);
  if(best && !alternatives.some(([,v])=>v===best.projection)) {
    const checks=[best.advances && 'antecipações',best.credits && 'créditos sem vínculo confirmado',best.pending && 'parcelamentos'].filter(Boolean);
    alternatives.push(['Com revisão de '+checks.join(', '),best.projection]);
  }
  const notes=[t.iof!=null && 'O IOF entra uma vez.', 'Encargos incluem juros, multa e mora da fatura.',
    !a && 'IPCA pendente.',update && 'Até '+date(update.asOf)+': juros de 1% ao mês de '+money(update.estimatedInterest)+(a?', IPCA de '+money(a.monetaryAdjustment):'')+'.',
    !update && t.simple>0 && 'Juros de atualização pendentes.',scenario.pending && scenario.pending+(scenario.pending===1 ? ' operação pendente.' : ' operações pendentes.')];
  return sheet({title:(audit.issuer || 'Cartão')+' • Revisão de cobranças',
    subtitle:(audit.invoiceCount ?? audit.invoices?.length ?? 0)+' faturas  •  '+rows.length+' lançamentos',
    values:[update ? sum([t.simple,update.estimatedInterest,update.monetaryAdjustment]) : t.simple,
      update?.adjustedDouble ?? t.double,t.moralDamages,update?.projected ?? nominal],
    summary:[['Tarifas e seguros em dobro',2*sum(fees.filter(f=>f.included).map(f=>f.amount))],
      ['Juros, multa e mora da fatura em dobro',2*sum(rows.map(r=>r[3]))],
      t.excess>0 && ['Excessos em dobro',2*t.excess],
      ['IOF proporcional',sum(rows.map(r=>r[4]))*(t.iof==null?2:1)],
      update && ['Juros simples de atualização',update.estimatedInterest],
      a && ['Correção pelo IPCA',a.monetaryAdjustment],['Dano moral sugerido',t.moralDamages]],
    notes:notes.filter(Boolean).join(' '),headers:['Valor orig.','Encargos','IOF','Juros (1%/mês)','Corr. mon.','Subtotal simples','Dobro (art. 42 CDC)'],rows:lines,
    totals:[sum(rows.map(r=>r[2])),sum(rows.map(r=>r[3])),sum(rows.map(r=>r[4])),update?.estimatedInterest,a?.monetaryAdjustment,simpleTotal,doubleTotal],alternatives});
}
