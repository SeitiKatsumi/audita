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
    <h2>Composição dos valores e critérios de cálculo</h2>
    <ul>
      <li><strong>a) Restituição do principal atualizado:</strong> o cálculo da restituição simples resulta em ${amount(simple)}. ${escape(notes)}</li>
      <li><strong>b) Repetição do indébito em dobro:</strong> o cálculo em dobro resulta em ${amount(double)}. Referência normativa — <a href="https://planalto.gov.br/ccivil_03/leis/l8078compilado.htm#art42">art. 42, parágrafo único, do CDC</a>, ressalvado o engano justificável.</li>
      <li><strong>c) ${money(damages)}</strong> — Valor de referência para perdas e danos, distinto dos lançamentos bancários (arts. 186, 402, 403 e 927 do CC).</li>
    </ul>
  </section>`;
}

// Reconcilia o PDF (principal atualizado repetido) com a alternativa escolhida
// pelo motor (atualização única). Não altera a elegibilidade nem a projeção.
function reviewDetails(audit, best, update, difference) {
  const source=best?.credits ? audit.creditReview : audit;
  const adj=best?.credits ? audit.adjustment?.creditAdjustment : audit.adjustment;
  const scenario=cardScenarios({...source,adjustment:adj});
  const groups=[];
  function group(title) {
    const rows=[];
    groups.push({title,rows});
    return (label,amount)=>{ if (amount) rows.push([label,amount]); };
  }
  const add=group(best?.credits ? 'Revisão dos créditos e recálculo da base' : 'Ajuste da base inicial');
  const ref=r=>r.file && r.page ? ' · arquivo '+r.file+', pág. '+r.page : '';
  const rate=r=>Number.isFinite(r?.rate) ? ' · BCB '+String(r.rate).replace('.',',')+'% a.m.' : '';
  for (const [key,label] of [['estimatedInterest','Juros de atualização'],['monetaryAdjustment','IPCA']]) {
    const original=update?.[key] ?? 0;
    add(label+' · dedução da segunda incidência da base inicial',-original);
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
  const advance=group('Quitações antecipadas');
  for (const r of scenario.extra) {
    const detail=Number.isFinite(r.expected) ? ' · juros cobrados '+money(r.interest)+' menos referência '+money(r.expected) : '';
    advance('Quitação antecipada'+(r.due || r.month ? ' '+date(r.due || r.month) : '')+ref(r)+rate(source.operations[r.index])+detail+
      ' · 2 × '+money(r.difference),sum([r.difference,r.difference]));
  }
  if (scenario.indexed && scenario.extra.length) {
    advance('Antecipações · juros de atualização',adj.prepayments.interest);
    advance('Antecipações · IPCA',adj.prepayments.correction);
  }
  const installment=group('Parcelamentos pendentes');
  const maximum=best?.pending && audit.adjustment.pendingMaximum;
  if (maximum?.rows?.length) {
    for (const [i,r] of maximum.rows.entries()) {
      const plan=audit.pendingInstallments?.[i];
      const comparison=plan?.month===r.month ? ref(plan)+rate(plan)+' · parcelas '+money(plan.total)+' menos referência '+money(plan.reference) : '';
      const label='Parcelamento '+date(r.month);
      installment(label+comparison+' · 2 × '+money(r.nominal),r.doubled);
      installment(label+' · juros de atualização',r.interest);
      installment(label+' · IPCA',r.correction);
      installment(label+' · dedução já incluída na base',-r.counted);
    }
  } else if (maximum) {
    installment('Parcelamentos · acréscimo líquido sem discriminação por contrato disponível',maximum.increase);
  }
  const credits=best?.credits ? source.rows || [] : [];
  const active=groups.filter(g=>g.rows.length);
  for (const g of active) g.total=sum(g.rows.map(([,v])=>v));
  const gap=sum([difference,...active.map(g=>-g.total)]);
  const original=sum([audit.totals.double,update?.estimatedInterest,update?.monetaryAdjustment,
    update?.estimatedInterest,update?.monetaryAdjustment]);
  const base=best?.credits ? [
    ['Tarifas, encargos e excessos revistos em dobro, com IOF simples',source.totals.double],
    ['Correção e juros da base revista',sum([scenario.base,-source.totals.double])],
    ['Base financeira já incluída no cálculo inicial',-original]
  ] : [];
  const advanceTotal=scenario.additional;
  return {groups:active,credits,gap,base,advanceTotal,plans:maximum?.rows || []};
}

function reviewTables(details,line) {
  const {groups,credits,gap,base,advanceTotal,plans}=details;
  const total=(label,value)=>`<tr class="total"><td>${escape(label)}</td><td>${money(value)}</td></tr>`;
  const table=(title,rows,footer='')=>`<table class="summary review"><thead><tr><th>${escape(title)}</th><th>Valor</th></tr></thead>
    <tbody>${rows.map(([label,value])=>line(label,value)).join('')}${footer}</tbody></table>`;
  const breakdown=groups.map(g=>{
    let note='';
    if (g.title==='Quitações antecipadas') note=`<p>Diferenças de juros de ${money(advanceTotal)}, mais ${money(advanceTotal)} de repetição. A atualização entra uma única vez.</p>`;
    if (g.title==='Revisão dos créditos e recálculo da base') {
      note=table('Conferência da base financeira',base);
      if (credits.length) note+=`<p>Os ${credits.length} créditos somam ${money(sum(credits.map(r=>r.amount)))}. O cenário revisado trata esses créditos como desvinculados das cobranças, sem adicioná-los ao total.</p>`+
        table('Créditos sem vínculo identificado',credits.map(r=>['Crédito de '+date(r.date || r.month)+' · arquivo '+(r.file ?? '—')+', pág. '+(r.page ?? '—'),r.amount]));
    }
    return `<h3>${escape(g.title)}</h3>${note}${table('Operação e critério',g.rows,total('Subtotal · '+g.title,g.total))}`;
  }).join('');
  const fields=['nominal','doubled','correction','interest','counted','increase'];
  const values=plans.map(r=>[r.nominal,r.doubled,r.correction,r.interest,r.counted,
    sum([r.doubled,r.correction,r.interest,-r.counted])]);
  const cells=vs=>vs.map(v=>'<td>'+number(v)+'</td>').join('');
  const schedule=plans.length ? `<h3>Conferência por parcelamento · valores em reais</h3>
    <table class="schedule"><thead><tr><th>Origem</th><th>Diferença</th><th>Dobro</th><th>IPCA</th><th>Juros</th><th>Dedução</th><th>Líquido</th></tr></thead>
    <tbody>${plans.map((r,i)=>'<tr><td>'+date(r.month)+'</td>'+cells(values[i])+'</tr>').join('')}
    <tr class="total"><td>Total</td>${cells(fields.map((_,i)=>sum(values.map(row=>row[i]))))}</tr></tbody></table>
    <small>Líquido = dobro da diferença + IPCA + juros − dedução de valores já incluídos. Esta tabela confere o subtotal acima.</small>` : '';
  return breakdown+schedule+table('Origem do acréscimo líquido',groups.map(g=>[g.title,g.total]),
    (gap ? line('Diferença não conciliada na memória de cálculo',gap) : '')+
    total('Acréscimo líquido',sum([...groups.map(g=>g.total),gap])));

}

function feeInventory(audit) {
  const fees=audit.fees.filter(f=>f.included || f.selected || (audit.automatic && f.selected!==false));
  const debits=audit.statementCharges?.rows ?? [];
  const entries=[...fees,...debits]
    .sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  if (!entries.length) return '';
  const groups=new Map();
  for (const f of entries) {
    const label=f.label.trim();
    const family=/^s\.?\s*c\.?\s*p\.?[\s-]+completo\b/i.test(label) ? 'SCP Completo' :
      /^anuid(?:ade)?s?\b/i.test(label) ? 'Anuidade' :
      /^seguro prestamista\b/i.test(label) ? 'Seguro prestamista' : label;
    if (!groups.has(family)) groups.set(family,[]);
    groups.get(family).push(f);
  }
  const share=f=>!f.included ? 0 : f.allocated==null ? f.amount : sum([f.allocated,f.excess]);
  const amount=rows=>money(sum(rows.map(f=>f.amount)));
  const summary=(label,rows,isTotal=false)=>{
    const included=rows.filter(f=>f.included);
    const pending=rows.filter(f=>share(f)<f.amount);
    const period=rows.length>1 && !isTotal && rows[0].date && rows.at(-1).date ?
      '<small>'+date(rows[0].date)+' a '+date(rows.at(-1).date)+'</small>' : '';
    return `<tr${isTotal?' class="total"':''}><td>${escape(label)}${period}</td><td>${rows.length}</td><td>${amount(rows)}</td>
      <td>${included.length} · ${money(sum(included.map(share)))}</td><td>${pending.length} · ${money(sum(pending.map(f=>f.amount-share(f))))}</td></tr>`;
  };
  const multiple=new Set(entries.map(f=>f.file)).size>1;
  const status=f=>f.included && f.allocated!=null ? 'Base '+money(share(f)) : f.included ? 'Incluído' : /abatimento/i.test(f.pending) ? 'Abatimento não conciliado' :
    /duplicidade/i.test(f.pending) ? 'Duplicidade em análise' : f.review ? 'A confirmar' : /pagamento de contas/i.test(f.pending) ? 'Natureza não definida' : 'Fora da base';
  return `<section class="inventory">
    <h2>Resumo das cobranças encontradas</h2>
    <p>O quadro discrimina os valores nominais por rubrica e separa os lançamentos incluídos na base de cálculo dos excluídos.${debits.length?' Nos débitos parciais, cada coluna registra a respectiva parcela do mesmo lançamento.':''}</p>
    <table><thead><tr><th>Rubrica</th><th>Qtd.</th><th>Identificado</th><th>Incluído na base</th><th>Fora da base</th></tr></thead>
      <tbody>${[...groups].map(([name,rows])=>summary(name,rows)).join('')}
      ${debits.length ? (fees.length ? summary('Subtotal das cobranças',fees,true) : '')+summary('Encargos da conta',debits,true) : summary('Total',entries,true)}</tbody></table>
    ${overdraftMemory(debits)}
    ${marketMemory(audit.statementCharges?.comparison)}
    <h3>Lançamentos por data e página de origem</h3>
    <table><thead><tr><th>Data</th><th>${debits.length?'Descrição no documento':'Descrição na fatura'}</th><th>Valor</th><th>${multiple?'Arquivo / pág.':'Pág.'}</th><th>Situação</th></tr></thead>
    <tbody>${entries.map(f=>`<tr><td>${date(f.date)}</td><td>${escape(f.label)}</td><td>${money(f.amount)}</td>
      <td>${multiple ? escape(f.file)+' / ' : ''}${escape(f.page ?? '—')}</td><td class="${f.included?'ok':'pending'}">${status(f)}</td></tr>`).join('')}</tbody></table>
    ${entries.some(f=>!f.included) ? '<small>Os lançamentos excluídos não compõem o principal. Os subtotais têm caráter demonstrativo.</small>' : ''}
  </section>`;
}

function sheet({title,subtitle,client,values,notes,headers,rows,totals,estimate,card=false,inventory='',accountSummary=''}) {
  const [simple,double,damages,total]=values;
  const extra=Number.isFinite(double) && Number.isFinite(simple) ? sum([double,-simple]) : null;
  const iofOffset=card ? estimate?.iofOffset ?? 0 : 0;
  const difference=estimate?.difference ?? 0;
  const final=estimate?.value ?? total;
  const amounts=[simple,extra,damages,final];
  const labels=['1. Principal atualizado','2. Repetição do indébito','3. Perdas e danos',card ? (difference ? 'Cenário revisado' : 'Total calculado') : 'Soma total (1+2+3)'];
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
  h3{font-size:10.5pt;color:#143550;break-after:avoid;margin:14px 0 6px}
  .review,.schedule{margin:6px 0 10px;font-size:8.7pt}
  .review td,.schedule td,.schedule th{padding:5px 6px}
  .schedule :is(td,th){text-align:right;white-space:nowrap}
  .schedule :is(td,th):first-child{text-align:left}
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
  .inventory{break-inside:avoid;overflow-wrap:anywhere}
  .inventory h2{margin-top:0}
  .inventory table{font-size:8.5pt}
  .inventory :is(th,td){padding:5px 6px}
  .inventory :is(th,td):nth-child(n+3){text-align:right;white-space:nowrap}
  .inventory .ok{color:#086453}
  .inventory .pending{color:#894708;font-weight:bold}
  .closing,.conclusion{break-inside:avoid}
  .conclusion{overflow-wrap:anywhere}
  .conclusion h2{border-bottom:1px solid #143550;padding-bottom:5px}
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
  ${line('(+) Perdas e danos — valor de referência',damages)}
  ${iofOffset ? line('Desconto do IOF já incluído no principal',-iofOffset) : ''}
  ${difference ? line('(+) Acréscimo líquido do cenário revisado',difference) : ''}
  <tr class="total"><td>(=) ${difference ? 'Total do cenário revisado' : 'Total geral apurado em auditoria'}</td><td>${fmt(final)}</td></tr></tbody></table>
  <h2>Fundamentação Legal e Normativa</h2>
  <ul>${card?'<li><b>Lei nº 14.690/2023:</b> limites dos encargos de crédito rotativo e parcelamento de fatura nas operações abrangidas.</li>':''}
  <li><b>CDC, art. 42, parágrafo único:</b> a devolução em dobro depende do pagamento indevido e ressalva o engano justificável.</li>
  <li><b>Súmulas 43 e 54 do STJ:</b> a primeira trata da correção desde o prejuízo efetivo em dívida por ato ilícito. A segunda trata do início dos juros na responsabilidade extracontratual. A memória adota juros simples de 1% ao mês como parâmetro de cálculo.</li>
  <li><b>Código Civil, arts. 389, 395, 402 e 403:</b> inadimplemento, mora e perdas e danos.</li></ul>
  ${opinion([simple,sum([double,-iofOffset]),damages],notes)}
  ${inventory}
  <h2>Memória de Cálculo Discriminada (Parcela por Parcela)</h2>
  <table class="memory">
<thead><tr><th>Data</th><th>Cobrança analisada</th>${headers.map(h=>'<th>'+h+'</th>').join('')}</tr></thead>
  <tbody>${sorted.map(([d,n,...vs])=>'<tr><td>'+date(d)+'</td><td>'+escape(n)+'</td>'+cells(vs)+'</tr>').join('')}
  <tr class="total"><td colspan="2">Total em reais</td>${cells(totals)}</tr></tbody></table>
  <small>Valores em reais. A repetição corresponde à parcela adicional. ${card ? 'A repetição equivale ao principal atualizado de cada linha.' : 'Juros de atualização e correção entram uma única vez, no principal.'} O traço indica valor indisponível ou não aplicável.</small>
  ${difference ? `<h2>Composição do cenário revisado</h2>
  ${reviewTables(estimate.details,line)}` : ''}
  <section class="conclusion">
  <h2>Resumo Executivo e Conclusão</h2>
  <p><b>1. Escopo da análise.</b> A auditoria examinou ${entries.length===1 ? 'um lançamento' : entries.length+' lançamentos'}${dates.length ? (dates[0]===dates.at(-1) ? ' em '+date(dates[0]) : ' no período de '+period) : ' sem data confirmada'}${description ? ', com destaque para <b>'+escape(description)+'</b>' : ''}. O escopo da apuração é financeiro e documental.</p>
  <p><b>2. Resultado da conferência financeira.</b> Os lançamentos em análise somam ${fmt(totals[0])}${card ? (accountSummary ? ', com encargos de ' : ', com encargos de fatura de ')+fmt(totals[1])+' e IOF de '+fmt(totals[2])+' contabilizados à parte' : ''}. ${Number.isFinite(interest) ? 'Os juros de atualização somam '+fmt(interest)+'.' : 'Juros de atualização não apurados.'} ${Number.isFinite(correction) ? 'A correção monetária soma '+fmt(correction)+'.' : 'Correção monetária não apurada.'} O principal apurado totaliza <b>${fmt(simple)}</b>.</p>
  ${accountSummary}
  ${difference && !estimate.details.gap ? `<p>A revisão de indébitos e juros compreende ${new Intl.ListFormat('pt-BR').format(estimate.details.groups.map(g=>escape(g.title.toLowerCase())+' ('+fmt(g.total)+')'))}.</p>` : ''}
  ${Number.isFinite(total) ? `<p>Ao principal somam-se ${fmt(extra)} de repetição do indébito e ${fmt(damages)} a título de referência para perdas e danos${iofOffset ? ', com dedução de '+fmt(iofOffset)+' para contar o IOF uma única vez' : ''}. ${difference ? 'O cenário revisado soma a base de '+fmt(total)+' ao acréscimo líquido de '+fmt(difference)+', totalizando' : 'O total calculado corresponde a'} <b>${fmt(final)}</b> (${currencyWords(final)}).</p>` : '<p>Total não apurado por insuficiência de dados.</p>'}
  <p><b>3. Identificação da base.</b> ${names.length ? (names.length===1 ? 'Rubrica analisada' : 'Rubricas analisadas')+' — '+escape(names.join(' · '))+'.' : 'Nenhuma rubrica identificada.'} A memória de cálculo discrimina os valores por lançamento.</p>
  </section>
  ${estimate ? `<section class="closing"><h2>${difference ? 'Total do cenário revisado' : 'Valor total apurado'}</h2>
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

function marketMemory(comparison) {
  if (!comparison) return '';
  const {rows,totals:t,missing,excluded,update}=comparison;
  const warning=excluded ? '<small>Fora da comparação: '+excluded+(excluded===1 ? ' débito' : ' débitos')+' sem base conciliada ou referência mensal aplicável.'+
    (missing.length ? ' Série indisponível em '+missing.map(date).join(', ')+'.' : '')+'</small>' : '';
  const heading='<h3>Cheque especial • Comparação com o Banco Central</h3>';
  if (!rows.length) return heading+warning;
  const cells=r=>[r.paid,r.contract,r.market,r.difference,r.overlap,r.additional].map(v=>'<td>'+number(v)+'</td>').join('');
  return '<section style="break-inside:avoid">'+heading+`<p>Banco Central do Brasil • SGS 25463 • Cheque especial de pessoas físicas. Cada saldo devedor diário original é multiplicado pela taxa do respectivo mês e dividido por 30. O arredondamento ocorre no fechamento do período. O cálculo inclui o uso acima do limite quando sujeito à mesma taxa. Exclui mora, multa e IOF.</p>
    <table><thead><tr><th>Período</th><th>Taxa do extrato</th><th>Média BC</th><th>Débito</th><th>À taxa do<br>extrato</th><th>Pela<br>média</th><th>Diferença</th><th>Já na<br>base</th><th>Adicional</th></tr></thead>
    <tbody>${rows.map(r=>'<tr><td>'+r.period.split('/').map(date).join('<br>')+'</td><td>'+number(r.rate)+'%</td><td>'+
      r.months.map(m=>(r.months.length>1 ? m.month.slice(5)+': ' : '')+number(m.rate)+'%').join('<br>')+'</td>'+cells(r)+'</tr>').join('')}
    <tr class="total"><td colspan="3">Total em reais</td>${cells(t)}</tr></tbody></table>
    ${warning}
    <p>Débitos menos juros pela média: ${money(t.paid)} − ${money(t.market)} = <b>${money(t.difference)}</b>. A troca de taxa representa ${money(sum([t.contract,-t.market]))}. A diferença entre os débitos e o cálculo à taxa do extrato é de ${money(sum([t.paid,-t.contract]))}.</p>
    <p>O adicional considera apenas diferenças positivas por período, descontados os juros já atribuídos às tarifas e o excesso já incluído na base, até o limite de cada diferença. Restituição nominal simples de ${money(t.additional)} ou em dobro de ${money(2*t.additional)}.</p>
    ${update ? '<p>Atualização até '+date(update.asOf)+' desde cada débito. Juros simples de 1% ao mês de '+money(update.interest)+
      (update.correction==null ? '. IPCA indisponível, sem correção monetária' : ' e correção pelo IPCA de '+money(update.correction))+
      '. Valor simples de <b>'+money(update.simple)+'</b> ou em dobro de <b>'+money(update.double)+'</b>, com duplicação do principal atualizado.</p>' : ''}
    <small>A média é referência de mercado. Os cenários são alternativos e não integram o total do pedido.</small></section>`;
}

function overdraftMemory(debits) {
  const groups=new Map();
  for(const r of debits) {
    if (!r.balanceDays) continue;
    const key=r.file+':'+r.period;
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(r);
  }
  if (!groups.size) return '';
  return `<h3>Recálculo dos encargos da conta por período</h3>
    <p>Estimativa pelo saldo devedor diário, com exclusão das tarifas contestadas desde o débito até a liquidação ou interrupção da série. Juros e IOF são rateados pela redução da soma dos saldos devedores. A mora considera os saldos dos dias acima do limite e a multa, o maior saldo nesses dias.</p>
    <p>O excesso corresponde aos juros remanescentes acima da taxa mensal sobre os saldos líquidos, com divisor 30 e isenção contratual. O traço indica ausência de base conciliada para a comparação. Valores sem período ou saldo verificável ficam fora do recálculo.</p>
    <table><thead><tr><th>Período</th><th>Taxa mensal</th><th>Saldo-dia (R$)</th><th>Redução (R$)</th><th>Rateio (R$)</th><th>Excesso (R$)</th></tr></thead>
    <tbody>${[...groups.values()].sort((a,b)=>a[0].period.localeCompare(b[0].period)).map(group=>{
      const r=group[0], ref=group.find(x=>x.rate);
      return '<tr><td>'+r.period.split('/').map(date).join(' a ')+'</td><td>'+(ref ? number(ref.rate)+'% · p. '+ref.contractPage : '—')+
        '</td><td>'+number(r.balanceDays/100)+'</td><td>'+number(r.removedDays/100)+'</td><td>'+number(sum(group.map(x=>x.allocated)))+
        '</td><td>'+(ref ? number(sum(group.map(x=>x.excess))) : '—')+'</td></tr>';
    }).join('')}</tbody></table>`;
}

function accountSummary(charges, update) {
  if (!charges) return '';
  const {rows,interest,fine,iof,total,comparison}=charges;
  const market=comparison?.rows.length ? '<p>Na comparação com a média do Banco Central, os juros debitados somam '+money(comparison.totals.paid)+
    ' e os recalculados somam '+money(comparison.totals.market)+'. Diferença de <b>'+money(comparison.totals.difference)+
    '</b>. Após a dedução das parcelas coincidentes por período, o adicional nominal é de '+money(comparison.totals.additional)+
    ', fora do total do pedido.'+(comparison.update ? ' A atualização resulta em '+money(comparison.update.simple)+
      ' na forma simples ou '+money(comparison.update.double)+' em dobro.' : '')+'</p>' : '';
  const text='<p>O extrato da conta registra '+rows.length+' débitos de encargos, no total de '+money(total)+
    ', dos quais '+money(interest)+' de juros, inclusive mora, '+money(fine)+' de multas e '+money(iof)+
    ' de IOF.</p>'+market+ (charges.allocated || charges.excess ?
    '<p>O recálculo atribui '+money(charges.allocated)+' às tarifas contestadas, incluindo '+money(charges.iofShare)+
    ' de IOF. A diferença adicional de juros do cheque especial soma '+money(charges.excess)+
    '. A base adicional é de '+money(sum([charges.allocated,charges.excess]))+
    ' e a restituição nominal correspondente é de '+money(sum([2*charges.allocated,2*charges.excess,-charges.iofShare]))+
    ', já incluída no cálculo, com IOF simples.</p>' :
    '<p>Não houve inclusão de encargos da conta na base de restituição.</p>');
  if (!update?.items?.length || !Number.isFinite(Date.parse(update.asOf))) return text;
  // Referência de 30 dias. Acumular centavos-dia antes de arredondar cada cenário.
  let original=0, corrected=0;
  for (const item of update.items) {
    const days=(Date.parse(update.asOf)-Date.parse(item.date))/86400000;
    if (!Number.isInteger(days) || days<0 || !Number.isFinite(item.amount)) return text;
    const base=Math.round(item.amount*100)*days;
    original+=base;
    corrected+=base+Math.round(item.correction*100)*days;
  }
  const interest30=n=>money(Math.round(n/3000)/100);
  const indexed=Number.isFinite(update.monetaryAdjustment) && Number.isSafeInteger(corrected);
  return text+'<p>Comparativo dos juros de atualização até '+date(update.asOf)+
    ' a 1% ao mês, em regime simples, com divisor de 30 dias. Sobre os valores originais, os juros somam '+interest30(original)+
    (indexed ? '. Sobre os valores corrigidos pelo IPCA, somam '+interest30(corrected) : '')+
    '. Os critérios são alternativos e não se somam aos juros da memória de cálculo, que adota mês médio de 30,4375 dias.</p>';
}

export function cardSheet(audit, client='') {
  const {totals:t,adjustment:a,operations,fees}=audit;
  const rows=fees.filter(f=>f.included).map(f=>{
    const charges=sum([f.interest,f.fine,f.late]);
    const simple=sum([f.amount,charges,f.iof]);
    return [f.date,f.label,f.amount,charges,f.iof,simple];
  });
  for (const r of audit.statementCharges?.rows ?? []) {
    if (!r.included) continue;
    const amount=sum([r.allocated,r.excess]);
    const label=r.label+(r.excess ? ' (excesso de taxa '+money(r.excess)+')' : '');
    rows.push([r.date,label,0,r.type==='iof'?0:amount,r.type==='iof'?amount:0,amount]);
  }
  const datedCount=rows.length;
  for(const op of operations.filter(o=>o.excess>0 && !o.pending)) {
    rows.push([op.date || op.month,op.type==='revolving'?'Excesso no rotativo':'Excesso no parcelamento',op.excess,0,0,op.excess]);
  }
  const update=a || cardInterestOnly(audit, undefined, true);
  const simpleTotal=update ? sum([t.simple,update.estimatedInterest,update.monetaryAdjustment]) : t.simple;
  const doubleTotal=sum([simpleTotal,simpleTotal]);
  // As tarifas são atualizadas no lançamento. As diferenças e encargos têm vencimento próprio.
  const detail=update?.items || [];
  const lines=rows.map(([d,name,base,charges,iof,simple],i)=>{
    const item=i<datedCount ? detail[i] : null;
    const delta=sum([item?.interest,item?.correction]);
    return [d,name,base,charges,iof,item?.interest,a ? item?.correction : null,
      sum([simple,delta]),sum([simple,delta,simple,delta])];
  });
  for(const item of detail.slice(datedCount)){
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
    value, difference, iofOffset,
    details:difference ? reviewDetails(audit,best,update,difference) : null,
    description:difference
      ? 'Premissa do cálculo ampliado — inclusão dos ajustes relativos à revisão '+subject+'.'
      : 'Total composto pela restituição e pelo valor de referência para perdas e danos.'
  } : null;
  const notes=[t.claim==null && 'Apuração parcial. Valor da causa não consolidado.',t.iof!=null && 'O IOF entra uma vez.', audit.statementCharges ? 'Encargos incluem juros, multas e mora atribuídos à base.' : 'Encargos incluem juros, multa e mora da fatura.',
    !a && 'Correção pelo IPCA não incluída no cálculo.', a?.lastMonth && 'IPCA até '+date(a.lastMonth)+'.',update && 'Até '+date(update.asOf)+': juros de 1% ao mês de '+money(update.estimatedInterest)+(a?', IPCA de '+money(a.monetaryAdjustment):'')+'.',
    !update && t.simple>0 && 'Juros de atualização não apurados.',scenario.pending && scenario.pending+(scenario.pending===1 ? ' operação pendente.' : ' operações pendentes.')];
  return sheet({client,card:true,inventory:feeInventory(audit),accountSummary:accountSummary(audit.statementCharges,update),title:(audit.statementCharges ? audit.statementCharges.source || (audit.issuer && audit.issuer!=='Cartão de crédito' ? audit.issuer : 'Conta corrente') : audit.issuer || 'Cartão')+' • Revisão de cobranças',
    subtitle:audit.statementCharges ? rows.length+' lançamentos na base  •  '+audit.statementCharges.rows.length+' débitos de encargos em conta' :
      (audit.invoiceCount ?? audit.invoices?.length ?? 0)+' faturas  •  '+rows.length+' lançamentos',
    values:[simpleTotal,doubleTotal,t.moralDamages,baseTotal],
    notes:notes.filter(Boolean).join(' '),headers:['Valor orig.','Encargos','IOF','Juros (1%/mês)','Corr. mon.','Principal atu.','Repetição'],rows:lines,
    totals:[sum(rows.map(r=>r[2])),sum(rows.map(r=>r[3])),sum(rows.map(r=>r[4])),update?.estimatedInterest,a?.monetaryAdjustment,simpleTotal,doubleTotal],estimate});
}
