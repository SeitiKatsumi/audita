import { portalStep } from "./portal.js";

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
    reply(portalStep(location.origin, message.request));
  }
});
