import { observar } from "./observacao.js";
import { acaoVisual } from "./acao-visual.js";
import { portalDF } from "./portal-df.js";

const $ = id => document.getElementById(id);
const pdf = $("juntada:pdf");

$("juntada").onsubmit = event => event.preventDefault();
$("juntada").oninput = () => { $("resultado").textContent = ""; };
document.querySelector("fieldset").onchange = () => {
  $("dica").hidden = pdf.checked;
  $("peticao").hidden = !pdf.checked;
};
$("peticao").onclick = () => {
  $("resultado").textContent = "";
  $("peticao").hidden = true;
  $("juntada:editor").disabled = true;
  $("arquivo").hidden = $("anexos").hidden = false;
  $("anexar").focus();
};
$("anexar").onclick = () => {
  $("resultado").textContent = "";
  $("anexar").hidden = true;
  $("documento").hidden = false;
  $("juntada:anexos:0:tipoDocumento").focus();
};
$("conferir").onclick = () => {
  $("resultado").textContent =
    $("juntada:tipoDocumento").value !== "1" ? "Selecione Petição no primeiro campo." :
    !pdf.checked || $("arquivo").hidden ? "Selecione Arquivo PDF e adicione a petição fictícia." :
    $("documento").hidden ? "Adicione a certidão fictícia em Anexos." :
    $("juntada:anexos:0:tipoDocumento").value !== "3" ? "Classifique a certidão como Documento de Comprovação." :
    !$("juntada:anexos:0:descricao").value.trim() ? "Preencha a descrição da certidão." :
    "Treino concluído com uma petição e um anexo fictícios. Nenhum documento foi assinado ou enviado.";
};

const tab = await chrome.tabs.getCurrent();
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.url !== chrome.runtime.getURL("painel.html") ||
      !tab || message.simulatorTab !== tab.id) return;
  const { request } = message;
  if (message.visualDF === true && request?.mode === "treino") {
    const run = request.op === "act" ? acaoVisual : observar;
    run(request).then(reply, () => reply({ reason:"changed" }));
    return true;
  }
  if (message.treinoDF !== true || request?.mode !== "juntada" || request.practice !== true) return reply({ stop: "origin" });
  if (document.hidden && request.action !== "cancel") return reply({ stop: "inactive" });
  portalDF(request).then(reply, () => reply({ stop: "changed" }));
  return true;
});
