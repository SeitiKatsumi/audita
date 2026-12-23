import test from 'node:test';
import assert from 'node:assert/strict';
import {appleMobile, canSharePdf} from '../assets/charge-pdf.js';

test('salvar no iOS inclui iPad com navegador de desktop e preserva os demais downloads',()=>{
  assert.ok(appleMobile({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS)'}));
  assert.ok(appleMobile({userAgent:'Safari',platform:'MacIntel',maxTouchPoints:5}));
  assert.equal(appleMobile({userAgent:'Safari',platform:'MacIntel',maxTouchPoints:0}),false);
  assert.equal(appleMobile({userAgent:'Android',maxTouchPoints:5}),false);
});

test('oferece compartilhar só quando o navegador aceita o próprio arquivo PDF',()=>{
  const file = new File(['%PDF-'], 'relatorio.pdf', {type:'application/pdf'});
  assert.equal(canSharePdf(file,{}),false);
  assert.equal(canSharePdf(file,{share(){},canShare:()=>false}),false);
  assert.equal(canSharePdf(file,{share(){},canShare(){throw new Error()}}),false);
  assert.equal(canSharePdf(file,{share(){},canShare:({files})=>files.length===1 && files[0]===file}),true);
});
