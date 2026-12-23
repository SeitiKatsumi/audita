// Motor comum de conta corrente. Valores em centavos e datas em UTC.
const day=86400000;
const iso=n=>new Date(n).toISOString().slice(0,10);

// Reconstruir o saldo sem as tarifas contestadas da mesma conta. Uma lacuna
// ou a liquidação do saldo devedor interrompe o transporte para o dia seguinte.
function exposure(ledger,fees) {
  const byDate=new Map();
  for (const f of fees) byDate.set(f.date,(byDate.get(f.date)||0)+f.amount);
  const days=new Map();
  let carried=0, previous;
  for (const date of [...ledger.balances.keys()].sort()) {
    const now=Date.parse(date);
    if (now-previous!==day) carried=0;
    const debt=Math.max(0,-ledger.balances.get(date));
    carried=Math.min(debt,carried+(byDate.get(date)||0));
    days.set(date,{debt,net:debt-carried});
    previous=now;
  }
  return days;
}

export function reviewOverdraft(parsed,fees) {
  const rows=(parsed.statementCharges??[]).map(r=>({...r,allocated:0,excess:0}));
  const groups=new Map(), histories=new Map();
  for (const r of rows) {
    if (!r.period) continue;
    const key=r.file+':'+r.period;
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(r);
  }
  for (const group of groups.values()) {
    const {file,period}=group[0], ledger=parsed.ledgers?.get(file);
    if (!ledger) continue;
    if (!histories.has(file)) histories.set(file,exposure(ledger,fees.filter(f=>f.file===file)));
    const history=histories.get(file), terms=ledger.contracts.get(period);
    const [start,end]=period.split('/');
    let gross=0,net=0,over=0,overNet=0,peak=0,peakNet=0,used=0,usedNet=0,complete=true;
    for (let t=Date.parse(start);t<=Date.parse(end);t+=day) {
      const entry=history.get(iso(t));
      if (!entry) { complete=false; break; }
      gross+=entry.debt;
      net+=entry.net;
      if (entry.debt) used++;
      if (entry.net) usedNet++;
      if (terms) {
        // Mora sobre o saldo nos dias em excesso. Multa sobre o maior saldo
        // em excesso do período, sem acumular multas diárias.
        if (entry.debt>terms.limit) { over+=entry.debt; peak=Math.max(peak,entry.debt); }
        if (entry.net>terms.limit) { overNet+=entry.net; peakNet=Math.max(peakNet,entry.net); }
      }
    }
    if (!complete || !gross || !Number.isSafeInteger(gross)) continue;
    const interest=group.filter(r=>['limit','excess'].includes(r.type));
    const charged=interest.reduce((n,r)=>n+r.amount,0);
    const reconciled=terms && (terms.used==null || terms.used===used) && terms.rate>0 &&
      (terms.total==null || terms.total===group.reduce((n,r)=>n+(r.type==='iof'?0:r.amount),0));
    const comparable=reconciled && (!over || terms.sameRate) && Number.isSafeInteger(net*terms.rate);
    // Cheque especial PF, Resolução CMN 4.765. Não estender o teto
    // ao adiantamento acima do limite nem a períodos anteriores.
    const rate=comparable && ledger.pf!==false && start>='2020-01-06' && !over ? Math.min(800,terms.rate) : terms?.rate;
    // Juros simples pró-rata, divisor 30. Comparar só o saldo remanescente
    // para que o excesso não contenha a parte já atribuída às tarifas.
    const free=reconciled && !overNet && usedNet<=terms.free;
    const residual=free ? 0 : Math.round(charged*net/gross);
    const expected=comparable ? Math.round(net*rate/300000) : null;
    const excess=comparable ? Math.max(0,residual-expected) : 0;
    let cumulative=0, attributed=0, extra=0;
    for (const r of group) {
      r.balanceDays=gross;
      if (terms) r.limit=terms.limit;
      r.removedDays=gross-net;
      if (interest.includes(r)) {
        cumulative+=r.amount;
        const next=Math.round(cumulative*(charged-residual)/charged);
        r.allocated=next-attributed;
        attributed=next;
        const share=Math.round((cumulative-attributed)*excess/(residual||1));
        r.excess=share-extra;
        extra=share;
        if (comparable) Object.assign(r,{rate:rate/100,contractPage:terms.page,expected});
      } else if (r.type==='iof') {
        r.allocated=Math.round(r.amount*(gross-net)/gross);
      } else if (['late','fine'].includes(r.type) && reconciled && over>0) {
        const share=r.type==='fine' ? (peak-peakNet)/peak : (over-overNet)/over;
        r.allocated=Math.round(r.amount*share);
      }
    }
  }
  return rows;
}
