import {buildChargeCalculationSnapshot} from '../charge-calculation.js';

const cents=value=>Math.round(value*100);
const money=value=>value/100;
const total=(rows,key)=>rows.reduce((n,row)=>n+row[key],0);
const day=86400000;

// O demonstrativo é independente dos totais do pedido e do preço da contratação.
export function overdraftComparison(parsed,audit,rates,ipcaRates=[],asOf=new Date().toISOString().slice(0,10)) {
  const groups=new Map();
  let excluded=0;
  for (const row of audit.statementCharges?.rows??[]) {
    if (!['limit','excess'].includes(row.type)) continue;
    const ledger=parsed.ledgers.get(row.file);
    if (!row.rate || !row.period || !ledger || ledger.pf===false) { excluded++; continue; }
    const key=row.file+':'+row.period;
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(row);
  }
  if (!groups.size) return null;
  const rows=[], candidates=[];
  const missing=new Set();
  for (const group of groups.values()) {
    const {file,period,balanceDays}=group[0];
    const ledger=parsed.ledgers.get(file), terms=ledger.contracts.get(period);
    const [start,end]=period.split('/');
    const monthly=new Map();
    let complete=true;
    for(let t=Date.parse(start); t<=Date.parse(end);t+=day) {
      const date=new Date(t).toISOString().slice(0,10),month=date.slice(0,7);
      const balance=ledger.balances.get(date);
      if (!Number.isSafeInteger(balance)) {complete=false;break;}
      monthly.set(month,(monthly.get(month)??0)+Math.max(0,-balance));
    }
    let weighted=0;
    const months=[];
    for(const [month,debt] of monthly) {
      const rate=rates[month];
      if (!(Number.isFinite(rate) && rate>0)) { missing.add(month); complete=false; continue; }
      weighted+=debt*cents(rate);
      months.push({month,rate,debt:money(debt)});
    }
    if (!complete || !terms || [...monthly.values()].reduce((n,v)=>n+v,0)!==balanceDays ||
        !Number.isSafeInteger(weighted) || !Number.isSafeInteger(balanceDays*terms.rate)) {
      excluded+=group.length;
      continue;
    }
    // Mesmo divisor para as duas taxas. Arredondamento só no fechamento do período.
    const contract=Math.round(balanceDays*terms.rate/300000);
    const market=Math.round(weighted/300000);
    const paid=group.reduce((sum,r)=>sum+cents(r.amount),0);
    const difference=paid-market;
    const credited=group.reduce((sum,r)=>sum+cents(r.allocated)+cents(r.excess),0);
    const overlap=Math.min(Math.max(0,difference),credited);
    const additional=Math.max(0,difference-overlap);
    rows.push({file,period,months,rate:terms.rate/100,paid,contract,market,difference,overlap,additional});
    // Distribuir o adicional apenas pelos débitos residuais, nas datas de origem.
    if (additional) {
      let cumulative=0,distributed=0;
      for(const r of group) {
        cumulative+=cents(r.amount)-cents(r.allocated)-cents(r.excess);
        const next=Math.round(cumulative*additional/(paid-credited));
        if (next>distributed) candidates.push({date:r.date,amount:money(next-distributed),answer:'not_recognized'});
        distributed=next;
      }
    }
  }
  rows.sort((a,b)=>a.period.localeCompare(b.period)||a.file-b.file);
  const keys=['paid','contract','market','difference','overlap','additional'];
  const amounts=row=>Object.fromEntries(keys.map(k=>[k,money(row[k])]));
  const totals=amounts(Object.fromEntries(keys.map(k=>[k,total(rows,k)])));
  const result={rows:rows.map(r=>({...r,...amounts(r)})),totals,missing:[...missing].sort(),excluded};
  if (!candidates.length || candidates.some(c=>c.date>asOf)) return result;
  const calc=buildChargeCalculationSnapshot({candidates},{ipcaRates,asOf});
  const correction=calc.correctionAvailable ? calc.monetaryAdjustment : null;
  const simple=cents(totals.additional)+cents(calc.estimatedInterest)+cents(correction??0);
  result.update={asOf,correction,interest:calc.estimatedInterest,simple:money(simple),double:money(simple*2)};
  return result;
}
