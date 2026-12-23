import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } from "pdf-lib";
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

export async function readCardPages(buffer) {
  const source = await repairMissingLigature(buffer).catch(() => buffer);
  const pages = [];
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
      pages[page.pageNumber - 1] = text;
      return "";
    }
  });
  return Array.from({ length: numpages }, (_, i) => pages[i] || "");
}
