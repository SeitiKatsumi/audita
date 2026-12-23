import { parseCardStatements, calculateCardAudit } from "../services/card-audit.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { PDFDocument, PDFName } from "pdf-lib";
import { readCardPages } from "../services/card-pdf-text.mjs";

test("a leitura realinha o mapa incompleto sem alterar o PDF original nem as páginas seguintes", async () => {
  const doc = await PDFDocument.create();
  const ctx = doc.context;
  const page = doc.addPage();
  const widths = [364, 569, 808, 225, 294, 575, 572, 509, 608, 593, 258, 588, 557, 230, 612];
  const map = ctx.register(ctx.flateStream(`begincmap
1 begincodespacerange
<0000> <ffff>
endcodespacerange
1 beginbfrange
<0000> <000d> [<0000> <0045> <006d> <0069> <0074> <0064> <006f> <0052> <0024> <0020> <0032> <0033> <002c> <0030>]
endbfrange
endcmap`));
  const child = ctx.register(ctx.obj({ Type: "Font", Subtype: "CIDFontType2", BaseFont: "Test", W: [0, widths],
    FontDescriptor: {Type: "FontDescriptor", FontName: "Test", Flags: 4, FontBBox: [0,0,1000,1000], Ascent: 800, Descent: -200 } }));
  const font = ctx.register(ctx.obj({ Type: "Font", Subtype: "Type0", BaseFont: "Test", Encoding: "Identity-H",
    DescendantFonts: [child], ToUnicode: map }));
  page.node.set(PDFName.of("Resources"), ctx.obj({ Font: { F3: font } }));
  page.node.set(PDFName.of("Contents"), ctx.register(ctx.flateStream(
    "BT /F3 12 Tf 10 200 Td <00070002000a00080009000a000b000c000d000e000e> Tj ET"
  )));
  doc.addPage();
  doc.addPage().drawText("01/02Tarifa de testeR$ 25,90\nOutra linha");
  const bytes = Buffer.from(await doc.save());
  const original = Buffer.from(bytes);
  assert.deepEqual(await readCardPages(bytes), ["fim R$ 23,00", "", "01/02Tarifa de testeR$ 25,90\nOutra linha"]);
  assert.deepEqual(bytes, original);
});

test("separa a competência do SCP do valor na coluna seguinte e ignora compras e avisos", async () => {
  const doc = await PDFDocument.create();
  doc.addPage().drawText("Vencimento: 10/04/2025");
  const page = doc.addPage();
  page.drawText("Seguro Prestamista 1,25% | Tarifa de saque R$ 12,00", {x:30,y:700,size:9});
  for (const [y, label, value] of [[620,"SCP COMPLETO     -MAR/25","18,90"],[600,"LOJA TESTE","34,50"]]) {
    page.drawText("15/03", {x:30,y,size:8});
    page.drawText(label, {x:60,y,size:8});
    page.drawText(value, {x:215,y,size:8});
  }
  const pages = await readCardPages(Buffer.from(await doc.save()));
  const parsed = parseCardStatements([pages]);
  assert.deepEqual(parsed.fees.map(f=>[f.date,f.label,f.page,f.amount]), [["2025-03-15","SCP COMPLETO -MAR/25",2,1890]]);
  assert.equal(calculateCardAudit(parsed,parsed.fees.map(f=>f.id),{}).totals.simple,18.9);
});
