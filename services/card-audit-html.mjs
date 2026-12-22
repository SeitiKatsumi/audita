import { cardScenarios } from "./card-scenarios.mjs";

const escape = value => String(value ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[c]);
const decimal = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const amount = value => Number.isFinite(value) ? decimal.format(value) : "—";
const money = value => Number.isFinite(value) ? `R$ ${amount(value)}` : "Pendente";
const date = iso => iso ? escape(iso).split("-").reverse().join("/") : "—";
const source = row => `Arquivo ${escape(row.file)} · pág. ${escape(row.page)}`;
const charges = ["interest", "fine", "late", "iof"];
const chargeHeaders = "<th>Juros</th><th>Multa</th><th>Mora</th><th>IOF</th>";
const chargeCells = row => charges.map(key => `<td>${amount(row[key])}</td>`).join("");

function feeTable(rows, title, included=false, singleIof=false) {
  if (!rows.length) return "";
  return `<h3>${title} (${rows.length})</h3>
    <table><thead><tr><th>Lançamento e origem</th><th>Valor</th>${chargeHeaders}${included ? "<th>Simples</th><th>Principal</th>" : ""}</tr></thead>
    <tbody>${rows.map(row => `<tr><td>${escape(row.label)}
      <small>Fatura de ${date(row.month)} · ${date(row.date)}<br>${source(row)}</small>${row.pending ? `<small>${escape(row.pending)}</small>` : ''}</td>
      <td>${amount(row.amount)}</td>${chargeCells(row)}${included ? scenarioCells(["amount",...charges].reduce((s,k)=>s+Math.round(row[k]*100),0)/100, singleIof ? row.iof : 0) : ""}</tr>`).join("")}</tbody></table>`;
}

function scenarioCells(value, single=0) {
  return '<td>'+amount(value)+'</td><td>'+amount(Number.isFinite(value) ? 2*value-single : null)+'</td>';
}

function operationTable(op, index) {
  const revolving = op.type === "revolving";
  const rate = Number.isFinite(op.rate)
    ? `${amount(op.rate)}% ao mês · ${amount(100*((1+op.rate/100)**12-1))}% ao ano equivalente` : "indisponível";
  const criterion = {cap:"Teto sobre o valor original",rate:"Média do BCB e multa excedente",tie:"Excessos iguais, considerados uma única vez"}[op.criterion];
  return `<section>
    <h3>${index + 1}. ${revolving ? "Crédito rotativo" : "Parcelamento da fatura"} · ${date(op.month)}</h3>
    <p>BCB/SGS ${revolving ? 25477 : 25478} · Média de ${date(op.month)} · ${rate}<br>Juros estimados pela média · ${money(op.expected)}</p>
    <table><thead><tr><th>Fatura e origem</th>${chargeHeaders}</tr></thead>
      <tbody>${op.entries.map(entry => `<tr><td>${date(entry.month)}${entry.part ? " · " + escape(entry.part) : ""}
        <small>${source(entry)}${entry.iofInferred ? ' · IOF inferido' : ''}${entry.amount ? ' · Parcela ' + money(entry.amount) : ''}</small></td>${chargeCells(entry)}</tr>`).join("")}
        ${op.deducted ? `<tr><td>Rateio a deduzir</td>${chargeCells(op.deducted)}</tr>` : ""}
        <tr class="total"><td>Encargos líquidos</td>${chargeCells(op)}</tr></tbody>
    </table>
    <p>Principal bruto · ${money(op.original)}. Parcela retirada · ${money(op.principal==null ? null : op.original-op.principal)}.<br>Multa acima de 2% já incluída no critério da taxa · ${money(op.fineExcess)}.</p>
    <table><thead><tr><th>Principal líquido</th><th>Excesso pelo teto</th><th>Excesso pela taxa</th><th>Simples</th><th>Em dobro</th></tr></thead>
      <tbody><tr><td>${amount(op.principal)}</td><td>${amount(op.capExcess)}</td>
      <td>${amount(op.rateExcess)}</td>${scenarioCells(op.excess)}</tr></tbody>
    </table>
    ${criterion ? `<p class="total">Critério aplicado · ${criterion}</p>` : ""}
    ${op.iofInferred ? '<p class="notice">IOF inferido por comparação com as parcelas de mesmo valor que identificam a coluna e por conciliação com o crédito original. Confirmar no contrato.</p>' : ''}
    ${op.pending ? `<p class="notice">${escape(op.pending)}</p>` : ""}
  </section>`;
}

function maximumSummary(audit) {
  const m = audit.adjustment.pendingMaximum;
  return `<section class="maximum">
    <h2>Simulação máxima condicional · ${date(audit.adjustment.asOf)}</h2>
    <div class="summary">
      <div>Restituição com juros e correção<strong>${money(m.material)}</strong></div>
      <div>Dano moral hipotético<strong>${money(m.moral)}</strong></div>
      <div>Total máximo condicional<strong>${money(m.projection)}</strong></div>
    </div>
    <p class="notice"><strong>O recebimento não é garantido.</strong> Esta simulação não define o valor da causa. Os demais cenários são alternativos e não devem ser somados a este.</p>
    <h2>Composição do cenário máximo</h2>
    <table><thead><tr><th>Componente</th><th>Valor</th></tr></thead><tbody>
      <tr><td>Projeção anterior, já com o dano moral hipotético</td><td>${money(m.previous)}</td></tr>
      <tr><td>Acréscimo líquido dos parcelamentos pendentes</td><td>${money(m.increase)}</td></tr>
      <tr class="total"><td>Total máximo condicional</td><td>${money(m.projection)}</td></tr>
    </tbody></table>
    <p>O acréscimo inclui correção pelo IPCA e juros simples de 1% ao mês. O dano moral entra uma única vez.</p>
    <h2>O que falta confirmar</h2>
    <ul>
      <li>Conferir contratos, parcelas, datas e comprovantes de pagamento.</li>
      <li>Separar o IOF e os encargos legítimos e verificar se toda a diferença admite devolução em dobro.</li>
      ${audit.creditReview ? '<li>Confirmar que os créditos sem identificação não correspondem às cobranças contestadas.</li>' : ''}
    </ul>
  </section>`;
}

function pendingMaximumTable(audit) {
  const m = audit.adjustment?.pendingMaximum;
  if (!m) return '';
  const line = (label,value) => `<tr><td>${label}</td><td>${money(value)}</td></tr>`;
  return `<div class="scenario">
    <h2>Simulação máxima condicional · ${date(audit.adjustment.asOf)}</h2>
    <p class="notice"><strong>Exercício hipotético para conferência. Não usar como valor da causa ou previsão de recebimento.</strong>
    Este cálculo supõe que toda a diferença bruta de ${money(m.nominal)} seja elegível para devolução em dobro. Isso ainda exige comprovar o pagamento indevido, separar IOF e encargos legítimos e verificar os requisitos do art. 42 do CDC.</p>
    <h3>Parcelamentos pendentes · valores em reais</h3>
    <table><thead><tr><th>Origem</th><th>Diferença</th><th>Dobro</th><th>IPCA</th><th>Juros</th><th>Já incluído</th><th>Acréscimo</th></tr></thead><tbody>
      ${m.rows.map(r=>`<tr><td>${date(r.month)}</td><td>${amount(r.nominal)}</td><td>${amount(r.doubled)}</td><td>${amount(r.correction)}</td><td>${amount(r.interest)}</td><td>${amount(r.counted)}</td><td>${amount(r.increase)}</td></tr>`).join('')}
      <tr class="total"><td>Total</td><td>${amount(m.nominal)}</td><td>${amount(m.doubled)}</td><td>${amount(m.correction)}</td><td>${amount(m.interest)}</td><td>${amount(m.counted)}</td><td>${amount(m.increase)}</td></tr>
    </tbody></table>
    <p>A diferença de cada contrato foi distribuída igualmente entre os vencimentos, com ajuste de centavos. Aplicamos uma vez o IPCA até ${date(audit.adjustment.lastMonth)} e juros simples de 1% ao mês proporcionais aos dias desde cada vencimento, ambos sobre a diferença nominal. São premissas da simulação. As datas de pagamento e os critérios legais precisam de confirmação.</p>
    ${m.counted ? `<p>Para evitar duplicidade, descontamos ${money(m.counted)} já incluídos no cenário anterior. Esse valor corresponde a ${money(m.allocated)} de encargos proporcionais com a dobra e a atualização anteriores, mantendo o IOF anterior simples.</p>` : ''}
    <h3>Composição do cenário máximo</h3>
    <table><tbody>
      ${line('Projeção anterior, incluindo dano moral hipotético',m.previous)}
      ${line('Acréscimo líquido dos parcelamentos pendentes',m.increase)}
      <tr class="total"><td>Simulação máxima condicional</td><td>${money(m.projection)}</td></tr>
    </tbody></table>
    <p>O total contém ${money(m.material)} na hipótese de restituição e ${money(m.moral)} de dano moral hipotético, contado uma única vez. Não some esta simulação às anteriores.</p>
    ${audit.creditReview ? '<p>O resultado também depende de confirmar que os créditos sem identificação são alheios às cobranças. Valem as demais condições descritas nos quadros anteriores.</p>' : ''}
  </div>`;
}

function pendingInstallmentTable(audit) {
  const rows = audit.pendingInstallments;
  if (!rows?.length) return '';
  const total = list => money(list.reduce((sum,r)=>sum+Math.round(r.difference*100),0)/100);
  const detail = r => [
    r.inferred ? 'Confirmar saldo inicial no contrato.' : 'Crédito conciliado.',
    r.changed ? 'A numeração muda. Verificar se a entrada passou a contar como parcela.' : '',
    r.offset ? 'A série começa na parcela 2. Confirmar a entrada.' : '',
    r.otherDates.length ? 'Data divergente no extrato · '+r.otherDates.map(date).join(', ')+'.' : '',
    r.credits.length ? 'Conferir crédito sem vínculo em '+r.credits.map(date).join(', ')+'.' : ''
  ].filter(Boolean).join(' ');
  return `<div class="scenario">
    <h2>Parcelamentos pendentes de conferência</h2>
    <p class="notice"><strong>Diferença bruta em análise de ${total(rows)}.</strong> Os valores abaixo ficam fora dos cenários anteriores e do valor da causa. As parcelas podem incluir IOF e outros encargos. A comparação com a média, sozinha, não demonstra abuso ou pagamento indevido.</p>
    <h3>Comparação do fluxo de parcelas em reais</h3>
    <table><thead><tr><th>Operação e início</th><th>Principal</th><th>Média a.m.</th><th>Parcelas</th><th>Faturado</th><th>Referência</th><th>Diferença</th></tr></thead><tbody>
      ${rows.map(r=>`<tr><td>${r.index+1} · ${date(r.start)}</td><td>${amount(r.principal)}<br>${r.inferred?'estimado':'informado'}</td>
      <td>${amount(r.rate)}%</td><td>${r.count} × ${amount(r.installment)}</td><td>${amount(r.total)}</td><td>${amount(r.reference)}</td><td>${amount(r.difference)}</td></tr>`).join('')}
      <tr><td colspan="6">Diferenças com principal informado pelo emissor</td><td>${total(rows.filter(r=>!r.inferred))}</td></tr>
      <tr><td colspan="6">Diferenças com principal estimado</td><td>${total(rows.filter(r=>r.inferred))}</td></tr>
      <tr class="total"><td colspan="6">Total bruto sob investigação</td><td>${total(rows)}</td></tr>
    </tbody></table>
    <h3>Origem dos saldos e pontos a confirmar</h3>
    <table class="pending-origin"><thead><tr><th>Primeiro lançamento</th><th>Fatura menos pagamento</th><th>Conferência necessária</th></tr></thead><tbody>
      ${rows.map(r=>`<tr><td>${date(r.month)}<br>${source(r)}</td><td>${amount(r.invoice)} − ${amount(r.payment)}<br>Pago em ${date(r.paymentDate)}</td><td>${detail(r)}</td></tr>`).join('')}
    </tbody></table>
    <h3>Como conferir a comparação</h3>
    <p>A data inicial é a do crédito ou a indicada na primeira parcela. Excluímos a entrada da soma das parcelas.</p>
    <p>A referência soma prestações fixas cujo valor presente equivale ao principal pela média do Banco Central (SGS 25478). Usamos os dias até cada vencimento divididos por 30 e arredondamos o total por contrato.</p>
    <p>Solicite o Documento Descritivo do Crédito (DDC), a amortização com IOF e os pagamentos. Confira estornos e refinanciamentos para evitar duplicidade.</p>
  </div>`;
}

function creditTable(audit) {
  const v = audit.creditReview;
  if (!v || !(v.totals.simple > 0)) return '';
  const adjustment = audit.adjustment?.creditAdjustment;
  const s = cardScenarios({...v,adjustment});
  const groups = new Map();
  for (const row of v.rows) {
    const key = [row.month,row.file,row.page].join('-');
    const group = groups.get(key) || {row,count:0,cents:0};
    group.count++;
    group.cents += Math.round(row.amount * 100);
    groups.set(key,group);
  }
  const affected = v.operations.flatMap((o,i)=>o.excess !== audit.operations[i].excess && o.excess > 0
    ? [`op. ${i+1} · ${money(o.excess)}`] : []);
  const summary = (label,value) => `<tr><td>${label}</td><td>${money(value)}</td></tr>`;
  return `<div class="scenario">
    <h2>Hipótese alternativa · créditos a identificar</h2>
    <p class="notice"><strong>Somente se o emissor confirmar que estes créditos são alheios aos itens analisados.</strong> A descrição não indica qual compra ou serviço foi abatido. Por cautela, os cálculos anteriores deixam as rubricas afetadas em aberto. Esta simulação não integra o pedido. Não a some ao cenário anterior.</p>
    <table><thead><tr><th>Fatura e origem</th><th>Lançamentos</th><th>Créditos</th></tr></thead><tbody>
      ${[...groups.values()].map(({row,count,cents})=>`<tr><td>${date(row.month)} · ${source(row)}</td><td>${count}</td><td>${money(cents/100)}</td></tr>`).join('')}
      <tr class="total"><td>Total sem vínculo identificado</td><td>${v.rows.length}</td><td>${money(v.rows.reduce((n,c)=>n+Math.round(c.amount*100),0)/100)}</td></tr>
    </tbody></table>
    <h3>Recálculo caso o vínculo seja descartado</h3>
    <p>Um crédito sem identificação pode suspender a comparação de uma operação inteira. Por isso a variação pode superar o total dos créditos. A devolução em dobro exige comprovação de pagamento indevido e análise jurídica.</p>
    ${affected.length ? `<p>Operações reavaliadas por diferença de juros ou teto, já incluídas abaixo · ${affected.join(', ')}.</p>` : ''}
    <table><thead><tr><th>Componentes do cenário</th><th>Valor</th></tr></thead><tbody>
      ${summary('Tarifas e seguros considerados',v.totals.fees)}
      ${summary('Encargos proporcionais',v.totals.allocated)}
      ${summary('Diferenças em operações comparáveis',v.totals.excess)}
      ${summary('Subtotal simples',v.totals.simple)}
      ${summary('Em dobro com IOF simples',v.totals.double)}
      ${s.indexed ? summary('Correção e juros simulados até '+date(adjustment.asOf),adjustment.monetaryAdjustment+adjustment.estimatedInterest) : ''}
    </tbody></table>
    ${s.extra.length ? `<h3>Antecipações desta hipótese · substituem as do quadro anterior</h3>
      <table><thead><tr><th>Operação</th><th>Quitação</th><th>Desconto</th><th>Juros</th><th>Referência</th><th>Diferença</th></tr></thead><tbody>
      ${s.extra.map(r=>`<tr><td>${r.index+1} · ${date(r.month)}<small>${source(r)}</small></td><td>${amount(r.paid)}</td><td>${amount(r.discount)}</td><td>${amount(r.interest)}</td><td>${amount(r.expected)}</td><td>${amount(r.difference)}</td></tr>`).join('')}
      </tbody></table>
      <p>Diferença de ${money(s.additional)} em juros discriminados frente à média mensal sobre os saldos antes das amortizações. A hipótese em dobro inclui ${money(2*s.additional)}${s.indexed ? ' e '+money(s.extraUpdate)+' de atualização pelos vencimentos das faturas de liquidação' : ''}. Confirme as antecipações com o demonstrativo de crédito. A média por si só não comprova abuso.</p>` : ''}
    <table><tbody>
      ${summary('Material em dobro'+(s.indexed ? ' com atualização' : ' nominal'),s.expanded)}
      ${summary('Dano moral hipotético, sujeito a comprovação',v.totals.moralDamages)}
      <tr class="total"><td>Projeção condicional · fora do valor da causa</td><td>${money(s.projection)}</td></tr>
    </tbody></table>

  </div>`;
}

function scenarioTable(audit) {
  const s = cardScenarios(audit);
  const {totals, adjustment} = audit;
  const row = (name,value) => `<tr><td>${name}</td><td>${money(value)}</td></tr>`;
  return `<div class="scenario">
    <h2>Cenários de recuperação</h2>
    <p>As simulações são alternativas ${s.indexed ? 'atualizadas em ' + date(adjustment.asOf) : 'nominais'}. Cada linha já inclui os componentes indicados. Não some as linhas. ${adjustment?.pendingMaximum ? 'Veja também a simulação máxima condicional no quadro após os parcelamentos pendentes.' : ''}</p>
    <table><thead><tr><th>Cenário</th><th>Valor</th></tr></thead><tbody>
      <tr><td>Pagamento indevido comprovado individualmente</td><td>A verificar</td></tr>
      ${row('Simulação material simples',s.simple)}
      ${row('Simulação em dobro, com IOF simples',s.base)}
      ${row('Em dobro com dano moral hipotético',s.baseProjection)}
      ${s.extra.length ? row('Revisão ampliada em dobro, sem dano moral',s.expanded) : ''}
      ${s.extra.length ? row('Revisão ampliada em dobro com dano moral hipotético',s.projection) : ''}
    </tbody></table>
    <p class="notice"><strong>Projeção condicional de ${money(s.projection)}.</strong>
    Inclui ${money(totals.moralDamages)} de dano moral como parâmetro de simulação. Depende de prova do dano e de análise jurídica.
    A devolução em dobro exige pagamento indevido e os requisitos do art. 42 do CDC. Este quadro não fixa o valor da causa.</p>
    ${audit.operations.length ? `<p>O teto legal pôde ser testado isoladamente em ${s.tested} de ${audit.operations.length} operações. ${s.cap != null ? 'Excesso pelo teto nas operações concluídas, antes de comparar critérios · '+money(s.cap)+'.' : ''}
    Há ${s.pending} operações pendentes. Para renegociações, confira o valor original e os encargos já pagos com o Documento Descritivo do Crédito (DDC) e o histórico do contrato.</p>` : ''}
    ${s.extra.length ? `<h3>Antecipações com vínculo provável · hipótese adicional</h3>
      <table><thead><tr><th>Operação e origem</th><th>Pago antes</th><th>Desconto</th><th>Juros</th><th>Referência</th><th>Diferença</th></tr></thead>
        <tbody>${s.extra.map(r=>`<tr><td>${r.index+1} · ${date(r.month)}<small>${source(r)}${r.discountFile === r.file && r.discountPage === r.page ? "" : "<br>"+source({file:r.discountFile,page:r.discountPage})}</small></td>
        <td>${amount(r.paid)}</td><td>${amount(r.discount)}</td><td>${amount(r.interest)}</td><td>${amount(r.expected)}</td><td>${amount(r.difference)}</td></tr>`).join('')}</tbody></table>
      <p>Os juros discriminados foram comparados à média mensal do Banco Central sobre o saldo antes de cada amortização. A entrada, o IOF e as parcelas antecipadas sem juros discriminados ficam fora dessa comparação. O pagamento e o desconto correspondem às parcelas restantes. A conciliação admite até um centavo de arredondamento por parcela, limitado a cinco centavos.</p>
      <p>Diferença nominal de ${money(s.additional)}. A hipótese em dobro acrescenta ${money(2*s.additional)}${s.indexed ? ' e uma única atualização de '+money(s.extraUpdate)+' pelo vencimento da fatura de liquidação' : ''}. O desconto já foi considerado. Confirme a vinculação no DDC. Superar a média não comprova abuso.</p>` : ''}
    ${s.alerts.length ? `<h3>Crédito emergencial · lançamentos próximos</h3>
      <p>Confira a adesão, o uso e as datas efetivas da avaliação conforme o item 5.5 da Tabela I da Resolução CMN 3.919. As tarifas já integram a simulação. Não as some de novo.</p>
      <table><thead><tr><th>Primeiro lançamento</th><th>Segundo lançamento</th><th>Intervalo</th></tr></thead><tbody>
      ${s.alerts.map(({previous,current,days})=>`<tr><td>${date(previous.date)} · ${source(previous)}</td><td>${date(current.date)} · ${source(current)}</td><td>${days} dias</td></tr>`).join('')}</tbody></table>` : ''}
  </div>`;
}

function adjustmentTable(audit) {
  const a = audit.adjustment;
  if (!a) return audit.totals.simple > 0 ? '<p class="notice">Atualização monetária pendente. Foram mantidos os valores nominais.</p>' : '';
  return `<h2>Simulação de atualização para revisão · ${date(a.asOf)}</h2>
    <p>IPCA mensal (BCB, série 433) desde o mês do lançamento ou vencimento até ${date(a.lastMonth)}.
    Juros simples de 1% ao mês proporcionais ao tempo sobre a base nominal. As datas de cobrança e vencimento são referências.
    Confirme os pagamentos, o índice, a taxa e o termo inicial antes de usar os valores.</p>
    <table><thead><tr><th>Origem</th><th>Data</th><th>Base</th><th>Correção</th><th>Juros</th></tr></thead>
    <tbody>${a.items.map(item => `<tr><td>${escape(item.label)}</td><td>${date(item.date)}</td><td>${amount(item.amount)}</td>
      <td>${amount(item.correction)}</td><td>${amount(item.interest)}</td></tr>`).join('')}
    <tr class="total"><td colspan="2">Total</td><td>${amount(audit.totals.simple)}</td><td>${amount(a.monetaryAdjustment)}</td><td>${amount(a.estimatedInterest)}</td></tr></tbody></table>
    <p>Material simples atualizado · ${money(a.adjustedSimple)}<br>Material em dobro com IOF simples · ${money(a.adjustedDouble)}<br>
    <strong>Projeção${audit.totals.claim == null ? ' parcial' : ''} com dano moral sugerido · ${money(a.projected)}</strong></p>
    <p>Os ajustes entram uma vez em cada alternativa. A projeção usa a segunda alternativa e mantém o valor da causa nominal separado.</p>`;
}

export function cardAuditHtml(audit, prepared) {
  const { invoices, fees, operations, warnings, totals } = audit;
  const singleIof = audit.items?.some(i=>i.singleOnly);
  const selected = fees.filter(row => row.selected && row.included !== false);
  const excluded = fees.filter(row => row.selected && row.included === false);
  const byMonth = new Map();
  for (const fee of selected) {
    const row = byMonth.get(fee.month) || {amount:0,interest:0,fine:0,late:0,iof:0};
    for (const k of ['amount',...charges]) row[k] += Math.round(fee[k] * 100);
    byMonth.set(fee.month,row);
  }
  selected.sort((a,b)=>a.month.localeCompare(b.month) || a.date.localeCompare(b.date));
  const scenario = (label, value, doubled = Number.isFinite(value) ? value * 2 : null) =>
    `<tr><td>${label}</td><td>${amount(value)}</td><td>${amount(doubled)}</td></tr>`;
  const allocated = key => selected.reduce((sum, row) => sum + Math.round(row[key] * 100), 0) / 100;
  return `<!doctype html>
  <html lang="pt-BR"><head><meta charset="utf-8"><title>Conferência de faturas de cartão</title>
  <style>
    @page { size:A4; margin:12mm 0 18mm }
    @page :first { margin-top:0 }
    body { margin:0 15mm; color:#182333; font:9pt/1.34 Arial,sans-serif; overflow-wrap:anywhere }
    header { margin:0 -15mm 6mm; padding:6mm 6mm 5mm; background:#0c233c; color:white; border-bottom:2pt solid #5789bd }
    h1,h2,h3 { line-height:1.2; break-after:avoid; margin:12pt 0 6pt }
    h1 { margin:0 0 4pt; font-size:15pt; text-transform:uppercase; letter-spacing:.25pt }
    header span { color:#c5d5e6; font-size:10pt }
    h2 { color:#102b49; font-size:11pt; text-transform:uppercase; border-bottom:1.4pt solid; padding-bottom:4pt }
    h3 { font-size:10pt; color:#102b49 }
    .summary { display:grid; grid-template-columns:repeat(4,1fr); gap:6pt; margin-bottom:12pt }
    .summary div { display:flex; flex-direction:column; justify-content:space-between; text-align:center; padding:9pt 3pt;
      background:#f3f5f8; border:1px solid #dce2eb; border-radius:4pt; font-size:8pt; text-transform:uppercase }
    .summary div:last-child { color:white; background:#0c233c; border-color:#0c233c }
    .summary strong { font-size:12pt; margin-top:5pt }
    .summary .long { font-size:9pt }
    p,ul { margin:4pt 0 6pt; widows:2; orphans:2 }
    ul { padding-left:15pt }
    table { width:100%; border-collapse:collapse; font:8.3pt/1.25 Arial,sans-serif; font-variant-numeric:tabular-nums; margin-bottom:8pt }
    th,td { padding:3.5pt; border:.55pt solid #d8dee6; text-align:right; vertical-align:top }
    th { color:white; background:#0c233c; vertical-align:middle }
    td { white-space:nowrap }
    th:first-child,td:first-child { text-align:left; white-space:normal }
    tbody tr:nth-child(even) { background:#f6f8fa }
    small { display:block; color:#445569; font-size:8pt; margin-top:2pt }
    thead { break-after:avoid }
    tr,section,.total { break-inside:avoid }
    .total td { background:#e2ebf5; font-weight:bold; color:#102b49 }
    .notice { border-left:2pt solid #173859; padding:5pt 8pt; background:#f5f7fa }
    .maximum .summary { grid-template-columns:1fr 1fr 1.2fr; gap:8pt }
    .maximum .summary div { padding:12pt 5pt }
    .maximum .summary strong { font-size:15pt }
    .maximum .summary div:last-child strong { font-size:18pt }
    .maximum li { margin:5pt 0 }
    .nominal, .scenario { break-before:page }
    .scenario h2 { margin-top:0 }
    .pending-origin { table-layout:fixed }
    .pending-origin th:first-child { width:22% }
    .pending-origin th:nth-child(2) { width:25% }
    .pending-origin :is(th,td) { text-align:left; white-space:normal; overflow-wrap:anywhere }
    .scenario td,.scenario th { padding:2.5pt }
    a { color:inherit }
  </style></head><body>
  <header><h1>IA Audita — Relatório Técnico de Auditoria Financeira</h1>
    <span>Cartão de crédito · Tarifas, juros e comparação de taxas</span></header>
  ${audit.adjustment?.pendingMaximum ? maximumSummary(audit) : ""}
  ${prepared ? `<p><strong>${escape(prepared.issuer)} · ${escape(prepared.claimant.fullName)}</strong><br>
    ${escape(prepared.claimant.city)} / ${escape(prepared.claimant.uf)} · ${escape(prepared.claimant.judicialDistrict || prepared.claimant.city)}</p>
    <p class="notice">Documento de apoio. O advogado deve conferir os dados, identificar o emissor e finalizar a petição antes do protocolo.</p>` : ""}
  ${!prepared && audit.issuer ? `<p><strong>${escape(audit.issuer)}</strong></p>` : ''}
  <p>Faturas analisadas (${escape(audit.invoiceCount)}) · Lançamentos considerados (${selected.length} de ${fees.length}) · Operações (${operations.length})</p>
  ${audit.automatic ? '<p class="notice">Simulação automática. Os itens incluídos são hipóteses de cálculo. O titular não declarou individualmente que desconhece essas cobranças. Confirme a contratação e o pagamento antes de contestar.</p>' : ''}
  ${audit.adjustment?.pendingMaximum ? '<h2 class="nominal">Cenários nominais para revisão</h2>' : ""}
  <div class="summary">
    ${[
      ["1. Material simples", totals.simple],
      ["2. Material em dobro", totals.double],
      ["3. Dano moral sugerido", totals.moralDamages],
      [totals.claim == null ? "Projeção parcial (2 + 3)" : "Total geral (2 + 3)", totals.projectedClaim]
    ].map(([label,value]) => {
      const formatted = money(value);
      return `<div>${label}<strong class="${formatted.length > 13 ? 'long' : ''}">${formatted}</strong></div>`;
    }).join("")}
  </div>
  ${audit.adjustment ? `<p class="notice"><strong>Atualização em ${date(audit.adjustment.asOf)}</strong> · Correção pelo IPCA ${money(audit.adjustment.monetaryAdjustment)} · Juros simples de 1% ao mês ${money(audit.adjustment.estimatedInterest)}<br>
    Projeção${totals.claim == null ? " parcial" : ""} atualizada com dano moral sugerido <strong>${money(audit.adjustment.projected)}</strong></p>` : ""}
  <p>O quadro inicial apresenta os valores nominais em reais. Conferir contratação, pagamentos e estornos antes de pedir restituição. Distinguir o que foi pago do que ainda está em aberto.</p>
  <h2>Valores para revisão da petição</h2>
  <p>${operations.filter(o=>o.excess!=null).length} de ${operations.length} operações com comparação concluída. Os valores pendentes não compõem a diferença pela taxa ou pelo teto.</p>
  <p>Os pedidos são alternativos. ${singleIof ? "O principal dobra as verbas materiais, exceto o IOF proporcional, reparado uma única vez. O subsidiário usa valores simples." : "Não some as duas colunas."}</p>
  <table><thead><tr><th>Verba</th><th>Simples</th><th>Principal</th></tr></thead>
    <tbody>${audit.items ? audit.items.map(i=>scenario(escape(i.label)+(i.singleOnly ? " · simples" : ""),i.simple,i.double)).join("") : scenario("Tarifas e seguros selecionados", totals.fees) + `
    ${scenario("Juros proporcionais", allocated("interest"))}
    ${scenario("Multa proporcional", allocated("fine"))}
    ${scenario("Mora proporcional", allocated("late"))}
    ${scenario("IOF proporcional", allocated("iof"))}
    ${scenario("Excessos das operações", totals.excess)}`}</tbody>
    <tbody class="total">${scenario("Subtotal material", totals.simple, totals.double)}
    ${totals.projectedClaim!=null ? `${scenario("Dano moral sugerido", totals.moralDamages, totals.moralDamages)}
    ${scenario(totals.claim==null ? "Projeção parcial" : "Total geral", totals.simple+totals.moralDamages, totals.projectedClaim)}` : ""}</tbody>
  </table>
  <p><strong>Valor da causa para revisão · ${money(totals.claim)}</strong><br>${totals.claim==null ? "Conferir as pendências antes de fixar o valor da causa." : "O pedido principal define o valor da causa."} Despesas com o laudo e outros prejuízos adicionais dependem de comprovantes e ficam fora da soma.</p>
  <p><strong>Saldo incontroverso · ${money(totals.undisputed)}</strong><br>Saldo da última fatura após deduzir os valores contestados nela. Fica fora do pedido de restituição.</p>
  ${totals.simple > 0 ? scenarioTable(audit) : ""}
  ${creditTable(audit)}
  ${pendingInstallmentTable(audit)}
  ${pendingMaximumTable(audit)}
  ${warnings.length ? `<h2>Pontos a conferir</h2><ul>${warnings.map(w => `<li>${escape(w)}</li>`).join("")}</ul>` : ""}
  ${adjustmentTable(audit)}
  <h2>Memória de cálculo · Conferência por fatura</h2>
  <p>Valores em reais. Ao lado de cada fatura aparecem as cobranças consideradas e os encargos proporcionais atribuídos a elas. O traço indica dado ausente ou critério não aplicável.</p>
  ${audit.missingMonths?.length ? `<p class="notice">Faturas a solicitar · ${audit.missingMonths.map(date).join(', ')}</p>` : ''}
  <table><thead><tr><th>Vencimento</th><th>Fatura</th><th>Cobranças</th>${chargeHeaders}</tr></thead>
    <tbody>${invoices.map(row => {
      const sums = byMonth.get(row.month);
      return `<tr><td>${date(row.due || row.month)}${row.credit ? '<small>Conferir abatimento</small>' : ''}</td>
        <td>${amount(row.total)}</td>${['amount',...charges].map(k=>`<td>${amount((sums?.[k] ?? 0)/100)}</td>`).join('')}</tr>`;
    }).join("")}
      <tr class="total"><td colspan="2">Total considerado</td><td>${amount(totals.fees)}</td>${charges.map(k=>`<td>${amount(allocated(k))}</td>`).join('')}</tr>
    </tbody>
  </table>
  <h2>Tarifas e seguros</h2>
  ${fees.length ? `<p>O rateio usa a proporção de cada lançamento sobre o total positivo da fatura de origem. Só os itens selecionados entram nos cenários. Seus encargos proporcionais somam ${money(totals.allocated)}.</p>` : "<p>Nenhuma tarifa ou seguro identificado.</p>"}
  ${feeTable(selected, "Considerados no cálculo", true, singleIof)}
  ${feeTable(excluded, "Marcados com pendência · fora dos totais")}
  ${feeTable(fees.filter(row => !row.selected), "Não selecionados · fora dos totais")}
  <h2>Operações de crédito</h2>
  ${operations.length ? `<p>As linhas de cada fatura mostram valores brutos. O valor original e os encargos líquidos excluem as parcelas já atribuídas aos itens selecionados.</p>
  <p>A comparação usa a média mensal para pessoas físicas do Banco Central no mês de origem. O <a href="https://www.bcb.gov.br/meubc/faqs/p/limitacao-dos-juros-e-encargos-financeiros-no-saldo-devedor-da-fatura-do-cartao">teto de juros e encargos</a> considera o valor original da dívida para operações iniciadas a partir de 03/01/2024. Por operação, entra apenas o maior excesso apurado entre os dois critérios.</p>
  <p>A simulação do rotativo parte do saldo no vencimento e abate os pagamentos por data, com taxa equivalente em base de 30 dias. O parcelamento considera o saldo antes da amortização de cada parcela. A comparação inclui a parcela da multa acima de 2% da prestação em atraso. O IOF aparece à parte do teto. As taxas mostradas são referências do BCB para triagem. Conferir as taxas mensais e anuais contratadas, a capitalização pactuada e o custo efetivo total nos documentos da operação.</p>
  ${operations.map(operationTable).join("")}` : "<p>Nenhuma operação identificada.</p>"}
  </body></html>`;
}
