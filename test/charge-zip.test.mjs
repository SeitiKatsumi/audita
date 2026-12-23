import test from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { expandChargeFiles } from "../assets/charge-zip.js";
import { buildCardReviewForm } from "../charge-analysis.js";

// O vetor de teste 123456789 tem CRC-32 conhecido.
function archive(names, { stored=false, encrypted=false, size=9, crc=0xcbf43926 }={}) {
  const chunks=[], directory=[];
  let offset=0;
  for (const name of names) {
    const filename=Buffer.from(name);
    const source=Buffer.from("123456789");
    const data=stored ? source : deflateRawSync(source);
    const local=Buffer.alloc(30), central=Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20,4);
    local.writeUInt16LE(encrypted ? 0x801 : 0x800,6);
    local.writeUInt16LE(stored ? 0 : 8,8);
    local.writeUInt32LE(crc,14);
    local.writeUInt32LE(data.length,18);
    local.writeUInt32LE(size,22);
    local.writeUInt16LE(filename.length,26);
    central.writeUInt32LE(0x02014b50);
    local.copy(central,6,4,30);
    central.writeUInt32LE(offset,42);
    chunks.push(local,filename,data);
    directory.push(central,filename);
    offset+=local.length+filename.length+data.length;
  }
  const end=Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(names.length,8);
  end.writeUInt16LE(names.length,10);
  end.writeUInt32LE(Buffer.concat(directory).length,12);
  end.writeUInt32LE(offset,16);
  return new File([...chunks,...directory,end],"Faturas.ZIP");
}

test("ZIP e documentos soltos seguem como arquivos individuais na revisão",async()=>{
  const plain=new File(["teste"],"avulso.txt");
  const {files,ignored}=await expandChargeFiles([],[
    archive(["pasta/","pasta/março.PDF","__MACOSX/._março.PDF","planilha.csv","foto.png"]),
    archive(["abril.txt"],{stored:true}),plain
  ]);
  assert.equal(ignored,1);
  assert.deepEqual(files.map(f=>f.name),["março.PDF","planilha.csv","abril.txt","avulso.txt"]);
  assert.deepEqual(files.slice(0,3).map(f=>f.type),["application/pdf","text/csv","text/plain"]);
  for(const f of files.slice(0,3)) assert.equal(await f.text(),"123456789");
  assert.equal(buildCardReviewForm(files).getAll("sourceDocuments").length,4);
});

test("ZIP inválido, com senha, aninhado ou sem documentos não vira uma análise parcial",async()=>{
  for (const [input,error] of [
    [archive(["a.pdf"],{encrypted:true}),/senha/],
    [archive(["a.pdf","outro.zip"]),/outro ZIP/],
    [archive(["../a.pdf"]),/inválido/],
    [archive(["foto.jpg"]),/Não encontrei/],
    [archive(["a.txt"],{crc:0}),/inválido/],
    [archive(["a.txt"],{size:3}),/inválido/],
    [new File(["inválido"],"teste.zip"),/inválido/]
  ]) await assert.rejects(expandChargeFiles([],[input]),error);
});

test("aplica limites após descompactação, inclusive com documentos anteriores",async()=>{
  const file=archive(["um.pdf"]);
  await assert.rejects(expandChargeFiles(Array(60).fill({size:1}),[file]),/60 documentos/);
  await assert.rejects(expandChargeFiles([{size:25*1024*1024}],[file]),/25 MB/);
  await assert.rejects(expandChargeFiles([],[archive(["a.pdf"],{size:13*1024*1024})]),/12 MB/);
});
