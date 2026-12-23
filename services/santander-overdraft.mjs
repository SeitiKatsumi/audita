// Extrato PF Santander. Valores internos em centavos, datas em UTC.
const day = 86400000;
const iso = n => new Date(n).toISOString().slice(0,10);
const cents = s => Number(s.replace(/[.,-]/g,'')) * (s.endsWith('-') ? -1 : 1);
const months = 'janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro'.split(' ');
const stamp = s => s.split('/').reverse().join('-');
const valid = s => Number.isFinite(Date.parse(s)) && iso(Date.parse(s))===s;

export function statementLedger(pages) {
  const balances=new Map(), contracts=new Map(), conflicts=new Set();
  let current;
  const seen=new Set();
  for (const [i,page] of pages.entries()) {
    if (!/Extrato_PF_(?:A\d_)?Inteligente/i.test(page)) { current=null; continue; }
    const text=page.replace(/\s+/g,' ');
    const summary=/Resumo\s*-\s*([a-zç]+)\/(20\d{2})/i.exec(text);
    if (summary) {
      const month=months.indexOf(summary[1].toLowerCase());
      current=month<0 ? null : {start:Date.UTC(+summary[2],month,1),end:Date.UTC(+summary[2],month+1,0),rows:[]};
    }
    if (!current || seen.has(page)) continue;
    seen.add(page);
    for (const [,date,value] of text.matchAll(/SALDO EM (\d\d\/\d\d) ([\d.]+,\d\d-?)/g)) {
      const short=n=>iso(n).slice(5).split('-').reverse().join('/');
      if (date===short(current.start-day)) current.open=cents(value);
      if (date===short(current.end)) current.close=cents(value);
    }
    const table=text.split(/Saldo Disponível\s*\(=\)/i)[1];
    if (table && /ContaMax/i.test(text)) {
      let rest=table.trim();
      while (rest) {
        const entry=/^(\d\d) ([\d.]+,\d\d-?)(?: [\d.]+,\d\d-?){6}(?: |$)/.exec(rest);
        if (!entry) break;
        current.rows.push([+entry[1],cents(entry[2])]);
        rest=rest.slice(entry[0].length);
      }
      if (/^\d\d /.test(rest)) current.invalid=true;
      if (/\* Valores/i.test(rest)) {
        const {start,end,open,close,rows,invalid}=current;
        const days=1+(end-start)/day;
        if (!invalid && Number.isSafeInteger(open) && rows.length && rows.at(-1)[1]===close &&
            rows.every(([d,v],j)=>d>(rows[j-1]?.[0]??0) && d<=days && Number.isSafeInteger(v))) {
          let balance=open;
          const changes=new Map(rows);
          for (let d=1;d<=days;d++) {
            const date=iso(start+(d-1)*day);
            balance=changes.get(d)??balance;
            if (balances.has(date) && balances.get(date)!==balance) conflicts.add(date);
            balances.set(date,balance);
          }
        }
      }
    }
    const terms=/Juros Período³ \(R\$\) ([\d.]+,\d\d) \d\d\/\d\d\/\d\d \d\d\s*(\d\d\/\d\d\/20\d\d) a (\d\d\/\d\d\/20\d\d) (\d{1,2},\d\d)\s*(\d\d)\s*(\d\d) [\d.]+,\d\d\s*([\d.]+,\d\d)/i.exec(text);
    if (terms) {
      const [,limit,start,end,rate,free,used,total]=terms;
      const key=stamp(start)+'/'+stamp(end);
      const contract={limit:cents(limit),rate:cents(rate),free:+free,used:+used,total:cents(total),
        sameRate:/também sobre o valor excedido/i.test(text),page:i+1};
      if (contracts.has(key)) contracts.set(key,null);
      else contracts.set(key,contract);
    }
  }
  for (const date of conflicts) balances.delete(date);
  return {balances,contracts};
}

export function chargePeriod(range,date) {
  const m=/^(\d\d)\/(\d\d) A (\d\d)\/(\d\d)\/(?:20)?(\d\d)$/.exec(range);
  if (!m) return;
  const end='20'+m[5]+'-'+m[4]+'-'+m[3];
  const start=(2000+Number(m[5])-Number(m[2]>m[4]))+'-'+m[2]+'-'+m[1];
  if (valid(start) && valid(end) && start<=end && end<=date && Date.parse(end)-Date.parse(start)<=31*day)
    return start+'/'+end;
}
