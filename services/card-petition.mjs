import { cardSimulation, cardInterestOnly } from './card-adjustment.mjs';
import { readFileSync } from 'node:fs';
import { cardPetitionText, isItauIssuer } from './jec-petition-itau-final.mjs';

const currency = new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
const money = value => Number.isFinite(value) ? currency.format(value) : '[PENDENTE DE CONCILIAÇÃO]';
const month = m => m.split('-').reverse().join('/');

export function identifyCardIssuer(files) {
  const match = pattern => files.some(pages => pages.some(page => pattern.test(page)));
  const mp = match(/app mercado pago|cart[aã]o de cr[eé]dito mercado pago|fatura (?:do )?mercado pago|mercado pago institui[cç][aã]o de pagamento/i);
  const itau = match(/^[ \t]*(?:extrato (?:do )?(?:banco )?ita[uú]|(?:banco )?ita[uú] unibanco|ita[uú](?:card)?(?:[ \t]*$| s\.?a\.?)|fatura (?:do )?(?:cart[aã]o )?ita[uú](?:card)?|cart[aã]o (?:de cr[eé]dito )?ita[uú](?:card)?|banco itaucard s\.?a\.?)(?=\s|$|[.:/-])/im);
  if (mp && itau) throw Object.assign(new Error('Faturas de emissores diferentes.'),{code:'multiple_cards'});
  return mp ? 'Mercado Pago' : itau ? 'Itaú' : 'Cartão de crédito';
}

export function cardSummary(audit) {
  const included = audit.fees.filter(f=>f.included);
  const {adjustment} = audit;
  const simulation = cardSimulation(audit, true);
  const interestOnly = !adjustment && cardInterestOnly(audit);
  return {
    ...(simulation && {simulation}),
    ...(interestOnly && {interestOnly}),
    values:audit.totals, items:audit.items, issuer:audit.issuer,
    ...(audit.automatic && {automatic:true}),
    ...(adjustment && {adjustment:{asOf:adjustment.asOf, adjustedDouble:adjustment.adjustedDouble, monetaryAdjustment:adjustment.monetaryAdjustment,
      estimatedInterest:adjustment.estimatedInterest, projected:adjustment.projected}}),
    period:[audit.invoices[0],audit.invoices.at(-1)].map(i=>month(i.month)).join(' a '),
    feeLabels:[...new Set(included.map(f=>f.label))],
    feeMonths:[...new Set(included.map(f=>f.month))].sort(),
    operationCount:audit.operations.length,
    operationsWithExcess:audit.operations.filter(o=>o.excess>0).length,
    invoiceCount:audit.invoiceCount, missingMonths:audit.missingMonths || [],
    pendingCount:audit.operations.filter(op=>op.pending).length, disputedCount:included.length,
    ...(audit.creditPartner && {creditPartner:audit.creditPartner})
  };
}

function claimBreakdown(s) {
  const v = s.values;
  return [
    ...(s.items||[]).map(i=>i.label+' — '+(i.singleOnly ? 'reparação simples em ambos os cenários ('+money(i.simple)+').' :
      'simples ('+money(i.simple)+') e em dobro ('+money(i.double)+').')),
    'Subtotal material do pedido principal ('+money(v.double)+'). Alternativa simples ('+money(v.simple)+'). Os dois pedidos não se somam.',
    ...(v.moralDamages>0 ? ['Dano moral sugerido ('+money(v.moralDamages)+'), computado uma única vez e sujeito à comprovação.'] : []),
    ...(v.projectedClaim!=null && v.claim==null ? ['Projeção parcial do pedido principal com dano moral ('+money(v.projectedClaim)+'). O valor da causa permanece pendente.'] : []),
    'Total geral para o valor da causa ('+money(v.claim)+').'
  ];
}

// RTF editável no Word. Escapar inclusive os nomes das rubricas recebidas nas faturas.
function rtf(text) {
  return text.replace(/[\\{}]|[^\x20-\x7e]/g,c=>c.charCodeAt(0)<128
    ? '\\'+c : '\\u'+(c.charCodeAt(0)<<16>>16)+'?');
}

export function cardPetition(claimant,legalProvider = {}) {
  const s=claimant.analysisSummary;
  const itau=isItauIssuer(s.issuer);
  const lines=[
    ...cardPetitionText(claimant,legalProvider).split(/\n+/),
    'ANEXO · MEMÓRIA DOS PEDIDOS', ...claimBreakdown(s)
  ];
  const title='MINUTA PARA REVISÃO DO ADVOGADO'+(s.values.claim==null?' · CÁLCULO PARCIAL':'');
  const body=[title,...lines].filter(Boolean).map(text=>{
    const image=itau && /^Imagem ([123]):/.exec(text);
    const bold=/^(?:[IVX]+\.(?:\d+\.)?\s|MINUTA |AO JUÍZO|EXCELENTÍSSIMO |Fórum |AÇÃO |ANEXO |Total geral)/.test(text);
    const para='\\pard\\qj\\sa160 '+(bold?'\\keepn\\b ':'')+rtf(text)+(bold?'\\b0':'')+'\\par';
    if(!image) return para;
    const i=Number(image[1]);
    const bytes=readFileSync(new URL('./itau-acordo-'+i+'.jpg',import.meta.url),'hex');
    return '\\pard\\qc\\keepn {\\pict\\jpegblip\\picwgoal8400\\pichgoal'+[0,2467,8557,8031][i]+' '+bytes+'}\\par\n'+para;
  });
  return Buffer.from('{\\rtf1\\ansi\\uc1\\deff0{\\fonttbl{\\f0 Arial;}}\\paperw11906\\paperh16838\\margl1600\\margr1400\\f0\\fs23 '+body.join('\n')+'}','ascii');
}
