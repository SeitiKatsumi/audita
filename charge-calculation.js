const MONTH_MS = 2629800000;
// A taxa mensal de 1% entra como divisor inteiro no cálculo dos centavos.
const DEFAULT_MORAL_DAMAGES = 4_400;

function parseChargeDate(value) {
  const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return Number.isNaN(date.getTime()) ||
    date.getUTCFullYear() !== Number(match[1]) ||
    date.getUTCMonth() !== Number(match[2]) - 1 ||
    date.getUTCDate() !== Number(match[3])
    ? null
    : date;
}

function chargeMonthKey(date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function parseIpcaRates(rates = []) {
  const parsed = new Map();
  for (const row of Array.isArray(rates) ? rates : []) {
    const match = /^01\/(0[1-9]|1[012])\/(20\d{2})$/.exec(row?.data);
    const raw = String(row?.valor ?? "").trim().replace(",", ".");
    if (!match || !/^-?\d+(?:\.\d+)?$/.test(raw)) continue;
    const rate = Number(raw);
    if (!Number.isFinite(rate) || rate <= -100) continue;
    const key = match[2] + "-" + match[1];
    if (parsed.has(key) && parsed.get(key) !== rate) return new Map();
    parsed.set(key, rate);
  }
  return parsed;
}

function latestIpcaMonth(rates) {
  const months = [...rates.keys()].sort();
  const latest = months.at(-1);
  if (!latest) return null;
  const [year, month] = latest.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, 1));
}

export function buildChargeCalculationSnapshot(caseData = {}, options = {}) {
  const candidates = Array.isArray(caseData.candidates) ? caseData.candidates : [];
  const items = candidates
    .filter((candidate) => candidate.answer === "not_recognized")
    .map((candidate) => ({ ...candidate }))
    .filter((candidate) => Number.isFinite(Number(candidate.amount)) && Number(candidate.amount) > 0);
  const asOf = parseChargeDate(options.asOf) || new Date();
  const ipcaRates = parseIpcaRates(options.ipcaRates);
  const latestPublishedIpca = latestIpcaMonth(ipcaRates);
  const oldest = new Date(Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth()-2, 1));
  const fresh = latestPublishedIpca && latestPublishedIpca >= oldest && latestPublishedIpca <= asOf;
  const calculatedItems = items.map((candidate) => {
    const amount = Number(candidate.amount);
    const date = parseChargeDate(candidate.date);
    let correctionFactor = 1;
    let interestMonths = 0;
    let expectedIpcaMonths = 0;
    let matchedIpcaMonths = 0;
    if (date && date <= asOf) {
      const cursor = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
      const asOfMonth = new Date(Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth(), 1));
      const end = latestPublishedIpca && latestPublishedIpca < asOfMonth
        ? latestPublishedIpca
        : asOfMonth;
      while (cursor <= end) {
        const rate = ipcaRates.get(chargeMonthKey(cursor));
        expectedIpcaMonths += 1;
        if (Number.isFinite(rate)) {
          correctionFactor *= 1 + rate / 100;
          matchedIpcaMonths += 1;
        }
        cursor.setUTCMonth(cursor.getUTCMonth() + 1);
      }
      interestMonths = Math.max(0, (asOf.getTime() - date.getTime()) / MONTH_MS);
    }
    const correctedAmount = amount * correctionFactor;
    const correction = Number((correctedAmount - amount).toFixed(2));
    // Juros de 1% proporcionais aos dias. Arredonde uma vez por lançamento, em centavos.
    const elapsed = date && date <= asOf ? asOf.getTime() - date.getTime() : 0;
    const interest = Math.round(Math.round(amount * 100) * elapsed / (MONTH_MS * 100)) / 100;
    return {
      ...candidate,
      correction,
      interest,
      updatedPrincipal: Number((amount + correction + interest).toFixed(2)),
      doubleWithAdjustments: Number((amount * 2 + correction + interest).toFixed(2)),
      correctionAvailable: Boolean(
        date && date <= asOf && fresh &&
        (expectedIpcaMonths === 0 || expectedIpcaMonths === matchedIpcaMonths),
      ),
      interestMonths: Number(interestMonths.toFixed(1)),
    };
  });
  const principal = calculatedItems.reduce((total, candidate) => total + Number(candidate.amount), 0);
  const monetaryAdjustment = calculatedItems.reduce((total, candidate) => total + candidate.correction, 0);
  const estimatedInterest = calculatedItems.reduce((total, candidate) => total + candidate.interest, 0);
  const hypotheticalDouble = principal * 2;
  const updatedPrincipal = calculatedItems.reduce(
    (total, candidate) => total + candidate.updatedPrincipal,
    0,
  );
  const doubleWithAdjustments = calculatedItems.reduce(
    (total, candidate) => total + candidate.doubleWithAdjustments,
    0,
  );
  // A restituição simples é subsidiária, não se soma ao pedido em dobro.
  const estimatedMaterialClaim = doubleWithAdjustments;
  const moralDamagesAmount = DEFAULT_MORAL_DAMAGES;
  const estimatedClaimValue = estimatedMaterialClaim + moralDamagesAmount;
  return {
    items: calculatedItems,
    itemCount: calculatedItems.length,
    principal: Number(principal.toFixed(2)),
    hypotheticalDouble: Number(hypotheticalDouble.toFixed(2)),
    updatedPrincipal: Number(updatedPrincipal.toFixed(2)),
    doubleWithAdjustments: Number(doubleWithAdjustments.toFixed(2)),
    monetaryAdjustment: Number(monetaryAdjustment.toFixed(2)),
    estimatedInterest: Number(estimatedInterest.toFixed(2)),
    estimatedMaterialClaim: Number(estimatedMaterialClaim.toFixed(2)),
    moralDamagesAmount,
    estimatedClaimValue: Number(estimatedClaimValue.toFixed(2)),
    calculationAsOf: asOf.toISOString().slice(0, 10),
    correctionAvailable: calculatedItems.length > 0 && calculatedItems.every((item) => item.correctionAvailable),
    ipcaThrough: fresh ? chargeMonthKey(latestPublishedIpca) : null,
    missingDateCount: calculatedItems.filter((item) => !parseChargeDate(item.date)).length,
    excludedWithoutAmount: candidates.filter(
      (candidate) =>
        candidate.answer === "not_recognized" &&
        (!Number.isFinite(Number(candidate.amount)) || Number(candidate.amount) <= 0),
    ).length,
  };
}
