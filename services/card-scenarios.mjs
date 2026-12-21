// Comparações suplementares da memória de cálculo. Não alteram os totais,
// o valor da causa, a contratação ou a classificação feita pelo titular.
const cents = n => Math.round(n * 100);
const money = n => n / 100;
const sum = (rows, key) => rows.reduce((n, item) => n + cents(item[key]), 0);

// Alguns extratos numeram a entrada como 1/N. Só use o saldo efetivamente
// financiado e parcelas com juros e IOF discriminados. A quitação antecipada
// precisa fechar tanto o saldo amortizado como a soma das parcelas futuras.
export function reviewPrepayments(parsed, operations) {
  const matches = [];
  const conflicts = new Set(parsed.operations.filter(o => o.type === 'installment' && o.issues.size).map(o => o.month));
  for (const [index, op] of operations.entries()) {
    if (op.type !== 'installment' || conflicts.has(op.month) || !op.pending || op.excess != null || !op.date ||
        !(op.original > 0 && op.original === op.principal && op.rate > 0) ||
        op.iofInferred || op.date.slice(0,7) !== op.month) continue;
    const rows = op.entries;
    const first = rows[0], last = rows.at(-1);
    if (!first || first.number !== 2 || first.count !== rows.length + 1 ||
        rows.some((e,i) => e.number !== i+2 || e.count !== first.count ||
          e.amount !== first.amount || !(e.amount > 0) || !e.due ||
          parsed.invoices.get(e.month)?.uncertain || parsed.invoices.get(e.month)?.otherCredit ||
          parsed.invoices.get(e.month)?.unassigned)) continue;
    if (parsed.invoices.get(op.month)?.uncertain || parsed.invoices.get(op.month)?.otherCredit || parsed.invoices.get(op.month)?.unassigned) continue;
    const start = parsed.invoices.get(first.month)?.deposits || [];
    const down = start.filter(d => d.date === op.date && d.count === first.count && d.value === cents(first.amount));
    if (down.length !== 1) continue;
    const split = rows.findIndex(e => e.interest == null);
    if (split <= 0) continue;
    const billed = rows.slice(0,split), future = rows.slice(split);
    if (billed.at(-1).month !== last.month ||
        future.some(e => e.month !== last.month || e.iof != null || e.interest != null)) continue;
    const invoice = parsed.invoices.get(last.month);
    if (invoice?.advancePayments?.length !== 1 || invoice?.advanceDiscounts?.length !== 1) continue;
    const [paid] = invoice.advancePayments, [discount] = invoice.advanceDiscounts;
    if (paid.date !== discount.date || paid.date < op.date || paid.date > last.due ||
        paid.value + discount.value !== sum(future,'amount')) continue;
    let balance = cents(op.original), expected = 0;
    const origin = Date.parse(op.month + '-01');
    for (const [i,e] of billed.entries()) {
      const month = new Date(origin);
      month.setUTCMonth(month.getUTCMonth() + i + 1);
      if (month.toISOString().slice(0,7) !== e.month || e.interest == null || e.iof == null) {
        balance = -1;
        break;
      }
      const principal = cents(e.amount) - cents(e.interest) - cents(e.iof);
      if (principal <= 0 || balance <= 0) { balance = -1; break; }
      expected += Math.round(balance * op.rate / 100);
      balance -= principal;
    }
    // Tolerância de um centavo por parcela, limitada a cinco centavos.
    const tolerance = Math.min(5, rows.length);
    if (balance <= 0 || Math.abs(balance-paid.value) > tolerance) continue;
    const interest = sum(billed,'interest');
    if (interest !== cents(op.interest)) continue;
    matches.push({index, month:op.month, due:last.due, file:paid.file, page:paid.page, discountFile:discount.file, discountPage:discount.page,
      paid:money(paid.value), discount:money(discount.value), residual:money(balance-paid.value),
      interest:op.interest, expected:money(expected), difference:money(interest-expected)});
  }
  // Uma única antecipação pode corresponder a no máximo uma operação.
  const counts = new Map();
  for (const item of matches) counts.set(item.due, (counts.get(item.due) || 0) + 1);
  return matches.filter(item => counts.get(item.due) === 1 && item.difference > 0);
}

function emergencyIntervals(fees) {
  const rows = fees.filter(f => f.included && !f.pending && f.date &&
    /\b(?:aval(?:iacao)?\s+emerg|credito (?:de )?emerg)/.test(
      f.label.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\w]+/g,' ')
    )).sort((a,b) => a.date.localeCompare(b.date));
  const pairs = [];
  for (let i = 1; i < rows.length; i++) {
    const current = rows[i], previous = rows[i-1];
    const days = (Date.parse(current.date)-Date.parse(previous.date))/86400000;
    if (days >= 0 && days < 30) pairs.push({previous,current,days});
  }
  return pairs;
}

export function cardScenarios(audit) {
  const {totals,operations,fees,adjustment} = audit;
  const pending = operations.filter(o => o.pending).length;
  const checked = operations.filter(o => o.capExcess != null);
  const completed = checked.filter(o => !o.pending);
  const extra = audit.prepayments || [];
  const additional = sum(extra, 'difference');
  const indexed = adjustment && (!additional || adjustment.prepayments);
  const update = indexed ? cents(adjustment.monetaryAdjustment) + cents(adjustment.estimatedInterest) : 0;
  const extraUpdate = indexed && additional ? cents(adjustment.prepayments.correction) + cents(adjustment.prepayments.interest) : 0;
  const base = cents(totals.double) + update;
  const expanded = base + 2*additional + extraUpdate;
  return {
    pending, tested:checked.length, cap:completed.length ? money(sum(completed,'capExcess')) : null,
    alerts:emergencyIntervals(fees), extra, additional:money(additional),
    indexed:Boolean(indexed), extraUpdate:money(extraUpdate),
    simple:money(cents(totals.simple)+update), base:money(base), expanded:money(expanded),
    baseProjection:money(base+cents(totals.moralDamages)),
    projection:money(expanded+cents(totals.moralDamages))
  };
}

// Compara os fluxos brutos de contratos incompletos. Não reconstrói uma
// cobrança indevida nem integra o cálculo de restituição ou o valor da causa.
export function pendingInstallmentReview(parsed, audit) {
  const {invoices} = parsed;
  const plans = new Map(parsed.operations.filter(o => o.type === 'installment').map(o => [o.month,o]));
  const unresolved = new Set(audit.creditReview?.rows.map(r=>r.month));
  const excluded = new Set([...(audit.prepayments || []), ...(audit.creditReview?.prepayments || [])].map(r=>r.month));
  const rows = [];
  for (const [index,op] of audit.operations.entries()) {
    if (op.type !== 'installment' || !op.pending || op.excess != null || excluded.has(op.month) ||
        audit.creditReview?.operations[index]?.excess != null || !(op.rate > 0 && Number.isFinite(op.rate))) continue;
    const plan = plans.get(op.month);
    const entries = op.entries;
    if (!plan?.billed || plan.billed.length !== entries.length || entries.length < 2 ||
        [...plan.issues].some(reason=>reason !== 'Coluna sem identificação') ||
        !entries.some(e=>e.interest == null || e.iof == null)) continue;
    const origin = invoices.get(op.month);
    const first = entries[0];
    const next = invoices.get(first.month);
    if (!origin?.total || !origin.due || next?.payments.length !== 1) continue;
    const payment = next.payments[0];
    const billed = [...plan.billed].sort((a,b)=>a.month.localeCompare(b.month));
    const start = op.date || billed[0].date;
    const principal = origin.total - payment.value;
    if (start?.slice(0,7) !== op.month || start > origin.due || payment.date.slice(0,7) !== op.month ||
        payment.date > origin.due || principal <= 0 || (plan.principal != null && plan.principal !== principal)) continue;
    const affected = [op.month,...entries.map(e=>e.month)];
    if (affected.some(m=>{
      const inv = invoices.get(m);
      return !inv || inv.uncertain || inv.otherCredit || inv.advancePayments?.length || inv.advanceDiscounts?.length ||
        (inv.credit && !unresolved.has(m));
    })) continue;
    const offset = first.number - 1;
    if (![0,1].includes(offset) || first.count !== entries.length + offset ||
        (offset === 1 && payment.value !== cents(first.amount))) continue;
    let changed = false, factor = 0;
    for (const [i,e] of entries.entries()) {
      const month = new Date(op.month + '-01');
      month.setUTCMonth(month.getUTCMonth()+i+1);
      const b = billed[i];
      // Algumas faturas passam a numerar a entrada no decorrer do contrato.
      if (!offset && i && e.count === first.count+1 && payment.value === cents(first.amount)) changed = true;
      const n = changed ? 1 : 0;
      if (!e.due || e.month !== month.toISOString().slice(0,7) || e.month !== b.month ||
          e.count !== first.count+n || e.number !== first.number+i+n || e.number !== b.number ||
          e.count !== b.count || e.amount !== first.amount || cents(e.amount) !== b.amount) {
        factor = 0;
        break;
      }
      factor += (1 + op.rate/100) ** (-(Date.parse(e.due)-Date.parse(start))/86400000/30);
    }
    if (!(factor > 0)) continue;
    const reference = Math.round(principal * entries.length / factor);
    const total = sum(entries,'amount');
    if (!Number.isSafeInteger(reference)) continue;
    rows.push({index,month:op.month,start,rate:op.rate,principal:money(principal),inferred:plan.principal == null,
      invoice:money(origin.total),payment:money(payment.value),paymentDate:payment.date,
      file:billed[0].file,page:billed[0].page,count:entries.length,installment:first.amount,
      changed,offset,otherDates:[...new Set(billed.map(b=>b.date).filter(d=>d!==start))],
      credits:affected.filter(m=>unresolved.has(m)),total:money(total),reference:money(reference),difference:money(total-reference)});
  }
  return rows;
}
