import { accountStatement, debitReviewKind } from './account-statement.mjs';
import { reviewOverdraft } from './overdraft.mjs';
import { statementLedger, chargePeriod } from './santander-overdraft.mjs';
import { reviewPrepayments, pendingInstallmentReview } from './card-scenarios.mjs';

// Valores internos em centavos. Apenas lançamentos datados e quadros de contratos ativos.
const money = value => value == null ? null : value / 100;
const sum = (rows, key) => rows.reduce((s, row) => s + (row[key] ?? 0), 0);
const normalize = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const cents = s => Number(s.replace(/[.\s]/g, '').replace(',', ''));
const fields = ['interest', 'fine', 'late', 'iof'];
const moralDamagesCents = 4_400 * 100; // Mesmo valor de referência do fluxo Itaú.
const refund = /\b(?:desconto|estorno|estornad[ao]|abatimento|devolucao|reembolso|ajuste|credito concedido)\b/;
const negative = /(?:[-–−(]\s*(?:R\$\s*)?|R\$\s*[-–−(]\s*)[\d.]+,\d\d|[\d.]+,\d\d\s*(?:C|CR|[-–−)])$/i;
// Uma compra e seu crédito na mesma página não abatem serviços bancários.
function purchasePair(line) {
  const match = /^(\d\d\/\d\d(?:\/20\d\d)?)\s*(.+?)\s+(?:r\$\s*)?([-−–]?)\s*([\d.]+,\d\d)$/.exec(normalize(line.trim().replace(/\s+/g,' ')));
  if (!match) return;
  const [,date,label,sign,amount] = match;
  if (!/[a-z]/.test(label) || isCardFee(label) || refund.test(label) || /\b(?:credito|debito|juros|encargos|parc|pagamento|saldo)\b/.test(label)) return;
  return {key:[date,label,cents(amount)].join('|'),credit:!!sign};
}

const blank = () => ({interest:0, fine:0, late:0, iof:0});
const amounts = o => Object.fromEntries(fields.map(k => [k, money(o[k])]));
const months = 'janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro'.split(' ');
const shiftMonth = (key, by) => {
  const [year, month] = key.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 + by, 1)).toISOString().slice(0, 7);
};
const isDate = date => /^20\d{2}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) &&
  new Date(date).toISOString().startsWith(date);

const billPayment = /^(?:pagamentos?|pagto|pgto|pagtos|pgtos|pag)\.? (?:de )?contas?\.?$/;
const feePatterns = [
  billPayment,
  /^s\.?\s*c\.?\s*p\.?[\s-]+completo\b/,
  /^(?:pagamentos?|pagto|pgto|pag)\.? (?:de )?contas?[\s/-]+(?:tarifa|tar|taxa)\b/,
  /^saques? (?:a )?vista[\s/-]+(?:tarifa|tar|taxa)\b/,
  /^taxas? (?:de )?(?:pagamentos?|pagto|pgto|pag)\.? (?:de )?contas?\b/,
  /^(?:tarifas?|tarif|tar|anuidades?|anuid|pacotes?|cestas?|inatividade)\b/,
  /^(?:emissao|segunda via|2[ªa]?\s*via).*cartao\b/,
  /^(?:mensalidade (?:de |do )?(?:cartao|alerta|sms|pacote|clube)|manutencao (?:de |da )?conta)\b/,
  /^(?:aval(?:iacao)?[. ]+emer|credito (?:de )?emerg|(?:servicos? de )?(?:sms|alertas?)\b)/,
  /^(?:clubes? de beneficios|servicos? (?:de )?terceiros|outros servicos|outras? cobrancas? sem autorizacao)\b/,
  /^taxas? (?:administrativas?|(?:de )?(?:processamento|cobranca|saque|transferencia)s?)\b/,
  /^(?:pagam contrato|itau (?:seg ap pf|vida)|sisdeb itau seguros)\b/,
  /^(?:seg|seguros?|prestamista|protecao|protecoes|assistencias?|fatura protegida|(?:cartao|bolsa) protegid[ao])\b/,
  /^(?:cartao\/bolsa protegida|perda(?: e |\/)roubo|perda de renda|acidentes pessoais|vida protegida)\b/,
];
export function isCardFee(description) {
  const label = normalize(description).trim().replace(/\s+/g, ' ');
  return !refund.test(label) && !/\b(?:cancelamento|cancelad[ao]|cashback)\b/.test(label) && (Boolean(debitReviewKind(label)) || feePatterns.some(pattern => pattern.test(label)));
}

// Débitos da conta são distintos dos encargos proporcionais da fatura.
export function statementChargeType(label) {
  const key=normalize(label).trim().replace(/\s+/g,' ');
  if (/^juros saldo utiliz(?:ado)? ate (?:o )?limite$/.test(key)) return 'limit';
  if (/^juros saldo utiliz(?:ado)? periodo (?:de )?excesso$/.test(key)) return 'excess';
  if (key==='juros sobre contrato vencido') return 'overdue';
  if (/^juros de mora\s*-\s*atraso$/.test(key)) return 'late';
  if (/^multa moratoria\s*-\s*atraso$/.test(key)) return 'fine';
  if (/^iof (?:imposto operacoes financeiras|adicional\s*-\s*automatico)$/.test(key)) return 'iof';
}

export function parseCardStatements(files) {
  const invoices = new Map(), fees = [], operations = new Map(), warnings = new Set();
  function invoice(month) {
    if (!invoices.has(month)) invoices.set(month, {month, total:null, payments:[], due:null});
    return invoices.get(month);
  }
  function operation(type, month) {
    const key = type + month;
    if (!operations.has(key)) operations.set(key, {type, month, principal:null, entries:[], issues:new Set()});
    return operations.get(key);
  }
  // O resumo mensal comprova a presença do extrato mesmo quando não há tarifa.
  // Não usar o mês da conta para preencher lacunas de faturas de cartão.
  const statementMonths = new Set();
  const onlyStatements = files.length > 0 && files.every(pages =>
    pages.some(page => /Extrato_PF_(?:A\d_)?Inteligente/i.test(page)));
  const pageSet = new Set(), billed = [], seen = new Set(), cardIds = new Set();
  const unknownColumns = new Map(), credits = [], statementCharges = [], ledgers = new Map();
  for (const [f, pages] of files.entries()) {
    const account=accountStatement(pages);
    if (account) ledgers.set(f+1,account);
    else if (pages.some(p=>p.includes('DEBITO_CONTA '))) ledgers.set(f+1,statementLedger(pages));
    // Em extratos da conta, o sinal negativo indica saída. Na fatura, indica crédito.
    const bankStatement = pages.some(p => /(?:^|\n)\s*extrato\b/im.test(p)) &&
      !pages.some(p => /resumo da fatura|^\s*fatura\b|vencimento\s*:?\s*\d\d\//im.test(p));
    const santander = pages.some(p => /fatura do seu cart[aã]o santander/i.test(p));
    let due = '';
    const dueDate = text => {
      const match = /vencimento\s*:?\s*(\d{2})\/(\d{2})\/(\d{4})\b/i.exec(text);
      if (!match) return undefined;
      const date = match[3]+'-'+match[2]+'-'+match[1];
      if (isDate(date)) return date;
      warnings.add('Vencimento inválido. Confira o mês da fatura.');
      return '';
    };
    for (const [i, original] of pages.entries()) {
      if (onlyStatements && /Extrato_PF_(?:A\d_)?Inteligente/i.test(original)) {
        const summary = /\bresumo\s*[-–]\s*([a-z]+)\s*\/\s*(20\d{2})\b/.exec(normalize(original));
        const month = summary && months.indexOf(summary[1]) + 1;
        if (month) statementMonths.add(summary[2] + '-' + String(month).padStart(2,'0'));
      }
      const page=account ? account.linesByPage[i].join('\n') : original;
      const ref = {file:f+1, page:i+1};
      if (!original.trim()) { warnings.add('Há página sem texto. Confira o original e envie uma versão pesquisável.'); continue; }
      // O folheto Santander tem seu próprio "Total a Pagar", referente à oferta.
      // Não atribuir esse total ao vencimento da próxima fatura.
      if (/santander/i.test(page) && /sugestão de parcelamento de fatura/i.test(page) &&
          /valor desta fatura/i.test(page) && /parcelas mensais fixas/i.test(page) &&
          !/vencimento\s*:?\s*\d{2}\/|resumo da fatura|^\s*(?:\d{2}\/\d{2}|(?:fatura (?:do )?)?cart[aã]o\b)/im.test(page)) continue;
      const header = /resumo da fatura|^total a pagar\s*:?\s*R\$/im.test(page) && /(?:^|\n)\s*Total(?: a pagar)?\s*:?\s*R\$\s*([\d.]+,\d\d)\s*(?:$|\n)/i.exec(page);
      due = dueDate(page) ?? (header ? dueDate(pages[i+1] || '') ?? '' : due);
      const cycle = due.slice(0,7);
      // Apenas o identificador da fatura. Um único extrato pode conter compras de cartões adicionais.
      for (const id of page.matchAll(/^[ \t]*(?:fatura (?:do )?)?cart[aã]o(?: de cr[eé]dito)?[ :#-]*(?:(?:final|terminado em)[ :#*-]*|\[?[*•x][*•x ]{2,})(\d{4})\b/gim)) {
        cardIds.add(id[1]);
      }
      if (cardIds.size>1) throw new Error('multiple_cards');
      const pageKey = cycle + '\n' + original;
      if (pageSet.has(pageKey)) { warnings.add('Página repetida ignorada. Confira se há faturas em duplicidade.'); continue; }
      pageSet.add(pageKey);
      if (account) {
        for (const charge of account.charges) if (charge.page===i+1) statementCharges.push({...charge,file:f+1});
      }
      if (cycle) {
        const inv = invoice(cycle);
        if (inv.due && inv.due!==due) throw new Error('multiple_cards');
        inv.due = due;
        if (header) {
          if (inv.total != null && inv.total !== cents(header[1])) throw new Error('multiple_cards');
          inv.total = cents(header[1]);
        }
      } else if (header) warnings.add('Fatura sem vencimento identificado.');
      const active = /parcelamentos de fatura ativos/i.test(page);
      const hasIof = /encargos\s*iof/i.test(page);
      const planRows = [];
      const lines = page.split(/\r?\n/);
      const purchases = new Map();
      if (santander && cycle) for (const raw of lines) {
        const pair = purchasePair(raw);
        if (pair && !pair.credit) purchases.set(pair.key,(purchases.get(pair.key) || 0)+1);
      }
      for (const raw of lines) {
        let line = raw.trim().replace(/\s+/g,' ');
        if (/^\d{1,2}[-/]\d{1,2}[-/]20\d{2}/.test(line)) {
          line = line.replace(/^(\d{1,2})[-/](\d{1,2})[-/](20\d{2})/, (_, d, m, y) =>
            d.padStart(2,'0') + '/' + m.padStart(2,'0') + '/' + y);
        }
        if (bankStatement && /^\d\d\/\d\d/.test(line)) {
          line = line.replace(/(?:R\$\s*)?[-–−]\s*(?:R\$\s*)?([\d.]+,\d\d)(?:\s*D)?$/i, ' R$ $1');
        }
        if (line.length > 420) continue;
        const plan = active && cycle && /^([a-z]+)\/(20\d\d)\s*(\d{1,3}) de (\d{1,3})\s*R\$/i.exec(normalize(line));
        if (plan) {
          const m = months.indexOf(plan[1])+1;
          const values = [...line.matchAll(/R\$\s*([\d.]+,\d\d)/g)].map(v=>cents(v[1]));
          if (!m || !values.length || values.length>3 || negative.test(line) ||
              values.length!==line.match(/R\$/g)?.length || !values.every(v=>Number.isSafeInteger(v) && v<=1e11)) {
            invoice(cycle).uncertain=true;
            warnings.add('Quadro de parcelas não reconhecido integralmente em '+cycle+'.');
            continue;
          }
          const op = operation('installment',plan[2]+'-'+String(m).padStart(2,'0'));
          if (op.entries.some(e=>e.number===+plan[3])) { op.issues.add('Parcela repetida'); continue; }
          const entry = {...ref,...blank(),month:cycle,number:+plan[3],count:+plan[4],part:plan[3]+'/'+plan[4],
            amount:values.at(-1), interest:values.length>=2 ? values[0] : null,
            iof:values.length===3 && hasIof ? values[1] : null};
          op.entries.push(entry);
          planRows.push(entry);
          if (values.length===3 && !hasIof) unknownColumns.set(entry,{value:values[1],verified:false});
          if (op.month > cycle || !entry.number || entry.number > entry.count)
            op.issues.add('Conferir data ou numeração do parcelamento');
          continue;
        }
        // O Santander imprime o pagamento com sinal negativo, como crédito na fatura.
        // Encaminhar só as descrições inequívocas ao leitor de pagamentos.
        if (santander && cycle) {
          line = line.replace(/^(\d\d\/\d\d(?:\/20\d\d)?)\s*(?:PAGAMENTO DE FATURA(?:-INTERNET)?|DEB\. AUTOM\. DE FATURA EM C\/)\s*-\s*([\d.]+,\d\d)$/i,
            '$1 Pagamento da fatura R$ $2');
        }
        const dated = /^\d\d\/\d\d/.test(line);
        // O movimento bruto do Santander tem data sem ano e sinal de débito à direita.
        // A leitura por colunas já o reproduziu com o ano e sem o saldo.
        if (dated && /Extrato_PF_(?:A\d_)?Inteligente/i.test(original) && !/^\d\d\/\d\d\/20\d\d\b/.test(line)) continue;
        const creditLine = normalize(line).replace(/r\$\s*[\d.]+,\d\d\s*$/, '').replace(/^\d\d\/\d\d(?:\/\d{4})?[\s;,]*/,'');
        const creditValue = line.match(/([\d.]+,\d\d)/);
        if (creditValue && (dated && (negative.test(line) || refund.test(creditLine)) ||
            /^(?:estorno|abatimento|devolucao|reembolso)\b/.test(creditLine))) {
          if (cycle) {
            const inv = invoice(cycle);
            inv.credit = true;
            const discount = /^(\d\d\/\d\d)(?:\/(20\d\d))?\s*desconto por antecipacao do parcelamento de fatura\s*r\$\s*([\d.]+,\d\d)$/.exec(normalize(line));
            if (discount) {
              const [,dayMonth,year,amount] = discount;
              const month = dayMonth.slice(3);
              const date = (year || Number(cycle.slice(0,4)) - (month>cycle.slice(5) ? 1 : 0))+'-'+month+'-'+dayMonth.slice(0,2);
              const value = cents(amount);
              if (isDate(date) && date<=due && value>0 && value<=1e11) {
                (inv.advanceDiscounts ??= []).push({...ref,date,value});
              } else inv.otherCredit = true;
            } else if (dated && creditLine.trim() === 'credito concedido') inv.unassigned = true;
            else inv.otherCredit = true;
          }
          // Preserve o crédito na conciliação da fatura e nos controles de juros.
          // Só retire da comparação com tarifas quando a origem estiver identificada.
          const pair = santander && cycle && purchasePair(line);
          const matched = pair?.credit && purchases.get(pair.key)>0;
          if (matched) purchases.set(pair.key,purchases.get(pair.key)-1);
          const financing = santander && cycle && /^\d\d\/\d\d(?:\/20\d\d)?\s*contratacao parc(?:elamento)? automatico\s+(?:r\$\s*)?[-−–]\s*[\d.]+,\d\d$/.test(normalize(line));
          if (!matched && !financing && !/antecipacao do parcelamento|rotativo|juros/.test(creditLine)) {
            credits.push({month:cycle, amount:cents(creditValue[1]), ...ref,
              unassigned:Boolean(cycle && dated && creditLine.trim() === 'credito concedido')});
          }
          warnings.add('Crédito ou antecipação em '+(cycle || 'fatura sem data')+'. Concilie o abatimento antes de fechar o pedido.');
          continue;
        }
        const accountDebit = line.startsWith('DEBITO_CONTA ');
        const range=accountDebit && /^DEBITO_CONTA (\d\d\/\d\d A \d\d\/\d\d\/(?:20)?\d\d) /.exec(line);
        if (accountDebit) line = line.slice(range ? range[0].length : 'DEBITO_CONTA '.length);
        const tx = /^(\d\d)\/(\d\d)(?:\/(20\d\d))?[\s;,]*([^;]{2,160}?)[\s;]*(?:R\$\s*|\s+|;)([\d.]+,\d{2})(?:\s*D)?$/i.exec(line);
        if (!tx) continue;
        const [,day,mo,year,rawLabel,amount] = tx;
        const date = (year || (cycle && Number(cycle.slice(0,4)) - (mo>cycle.slice(5)?1:0)))+'-'+mo+'-'+day;
        const month = cycle || (isDate(date) && date.slice(0,7)), value = cents(amount);
        const label = rawLabel.trim(), key = normalize(label).replace(/\s+/g, ' ');
        if (!Number.isSafeInteger(value) || value<=0 || value>1e11 || /[-–]$/.test(key)) continue;
        if (accountDebit) {
          const type = statementChargeType(label);
          if (type && year && isDate(date) && /Extrato_PF_(?:A\d_)?Inteligente/i.test(page))
            statementCharges.push({...ref,source:'Santander',date,label,type,amount:value,period:chargePeriod(range?.[1],date)});
          continue;
        }
        const part = /^parcela da fatura de .+?parcela (\d{1,3}) de (\d{1,3})$/i.exec(key);
        const fee = isCardFee(label);
        if (!month || !isDate(date) || /^\/\d/.test(rawLabel) || (due && date>due) ||
            (!part && cycle && date.slice(0,7)<shiftMonth(cycle,-1) &&
            (fee || /rotativo|credito por parcelamento da fatura/.test(key)))) {
          const pending = 'Data inválida ou incompatível com a fatura. Confira a página '+ref.page+' do arquivo '+ref.file+'.';
          warnings.add(pending);
          if (month) invoice(month).uncertain = true;
          if (fee && month) fees.push({...ref,...blank(),id:[f+1,i+1,fees.length].join('-'),month,date,label,amount:value,pending});
          continue;
        }
        const inv = invoice(month);
        const signature = [month,date,key,value].join('|');
        if (!fee && (part || /^(?:credito por parcelamento|pagamento da fatura|juros|iof|multa|mora)|rotativo/.test(key))) {
          if (seen.has(signature)) {
            inv.uncertain = true;
            warnings.add('Lançamento repetido em '+month+'. Confira a duplicidade no extrato.');
            continue;
          }
          seen.add(signature);
        }
        const deposit = /^pagamento da fatura de .+?parcela 1 de (\d{1,3})$/.exec(key);
        if (deposit) (inv.deposits ??= []).push({date,count:+deposit[1],value});
        if (key === 'pagamento da antecipacao do parcelamento de fatura') {
          (inv.advancePayments ??= []).push({...ref,date,value});
        }
        if (part) {
          billed.push({...ref,...blank(),month,date,origin:date.slice(0,7),amount:value,number:+part[1],count:+part[2],
            part:part[1]+'/'+part[2],interest:null,iof:null});
        } else if (fee) {
          const entry = {...ref,...blank(),id:[f+1,i+1,fees.length].join('-'),month,date,label,amount:value};
          const review = debitReviewKind(label);
          if (review) {
            entry.review = review;
            entry.pending = review === 'withdrawal'
              ? 'Saque em terminal Banco24Horas. Confirme a autorização e diferencie o valor sacado de eventual tarifa.'
              : 'Débito sem descrição. Confirme a origem e a autorização do lançamento.';
            warnings.add(entry.pending);
          } else if (billPayment.test(key)) {
            entry.pending = 'Confira se o pagamento de contas é uma tarifa ou o valor da conta. Lançamento fora dos totais.';
            warnings.add(entry.pending);
          }
          fees.push(entry);
        } else if (/^credito por parcelamento da fatura/.test(key)) {
          const op = operation('installment',date.slice(0,7));
          if (op.principal) op.issues.add('Mais de um crédito no mesmo mês');
          op.principal = value;
          op.date = date;
        } else if (/^pagamento da fatura/.test(key)) {
          inv.payments.push({date,value});
        } else if (/^(?:saldo financiado|principal|saldo devedor|valor original).*rotativo/.test(key)) {
          const op = operation('revolving',shiftMonth(month,-1));
          if (op.principal) op.issues.add('Mais de um saldo informado');
          op.principal=value;
          op.date=date;
          op.days=Number(key.match(/(\d+) dias?/)?.[1]) || null;
        } else if (/^(?:juros.*rotativo|iof.*rotativo|juros de mora|mora\b|multa\b|encargos do rotativo)/.test(key)) {
          const op = operation('revolving',shiftMonth(month,-1));
          if (!/rotativo/.test(key)) op.issues.add('Confirmar vínculo da mora ou multa');
          const field = /mora/.test(key)&&!/^multa/.test(key)?'late':/^multa/.test(key)?'fine':/^iof/.test(key)?'iof':'interest';
          op.entries.push({...ref,...blank(),month,date,part:label,[field]:value});
        }
      }
      const gross = /valor total de juros e encargos de opera[çc][õo]es de cr[eé]dito\s*:\s*R\$\s*([\d.]+,\d\d)/i.exec(page);
      if (gross && /juros e encargos\s*valor da parcela/i.test(page) &&
          planRows.every(e=>e.interest!=null) && sum(planRows,'interest')===cents(gross[1])) {
        for (const row of planRows) if (unknownColumns.has(row)) unknownColumns.get(row).verified = true;
      }
    }
  }
  // As parcelas que aparecem no extrato e no quadro de contratos representam o mesmo débito.
  for (const row of billed) {
    const op=operation('installment',row.origin);
    (op.billed ??= []).push(row);
    const match = op.entries.find(e=>e.number===row.number);
    if (match) {
      if (match.month!==row.month || match.amount!==row.amount || match.count!==row.count)
        op.issues.add('Parcela divergente entre extrato e quadro');
      continue;
    }
    op.entries.push(row);
  }
  for (const op of operations.values()) {
    op.entries.sort((a,b)=>a.month.localeCompare(b.month));
    const unknown = op.entries.filter(e=>unknownColumns.has(e));
    if (!unknown.length) continue;
    // O quadro antigo omite o título do IOF. Só reconciliar a série completa com
    // a coluna explícita posterior, juros fechados no quadro e principal amortizado.
    const confirmed = op.entries.filter(e=>e.iof!=null);
    const agreed = !op.issues.size && op.entries.every((e,i)=>e.month===shiftMonth(op.month,i+1)) && unknown.every(e=>{
      const {value,verified}=unknownColumns.get(e);
      return verified && value>0 && confirmed.some(c=>c.number>e.number) &&
        confirmed.every(c=>c.iof===value && c.amount===e.amount);
    });
    const entries = op.entries.map(e=>unknownColumns.has(e) ? {...e,iof:unknownColumns.get(e).value,iofInferred:true} : e);
    if (agreed && installmentPeriods({...op,entries}).length) op.entries=entries;
    else op.issues.add('Coluna sem identificação');
  }
  if (![...invoices.values()].some(inv => inv.due) && !operations.size) {
    for (const month of statementMonths) invoice(month).statement = true;
  }
  return {invoices,fees,operations:[...operations.values()],warnings,credits,statementCharges,ledgers};
}

// O valor em aberto é reconstruído só quando existem vencimento, total e pagamentos.
function revolvingPeriod(op, origin, next) {
  if (op.principal) return {base:op.principal, date:op.date, periods:op.days ? [[op.principal,op.days]] : []};
  if (!origin?.due || !origin.total || !next?.payments.length) return {};
  const payments = [...next.payments].sort((a,b)=>a.date.localeCompare(b.date));
  const date = origin.due;
  const base = origin.total - sum(payments.filter(p=>p.date<=date),'value');
  if (base<=0) return {};
  let balance=base, from=date;
  const periods=[];
  for (const payment of payments) {
    if (payment.date<=date || balance<=0) continue;
    periods.push([balance,(Date.parse(payment.date)-Date.parse(from))/86400000]);
    from=payment.date;
    balance-=payment.value;
  }
  if (balance>0 && next.due) periods.push([balance,(Date.parse(next.due)-Date.parse(from))/86400000]);
  return {base, date, periods};
}

function installmentPeriods(op) {
  const entries = [...op.entries].sort((a,b)=>a.number-b.number);
  if (!entries.length || entries.some((e,i)=>e.number!==i+1 || e.count!==entries.length || e.interest==null || e.iof==null)) return [];
  let balance=op.principal, periods=[];
  for (const e of entries) {
    const amortized=e.amount-e.interest-e.iof;
    if (amortized<=0 || balance<=0) return [];
    periods.push([balance,30]);
    balance-=amortized;
  }
  return Math.abs(balance)<=entries.length ? periods : [];
}

function compareCharges(net, principal, expected) {
  const fineExcess = principal == null ? null : Math.max(0, net.fine - Math.round(principal * .02));
  const rateExcess = expected == null ? null : Math.max(0, net.interest - expected) + fineExcess;
  const capExcess = principal == null ? null : Math.max(0, net.interest + net.late + net.fine - principal);
  return {fineExcess, rateExcess, capExcess};
}

// Distribuir a diferença acumulada evita antecipar o excesso e perder centavos no rateio.
function monthlyAdjustments(entries, invoices, {origin, disputed, principal, expected, criterion, excess}) {
  const byMonth = new Map();
  for (const entry of entries) {
    const charges = byMonth.get(entry.month) ?? blank();
    for (const field of fields) charges[field] += entry[field] ?? 0;
    byMonth.set(entry.month, charges);
  }
  const gross = blank();
  const net = blank();
  let previousAllocation = 0;
  let previousExcess = 0;
  const adjustments = [];
  for (const [month, charges] of byMonth) {
    let allocated = 0;
    for (const field of fields) {
      gross[field] += charges[field];
      const deduction = disputed ? Math.round(gross[field] * disputed / origin.total) : 0;
      net[field] = gross[field] - deduction;
      allocated += deduction;
    }
    const {rateExcess, capExcess} = compareCharges(net, principal, expected);
    // Manter o mesmo critério em todas as parcelas. No empate, usar o teto uma só vez.
    const accrued = criterion === 'rate' ? rateExcess : criterion ? capExcess : 0;
    adjustments.push({
      month, due: invoices.get(month)?.due ?? null,
      allocated: money(allocated - previousAllocation),
      excess: excess == null ? null : money(accrued - previousExcess),
    });
    previousAllocation = allocated;
    previousExcess = accrued;
  }
  return adjustments;
}

export function calculateCardAudit(parsed, selected, rates) {
  const audit = calculateWithCredits(parsed, selected, rates);
  const unnamed = audit.fees.filter(f=>f.review==='unnamed').length;
  const withdrawals = audit.fees.filter(f=>f.review==='withdrawal').length;
  if (unnamed || withdrawals) audit.debitsToCheck = {unnamed, withdrawals};
  const review = pendingInstallmentReview(parsed, audit);
  if (review.length) audit.pendingInstallments = review;
  return audit;
}

function calculateWithCredits(parsed, selected, rates) {
  const base = calculateBase(parsed, selected, rates);
  // A origem de um crédito genérico não é comprovada pela sua descrição.
  // Preserve todos os créditos na base. A variante serve apenas para diagnosticar
  // a dependência dos totais, nunca para decidir a contratação ou a petição.
  const sameValue = new Set(parsed.fees.map(f=>f.amount));
  const unclear = (parsed.credits || []).filter(c=>c.unassigned && !sameValue.has(c.amount));
  if (!unclear.length) return base;
  const remove = new Set(unclear);
  const credits = parsed.credits.filter(c=>!remove.has(c));
  const invoices = new Map(parsed.invoices);
  const keep = new Set(credits.map(c=>c.month));
  for (const month of new Set(unclear.map(c=>c.month))) {
    const inv = invoices.get(month);
    if (inv && !keep.has(month) && !inv.otherCredit && !inv.uncertain) {
      invoices.set(month, {...inv, unassigned:false, credit:Boolean(inv.advanceDiscounts?.length)});
    }
  }
  const variant = calculateBase({...parsed,credits,invoices},selected,rates);
  if (variant.totals.simple >= base.totals.simple && (variant.totals.simple !== base.totals.simple ||
      variant.prepayments.length !== base.prepayments.length)) {
    base.creditReview = {
      rows:unclear.map(c=>({...c,amount:money(c.amount)})),
      fees:variant.fees.filter(f=>f.included), operations:variant.operations,
      totals:variant.totals, prepayments:variant.prepayments
    };
  }
  return base;
}

function calculateBase(parsed, selected, rates) {
  const {invoices,operations,credits=[]} = parsed;
  const warnings = new Set(parsed.warnings);
  const months = [...invoices.keys()].sort();
  const picked = new Set(selected);
  const fees = parsed.fees.map(f=>({...f,selected:picked.has(f.id),included:false}));
  if (picked.size!==fees.filter(f=>f.selected).length) throw new Error('stale_selection');
  const marked = [], labels = new Map();
  for (const fee of fees) {
    if (fee.pending) continue;
    const key = [fee.month,fee.date,normalize(fee.label),fee.amount].join('|');
    if (credits.some(c=>c.month===fee.month || c.amount===fee.amount)) {
      fee.pending='Possível abatimento. Lançamento fora dos totais.';
      continue;
    }
    const prior = labels.get(key);
    if (prior) {
      prior.pending=fee.pending='Possível duplicidade. Apenas uma ocorrência entra nos totais.';
      warnings.add('Lançamentos de mesma data, descrição e valor em '+fee.month+'. Confira possíveis duplicidades.');
      if (prior.selected) continue;
    }
    labels.set(key,fee);
    if (fee.selected) {
      fee.included = true;
      marked.push(fee);
    }
  }
  const missing = [];
  for (let m=months[0]; m<months.at(-1); m=shiftMonth(m,1)) if (!invoices.has(m)) missing.push(m);
  if (missing.length) warnings.add((months.some(m=>invoices.get(m).statement) ? 'Sem extrato identificado em ' : 'Sem fatura identificada em ')+missing.join(', ')+'.');
  const incomplete=months.filter(m=>!invoices.get(m).statement && (!invoices.get(m).due || !invoices.get(m).total));
  if (incomplete.length) warnings.add('Confira vencimento e total da fatura em '+incomplete.join(', ')+'.');
  if (months.some(m=>invoices.get(m).total && sum(marked.filter(f=>f.month===m),'amount')>invoices.get(m).total))
    warnings.add('As cobranças marcadas ultrapassam o total de uma fatura. Confira pagamentos e créditos.');
  if (months.some(m=>operations.filter(o=>o.entries.some(e=>e.month===m)).length>1))
    warnings.add('Operações simultâneas. Confirme se têm a mesma origem antes de alegar duplicidade.');
  const overlap = new Set(operations.filter(o=>o.type==='installment').map(o=>o.month));
  const results = operations.map(op=>{
    const {type,month,entries}=op;
    const origin=invoices.get(month), next=invoices.get(shiftMonth(month,1));
    const revolving=type==='revolving';
    const issues=new Set(op.issues);
    const raw=Object.fromEntries(fields.map(k=>[k,sum(entries,k)]));
    const allocation=marked.filter(f=>f.month===month);
    let {base,date,periods=[]}=revolving ? revolvingPeriod(op,origin,next) :
      {base:op.principal,date:op.date,periods:installmentPeriods(op)};
    if (revolving && overlap.has(month)) {
      if (!raw.interest && !raw.fine && !raw.late) issues.add('Conferir vínculo do IOF com o parcelamento');
      else issues.add('Conciliar rotativo e parcelamento da mesma competência');
      if (!op.principal) base=null;
    }
    if (!base) issues.add('Confirmar valor original');
    if (entries.some(e=>e.interest==null) || !entries.length) issues.add('Juros sem discriminação completa');
    const affected = [origin,...entries.map(e=>invoices.get(e.month))];
    const credit=affected.some(i=>i?.credit || i?.uncertain);
    if (credit) issues.add('Conferir abatimentos ou lançamentos ambíguos');
    const disputed=sum(allocation,'amount');
    const noBase=disputed>0 && (!origin?.total || disputed>origin.total);
    if (noBase) issues.add('Sem base para rateio');
    const share=credit || noBase || !disputed ? 0 : disputed/origin.total;
    const principal=base ? base-Math.round(base*share) : null;
    const net={...raw};
    for(const k of fields) {
      let cumulative=0, prior=0;
      for(const fee of allocation) {
        cumulative+=fee.amount;
        const prorated=share ? Math.round(raw[k]*cumulative/origin.total) : 0;
        fee[k]+=prorated-prior;
        net[k]-=prorated-prior;
        prior=prorated;
      }
    }
    if (base && op.date && op.date.slice(0,7)!==month) issues.add('Conferir data de contratação');
    if (periods.some(([,days])=>days<0 || days>60)) {
      issues.add('Intervalo de pagamento fora do ciclo');
      periods=[];
    }
    const rate=rates[type]?.[month]??null;
    if(!rate) issues.add('Média BCB indisponível');
    if(!periods.length) issues.add(revolving?'Conferir período':'Conciliar parcelas e amortizações');
    const expected=rate && periods.length && principal!=null && !noBase
      ? periods.reduce((s,[balance,days])=>s+Math.round(balance*(1-share)*((1+rate/100)**(days/30)-1)),0) : null;
    const comparison = compareCharges(net, noBase ? null : principal, expected);
    const {fineExcess, rateExcess} = comparison;
    const capExcess = date >= '2024-01-03' && entries.length && entries.every(e => e.interest != null)
      ? comparison.capExcess : null;
    const excess=issues.size ? null : Math.max(capExcess??0,rateExcess??0);
    const criterion=!excess ? null : capExcess===rateExcess ? 'tie' : capExcess===excess ? 'cap' : 'rate';
    return {type,month,date:date ?? null,criterion,original:money(base),deducted:amounts(Object.fromEntries(fields.map(k=>[k,raw[k]-net[k]]))),
      fineExcess:money(fineExcess),principal:money(principal),...amounts(net),rate,expected:money(expected),iofInferred:entries.some(e=>e.iofInferred),
      capExcess:money(capExcess),rateExcess:money(rateExcess),excess:money(excess),pending:[...issues].join('. '),
      adjustments:monthlyAdjustments(entries, invoices, {
        origin, disputed:share ? disputed : 0, principal, expected, criterion, excess,
      }),
      entries:entries.map(e=>({...e,due:invoices.get(e.month)?.due ?? null,...amounts(e),amount:money(e.amount)}))};
  }).sort((a,b)=>a.month.localeCompare(b.month));
  const latest=months.at(-1), last=invoices.get(latest);
  const account=reviewOverdraft(parsed,marked);
  const allocated=fields.reduce((s,k)=>s+sum(marked,k),0)+sum(account,'allocated');
  const byType=type=>results.filter(o=>o.type===type).reduce((total,o)=>total+Math.round((o.excess??0)*100),0);
  const revolving=byType('revolving'), installment=byType('installment');
  const accountExcess=sum(account,'excess');
  const excess=revolving+installment+accountExcess;
  const insurance=sum(marked.filter(f=>/\b(pagam contrato|itau vida|seg|seguros?|prestamista|protecao|protecoes|protegid[ao]|assistencias?|perda(?: e |\/)roubo|perda de renda|acidentes pessoais)\b/.test(normalize(f.label))),'amount');
  const accountIof=sum(account.filter(r=>r.type==='iof'),'allocated');
  const iof=sum(marked,'iof')+accountIof;
  const items=[
    ['Seguros e proteções',insurance],['Tarifas e serviços',sum(marked,'amount')-insurance],
    ['Juros proporcionais',sum(marked,'interest')],['Multa proporcional',sum(marked,'fine')],
    ['Mora proporcional',sum(marked,'late')],['IOF proporcional',iof,true],
    ['Excesso do rotativo',revolving],['Excesso do parcelamento',installment],
    ...(account.length ? [['Encargos da conta proporcionais',sum(account,'allocated')-accountIof],
      ['Excesso do cheque especial',accountExcess]] : [])
  ].map(([label,value,singleOnly=false])=>({label,singleOnly,simple:money(value),double:money(singleOnly ? value : 2*value)}));
  const simple=sum(marked,'amount')+allocated+excess;
  // Na alínea i, somente o IOF é reparado na forma simples nos dois cenários.
  const double=simple*2-iof;
  const moralDamages=simple>0 ? moralDamagesCents : 0;
  const projectedClaim=simple>0 ? money(double+moralDamages) : null;
  const pending=results.some(o=>o.pending);
  const lastFees=sum(marked.filter(f=>f.month===latest),'amount');
  if (pending) warnings.add('Há operações incompletas. Os excessos pendentes não entram na soma. Solicite o demonstrativo de crédito e os comprovantes de pagamento.');
  if (results.some(o=>o.iofInferred)) warnings.add('IOF inferido por conciliação com parcelas identificadas e principal. Confirme no contrato.');
  if (!fees.length && !results.length && !account.length) warnings.add('Nenhum lançamento compatível identificado. Confira a leitura do arquivo.');
  const undisputed=!warnings.size && last?.total>0 && last.total>=lastFees && !last.credit &&
    !results.some(o=>o.entries.some(e=>e.month===latest)&&(o.excess||marked.some(f=>f.month===o.month)))
    ? money(last.total-lastFees) : null;
  const prepayments = reviewPrepayments(parsed, results);
  const audit={items,invoiceCount:months.length,missingMonths:missing,prepayments,invoices:months.map(month=>{
      const inv=invoices.get(month);
      return {month,due:inv.due,total:money(inv.total),credit:!!inv.credit,available:!!(inv.due && inv.total && !inv.uncertain)};
    }),
    fees:fees.map(f=>({...f,amount:money(f.amount),...amounts(f)})),operations:results,warnings:[...warnings],
    totals:{fees:money(sum(marked,'amount')),allocated:money(allocated),excess:money(excess),simple:money(simple),
      double:money(double),iof:money(iof),moralDamages:money(moralDamages),projectedClaim,
      undisputed,claim:undisputed==null ? null : projectedClaim}};
  if (account.length) {
    const rows = account;
    const subtotal = (...types) => money(sum(rows.filter(r => types.includes(r.type)), 'amount'));
    audit.statementCharges = {
      source:rows.every(r=>r.source==='Santander') ? 'Santander' : null,
      rows:rows.map(r=>({...r,amount:money(r.amount),allocated:money(r.allocated),excess:money(r.excess),expected:money(r.expected),limit:money(r.limit),included:r.allocated+r.excess>0})),
      allocated:money(sum(rows,'allocated')),excess:money(accountExcess),iofShare:money(accountIof),
      interest:subtotal('limit','excess','overdue','late'),
      fine:subtotal('fine'),iof:subtotal('iof'),total:money(sum(rows,'amount'))
    };
  }
  return audit;
}
