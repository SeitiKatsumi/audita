import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } from "pdf-lib";
import { accountStatement, unnamedDebit } from "./account-statement.mjs";
import { statementChargeType, isCardFee } from "./card-audit.mjs";
import pdf from "pdf-parse/lib/pdf-parse.js";

// Algumas faturas antigas do Mercado Pago omitem o glifo "fi" no ToUnicode.
// Os códigos seguintes (inclusive dígitos) ficam deslocados em uma posição.
// Corrija só a cópia de leitura, com as métricas e o mapa dessa fonte.
async function repairMissingLigature(buffer) {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const name = PDFName.of;
  let repaired = false;
  for (const [, font] of doc.context.enumerateIndirectObjects()) {
    if (!(font instanceof PDFDict) || font.get(name("Subtype")) !== name("Type0")) continue;
    const descendant = font.lookupMaybe(name("DescendantFonts"), PDFArray)?.lookupMaybe(0, PDFDict);
    const widths = descendant?.lookupMaybe(name("W"), PDFArray);
    if (widths?.size() !== 2 || widths.get(0)?.toString() !== "0") continue;
    const values = widths.lookupMaybe(1, PDFArray)?.asArray().map(Number);
    if (values?.slice(0, 7).join() !== "364,569,808,225,294,575,572") continue;
    const index = values.indexOf(509);
    if (index < 0 || index !== values.lastIndexOf(509)) continue;

    const map = font.lookupMaybe(name("ToUnicode"), PDFRawStream);
    if (!map) continue;
    const text = Buffer.from(decodePDFRawStream(map).decode()).toString("latin1");
    const range = /<0000>\s*<([\da-f]{4})>\s*\[([\s\da-f<>]+)\]/i.exec(text);
    if (!range || parseInt(range[1], 16) !== values.length - 2) continue;
    const chars = range[2].trim().split(/\s+/);
    if (chars.length !== values.length - 1 || !chars.every(c => /^<[\da-f]{4}>$/i.test(c))) continue;
    chars.splice(index, 0, "<00660069>");
    const end = (chars.length - 1).toString(16).padStart(4, "0");
    const fixed = text.replace(range[0], `<0000> <${end}> [${chars.join(" ")}]`);
    font.set(name("ToUnicode"), doc.context.register(doc.context.flateStream(fixed)));
    repaired = true;
  }
  return repaired ? Buffer.from(await doc.save({ useObjectStreams: false })) : buffer;
}

// O extrato PF do Santander repete a data apenas quando muda o dia.
// A coluna Movimento traz o sinal à direita e pode terminar antes do saldo.
function santanderFees(items, text, state) {
  const summary = /Resumo\s*-\s*([a-zç]+)\/(20\d{2})/i.exec(text);
  if (summary) {
    state.day = null;
    state.year = summary[2];
    state.month = "janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro"
      .split(" ").indexOf(summary[1].toLowerCase()) + 1;
  }
  const movement = items.find(i => /^Movimento\s*\(R\$\)$/i.test(i.str.trim()));
  const header = movement && items.filter(i => Math.abs(i.transform[5]-movement.transform[5]) < 1);
  const column = pattern => header?.find(i => pattern.test(i.str.trim()))?.transform[4];
  const day = column(/^Data$/i), label = column(/^Descri/i), doc = column(/Documento/i);
  const amount = movement?.transform[4], balance = column(/^Saldo\s*\(R\$\)$/i);
  if (!state.month || !(day < label && label < doc && doc < amount && amount < balance)) {
    state.day = null;
    return [];
  }
  const rows = new Map();
  for (const {str,transform:[,,,,x,y]} of items) {
    if (y >= movement.transform[5] || !str.trim()) continue;
    const key = [Math.round(y), Math.round(y)-1, Math.round(y)+1].find(k=>rows.has(k)) ?? Math.round(y);
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key).push({x,s:str.trim()});
  }
  const lines = [...rows].sort(([a],[b])=>b-a).map(([,cells])=>{
    cells.sort((a,b)=>a.x-b.x);
    const read = (start,end,sep=" ")=>cells.filter(c=>c.x>=start-2 && c.x<end-2).map(c=>c.s).join(sep);
    return {date:read(day,(day+label)/2), name:read((day+label)/2,doc), value:read(amount,balance,"")};
  });
  const fees = [];
  for (const [i,row] of lines.entries()) {
    if (row.date) {
      const stamp = /^\d{2}\/\d{2}(?=\s|$)/.exec(row.date);
      if (!stamp) { state.day = null; continue; }
      state.day = Number(stamp[0].slice(3)) === state.month ? stamp[0] : null;
    }
    if (!state.day) continue;
    const charge = statementChargeType(row.name);
    const name = row.name || unnamedDebit;
    if (!charge && !isCardFee(name) && !/^ESTORNO /i.test(name)) continue;
    const debit = /^([\d.]+,\d{2})-$/.exec(row.value);
    const reversal = /^ESTORNO /i.test(name) && isCardFee(name.replace(/^ESTORNO +/i,'')) && /^[\d.]+,\d{2}$/.test(row.value);
    if (!debit && !reversal) continue;
    const next = lines[i+1];
    const period = !charge && next && !next.date && !next.value && /^[A-ZÇ]+ *\/ *20\d{2}$/i.test(next.name) ? " "+next.name : "";
    // Marcar apenas débitos validados na coluna Movimento, nunca o texto bruto.
    const range = charge && next && !next.date && !next.value &&
      /^PER[IÍ]ODO:\s*(\d\d\/\d\d A \d\d\/\d\d\/(?:20)?\d\d)$/i.exec(next.name);
    fees.push((charge ? "DEBITO_CONTA "+(range ? range[1]+" " : "") : "")+state.day+"/"+state.year+" "+name+period+" R$ "+(debit ? debit[1] : row.value));
  }
  return fees;
}


// Cabeçalhos de extratos com colunas independentes. Conservar as células
// vazias impede que um crédito ou o saldo migre para a coluna de débito.
function accountTable(items) {
  const rows=new Map();
  for(const {str,transform:[,,,,x,y]} of items) {
    if (!str.trim()) continue;
    const key=Math.round(y);
    if (!rows.has(key)) rows.set(key,[]);
    rows.get(key).push({x,text:str.trim()});
  }
  const lines=[];
  let columns,found=false;
  for(const [,row] of [...rows].sort(([a],[b])=>b-a)) {
    row.sort((a,b)=>a.x-b.x);
    const has=re=>row.some(c=>re.test(c.text));
    if (has(/^data\b/i) && has(/^(descri|hist[oó]rico|lan[cç]amento)/i) &&
        (has(/^(d[eé]bito|sa[ií]da)/i) || (has(/^(valor|movimento)/i) && has(/^(saldo|d\/c|tipo|natureza)\b/i)))) {
      columns=row;
      found=true;
    }
    if (columns && (columns===row || /^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}\b/.test(row[0].text))) {
      const cells=columns.map(()=>'');
      for(const cell of row) {
        const index=Math.max(0,columns.findLastIndex(col=>col.x<=cell.x+4));
        cells[index]=(cells[index]+' '+cell.text).trim();
      }
      lines.push(cells.join('\t'));
    } else lines.push(row.map(c=>c.text).join(' '));
  }
  return found ? lines.join('\n') : null;
}

export async function readCardPages(buffer) {
  const source = await repairMissingLigature(buffer).catch(() => buffer);
  const pages = [];
  const statement = {}, tables = [];
  const { numpages } = await pdf(new Uint8Array(source), {
    async pagerender(page) {
      const { items } = await page.getTextContent();
      let text = "", y, right;
      for (const item of items) {
        if (y !== undefined && item.transform[5] !== y) text += "\n";
        // O PDF pode posicionar o valor em outra coluna sem um espaço no texto.
        else if (item.transform[4] - right > Math.max(2, item.height * 0.35) &&
                 /\S$/.test(text) && /^(?:R\$\s*)?[-−–]?[\d.]+,\d{2}(?:\s*(?:D|C|CR|-))?\s*$/i.test(item.str)) {
          text += " ";
        }
        right = item.transform[4] + item.width;
        y = item.transform[5];
        text += item.str;
      }
      if (/Extrato_PF_(?:A\d_)?Inteligente/i.test(text)) {
        if (statement.page !== page.pageNumber-1) statement.month = null;
        statement.page = page.pageNumber;
        const fees = santanderFees(items, text, statement);
        if (fees.length) text += "\n"+fees.join("\n");
      }
      else if (/saldo|d[eé]bito|sa[ií]da|d\/c/i.test(text) && /hist[oó]rico|descri[cç]|lan[cç]amento/i.test(text)) {
        tables[page.pageNumber-1]=accountTable(items);
      }
      pages[page.pageNumber - 1] = text;
      return "";
    }
  });
  const original=Array.from({ length: numpages }, (_, i) => pages[i] || "");
  if (tables.some(Boolean)) {
    const structured=original.map((text,i)=>tables[i] || text);
    if (accountStatement(structured)) return structured;
  }
  return original;
}
