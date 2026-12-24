// Extratos em português. A classificação usa os campos do documento, não a marca do banco.
const day=86400000;
const iso=n=>new Date(n).toISOString().slice(0,10);
const clean=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/\s+/g,' ').trim();
const datePattern=/^(\d{1,2})[/-](\d{1,2})[/-](20\d\d|\d\d)\b/;
function dateOf(s) {
  const m=datePattern.exec(s);
  if (!m) return;
  const date=[m[3].padStart(4,'20'),m[2].padStart(2,'0'),m[1].padStart(2,'0')].join('-');
  if (Number.isFinite(Date.parse(date)) && iso(Date.parse(date))===date) return date;
}

function periodOf(text) {
  const m=/\b(\d{1,2}\/\d{1,2}(?:\/(?:20)?\d\d)?)\s*(?:a(?:te)?|[-–])\s*(\d{1,2}\/\d{1,2}\/(?:20)?\d\d)\b/i.exec(clean(text));
  if (!m) return;
  const end=dateOf(m[2]);
  if (!end) return;
  const parts=m[1].split('/');
  const year=Number(end.slice(0,4))-Number(+parts[1]>+end.slice(5,7));
  const start=dateOf(parts.length===2 ? m[1]+'/'+year : m[1]);
  if (start && start<=end && Date.parse(end)-Date.parse(start)<=31*day)
    return {key:start+'/'+end,raw:m[0]};
}

const price=/(?:[-−–+]\s*)?(?:R\$\s*)?[-−–]?\s*(?:\d{1,3}(?:\.\d{3})+|\d+),\d\d(?:\s*(?:[DC]|[-−–]))?(?!\w)/gi;
function cents(raw) {
  const s=raw.replace(/R\$|\s/gi,'').replace(/[−–]/g,'-');
  if (!/^[+-]?(?:\d{1,3}(?:\.\d{3})+|\d+),\d\d[DC-]?$/i.test(s)) return;
  if (/[-D]/i.test(s) && /[+C]/i.test(s)) return;
  const value=Number(s.replace(/\D/g,''));
  if (value<=1e11) return /[-D]/i.test(s) ? -value : value;
}

export function accountChargeType(label) {
  const s=clean(label).replace(/[.:-]/g,' ').replace(/\s+/g,' ').trim();
  if (/\b(estorno|devolucao|cancelamento|emprestimo|parcelamento|cartao|rotativo|financiamento|investimento|rendimento|saldo anterior)\b/.test(s)) return;
  const facility=/\b(cheque especial|ch(?:eq)? esp(?:ecial)?|limite|lis|adiantamento a depositante[s]?|conta garantida|saldo devedor|conta corrente|cheq especial|cheque esp)\b/.test(s);
  if (/^(?:iof|imposto operacoes financeiras)\b/.test(s) && (facility || /^iof(?: adicional| diario)?$/.test(s))) return 'iof';
  if (/^multa\b/.test(s) && (facility || /^multa(?: moratoria| por atraso| de mora)?$/.test(s))) return 'fine';
  if (/^(?:juros (?:de )?mora(?:torios)?|mora)\b/.test(s) && (facility || /^(?:juros )?(?:de )?mora(?:torios)?(?: atraso)?$/.test(s))) return 'late';
  if (facility && /^(?:juros|encargos|enc |deb juros|cobranca de juros)/.test(s))
    return /excesso|excedido|adiantamento/.test(s) ? 'excess' : 'limit';
}

function fields(line,separator) {
  return line.split(separator).map(s=>s.trim().replace(/^"|"$/g,'').trim());
}
function columns(line) {
  const sep=[';','\t','|','","'].find(c=>line.includes(c));
  if (!sep) return;
  const cols=fields(line,sep).map(clean);
  const find=re=>cols.findIndex(s=>re.test(s));
  const date=find(/^data\b/), label=find(/^(descricao|historico|lancamento|movimentacao|detalhe|memo)\b/);
  const value=find(/^(valor|movimento|montante)\b/), debit=find(/^(debito|saida)\b/);
  const sign=find(/^(d\/c|tipo|natureza)$/);
  if (date<0 || (label<0 && debit<0 && sign<0) || (value<0 && debit<0)) return;
  return {sep,date,label,value,debit,credit:find(/^(credito|entrada)\b/),balance:find(/^saldo\b/),
    period:find(/^periodo\b/),sign};
}

export const unnamedDebit = 'Débito sem descrição';

// Saque é movimentação de caixa. Só a tarifa explicitamente identificada é serviço.
export function debitReviewKind(label) {
  const key=clean(label).replace(/[.\/_-]+/g,' ').replace(/\s+/g,' ').trim();
  if (/^(?:debito |lancamento )?sem (?:descricao|historico|identificacao)$/.test(key)) return 'unnamed';
  if (/^saque(?: em| no)? terminal (?:do )?(?:banco|bco) ?24 ?(?:h|hs|hr|hrs|horas?)\b/.test(key)) return 'withdrawal';
}

function movement(line,header) {
  if (header && line.includes(header.sep)) {
    const c=fields(line,header.sep);
    const date=dateOf(c[header.date]||''),label=header.label<0 ? '' : c[header.label];
    if (!date || label == null) return;
    const debit=cents(c[header.debit]||''),credit=cents(c[header.credit]||'');
    const amount=debit && credit ? undefined : debit ? -Math.abs(debit) : credit ? Math.abs(credit) :
      cents(c[header.value]||'');
    const sign=clean(c[header.sign]||'');
    const signed=amount==null ? undefined : /^(?:d|debito|saida)$/.test(sign) ? -Math.abs(amount) :
      /^(?:c|credito|entrada)$/.test(sign) ? Math.abs(amount) : amount;
    const empty=/^[-–—.]*$/.test(label);
    if (empty && signed==null) return;
    return {date,label:empty && signed<0 ? unnamedDebit : label,amount:signed,balance:cents(c[header.balance]||''),range:periodOf(c[header.period]||'')};
  }
  const date=dateOf(line);
  if (!date) return;
  const rest=line.replace(datePattern,'').replace(/[;|\t]/g,' ').trim();
  const amounts=[...rest.matchAll(price)];
  if (!amounts.length || amounts.length>2) return;
  const label=rest.slice(0,amounts[0].index).trim();
  const amount=cents(amounts[0][0]);
  if (!label && amount==null) return;
  return {date,label:!label && amount<0 ? unnamedDebit : label,amount,balance:amounts[1] && cents(amounts[1][0])};
}

// Preencher dias sem movimento somente entre saldos conciliados.
// Não extrapolar o último saldo nem atravessar uma divergência.
function reconcile(records) {
  const balances=new Map(), daily=new Map();
  for (const r of records) {
    const current=daily.get(r.date)??{change:0};
    if (r.opening) current.open=r.balance;
    else if (!r.closing) {
      if (r.amount==null) current.unknown=true;
      else current.change+=r.amount;
      current.close=undefined;
    }
    if (!r.opening && r.balance!=null) {
      if (r.closing && current.close!=null && r.balance!==current.close) current.unknown=true;
      current.close=r.balance;
    }
    daily.set(r.date,current);
  }
  let anchor, balance;
  const changes=new Map();
  for (const [date,row] of [...daily].sort(([a],[b])=>a.localeCompare(b))) {
    const now=Date.parse(date);
    if (row.unknown || row.open!=null || (anchor!=null && now-anchor>32*day)) {
      anchor=undefined;
      balance=undefined;
      changes.clear();
    }
    if (row.unknown) continue;
    if (row.open!=null) { anchor=now-day; balance=row.open; }
    if (balance!=null) changes.set(now,row.change);
    if (row.close==null) continue;
    if (balance!=null) {
      let check=balance;
      const pending=[];
      for (let t=anchor+day;t<=now;t+=day) {
        check+=changes.get(t)??0;
        pending.push([iso(t),check]);
      }
      if (check===row.close) for (const [key,value] of pending) balances.set(key,value);
    }
    balances.set(date,row.close);
    anchor=now;
    balance=row.close;
    changes.clear();
  }
  return balances;
}

function contract(text,page) {
  const s=clean(text);
  const limit=/(?:limite (?:do )?(?:cheque especial|contratado|da conta|lis)|cheque especial limite)\s*:?\s*(?:r\$\s*)?([\d.]+,\d\d)/.exec(s);
  const rate=/(?:taxa(?: de juros)?(?: contratada| mensal| do cheque especial)?|juros (?:do )?cheque especial)\s*:?\s*(\d{1,2}(?:[,.]\d{1,2})?)\s*%\s*(?:a\.?\s*m\.?|ao mes|mensal)/.exec(s);
  if (!limit || !rate || !(cents(limit[1])>0)) return;
  const value=pattern=>pattern.exec(s)?.[1];
  const used=value(/dias (?:utilizados|de uso)\s*:?\s*(\d{1,2})\b/);
  const total=value(/total (?:dos |de )?encargos sem iof\s*:?\s*(?:r\$\s*)?([\d.]+,\d\d)/);
  return {page,limit:cents(limit[1]),rate:Math.round(Number(rate[1].replace(',','.'))*100),
    used:used==null?null:+used,total:total==null?null:cents(total),
    free:Number(value(/(\d{1,2}) dias sem juros\b/)??value(/dias (?:sem juros|isentos)\s*:?\s*(\d{1,2})/)??0),
    sameRate:/mesma taxa (?:para|sobre) (?:o )?excesso/.test(s)};
}

export function accountStatement(pages) {
  const text=pages.join('\n');
  if (/Extrato_PF_(?:A\d_)?Inteligente|^\s*(?:resumo da )?fatura\b|total da fatura/im.test(text)) return;
  const datedDebit = /^\s*\d{1,2}[/-]\d{1,2}[/-](?:20)?\d\d(?:[;|\t]+[^;\n]*[;|\t]+\s*[-−–]|[;|\t ]+.*,\d\d\s*D\b)/im.test(text);
  if (!datedDebit && !/(?:^|\n)\s*(?:extrato\b|"?data[";|\t ]+.*(?:saldo|debito|débito|saída|saida|valor|movimento))|\b(?:conta corrente|cheque especial|saldo anterior|saldo do dia|juros (?:do )?(?:lis|limite))\b/i.test(text)) return;
  const records=[], ranges=new Set(), seen=new Set(), contracts=new Map(), sections=[];
  const linesByPage=pages.map(()=>[]);
  const accounts=new Set();
  let header,section;
  for (const [index,page] of pages.entries()) {
    if (seen.has(page)) continue;
    seen.add(page);
    const lines=page.split(/\r?\n/).map(l=>l.trim());
    for (const [i,line] of lines.entries()) {
      if (!line || line.length>600) continue;
      const account=/\bconta(?: corrente)?\s*(?:n[ºo])?\s*[:#]?\s*([\d.-]{3,})/i.exec(line);
      if (account) accounts.add(account[1]);
      if (/^(?:periodo (?:de (?:apuracao|incidencia|juros|encargos)|do cheque especial)|competencia dos juros)/.test(clean(line))) {
        const range=periodOf(line);
        section={period:range?.key,lines:[],page:index+1};
        sections.push(section);
        if (range) ranges.add(range.key);
      }
      if (section) section.lines.push(line);
      const columnsFound=columns(line);
      if (columnsFound) { header=columnsFound; continue; }
      const r=movement(line,header);
      if (!r) continue;
      const label=clean(r.label);
      r.opening=/^saldo (?:anterior|inicial)\b/.test(label);
      r.closing=/^saldo (?:final|do dia|em|contabil|da conta)\b/.test(label);
      if (r.opening || r.closing) r.balance??=r.amount;
      const range=r.range??periodOf(r.label)??(/^(?:per[ií]odo|ref\.?)\s*[:\-]?\s*\d/i.test(lines[i+1]||'') ? periodOf(lines[i+1]) : null);
      if (range) {
        r.period=range.key;
        r.label=r.label.replace(/\s*(?:per[ií]odo|ref\.?)?\s*:?\s*\d{1,2}\/\d{1,2}.*$/i,'').trim();
      }
      r.type=accountChargeType(r.label);
      if (r.type && !r.period && section?.period) r.period=section.period;
      records.push({...r,page:index+1});
    }
  }

  const charges=[], refunds=new Set();
  const facility=/(?:cheque especial|limite (?:da conta|contratado)|\blis\b|conta garantida)/i.test(text);
  const hasCharges=records.some(r=>r.type && r.amount<0 && (facility || ['limit','excess'].includes(r.type)));
  // Extratos sem juros também precisam manter débito, crédito e saldo separados.
  const hasLedgerColumns=header && (header.debit>=0 || header.credit>=0 || header.sign>=0 || header.balance>=0);
  if (!hasCharges && !hasLedgerColumns && !records.some(r=>r.amount<0 &&
      (debitReviewKind(r.label) || /^(?:tarifas? bancarias?|cesta empresarial)\b/.test(clean(r.label))))) return;
  if (accounts.size>1) throw new Error('multiple_cards');
  for (const r of records) {
    if (r.opening || r.closing || !r.amount || !r.label) continue;
    const refund=/\b(estorno|devolucao|reembolso)\b/.test(clean(r.label));
    if (r.amount>0 && (r.type || refund)) refunds.add(r.amount);
    if (r.amount>0 && (!refund || r.type)) continue;
    if (r.type && r.amount<0 && hasCharges) {
      const key=r.period??(ranges.size===1?[...ranges][0]:undefined);
      const period=key && key.slice(11)<=r.date && (facility || ['limit','excess'].includes(r.type)) ? key : undefined;
      charges.push({page:r.page,date:r.date,label:r.label,type:r.type,amount:-r.amount,period});
    } else {
      const value=(Math.abs(r.amount)/100).toFixed(2).replace('.',',');
      linesByPage[r.page-1].push(r.date.split('-').reverse().join('/')+' '+r.label+' R$ '+value);
    }
  }
  const periods=new Set(charges.map(r=>r.period).filter(Boolean));
  if (ranges.size>1) for (const block of sections) {
    if (!block.period || !periods.has(block.period)) continue;
    const terms=contract(block.lines.join(' '),block.page);
    if (contracts.has(block.period)) contracts.set(block.period,null);
    else if (terms) contracts.set(block.period,terms);
  }
  if (periods.size===1 && ranges.size<=1 && (!ranges.size || ranges.has([...periods][0]))) {
    const terms=contract(text,1+pages.findIndex(p=>/taxa|juros (?:do )?cheque especial/i.test(p)));
    if (terms) contracts.set([...periods][0],terms);
  }
  const duplicate=new Set();
  for(const r of charges) {
    const key=[r.date,clean(r.label),r.amount,r.period].join('|');
    if (refunds.has(r.amount) || duplicate.has(key)) r.period=undefined;
    duplicate.add(key);
  }
  const balances=reconcile(records);
  const pf=/\b(?:pessoa f[ií]sica|pf)\b/i.test(text) && !/\b(?:pj|pessoa jur[ií]dica|cnpj)\b/i.test(text);
  return {balances,contracts,charges,pf,linesByPage};
}
