import { cardSimulation, cardInterestOnly } from './card-adjustment.mjs';
import { readFileSync } from 'node:fs';
import { itauCardPetitionText } from './jec-petition-itau-final.mjs';

const currency = new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
const money = value => Number.isFinite(value) ? currency.format(value) : '[PENDENTE DE CONCILIAÇÃO]';
const field = (value,label) => String(value || '['+label+']').replace(/[\x00-\x1f]+/g,' ').trim();
const month = m => m.split('-').reverse().join('/');

export function identifyCardIssuer(files) {
  const match = pattern => files.some(pages => pages.some(page => pattern.test(page)));
  const mp = match(/app mercado pago|cart[aã]o de cr[eé]dito mercado pago|fatura (?:do )?mercado pago|mercado pago institui[cç][aã]o de pagamento/i);
  const itau = match(/^[ \t]*(?:extrato (?:do )?(?:banco )?ita[uú]|banco ita[uú] unibanco|fatura (?:do )?(?:cart[aã]o )?ita[uú](?:card)?|cart[aã]o (?:de cr[eé]dito )?ita[uú](?:card)?|banco itaucard s\.?a\.?)(?=\s|$|[.:/-])/im);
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

function account(person) {
  if (!person.payoutAccount) return '[banco, agência e conta de titularidade do beneficiário]';
  return [person.payoutBank, 'agência '+person.payoutAgency,'conta '+(person.payoutType||'')+' '+person.payoutAccount,
    person.payoutPix && 'Pix '+person.payoutPix].filter(Boolean).join(', ');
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

function cardText(c,p) {
  const s=c.analysisSummary, v=s.values;
  const moral=v.moralDamages>0;
  const disputedItems=(s.items || []).filter(row=>row.simple>0 && /^(Seguros|Tarifas)/.test(row.label)).map(row=>row.label.toLowerCase()).join(' e ');
  const mp=s.issuer==='Mercado Pago';
  const attorney = p.fullName ? p.fullName+', OAB/'+p.oabUf+' nº '+p.oabNumber : '[nome e inscrição na OAB]';
  const address = c.address || [c.street,c.addressNumber,c.addressComplement,c.district].filter(Boolean).join(', ');
  const items = (s.feeLabels || []).join(', ');
  const result = [
    'AO JUÍZO DO JUIZADO ESPECIAL CÍVEL DA '+(c.uf==='DF'?'CIRCUNSCRIÇÃO JUDICIÁRIA':'COMARCA')+' DE '+field(c.judicialDistrict || c.city,'local')+' / '+field(c.uf,'UF'),
    field(c.fullName,'nome')+', '+field(c.nationality,'nacionalidade')+', '+field(c.maritalStatus,'estado civil')+', '+field(c.profession,'profissão')+', RG '+field(c.rg,'RG')+', CPF '+field(c.document,'CPF')+', residente em '+field(address,'endereço')+', '+field(c.city,'cidade')+' / '+field(c.uf,'UF')+', CEP '+field(c.postalCode,'CEP')+', e-mail '+field(c.email,'e-mail')+', telefone '+field(c.phone,'telefone')+', por seu advogado '+attorney+', '+field(p.firmName,'sociedade')+', com escritório em '+field(p.address,'endereço profissional')+', e-mail '+field(p.email,'e-mail profissional')+', conforme procuração anexa, propõe a presente',
    'AÇÃO REVISIONAL DE CONTRATO DE CARTÃO DE CRÉDITO CUMULADA COM DECLARAÇÃO DE INEXIGIBILIDADE, REPETIÇÃO DE INDÉBITO E REPARAÇÃO DE DANOS',
    mp ? 'em face de MERCADO PAGO INSTITUIÇÃO DE PAGAMENTO LTDA., CNPJ 10.573.521/0001-91, com sede na Avenida das Nações Unidas, nº 3.003, Bonfim, Osasco/SP, na qualidade de emissora e administradora do cartão, pelos motivos a seguir.' :
      'em face de [razão social, CNPJ e endereço da instituição conforme o contrato], pelos motivos a seguir.',
    'I. Fatos e extensão da controvérsia',
    'A parte autora apresenta '+s.invoiceCount+' faturas do cartão '+field(s.issuer,'emissor')+(s.period?' no período de '+s.period:'')+(s.automatic ? '. [Confirmar com o titular quais lançamentos da simulação automática são contestados e ajustar os pedidos e valores antes do protocolo.]' : '. Impugna os lançamentos individualizados no Relatório de Auditoria e seus reflexos no saldo financiado. As compras reconhecidas não integram o pedido de restituição.'),
    ...(items ? ['O relatório identifica '+s.disputedCount+(s.disputedCount===1?' lançamento':' lançamentos')+' nas rubricas '+items+', nas faturas de '+s.feeMonths.map(month).join(', ')+'. Requer-se a comprovação da solicitação, da ciência do preço e da efetiva prestação de cada serviço.'] : []),
    ...(s.operationCount ? ['Foram identificadas '+s.operationCount+' operações. Em '+s.operationsWithExcess+' delas, o cálculo indica diferença positiva. A coexistência de parcelas, isoladamente, não demonstra cobrança em duplicidade. Requer-se a identificação da dívida de origem, das amortizações, das antecipações e dos créditos aplicados a cada operação.'] : []),
    ...(mp && s.creditPartner ? ['As faturas indicam a atuação do Mercado Pago como correspondente da Mercado Crédito Sociedade de Crédito, Financiamento e Investimento S.A. Requer-se a identificação da credora de cada financiamento e a apresentação dos instrumentos pertinentes. [Conferir a composição do polo passivo com base nos contratos.]'] : []),
    ...(s.missingMonths?.length ? ['Requer-se a exibição das faturas de '+s.missingMonths.map(month).join(', ')+', ausentes do conjunto apresentado.'] : []),
    ...(s.pendingCount ? ['Permanecem '+s.pendingCount+' operações a conciliar. Nenhum excesso ainda pendente integra o subtotal material.'] : []),
    '[Completar com os fatos confirmados pelo titular, os pagamentos, os documentos e eventual protocolo de atendimento. Verificar a necessidade de tutela se houver cobranças atuais.]',
    'II. Fundamentos da revisão e critérios de cálculo',
    'Com fundamento nos arts. 6º, III e VIII, 39, III, 42, parágrafo único, 51 e 52 do Código de Defesa do Consumidor, requer a parte autora que a ré apresente os registros de adesão, as condições vigentes, as taxas mensais e anuais, o custo efetivo total e o demonstrativo de evolução da dívida. A discriminação por fatura permite conferir os lançamentos e o rateio de juros, multa, mora e IOF.',
    'Antes de comparar os encargos, o relatório exclui a parte do saldo e dos encargos já atribuída às rubricas contestadas. Nas operações sujeitas ao art. 28 da Lei nº 14.690/2023, considera o excesso sobre o valor original da dívida, observada a continuidade do saldo refinanciado. No segundo critério, compara os juros líquidos à média do Banco Central para a modalidade e o mês e inclui a parcela da multa acima de 2% da prestação. A divergência em relação à média exige exame das condições da contratação.',
    'Em cada operação apura-se somente o maior dos dois excessos. Não se somam os critérios. Eventual capitalização sem pactuação depende da prova contratual e de apuração específica, sem repetir valores já incluídos.',
    'Valor incontroverso da última fatura ('+money(v.undisputed)+'). [Conferir as demais obrigações e atualizar o saldo na data do ajuizamento.] Requer-se a manutenção do pagamento da parcela incontroversa no tempo e modo contratados, nos termos do art. 330, §§ 2º e 3º, do CPC.',
    ...(moral ? [
      'II.1. Dano moral',
      'Nos termos dos arts. 6º, VI, e 14 do Código de Defesa do Consumidor, a parte autora pede a reparação do dano extrapatrimonial decorrente da falha na prestação do serviço. [Descrever os fatos que ultrapassaram o prejuízo financeiro, as tentativas de solução e os documentos que demonstram as consequências para o titular.]',
      'Considerados a extensão da lesão demonstrada e os critérios de proporcionalidade e razoabilidade, requer indenização em valor não inferior a '+money(v.moralDamages)+'.'
    ] : []),
    'III. Memória dos pedidos',
    ...claimBreakdown(s),
    'Os valores estão expressos em reais nominais. Os montantes apenas faturados devem ser excluídos do saldo, sem devolução em dinheiro antes de comprovado o respectivo pagamento. Os créditos concedidos serão abatidos uma só vez. Despesas com o relatório e outros prejuízos materiais exigem prova específica e não foram presumidos.',
    'IV. Pedidos',
    'a) Citação da ré, exibição dos contratos e documentos indicados e inversão do ônus da prova, presentes os requisitos legais.',
    'b) Declaração de inexigibilidade das cobranças que não tenham respaldo contratual ou legal, cessação dos lançamentos correspondentes e recálculo do saldo remanescente.',
    'c) Quanto aos valores pagos indevidamente, restituição em dobro '+(disputedItems?'das rubricas impugnadas ('+disputedItems+'), dos encargos incidentes e ':'')+'dos excessos reconhecidos, ressalvado o engano justificável. '+(s.items?.some(i=>i.singleOnly)?'Para o IOF proporcional, pede-se apenas reparação simples. ':'')+'Subsidiariamente, requer-se a devolução simples, sem cumular os dois cenários.',
    'd) Revisão dos encargos de rotativo e parcelamento, observado o maior excesso por operação e vedada a duplicidade com os valores do pedido anterior.',
    ...(moral ? ['e) Indenização por dano moral em valor não inferior a '+money(v.moralDamages)+', sujeita à apreciação judicial.'] : []),
    (moral?'f':'e')+') Correção monetária e juros de mora conforme o período e o regime aplicável, observada a Lei nº 14.905/2024, sem duplicar índices.'+(moral?' Quanto ao dano moral, correção a partir do arbitramento.':''),
    (moral?'g':'f')+') Produção de prova documental, inclusive superveniente, e demais provas admitidas. [Indicar opção sobre audiência de conciliação.]',
    'V. Levantamento e intimações',
    'Requer-se, se deferido o destaque dos honorários contratuais, transferência de 70% à parte autora ('+account(c)+') e de 30% ao advogado ou à sociedade ('+field(p.firmName,'titular')+', CNPJ '+field(p.document,'CNPJ')+', '+account(p)+'), conforme o contrato. Se o escritório receber o total, deverá prestar contas e repassar a parcela da parte autora, sem nova retenção dos honorários.',
    'Requer-se que as intimações sejam feitas em nome de '+attorney+'.',
    'VI. Valor da causa',
    v.claim==null ? 'Valor da causa [PENDENTE DE CONCILIAÇÃO]. Concluir o relatório e conferir os pedidos antes do ajuizamento.' : 'Dá-se à causa o valor de '+money(v.claim)+', conforme o total geral do relatório anexo.',
    'Pede deferimento. '+field(c.city,'local')+', [data do protocolo].', attorney
  ];
  return result;
}

// RTF editável no Word. Escapar inclusive os nomes das rubricas recebidas nas faturas.
function rtf(text) {
  return text.replace(/[\\{}]|[^\x20-\x7e]/g,c=>c.charCodeAt(0)<128
    ? '\\'+c : '\\u'+(c.charCodeAt(0)<<16>>16)+'?');
}

export function cardPetition(claimant,legalProvider = {}) {
  const s=claimant.analysisSummary;
  const itau=s.issuer==='Itaú';
  const lines=itau ? [
    ...itauCardPetitionText(claimant,legalProvider).split(/\n+/),
    'ANEXO · MEMÓRIA DOS PEDIDOS', ...claimBreakdown(s)
  ] : cardText(claimant,legalProvider);
  const title='MINUTA PARA REVISÃO DO ADVOGADO'+(s.values.claim==null?' · CÁLCULO PARCIAL':'');
  const body=[title,...lines].filter(Boolean).map(text=>{
    const image=itau && /^Imagem ([123]):/.exec(text);
    const bold=/^(?:[IVX]+\.(?:\d+\.)?\s|MINUTA |AO JUÍZO|EXCELENTÍSSIMO |AÇÃO |ANEXO |Total geral)/.test(text);
    const para='\\pard\\qj\\sa160 '+(bold?'\\keepn\\b ':'')+rtf(text)+(bold?'\\b0':'')+'\\par';
    if(!image) return para;
    const i=Number(image[1]);
    const bytes=readFileSync(new URL('./itau-acordo-'+i+'.jpg',import.meta.url),'hex');
    return '\\pard\\qc\\keepn {\\pict\\jpegblip\\picwgoal8400\\pichgoal'+[0,2467,8557,8031][i]+' '+bytes+'}\\par\n'+para;
  });
  return Buffer.from('{\\rtf1\\ansi\\uc1\\deff0{\\fonttbl{\\f0 Arial;}}\\paperw11906\\paperh16838\\margl1600\\margr1400\\f0\\fs23 '+body.join('\n')+'}','ascii');
}
