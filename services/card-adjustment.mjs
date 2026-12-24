import { buildChargeCalculationSnapshot } from '../charge-calculation.js';
import { ITAU_CHARGE_SERVICE_TIERS, resolveItauChargeServiceTier } from './billing-catalog.service.mjs';
import { cardScenarios } from './card-scenarios.mjs';

const round = value => Math.round(value * 100) / 100;

// Simulação paralela. A petição e a conciliação da última fatura preservam os valores nominais.
export function simulateCardAdjustment(audit, ipcaRates, asOf = new Date().toISOString().slice(0, 10)) {
  const {totals} = audit;
  const candidates = cardCandidates(audit, asOf);
  if (!candidates) return null;
  const rates = (Array.isArray(ipcaRates) ? ipcaRates : []).filter(row => /^01\/(0[1-9]|1[012])\/20\d\d$/.test(row?.data) &&
    /^-?\d+(?:[.,]\d+)?$/.test(String(row.valor)));
  const lastMonth = rates.map(row => row.data.slice(6) + '-' + row.data.slice(3, 5)).sort().at(-1);
  const oldest = new Date(asOf);
  oldest.setUTCMonth(oldest.getUTCMonth() - 2, 1);
  if (!lastMonth || lastMonth < oldest.toISOString().slice(0, 7) || lastMonth > asOf.slice(0, 7)) return null;
  const result = buildChargeCalculationSnapshot({ candidates }, { ipcaRates: rates, asOf });
  if (!result.correctionAvailable) return null;
  const { monetaryAdjustment, estimatedInterest, items } = result;
  // A hipótese de antecipação fica separada, inclusive do valor usado no checkout.
  let prepayments;
  if (audit.prepayments?.length && audit.prepayments.every(row => row.due && row.due <= asOf)) {
    const extra = buildChargeCalculationSnapshot({candidates:audit.prepayments.map(row => ({
      date:row.due, amount:row.difference, answer:'not_recognized'
    }))}, {ipcaRates:rates, asOf});
    if (extra.correctionAvailable) prepayments = {correction:extra.monetaryAdjustment, interest:extra.estimatedInterest};
  }
  const creditAdjustment = audit.creditReview && simulateCardAdjustment(audit.creditReview, rates, asOf);
  const adjustedDouble = round(totals.double + monetaryAdjustment + estimatedInterest);
  const adjustment = {
    ...(prepayments && {prepayments}),
    ...(creditAdjustment && {creditAdjustment}),
    asOf, lastMonth, monetaryAdjustment, estimatedInterest, adjustedSimple: result.updatedPrincipal,
    adjustedDouble, projected: round(adjustedDouble + totals.moralDamages),
    items: items.map(({label, date, amount, correction, interest}) => ({label, date, amount, correction, interest}))
  };
  const maximum = simulatePendingMaximum(audit, adjustment, rates);
  if (maximum) adjustment.pendingMaximum = maximum;
  return adjustment;
}

// Hipótese exclusiva do relatório. O cenário original permanece intacto.
function simulatePendingMaximum(audit, adjustment, ipcaRates) {
  if (!audit.pendingInstallments?.length) return;
  const base = audit.creditReview || audit;
  const indexed = audit.creditReview ? adjustment.creditAdjustment : adjustment;
  const previous = cardScenarios({...base, adjustment:indexed});
  if (!previous.indexed) return;
  const cents = value => Math.round(value * 100);
  const calc = candidates => buildChargeCalculationSnapshot({candidates}, {ipcaRates,asOf:adjustment.asOf});
  const rows = [], used = new Set();
  for (const row of audit.pendingInstallments) {
    const op = base.operations[row.index];
    if (!op?.pending || op.type !== 'installment' || op.month !== row.month || op.excess != null ||
        used.has(row.index) || base.prepayments?.some(p=>p.month===op.month) ||
        !op.entries.length || op.entries.length !== row.count) return;
    used.add(row.index);
    const amount = cents(row.difference);
    if (!Number.isSafeInteger(amount)) return;
    const count = op.entries.length;
    // A prestação de referência é fixa. Distribuir os centavos sem perder o total do contrato.
    const shares = op.entries.map(({due},i)=>({
      date:due, answer:'not_recognized',
      amount:(Math.round(Math.abs(amount)*(i+1)/count) - Math.round(Math.abs(amount)*i/count))/100
    }));
    const prior = op.adjustments.filter(a=>a.allocated>0).map(a=>({
      date:a.due, amount:a.allocated, answer:'not_recognized'
    }));
    if ([...shares,...prior].some(a=>!a.date || a.date>adjustment.asOf)) return;
    const update = calc(shares);
    const overlap = calc(prior);
    if ((amount && !update.correctionAvailable) || (prior.length && !overlap.correctionAvailable)) return;
    const allocated = prior.reduce((s,a)=>s+cents(a.amount),0);
    const iof = cents(op.deducted.iof);
    if (allocated !== Object.values(op.deducted).reduce((s,n)=>s+cents(n),0) || iof > allocated) return;
    const counted = allocated ? 2*allocated - iof + cents(overlap.monetaryAdjustment) + cents(overlap.estimatedInterest) : 0;
    const correction = amount ? Math.sign(amount)*cents(update.monetaryAdjustment) : 0;
    const interest = amount ? Math.sign(amount)*cents(update.estimatedInterest) : 0;
    rows.push({month:op.month, count, nominal:amount/100, doubled:amount*2/100, correction:correction/100,
      interest:interest/100, allocated:allocated/100, counted:counted/100,
      increase:(amount*2+correction+interest-counted)/100});
  }
  const total = field=>rows.reduce((n,r)=>n+cents(r[field]),0)/100;
  const increase = total('increase');
  if (!(increase>0) || !Number.isFinite(increase)) return;
  return {rows, nominal:total('nominal'), doubled:total('doubled'), correction:total('correction'),
    interest:total('interest'), allocated:total('allocated'), counted:total('counted'), increase,
    previous:previous.projection, material:round(previous.expanded+increase),
    moral:base.totals.moralDamages, projection:round(previous.projection+increase)};
}

export function cardCaseReference(saved) {
  return saved && { id: saved.id, document: saved.document, answers: saved.answers };
}

export function cardClaimCents(audit) {
  return Math.round((audit.adjustment?.projected ?? audit.totals.projectedClaim) * 100);
}

// O cliente recebe só a faixa e as condições. O preço, a elegibilidade e
// a petição continuam vinculados ao cálculo principal.
export function cardSimulation(audit, canExport) {
  if (!audit.automatic || !(audit.prepayments?.length || audit.creditReview || audit.adjustment?.pendingMaximum)) return;
  let bestCents = cardClaimCents(audit);
  let best;
  function consider(projection, source, credits, pending, indexed) {
    const amount = Math.round(projection * 100);
    if (!Number.isSafeInteger(amount) || amount <= bestCents) return;
    const tier = resolveItauChargeServiceTier(amount);
    const ceiling = ITAU_CHARGE_SERVICE_TIERS.at(-1).maximumClaimCents;
    if (!tier && amount <= ceiling) return;
    bestCents = amount;
    best = {
      ...(tier ? {tier:{id:tier.id}} : {aboveCents:ceiling}),
      credits, pending, advances:Boolean(source.prepayments?.length), indexed,
      ...(canExport ? {projection, moral:source.totals.moralDamages} : {})
    };
  }
  for (const source of [audit, audit.creditReview]) {
    if (!source || !(source.totals.simple > 0)) continue;
    const credits = source !== audit;
    const adjustment = credits ? audit.adjustment?.creditAdjustment : audit.adjustment;
    const scenario = cardScenarios({...source, adjustment});
    // Nunca comparar um suplemento nominal incompleto com uma base atualizada.
    if (audit.adjustment && !scenario.indexed) continue;
    consider(scenario.projection, source, credits, false, scenario.indexed);
    const maximum = audit.adjustment?.pendingMaximum;
    if (maximum && source === (audit.creditReview || audit) && scenario.indexed &&
        maximum.previous === scenario.projection && maximum.increase > 0) {
      consider(maximum.projection, source, credits, true, true);
    }
  }
  return best;
}

export function cardReviewResponse(audit, saved, canExport) {
  const { issuer, fees, operations, invoiceCount, missingMonths, warnings, totals, adjustment } = audit;
  const tier = resolveItauChargeServiceTier(cardClaimCents(audit));
  const simulation = saved?.id && tier && cardSimulation(audit, canExport);
  const preview = {
    invoiceCount, missingMonths, warnings,
    ...(audit.debitsToCheck && {debitsToCheck:audit.debitsToCheck}),
    operationCount: operations.length,
    completed: operations.filter(op => !op.pending && op.excess != null).length,
    fees: audit.automatic ? [] : fees.map(({ id, label, date, amount, month, file, page, selected, included, pending }) =>
      ({ id, label, date, amount, month, file, page, selected, included, pending }))
  };
  return {
    ...(simulation && {simulation}),
    issuer, canExport, case: cardCaseReference(saved), audit: canExport ? audit : preview,
    tier: tier && { id: tier.id }, partial: totals.claim == null, adjusted: Boolean(adjustment)
  };
}

function cardCandidates(audit, asOf) {
  const { fees, operations, totals } = audit;
  if (!(totals.simple > 0)) return null;
  const candidates = [];
  function add(label, date, amount) {
    if (amount > 0) candidates.push({ label, date, amount, answer: 'not_recognized' });
  }
  for (const fee of fees) if (fee.included) add(fee.label, fee.date, fee.amount);
  for (const r of audit.statementCharges?.rows ?? []) add(r.label,r.date,round(r.allocated+r.excess));
  for (const [i, op] of operations.entries()) {
    for (const row of op.adjustments ?? []) {
      add('Encargos proporcionais · operação ' + (i + 1), row.due, row.allocated);
      add('Excesso · operação ' + (i + 1), row.due, row.excess);
    }
  }
  if (round(candidates.reduce((sum, item) => sum + item.amount, 0)) !== totals.simple ||
      candidates.some(item => !item.date || item.date > asOf || !Number.isFinite(Date.parse(item.date)) || new Date(item.date).toISOString().slice(0,10) !== item.date)) return null;
  return candidates;
}

// Simulação parcial na conclusão. Não altera o preço ou a petição.
export function cardInterestOnly(audit, asOf = new Date().toISOString().slice(0,10), includeItems = false) {
  const candidates = cardCandidates(audit, asOf);
  const {double, moralDamages} = audit.totals;
  if (!candidates || !Number.isFinite(double) || !Number.isFinite(moralDamages)) return null;
  const {estimatedInterest, items} = buildChargeCalculationSnapshot({candidates}, {asOf, ipcaRates:[]});
  const adjustedDouble = round(double + estimatedInterest);
  return {asOf, estimatedInterest, adjustedDouble, projected:round(adjustedDouble + moralDamages),
    ...(includeItems && {items})};
}
