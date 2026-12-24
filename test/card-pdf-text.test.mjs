import { parseCardStatements, calculateCardAudit } from "../services/card-audit.mjs";
import { cardSheet } from "../services/compact-audit.mjs";
import { simulateCardAdjustment } from '../services/card-adjustment.mjs';
import { reviewOverdraft } from '../services/overdraft.mjs';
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

test("extrato PF do Santander usa movimento, competência e data da página anterior, sem somar saldos",async()=>{
  const doc=await PDFDocument.create();
  function sheet(summary) {
    const page=doc.addPage();
    const write=(x,y,text)=>page.drawText(text,{x,y,size:8});
    write(30,790,"Extrato_PF_A1_Inteligente");
    if(summary) write(30,760,summary);
    for(const [x,t] of [[30,"Data"],[60,"Descrição"],[230,"Nº Documento"],[300,"Movimento (R$)"],[410,"Saldo (R$)"]]) write(x,700,t);
    return write;
  }
  let draw=sheet("Resumo - março/2025");
  draw(30,680,"10/03    DEPOSITO");
  draw(52,660,"    TARIFA MENSALIDADE PACOTE SERVICOS");
  draw(60,651,"JANEIRO / 2025");
  draw(325,660,"15,90");
  draw(346,660,"-");
  draw(418,660,"999,00-");
  draw=sheet();
  draw(60,680,"TARIFA MENSALIDADE PACOTE SERVICOS");
  draw(60,671,"FEVEREIRO / 2025");
  draw(325,680,"15,90-");
  draw(30,640,"11/03");
  draw(60,640,"TARIFA TESTE");
  draw(325,640,"99,00");
  draw(418,640,"120,00-");
  for(const [i,label] of ['JUROS SALDO UTILIZ ATE LIMITE','JUROS SALDO UTILIZ PERIODO EXCESSO',
    'JUROS DE MORA - ATRASO','MULTA MORATORIA - ATRASO','IOF IMPOSTO OPERACOES FINANCEIRAS',
    'IOF ADICIONAL - AUTOMATICO','JUROS SOBRE CONTRATO VENCIDO'].entries()){
    const y=620-i*20;
    draw(60,y,label);
    draw(325,y,(i+1)+',00-');
    draw(418,y,'999,00-');
  }
  draw(60,460,'JUROS DE MORA - ATRASO');
  draw(325,460,'30,00');
  draw=sheet("Resumo - abril/2025");
  draw(60,680,"TARIFA SEM DATA");
  draw(325,680,"8,90-");
  const pages=await readCardPages(Buffer.from(await doc.save()));
  const parsed=parseCardStatements([pages]);
  assert.deepEqual(parsed.fees.map(f=>[f.page,f.date,f.amount]),[[1,"2025-03-10",1590],[2,"2025-03-10",1590]]);
  const audit=calculateCardAudit(parsed,parsed.fees.map(f=>f.id),{});
  assert.equal(audit.totals.simple,31.8);
  const {rows,...totals}=audit.statementCharges;
  assert.equal(rows.length,7);
  assert.ok(rows.every(r=>r.date==='2025-03-11' && r.page===2));
  assert.deepEqual(totals,{source:'Santander',interest:13,fine:4,iof:11,total:28,allocated:0,excess:0,iofShare:0});
  audit.adjustment={asOf:'2025-04-09',estimatedInterest:0.32,monetaryAdjustment:2,
    items:audit.fees.map(f=>({...f,interest:0.16,correction:1}))};
  const html=cardSheet(audit);
  assert.match(html,/JUROS SALDO UTILIZ PERIODO EXCESSO/);
  assert.match(html,/7 débitos de encargos, no total de R\$ 28,00/);
  assert.match(html,/originais, os juros somam R\$ 0,32.*corrigidos pelo IPCA, somam R\$ 0,34/);
});

function overdraftFixture({gap=false, free=0,rate='5,00',fee=20,contract=true}={}) {
  const pages=[
    'Extrato_PF_A1_Inteligente\nResumo - abril/2025\nSALDO EM 31/03 0,00\n'+
    '01/04/2025 TARIFA MENSALIDADE PACOTE SERVICOS R$ '+fee+',00\nSALDO EM 30/04 100,00-\n'+
    'Saldos por Período DiaSaldo de ContaMax Saldo Disponível (=) 01 100,00- 0,00 0,00 0,00 0,00 0,00 100,00- '+(gap?'':'* Valores'),
    'Extrato_PF_A1_Inteligente\nResumo - maio/2025\n'+
    ['JUROS SALDO UTILIZ ATE LIMITE R$ 7,00','JUROS DE MORA - ATRASO R$ 1,00',
      'MULTA MORATORIA - ATRASO R$ 2,00','IOF ADICIONAL - AUTOMATICO R$ 1,00']
      .map(s=>'DEBITO_CONTA 01/04 A 30/04/25 02/05/2025 '+s).join('\n')+
    (contract?'\nJuros Período³ (R$) 90,00 19/06/25 0101/04/2025 a 30/04/2025 '+rate+' '+String(free).padStart(2,'0')+' 30 0,00 10,00 também sobre o valor excedido':'')
  ];
  const parsed=parseCardStatements([[...pages,pages[1]]]);
  return calculateCardAudit(parsed,parsed.fees.map(f=>f.id),{});
}

test('Santander reconcilia saldo-dia, mora, multa, excesso líquido e IOF simples sem duplicar páginas',()=>{
  const audit=overdraftFixture();
  const c=audit.statementCharges;
  assert.equal(c.rows.length,4);
  assert.deepEqual(c.rows.map(r=>r.allocated),[1.4,1,2,0.2]);
  assert.equal(c.rows[0].expected,4);
  assert.equal(c.excess,1.6);
  assert.equal(audit.totals.simple,26.2);
  assert.equal(audit.totals.double,52.2);
  audit.adjustment=simulateCardAdjustment(audit,[{data:'01/04/2025',valor:'1'},{data:'01/05/2025',valor:'1'}],'2025-05-31');
  assert.equal(audit.adjustment.items.length,5);
  assert.equal(audit.adjustment.items[1].date,'2025-05-02');
  assert.ok(audit.adjustment.items[1].correction>0 && audit.adjustment.items[1].interest>0);
  assert.match(cardSheet(audit),/base adicional é de R\$ 6,20.*R\$ 12,20/);
});

test('Santander não presume saldos ausentes e respeita a isenção',()=>{
  const gap=overdraftFixture({gap:true});
  assert.equal(gap.totals.simple,20);
  assert.equal(gap.statementCharges.excess,0);
  const missing=overdraftFixture({contract:false});
  assert.equal(missing.statementCharges.excess,0);
  assert.equal(missing.statementCharges.allocated,1.6);
  const free=overdraftFixture({free:30});
  assert.equal(free.statementCharges.rows[0].allocated,7);
  assert.equal(free.statementCharges.excess,0);
  assert.equal(overdraftFixture({rate:'12,00'}).statementCharges.excess,0);
  assert.equal(overdraftFixture({fee:100}).statementCharges.rows[0].allocated,7);
});

test('teto do cheque especial PF só em períodos integralmente abrangidos, sem misturar arquivos',()=>{
  for(const year of [2019,2025]){
    const period=year+'-04-01/'+year+'-04-30';
    const balances=new Map(Array.from({length:30},(_,i)=>[year+'-04-'+String(i+1).padStart(2,'0'),-10000]));
    const contracts=new Map([[period,{limit:20000,used:30,free:0,rate:1000,total:1000}]]);
    const parsed={ledgers:new Map([[1,{balances,contracts}]]),statementCharges:[{period,file:1,amount:1000,type:'limit'}]};
    const [r]=reviewOverdraft(parsed,[{file:2,date:year+'-04-01',amount:10000}]);
    assert.equal(r.allocated,0);
    assert.equal(r.excess,year===2019 ? 0 : 200);
  }
});

test('Santander PF conta resumos sem tarifa, ignora duplicatas e preserva lacunas reais',()=>{
  const jan='Extrato_PF_Inteligente - 03/02/2025\nResumo - janeiro/2025\n02/01/2025 Tarifa mensal R$ 12,00';
  const feb='Extrato_PF_A4_Inteligente\nResumo - fevereiro/2025\nSaldo em 28/02';
  const mar='Extrato_PF_A4_Inteligente\nResumo - março/2025';
  const run=files=>{
    const p=parseCardStatements(files);
    return calculateCardAudit(p,p.fees.map(f=>f.id),{});
  };
  const full=run([[jan,feb,feb,mar]]);
  assert.deepEqual(full.invoices.map(i=>i.month),['2025-01','2025-02','2025-03']);
  assert.deepEqual(full.missingMonths,[]);
  assert.equal(full.totals.simple,12);
  assert.ok(!full.warnings.some(w=>w.includes('vencimento e total')));
  assert.deepEqual(run([[jan],[mar]]).missingMonths,['2025-02']);
  assert.deepEqual(run([['Vencimento: 05/01/2025'],[feb],['Vencimento: 05/03/2025']]).missingMonths,['2025-02']);
});

test('Santander PF identifica as quatro rubricas apenas na coluna Movimento',async()=>{
  const doc=await PDFDocument.create();
  const page=doc.addPage();
  const write=(x,y,text)=>page.drawText(text,{x,y,size:8});
  write(30,790,'Extrato_PF_A1_Inteligente');
  write(30,760,'Resumo - março/2025');
  for(const [x,t] of [[30,'Data'],[60,'Descrição'],[230,'Nº Documento'],[300,'Movimento (R$)'],[410,'Saldo (R$)']]) write(x,700,t);
  for(const [i,label] of ['TARIFAS BANCÁRIAS','CESTA EMPRESARIAL','','SAQUE TERMINAL BANCO 24 HRS',''].entries()){
    const y=680-i*20;
    if (!i) write(30,y,'10/03');
    if (label) write(60,y,label);
    write(230,y,'001234');
    write(325,y,i===4?'200,00':'15,90-');
    write(418,y,'999,00-');
  }
  const pages=await readCardPages(Buffer.from(await doc.save()));
  const parsed=parseCardStatements([pages]);
  assert.deepEqual(parsed.fees.map(f=>f.label),['TARIFAS BANCÁRIAS','CESTA EMPRESARIAL','Débito sem descrição','SAQUE TERMINAL BANCO 24 HRS']);
  assert.equal(calculateCardAudit(parsed,parsed.fees.map(f=>f.id),{}).totals.simple,31.8);
});
