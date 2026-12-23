import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import { parseCardStatements,calculateCardAudit } from '../services/card-audit.mjs';
import { cardSheet } from '../services/compact-audit.mjs';
import { readCardPages } from '../services/card-pdf-text.mjs';
import { createItauRefundService } from '../services/itau-refund.service.mjs';

const sample=`Extrato Banco Modelo - conta corrente PF
Período de apuração: 01/04/2025 a 30/04/2025
Limite do cheque especial: R$ 90,00
Taxa contratada: 5,00% a.m.
Mesma taxa sobre o excesso
01/04/2025 Saldo anterior -80,00
01/04/2025 Tarifa pacote -20,00 -100,00
30/04/2025 Saldo do dia 100,00 D
02/05/2025 Juros cheque especial 7,00 D
02/05/2025 Juros de mora -1,00
02/05/2025 Multa moratória -2,00
02/05/2025 IOF cheque especial -1,00`;
function review(...files) {
  const parsed=parseCardStatements(files.map(s=>Array.isArray(s)?s:[s]));
  return calculateCardAudit(parsed,parsed.fees.map(f=>f.id),{});
}

test('mesma memória e mesmo cálculo independentemente do nome do banco',()=>{
  for (const name of ['Itaú','Bradesco','Banco do Brasil','Caixa','Inter','Banco sem cadastro']) {
    const audit=review(sample.replace('Banco Modelo',name));
    assert.equal(audit.totals.simple,26.2);
    assert.equal(audit.totals.double,52.2);
    assert.equal(audit.statementCharges.iofShare,0.2);
    assert.equal(audit.statementCharges.excess,1.6);
    assert.equal(audit.operations.length,0);
    const html=cardSheet(audit);
    assert.match(html,/Recálculo dos encargos da conta por período/);
    assert.doesNotMatch(html,/Santander/);
  }
});

test('concilia CSV com colunas de débito e crédito, saldo D e período por linha',()=>{
  const csv=`Data;Histórico;Débito;Crédito;Saldo;Período
01/04/2025;TARIFA BANCÁRIA;20,00;;100,00 D;
30/04/2025;SALDO FINAL;;;100,00 D;
02/05/2025;JUROS LIS;7,00;;107,00 D;01/04 a 30/04/25
02/05/2025;Crédito em conta;;100,00;7,00 D;`;
  const a=review(csv);
  assert.equal(a.statementCharges.rows.length,1);
  assert.equal(a.statementCharges.allocated,1.4);
  assert.equal(a.statementCharges.excess,0);
  assert.equal(a.totals.fees,20);
  assert.equal(review(csv.replace('100,00 D;\n02','102,00 D;\n02')).statementCharges.allocated,0);
});

test('ausência de período, lacuna, múltiplas contas e estorno não aumentam o pedido',()=>{
  assert.equal(review(sample.replace(/Período.*\n/,'')).statementCharges.allocated,0);
  assert.equal(review(sample.replace(/30\/04\/2025 Saldo.*\n/,'')).statementCharges.allocated,0);
  assert.throws(()=>review(sample+'\nConta: 123\nConta: 456'),/multiple_cards/);
  assert.equal(review(sample+'\n03/05/2025 ESTORNO JUROS CHEQUE ESPECIAL 7,00 C').statementCharges.excess,0);
  assert.equal(review(sample,sample).totals.simple,26.2);
  assert.equal(review('Fatura do cartão\nVencimento 10/05/2025\n01/05 Juros de mora rotativo R$ 8,00').statementCharges,undefined);
});

test('não usa saldos de outro arquivo nem classifica crédito ou empréstimo como cheque especial',()=>{
  const [first,second]=sample.split('02/05/2025 Juros cheque especial');
  const a=review(first,'Extrato PF\n02/05/2025 Juros cheque especial 01/04 a 30/04/25'+second);
  assert.equal(a.statementCharges.allocated,0);
  const b=review(sample+'\n02/05/2025 Juros de empréstimo -500,00\n02/05/2025 IOF cartão -4,00\n02/05/2025 Juros limite 13,00 C');
  assert.equal(b.statementCharges.rows.length,4);
});

test('PDF com colunas separadas e fluxo de extrato encaminham os débitos à revisão',async()=>{
  const doc=await PDFDocument.create();
  const p=doc.addPage();
  const write=(x,y,text)=>p.drawText(text,{x,y,size:8});
  write(20,810,'Extrato conta corrente PF');
  write(20,790,'Período de apuração: 01/04/2025 a 30/04/2025');
  const rows=[
    ['Data','Histórico','Crédito','Débito','Saldo'],
    ['01/04/2025','Tarifa de pacote','','20,00','100,00 D'],
    ['30/04/2025','SALDO FINAL','','','100,00 D'],
    ['02/05/2025','JUROS CHEQUE ESPECIAL','','7,00','107,00 D'],
    ['03/05/2025','Crédito','100,00','','7,00 D']
  ];
  rows.forEach((row,i)=>row.forEach((cell,j)=>cell && write([20,100,285,370,450][j],750-i*20,cell)));
  const buffer=Buffer.from(await doc.save());
  const a=review(await readCardPages(buffer));
  assert.equal(a.statementCharges.allocated,1.4);
  assert.equal(a.totals.fees,20);
  const service=createItauRefundService({aiAnalyzer:()=>assert.fail('não enviar à IA')});
  const result=await service.analyze({buffer,fileName:'conta.pdf',mimeType:'application/pdf'});
  assert.equal(result.cardReviewRequired,true);
});

test('reconstrói dias intermediários com fechamento conferido e separa taxas por período',()=>{
  const data=`Extrato conta corrente
Período de juros: 01/03/2025 a 30/03/2025
Limite contratado: 500,00
Taxa mensal: 5% a.m.
01/03/2025 Saldo anterior -80,00
01/03/2025 Tarifa de serviço -20,00
30/03/2025 Saldo final -100,00
31/03/2025 Juros limite -7,00
Período de juros: 01/05/2025 a 30/05/2025
Limite contratado: 500,00
Taxa mensal: 6% a.m.
01/05/2025 Saldo anterior -100,00
30/05/2025 Saldo final -100,00
31/05/2025 JUROS LIMITE -7,00`;
  const rows=review(data).statementCharges.rows;
  assert.deepEqual(rows.map(r=>[r.rate,r.allocated,r.excess]),[[5,1.4,1.6],[6,0,1]]);
  assert.equal(review(data.replace('30/03/2025 Saldo final -100','30/03/2025 Saldo final -110')).statementCharges.rows[0].allocated,0);
});
