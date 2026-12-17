import test from "node:test";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { consultaDF, orientacaoDF } from "../extensao-advogado/chrome/circunscricoes.js";

test("TJDFT sugere uma circunscrição com conferência do endereço", () => {
  assert.equal(consultaDF, "https://www.tjdft.jus.br/pje/consulta-de-circunscricoes-judiciarias");
  for (const [bairro, foro] of [
    [" Asa   NORTE ", "Brasília"], ["Candangolandia", "Núcleo Bandeirante"], ["Guará II", "Guará"],
    ["Águas Claras", "Águas Claras"], ["Colônia Agrícola Águas Claras", "Guará"],
    ["Arapoanga", "Planaltina"], ["agua quente", "Recanto das Emas"], ["Fercal", "Sobradinho"]
  ]) {
    const dica = orientacaoDF({ district: bairro });
    assert.ok(dica.includes(foro), bairro);
    assert.match(dica, /Confira.*competência/);
  }
});

test("TJDFT pede consulta nos limites territoriais e quando só há a cidade", () => {
  for (const bairro of [null, undefined, "", ["Guará"], "BRASILIA", "Brasília", "Areal", "Vicente Pires",
    "SIA", "SMAS", "Setor Norte", "Setor Sul", "Tororó", "Condomínio Sol Nascente", "Águas Claras QS 7"]) {
    assert.match(orientacaoDF({ district: bairro }), /^Consulte .*endereço completo/);
  }
});

test("extensão e cadastro usam a mesma referência do DF, inclusive em regiões divididas", async () => {
  const read = async path => (await readFile(new URL(path, import.meta.url), "utf8")).replaceAll("\r\n", "\n");
  const rules = (await read("../assets/jec-df.js")).split("export function dfCourtField")[0];
  assert.ok((await read("../extensao-advogado/chrome/circunscricoes.js")).startsWith(rules));
  assert.match(orientacaoDF({district:"Vicente Pires", street:"Rua 1"}), /Guará/);
  assert.match(orientacaoDF({district:"Areal", street:"QS 04"}), /Taguatinga/);
});
