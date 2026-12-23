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

function opinion([simple,double,damages], notes) {
  const amount = v => {
    const text=Number.isFinite(v) ? currencyWords(v) : '';
    return '<strong>'+money(v)+'</strong>'+(text ? ' ('+text+')' : '');
  };
  return `<section class="opinion">
    <h2>Parecer Técnico e Minuta de Pedidos para Petição Inicial</h2>
    <ul>
      <li><strong>a) Restituição do principal atualizado:</strong> caso não seja acolhida a devolução em dobro, requerer a restituição simples dos pagamentos indevidos comprovados, no valor estimado de ${amount(simple)}. ${escape(notes)}</li>
      <li><strong>b) Repetição do indébito em dobro:</strong> requerer, como pedido principal, a devolução de ${amount(double)}, se comprovados os pagamentos indevidos e atendidos os requisitos do <a href="https://planalto.gov.br/ccivil_03/leis/l8078compilado.htm#art42">art. 42, parágrafo único, do CDC</a>, ressalvado o engano justificável.</li>
      <li><strong>c) ${money(damages)}</strong> — Perdas e danos / dano emergente decorrentes de débitos não autorizados (arts. 186, 402, 403 e 927 do CC).</li>
    </ul>
  </section>`;
}

// Reconcilia o PDF (principal atualizado repetido) com a alternativa escolhida
// pelo motor (atualização única). Não altera a elegibilidade nem a projeção.
function reviewDetails(audit, best, update, difference) {
  const source=best?.credits ? audit.creditReview : audit;
  const adj=best?.credits ? audit.adjustment?.creditAdjustment : audit.adjustment;
  const scenario=cardScenarios({...source,adjustment:adj});
  const rows=[];
  const add=(label,amount)=>{ if (amount) rows.push([label,amount]); };
  const ref=r=>r.file && r.page ? ' · arquivo '+r.file+', pág. '+r.page : '';
  const rate=r=>Number.isFinite(r?.rate) ? ' · BCB '+String(r.rate).replace('.',',')+'% a.m.' : '';
  for (const [key,label] of [['estimatedInterest','Juros de atualização'],['monetaryAdjustment','IPCA']]) {
    const original=update?.[key] ?? 0;
    add(label+' · retirar a segunda incidência da base inicial',-original);
    add(label+' · diferença entre a atualização revisada e a inicial',
      sum([scenario.indexed ? adj[key] : 0,-original]));
  }
  if (best?.credits) {
    const t=source.totals, base=audit.totals;
    const before=audit.operations, after=source.operations;
    const deltas=after.map((op,i)=>sum([op.excess,-(before[i]?.excess ?? 0)]));
    deltas.forEach((delta,i)=>{
      const op=after[i];
      add('Revisão dos créditos · operação '+(i+1)+' de '+date(op.month)+rate(op)+
        ' · excesso anterior '+money(before[i]?.excess ?? 0)+' e revisado '+money(op.excess ?? 0)+' · em dobro',sum([delta,delta]));
    });
    const other=sum([t.simple,-base.simple,...deltas.map(v=>-v)]);
    add('Revisão dos créditos · tarifas e encargos proporcionais · 2 × '+money(other),sum([other,other]));
    add('Ajuste do IOF para incidência única',sum([base.iof,-t.iof]));
    add('Variação das perdas e danos',sum([t.moralDamages,-base.moralDamages]));
  }
  for (const r of scenario.extra) {
    const detail=Number.isFinite(r.expected) ? ' · juros cobrados '+money(r.interest)+' menos referência '+money(r.expected) : '';
    add('Quitação antecipada '+date(r.due || r.month)+ref(r)+rate(source.operations[r.index])+detail+
      ' · 2 × '+money(r.difference),sum([r.difference,r.difference]));
  }
  if (scenario.indexed && scenario.extra.length) {
    add('Antecipações · juros de atualização',adj.prepayments.interest);
    add('Antecipações · IPCA',adj.prepayments.correction);
  }
  const maximum=best?.pending && audit.adjustment.pendingMaximum;
  if (maximum?.rows?.length) {
    for (const [i,r] of maximum.rows.entries()) {
      const plan=audit.pendingInstallments?.[i];
      const comparison=plan?.month===r.month ? ref(plan)+rate(plan)+' · parcelas '+money(plan.total)+' menos referência '+money(plan.reference) : '';
      const label='Parcelamento '+date(r.month);
      add(label+comparison+' · 2 × '+money(r.nominal),r.doubled);
      add(label+' · juros de atualização',r.interest);
      add(label+' · IPCA',r.correction);
      add(label+' · dedução já incluída na base',-r.counted);
    }
  } else if (maximum) {
    add('Parcelamentos · acréscimo líquido sem discriminação por contrato disponível',maximum.increase);
  }
  const credits=best?.credits ? source.rows || [] : [];
  const gap=sum([difference,...rows.map(([,v])=>-v)]);
  return {rows,credits,gap};
}

function sheet({title,subtitle,client,values,notes,headers,rows,totals,estimate,card=false}) {
  const [simple,double,damages,total]=values;
  const extra=Number.isFinite(double) && Number.isFinite(simple) ? sum([double,-simple]) : null;
  const iofOffset=card ? estimate?.iofOffset ?? 0 : 0;
  const difference=estimate?.difference ?? 0;
  const final=estimate?.value ?? total;
  const amounts=[simple,extra,damages,final];
  const labels=['1. Principal atualizado','2. Repetição do indébito','3. Perdas e danos',card ? (difference ? 'Projeção condicional' : 'Total estimado') : 'Soma total (1+2+3)'];
  const sorted=[...rows].sort((a,b)=>String(a[0]).localeCompare(String(b[0])));
  const entries=sorted.filter(r=>Number.isFinite(r[2]));
  const names=[...new Set(entries.map(r=>r[1]))];
  const dates=entries.map(r=>r[0]).filter(Boolean);
  const period=dates.length ? date(dates[0])+' a '+date(dates.at(-1)) : 'datas pendentes';
  const description=names.length===1 ? names[0] : names.slice(0,3).join(', ')+(names.length>3?' e outras cobranças':'');
  const fmt=v=>Number.isFinite(v) ? money(v) : 'Pendente';
  const line=(label,v)=>'<tr><td>'+escape(label)+'</td><td>'+fmt(v)+'</td></tr>';
  const cells=vs=>{
    const principal=vs.at(-2), gross=vs.at(-1);
    const increment=Number.isFinite(principal) && Number.isFinite(gross) ? sum([gross,-principal]) : null;
    return [...vs.slice(0,-1),increment].map(v=>'<td>'+number(v)+'</td>').join('');
  };
  // Conferir em centavos os números que de fato serão impressos.
  const cents = v => Math.round(v*100);
  for (const [column, expected] of totals.entries()) {
    if (expected == null) continue;
    const actual = sorted.reduce((n,row)=>n+cents(row[column+2] ?? 0),0);
    if (!Number.isSafeInteger(actual) || actual !== cents(expected)) throw new Error('audit_column_mismatch');
  }
  if (Number.isFinite(total) && (cents(simple)+cents(extra)+cents(damages)-cents(iofOffset)!==cents(total) ||
      cents(total)+cents(difference)!==cents(final) ||
      cents(simple)!==cents(totals.at(-2)) || cents(double)!==cents(totals.at(-1)))) {
    throw new Error('audit_total_mismatch');
  }
  const interest=totals.at(-4), correction=totals.at(-3);
  return `<!doctype html><html lang="pt-BR"><meta charset="utf-8">
  <style>
  @page{size:A4;margin:16mm 17mm 20mm}
  *{box-sizing:border-box}
  body{margin:0;color:#293d50;font:10.2pt/1.47 Arial,sans-serif;font-variant-numeric:tabular-nums;counter-reset:section}
  header{border-top:2px solid #143754;padding:13px 0 14px;border-bottom:1px solid #c9d9e0}
  .brand{display:flex;align-items:center;gap:8px;letter-spacing:1.7px;color:#153850;font-size:10pt;font-weight:700}
  .brand span{margin-left:auto;letter-spacing:1.1px;font-size:8pt;font-weight:500;color:#416778}
  h1{font:normal 23pt/1.15 Georgia,'Times New Roman',serif;letter-spacing:-.65px;color:#102e48;margin:15px 0 5px}
  header div:last-child{font-size:9pt;color:#536c7d}
  p{margin:7px 0;orphans:2;widows:2}
  .identity{display:grid;grid-template-columns:118px 1fr;gap:10px;font-size:9.4pt;line-height:1.38;margin:10px 0;overflow-wrap:anywhere}
  .identity>b{color:#526a7d;font-size:8.7pt}
  .identity small{margin:4px 0 0;font-size:8.5pt}
  .blank{display:block;border-bottom:1px solid #b6c9d4;width:65%;height:14px}
  .cards{display:grid;grid-template-columns:1fr 1.12fr .96fr 1.08fr;align-items:center;background:#f2f6f8;border-radius:8px;margin:16px 0 20px}
  .cards div{padding:0 11px;border-left:1px solid #d4e0e6;color:#465e70;font-size:8.2pt;line-height:1.3}
  .cards div:first-child{border:0}
  .cards b{display:block;color:#13344e;margin-top:5px;font-size:12.5pt;letter-spacing:-.25px;overflow-wrap:anywhere}
  .cards div:last-child{padding:14px;background:#143953;color:#d5ecee;border-radius:0 8px 8px 0;border:0}
  .cards div:last-child b{color:white}
  h2{counter-increment:section;font:bold 12.3pt/1.25 Arial,sans-serif;letter-spacing:-.18px;color:#143550;margin:20px 0 9px;break-after:avoid}
  h2{border-top:1px solid #b9cdd7;padding-top:10px}
  h2:before{content:counter(section,decimal-leading-zero);font:700 8pt Arial;color:#117b7a;border-right:1px solid #80baba;padding-right:8px;margin-right:8px;vertical-align:2px;letter-spacing:.4px}
  strong,b{color:#163650}
  table{width:100%;border-collapse:separate;border-spacing:0;font:9.6pt/1.32 Arial,sans-serif}
  th{font-size:8.6pt;background:#eaf1f5;color:#214561;text-align:left;padding:7px 9px}
  th:first-child{border-radius:5px 0 0 0}th:last-child{border-radius:0 5px 0 0}
  td{padding:6px 9px;border-bottom:1px solid #e0e8ec;vertical-align:middle}
  tbody tr.total{color:#095f62;background:#e8f5f3;font-weight:bold;break-before:avoid}
  .total td{border-bottom:1px solid #b1d7d4}
  tr{break-inside:avoid}thead{display:table-header-group;break-after:avoid}
  .summary :is(td,th):last-child{text-align:right;white-space:nowrap;width:21%;font-weight:bold}
  ul{padding-left:17px;margin:4px 0}li{margin:7px 0;break-inside:avoid;padding-left:2px}li::marker{color:#198786}
  .opinion ul{list-style:none;padding:0}.opinion li{padding:0;margin:10px 0}
  a{color:inherit;text-decoration:none}
  .basis{font-size:9.1pt;color:#3e596e;margin:9px 0;padding:9px 12px;background:#f3f7f8;border-left:2px solid #5ba5a2}
  .memory{font-size:${card?'8.2':'9.1'}pt}
  .memory td+td{border-left:1px solid #d5e1e8}
  .memory th+th{border-left:1px solid #537188}
  .memory th{background:#183e59;color:white;font-size:${card?'7.6':'8.3'}pt;font-weight:500}
  .memory :is(td,th){padding:5.5px 4px}
  .memory :is(td,th):nth-child(n+3){text-align:right}
  .memory td{white-space:nowrap}
  .memory td:nth-child(2),.memory td[colspan]{white-space:normal;overflow-wrap:anywhere}
  .memory td:nth-child(2){width:${card?'21':'24'}%}
  .memory tbody tr:nth-child(even):not(.total){background:#f6f9fb}
  small{display:block;font-size:8.7pt;color:#50697b;margin:8px 0}
  .closing{break-inside:avoid}
  </style><header>
  <div class="brand"><svg width="26" height="25" viewBox="0 0 26 25" aria-hidden="true"><path d="M0 23L11 2H16L5 23Z" fill="#143953"/><path d="M14.5 9L22 23H16.5L12 14Z" fill="#178780"/><path d="M8 23L10.5 18H13L15.5 23Z" fill="#79bab5"/></svg>IA AUDITA<span>FINANCEIRO &nbsp; / &nbsp; ${card ? "CARTÃO" : "EXTRATO"}</span></div>
  <h1 aria-label="RELATÓRIO TÉCNICO DE AUDITORIA FINANCEIRA">Relatório técnico de auditoria financeira</h1>
  <div>Apuração de danos materiais, repetição de indébito e indenização por perdas e danos</div></header>
  <p class="identity"><b>Cliente</b>${client ? '<span>'+escape(client)+'</span>' : '<span class="blank"></span>'}</p>
  <div class="identity"><b>Cobrança analisada</b><div>${escape(description || title)}<small>${card?escape(title)+' · ':''}${escape(subtitle)} · ${period}</small></div></div>
  <div class="cards">${labels.map((l,i)=>'<div>'+l+'<b>'+fmt(amounts[i])+'</b></div>').join('')}</div>
  <h2>Resumo dos Pedidos Apurados</h2>
  <table class="summary"><thead><tr><th>Rubrica</th><th>Valor (R$)</th></tr></thead><tbody>
  ${line('(+) Principal atualizado — '+(names.length===1?names[0]:'cobranças consideradas'),simple)}
  ${line('(+) Repetição do indébito — parcela adicional do pedido em dobro',extra)}
  ${line('(+) Perdas e danos / Danos morais sugeridos',damages)}
  ${iofOffset ? line('Desconto do IOF já incluído no principal',-iofOffset) : ''}
  ${difference ? line('(+) Diferença até a projeção condicional após revisão',difference) : ''}
  <tr class="total"><td>(=) ${difference ? 'Total estimado se as revisões forem confirmadas' : 'Total geral apurado em auditoria'}</td><td>${fmt(final)}</td></tr></tbody></table>
  ${difference ? '<small>'+escape(estimate.description)+'</small>' : ''}
  <h2>Fundamentação Legal e Normativa</h2>
  <ul>${card?'<li><b>Lei nº 14.690/2023:</b> verificar os limites dos encargos de crédito rotativo e parcelamento de fatura nas operações abrangidas.</li>':''}
  <li><b>CDC, art. 42, parágrafo único:</b> a devolução em dobro depende do pagamento indevido e ressalva o engano justificável.</li>
  <li><b>Súmulas 43 e 54 do STJ:</b> a primeira trata da correção desde o prejuízo efetivo em dívida por ato ilícito. A segunda trata do início dos juros na responsabilidade extracontratual. A taxa de 1% ao mês é uma hipótese da simulação.</li>
  <li><b>Código Civil, arts. 389, 395, 402 e 403:</b> verificar o inadimplemento, a mora e os prejuízos demonstrados no caso concreto.</li></ul>
  ${opinion([simple,sum([double,-iofOffset]),damages],notes)}
  <h2>Memória de Cálculo Discriminada (Parcela por Parcela)</h2>
  <table class="memory">
<thead><tr><th>Data</th><th>Cobrança analisada</th>${headers.map(h=>'<th>'+h+'</th>').join('')}</tr></thead>
  <tbody>${sorted.map(([d,n,...vs])=>'<tr><td>'+date(d)+'</td><td>'+escape(n)+'</td>'+cells(vs)+'</tr>').join('')}
  <tr class="total"><td colspan="2">Total em reais</td>${cells(totals)}</tr></tbody></table>
  <small>Valores em reais. A repetição corresponde à parcela adicional. ${card ? 'A repetição equivale ao principal atualizado de cada linha.' : 'Juros de atualização e correção entram uma única vez, no principal.'} O traço indica valor indisponível ou não aplicável.</small>
  ${difference ? `<h2>Composição da revisão condicional</h2>
  <table class="summary"><thead><tr><th>Operação e critério</th><th>Efeito no total</th></tr></thead>
  <tbody>${estimate.details.rows.map(([label,v])=>line(label,v)).join('')}
  ${estimate.details.gap ? line('Diferença não conciliada · conferir documentos e memória original',estimate.details.gap) : ''}
  <tr class="total"><td>Acréscimo líquido</td><td>${fmt(difference)}</td></tr></tbody></table>
  ${estimate.details.credits.length ? `<p>Créditos a confirmar, sem soma direta ao acréscimo. A revisão pressupõe que não são estornos das cobranças.</p>
  <table class="summary"><tbody>${estimate.details.credits.map(r=>line('Crédito de '+date(r.date || r.month)+' · arquivo '+(r.file ?? '—')+', pág. '+(r.page ?? '—'),r.amount)).join('')}</tbody></table>` : ''}
  <div class="basis closing">
    <strong>Como calculamos a diferença de ${fmt(difference)}</strong><br>
    A revisão ${escape(estimate.subject)} pode elevar a estimativa de ${fmt(total)} para ${fmt(final)}.
    O valor base inclui o principal atualizado, a repetição e as perdas e danos${iofOffset ? ', com o IOF contado uma única vez' : ''}.<br>
    ${fmt(final)} − ${fmt(total)} = <strong>${fmt(difference)}</strong>.<br>
    Esse acréscimo depende da confirmação das revisões e já está incluído na projeção final.
  </div>` : ''}
  <h2>Resumo Executivo e Conclusão</h2>
  <p><b>1. Escopo da análise.</b> Foram considerados ${entries.length} lançamentos no período de ${period}. A inclusão no cálculo não comprova, por si só, que a cobrança foi indevida. Confira contratos, pagamentos e estornos.</p>
  <p><b>2. Resultado da conferência financeira.</b> O valor original soma ${fmt(totals[0])}.${card?' Encargos da fatura: '+fmt(totals[1])+'. IOF: '+fmt(totals[2])+'.':''} Juros de atualização: ${fmt(interest)}. Correção monetária: ${fmt(correction)}. O principal apurado é de <b>${fmt(simple)}</b>.</p>
  <p style="overflow-wrap:anywhere"><b>3. Identificação da base.</b> ${escape(names.join(' · ')||title)}.</p>
  ${difference ? '<p>A memória acima detalha a base. O total final depende da revisão indicada no resumo.</p>' : `<p>Com a parcela adicional de ${fmt(extra)} e os danos morais sugeridos de ${fmt(damages)}, o total estimado é de <b>${fmt(total)}</b>, sujeito à revisão jurídica.</p>`}
  ${estimate ? `<section class="closing"><h2>Valor final estimado</h2>
    <p class="basis"><strong>${money(estimate.value)}</strong> · ${escape(estimate.description)}</p>
  </section>` : ""}
  </html>`;
}

function statementName(item) {
  const name = (item.description || item.label || '').trim()
    .replace(/^d[eé]bito recorrente\s*(?=[a-zá-ú])/i, '')
    .replace(/^protecao financeira \/ perda de renda$/i, 'Proteção Financeira / Perda de Renda');
  return name || item.label || 'Descrição indisponível';
}

export function statementSheet(r, client='') {
  const rows = r.items.map(i=>[i.date,statementName(i),i.amount,i.interest,i.correction,i.updatedPrincipal,i.doubleWithAdjustments]);
  const names = new Set(rows.map(row=>row[1]));
  return sheet({client,title:names.size===1 ? rows[0][1] : 'Auditoria de extrato',
    subtitle:rows.length+(rows.length===1 ? ' lançamento' : ' lançamentos')+(r.calculationAsOf ? '  •  Cálculo em '+date(r.calculationAsOf) : ''),
    values:[r.updatedPrincipal,r.doubleWithAdjustments,r.damagesAmount,r.estimatedClaimValue],
    notes:'Juros simples de 1% ao mês. '+(r.correctionAvailable ? 'Correção pelo IPCA'+(r.ipcaThrough ? ' até '+date(r.ipcaThrough) : '')+'.' : 'Correção monetária pendente ou parcial.'),
    headers:['Valor orig.','Juros (1%/mês)','Corr. mon.','Principal atu.','Repetição'],rows,
    totals:[r.principal,r.interest,r.correction,r.updatedPrincipal,r.doubleWithAdjustments]});
}

export function cardSheet(audit, client='') {
  const {totals:t,adjustment:a,operations,fees}=audit;
  const rows=fees.filter(f=>f.included).map(f=>{
    const charges=sum([f.interest,f.fine,f.late]);
    const simple=sum([f.amount,charges,f.iof]);
    return [f.date,f.label,f.amount,charges,f.iof,simple];
  });
  for(const op of operations.filter(o=>o.excess>0 && !o.pending)) {
    rows.push([op.date || op.month,op.type==='revolving'?'Excesso no rotativo':'Excesso no parcelamento',op.excess,0,0,op.excess]);
  }
  const update=a || cardInterestOnly(audit, undefined, true);
  const simpleTotal=update ? sum([t.simple,update.estimatedInterest,update.monetaryAdjustment]) : t.simple;
  const doubleTotal=sum([simpleTotal,simpleTotal]);
  // As tarifas são atualizadas no lançamento. As diferenças e encargos têm vencimento próprio.
  const detail=update?.items || [];
  const feeCount=fees.filter(f=>f.included).length;
  const lines=rows.map(([d,name,base,charges,iof,simple],i)=>{
    const item=i<feeCount ? detail[i] : null;
    const delta=sum([item?.interest,item?.correction]);
    return [d,name,base,charges,iof,item?.interest,a ? item?.correction : null,
      sum([simple,delta]),sum([simple,delta,simple,delta])];
  });
  for(const item of detail.slice(feeCount)){
    const delta=sum([item.interest,item.correction]);
    lines.push([item.date,'Atualização: '+item.label,null,null,null,item.interest,a ? item.correction : null,delta,sum([delta,delta])]);
  }
  if(update && !detail.length){
    const delta=sum([update.estimatedInterest,update.monetaryAdjustment]);
    lines.push([update.asOf,'Atualização consolidada',null,null,null,update.estimatedInterest,update.monetaryAdjustment,delta,sum([delta,delta])]);
  }
  const scenario=cardScenarios(audit);
  const nominal=t.projectedClaim ?? t.claim;

  const best=cardSimulation(audit,true);
  const checks=[best?.advances && 'das antecipações',best?.credits && 'dos créditos sem vínculo confirmado',
    best?.pending && 'dos parcelamentos'].filter(Boolean);
  const review=Boolean(best) || (scenario.additional>0 && (!a || scenario.indexed));
  // A projeção já inclui a base. Exibir só a diferença, sem acumular cenários.
  const iofOffset=t.iof ?? 0;
  const baseTotal=Number.isFinite(nominal) && Number.isFinite(t.moralDamages)
    ? sum([doubleTotal,-iofOffset,t.moralDamages]) : null;
  const projection=best?.projection ?? (review ? scenario.projection : null);
  const difference=Number.isFinite(baseTotal) && projection>baseTotal ? sum([projection,-baseTotal]) : 0;
  const value=difference ? projection : baseTotal;
  const subject=checks.length ? checks.join(', ').replace(/, ([^,]+)$/, ' e $1') : 'das antecipações';
  const estimate=Number.isFinite(value) ? {
    value, difference, iofOffset, subject,
    details:difference ? reviewDetails(audit,best,update,difference) : null,
    description:'O total já inclui o dano moral sugerido. '+(difference
      ? 'A estimativa depende da confirmação '+subject+' e da análise jurídica.'
      : 'A estimativa está sujeita à análise jurídica.')
  } : null;
  const notes=[t.claim==null && 'Projeção parcial. O valor da causa depende da conciliação.',t.iof!=null && 'O IOF entra uma vez.', 'Encargos incluem juros, multa e mora da fatura.',
    !a && 'IPCA pendente. A projeção não inclui correção monetária.', a?.lastMonth && 'IPCA até '+date(a.lastMonth)+'.',update && 'Até '+date(update.asOf)+': juros de 1% ao mês de '+money(update.estimatedInterest)+(a?', IPCA de '+money(a.monetaryAdjustment):'')+'.',
    !update && t.simple>0 && 'Juros de atualização pendentes.',scenario.pending && scenario.pending+(scenario.pending===1 ? ' operação pendente.' : ' operações pendentes.')];
  return sheet({client,card:true,title:(audit.issuer || 'Cartão')+' • Revisão de cobranças',
    subtitle:(audit.invoiceCount ?? audit.invoices?.length ?? 0)+' faturas  •  '+rows.length+' lançamentos',
    values:[simpleTotal,doubleTotal,t.moralDamages,baseTotal],
    notes:notes.filter(Boolean).join(' '),headers:['Valor orig.','Encargos','IOF','Juros (1%/mês)','Corr. mon.','Principal atu.','Repetição'],rows:lines,
    totals:[sum(rows.map(r=>r[2])),sum(rows.map(r=>r[3])),sum(rows.map(r=>r[4])),update?.estimatedInterest,a?.monetaryAdjustment,simpleTotal,doubleTotal],estimate});
}
