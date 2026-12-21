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
    @page { size: A4 }
    body { margin:0; color:#192e3c; font:10.5pt/1.4 Arial,sans-serif; overflow-wrap:anywhere }
    h1,h2,h3 { line-height:1.2; break-after:avoid; margin:14pt 0 6pt }
    h1 { font-size:19pt; margin-top:4pt }
    h2 { font-size:13pt; border-top:1pt solid #8eaaa9; padding-top:8pt }
    h3 { font-size:11pt; color:#145e56 }
    p,ul { margin:5pt 0 8pt; widows:2; orphans:2 }
    ul { padding-left:15pt }
    table { width:100%; border-collapse:collapse; font:9pt/1.3 Arial,sans-serif; font-variant-numeric:tabular-nums; margin-bottom:8pt }
    th,td { padding:5pt 3pt; border-bottom:.6pt solid #c8d4d9; text-align:right; vertical-align:top }
    th { color:#145e56; border-bottom:1pt solid #548884 }
    td { white-space:nowrap }
    th:first-child,td:first-child { text-align:left; white-space:normal }
    small { display:block; color:#445f6c; font-size:8.5pt; margin-top:2pt }
    thead { break-after:avoid }
    tr,section { break-inside:avoid }
    .total, .brand { font-weight:bold; color:#145e56 }
    .brand { font-size:9pt; letter-spacing:1pt }
    .notice { border-left:2pt solid #a16b26; padding-left:8pt }
    a { color:inherit }
  </style></head><body>
  <div class="brand">AUDITA · RELATÓRIO TÉCNICO</div>
  <h1>Relatório Técnico de Auditoria Financeira · Cartão</h1>
  ${prepared ? `<p><strong>${escape(prepared.issuer)} · ${escape(prepared.claimant.fullName)}</strong><br>
    ${escape(prepared.claimant.city)} / ${escape(prepared.claimant.uf)} · ${escape(prepared.claimant.judicialDistrict || prepared.claimant.city)}</p>
    <p class="notice">Documento de apoio. O advogado deve conferir os dados, identificar o emissor e finalizar a petição antes do protocolo.</p>` : ""}
  ${!prepared && audit.issuer ? `<p><strong>${escape(audit.issuer)}</strong></p>` : ''}
  <p>Faturas analisadas (${escape(audit.invoiceCount)}) · Lançamentos considerados (${selected.length} de ${fees.length}) · Operações (${operations.length})</p>
  ${audit.automatic ? '<p class="notice">Simulação automática. Os itens incluídos são hipóteses de cálculo. O titular não declarou individualmente que desconhece essas cobranças. Confirme a contratação e o pagamento antes de contestar.</p>' : ''}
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
  ${warnings.length ? `<h2>Pontos a conferir</h2><ul>${warnings.map(w => `<li>${escape(w)}</li>`).join("")}</ul>` : ""}
  ${adjustmentTable(audit)}
  <h2>Conferência por fatura</h2>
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
