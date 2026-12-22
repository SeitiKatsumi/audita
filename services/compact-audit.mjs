import { cardSimulation, cardInterestOnly } from './card-adjustment.mjs';
import { cardScenarios } from './card-scenarios.mjs';

const escape = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const number = value => Number.isFinite(value) ? value.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}) : '—';
const money = value => Number.isFinite(value) ? 'R$ '+number(value) : 'Pendente';
const date = iso => iso ? escape(iso).split('-').reverse().join('/') : '—';
const sum = values => values.reduce((n,v)=>n+Math.round((v ?? 0)*100),0)/100;

function sheet({title,subtitle,values,notes,headers,rows,totals,summary,alternatives=[]}) {
  const labels = ['Simples','Em dobro','Dano moral¹','Total estimado'];
  const cells = values => values.map(v=>'<td>'+number(v)+'</td>').join('');
  return `<!doctype html><html lang="pt-BR"><meta charset="utf-8">
  <style>
  @page{size:A4;margin:10mm 10mm 16mm}
  *{box-sizing:border-box}body{margin:0;color:#102840;font:9pt Arial,sans-serif}
  header,thead{background:#102840;color:white}header{padding:14px 16px;border-bottom:4px solid #145fa0}
  h1{overflow-wrap:anywhere;font-size:15pt;margin:8px 0 0}h2{font-size:10pt;margin:17px 0 8px;break-after:avoid}
  .cards{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
  .cards div{background:#edf3f8;padding:10px;font-size:8pt;text-transform:uppercase}
  .cards div:last-child{background:#102840;color:white}
  .cards b{display:block;margin-top:6px;font-size:12pt;overflow-wrap:anywhere}
  p{margin:9px 0;line-height:1.3}table{width:100%;border-collapse:collapse;font-size:8.3pt}
  td,th{padding:2.5px 5px;text-align:right;white-space:nowrap}
  td:nth-child(-n+2),th:nth-child(-n+2){text-align:left}
  td:nth-child(2){white-space:normal;overflow-wrap:anywhere;width:36%}
  tr,aside{break-inside:avoid}tbody tr:nth-child(odd),aside p{background:#edf3f8}
  tbody .total:last-child{background:#102840;color:white;font-weight:bold}
  aside p{padding:7px;margin:3px 0}aside b{float:right}small{display:block;color:#465f75;margin-top:12px;font-size:8pt}
  h2{border-bottom:2px solid #102840;padding-bottom:5px;margin-top:22px}aside p{padding:10px}
  .memory{break-before:page}.memory header{margin-bottom:18px}
  </style><header><b>IA AUDITA &nbsp; / &nbsp; RELATÓRIO TÉCNICO DE AUDITORIA FINANCEIRA</b><h1>${escape(title)}</h1></header>
  <p><b>${escape(subtitle)}</b></p><div class="cards">${labels.map((l,i)=>'<div>'+l+'<b>'+money(values[i])+'</b></div>').join('')}</div>
  <p><b>Total estimado = valor em dobro + dano moral sugerido. O valor simples é uma alternativa.</b></p>
  <aside><h2>RESUMO DOS PEDIDOS APURADOS</h2>
  ${summary.filter(Boolean).map(([label,value])=>'<p><b>'+money(value)+'</b>'+escape(label)+'</p>').join('')}
  <p><b>${money(values[3])}</b>TOTAL ESTIMADO</p></aside>
  <h2>PARECER TÉCNICO</h2><p>${escape(notes)}</p>
  <p>Confirme a contratação, os pagamentos e eventuais estornos antes de contestar as cobranças.</p>
  ${alternatives.length ? '<aside><h2>CENÁRIOS ALTERNATIVOS</h2>'+alternatives.map(([l,v])=>'<p><b>'+money(v)+'</b>'+escape(l)+'</p>').join('')+
  'Incluem o dano moral sugerido e dependem de comprovação. Não some os cenários.</aside>' : ''}

  <small>¹ Valor de referência sujeito a comprovação. A simulação não garante recebimento.</small>
  <section class="memory"><header><b>IA AUDITA &nbsp; / &nbsp; RELATÓRIO TÉCNICO DE AUDITORIA FINANCEIRA</b><h1>${escape(title)}</h1></header>
  <h2>MEMÓRIA DE CÁLCULO POR LANÇAMENTO &nbsp; / &nbsp; R$</h2>
  <table><thead><tr><th>Data</th><th>Seguro, tarifa ou serviço</th>${headers.map(h=>'<th>'+h+'</th>').join('')}</tr></thead>
  <tbody>${rows.sort((a,b)=>String(a[0]).localeCompare(String(b[0]))).map(([d,name,...v])=>
  '<tr><td>'+date(d)+'</td><td>'+escape(name)+'</td>'+cells(v)+'</tr>').join('')}
  <tr class="total"><td>Total</td><td></td>${cells(totals)}</tr></tbody></table>
  <small>${escape(notes)}</small></section></html>`;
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
    headers:['Débito','Juros','Correção','Simples','Dobro'],rows,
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
  const update=a || cardInterestOnly(audit);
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
  const notes=['A tabela apresenta os valores antes da atualização.',t.iof!=null && 'O IOF entra uma vez.', 'Encargos incluem juros, multa e mora da fatura.',
    !a && 'IPCA pendente.',update && 'Até '+date(update.asOf)+': juros de 1% ao mês de '+money(update.estimatedInterest)+(a?', IPCA de '+money(a.monetaryAdjustment):'')+'. Total com atualização e dano moral: '+money(update.projected)+'.',
    !update && t.simple>0 && 'Juros de atualização pendentes.',scenario.pending && scenario.pending+' operações pendentes.'];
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
    notes:notes.filter(Boolean).join(' '),headers:['Débito','Encargos','IOF','Simples','Principal'],rows,
    totals:[sum(rows.map(r=>r[2])),sum(rows.map(r=>r[3])),sum(rows.map(r=>r[4])),t.simple,t.double],alternatives});
}
