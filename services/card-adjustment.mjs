import { buildChargeCalculationSnapshot } from '../charge-calculation.js';
import { resolveItauChargeServiceTier } from './billing-catalog.service.mjs';

const round = value => Math.round(value * 100) / 100;

// Simulação paralela. A petição e a conciliação da última fatura preservam os valores nominais.
export function simulateCardAdjustment(audit, ipcaRates, asOf = new Date().toISOString().slice(0, 10)) {
  const { fees, operations, totals } = audit;
  if (!(totals.simple > 0)) return null;
  const candidates = [];
  function add(label, date, amount) {
    if (amount > 0) candidates.push({ label, date, amount, answer: 'not_recognized' });
  }
  for (const fee of fees) if (fee.included) add(fee.label, fee.date, fee.amount);
  for (const [i, op] of operations.entries()) {
    for (const row of op.adjustments ?? []) {
      add('Encargos proporcionais · operação ' + (i + 1), row.due, row.allocated);
      add('Excesso · operação ' + (i + 1), row.due, row.excess);
    }
  }
  if (round(candidates.reduce((sum, item) => sum + item.amount, 0)) !== totals.simple ||
      candidates.some(item => !item.date || item.date > asOf)) return null;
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
  return {
    ...(prepayments && {prepayments}),
    ...(creditAdjustment && {creditAdjustment}),
    asOf, lastMonth, monetaryAdjustment, estimatedInterest, adjustedSimple: result.updatedPrincipal,
    adjustedDouble, projected: round(adjustedDouble + totals.moralDamages),
    items: items.map(({label, date, amount, correction, interest}) => ({label, date, amount, correction, interest}))
  };
}

export function cardCaseReference(saved) {
  return saved && { id: saved.id, document: saved.document, answers: saved.answers };
}

export function cardClaimCents(audit) {
  return Math.round((audit.adjustment?.projected ?? audit.totals.projectedClaim) * 100);
}

export function cardReviewResponse(audit, saved, canExport) {
  const { issuer, fees, operations, invoiceCount, missingMonths, warnings, totals, adjustment } = audit;
  const tier = resolveItauChargeServiceTier(cardClaimCents(audit));
  const preview = {
    invoiceCount, missingMonths, warnings,
    operationCount: operations.length,
    completed: operations.filter(op => !op.pending && op.excess != null).length,
    fees: audit.automatic ? [] : fees.map(({ id, label, date, amount, month, file, page, selected, included, pending }) =>
      ({ id, label, date, amount, month, file, page, selected, included, pending }))
  };
  return {
    issuer, canExport, case: cardCaseReference(saved), audit: canExport ? audit : preview,
    tier: tier && { id: tier.id }, partial: totals.claim == null, adjusted: Boolean(adjustment)
  };
}
