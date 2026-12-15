import { portalStep } from "./portal.js";

import { examples } from "./exemplos.js";

const $ = id => document.getElementById(id);
$("abrir").onclick = () => {
  $("inicio").hidden = true;
  $("dados").hidden = false;
};
$("avancar").onclick = () => {
  const inputs = [...document.querySelectorAll("input")];
  if (!inputs.every(input => input.reportValidity())) return;
  $("resumo").textContent = inputs.map(input => input.labels[0].textContent + " · " + input.value).join(" / ");
  $("dados").hidden = true;
  $("revisao").hidden = false;
};

const tab = await chrome.tabs.getCurrent();
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.url === chrome.runtime.getURL("painel.html") && message.simulatorTab === tab?.id) {
    const job = examples.find(item => item.id === message.demoId);
    if (!job || ($("exemplo").dataset.id && $("exemplo").dataset.id !== job.id)) {
      reply({ stop: "changed" });
      return;
    }
    $("exemplo").dataset.id = job.id;
    $("exemplo").textContent = job.city + ", " + job.uf + " · " + job.id + " · " + job.title;
    portalStep(location.origin, message.request).then(reply, () => reply({ stop: "changed" }));
    return true;
  }
});
