import { portalStep, publicTjsp } from "./portal.js";
import { portals } from "./tribunais.js";

const $ = id => document.getElementById(id);
const host = "br.com.audita.navegador";
const demo = { id: "DEMO-SP-001", module_label: "Petição fictícia de cobrança", uf: "SP", city: "Campinas" };
const simulator = chrome.runtime.getURL("simulador.html");
const systems = { eproc: "eproc", pje: "PJe", projudi: "Projudi", esaj: "e-SAJ", tjse: "Portal da Advocacia" };
const steps = {
  acessoPrimeiroGrau: "Abrir acesso cível do 1º grau",
  menuProcesso: "Abrir menu de processos", menuPeticionamento: "Abrir peticionamento",
  novaInicial: "Abrir petição inicial", novoProcesso: "Abrir novo processo",
  dadosProcesso: "Acessar dados do processo", autores: "Acessar parte autora",
  preencherAutor: "Preencher parte autora", preencherValor: "Preencher valor da causa",
  documentos: "Acessar documentos", proxima: "Avançar etapa"
};
const fieldNames = {
  fullName: "Nome", document: "CPF", email: "E-mail", phone: "Telefone", postalCode: "CEP",
  street: "Logradouro", addressNumber: "Número", addressComplement: "Complemento",
  district: "Bairro", city: "Cidade", uf: "UF", caseValue: "Valor da causa (R$)"
};
const reasons = {
  publicEntry: "O TJSP não exibiu o acesso cível esperado. Confira a conexão e tente novamente.",
  loading: "O portal ainda está carregando. Aguarde a página aparecer e retome.",
  login: "Faça o login, autentique-se ou resolva o desafio no portal. Depois, retome a navegação.",
  inactive: "Volte à aba do tribunal para retomar.",
  origin: "A aba saiu do endereço autorizado. Conclua o acesso e volte ao sistema escolhido.",
  changed: "A página mudou. Confira os dados antes de retomar.",
  files: "Revise e anexe os arquivos no portal. Verifique se o PDF contém contratos ou outros anexos privados.",
  required: "Preencha as opções obrigatórias no tribunal, como classe e competência. Depois, retome.",
  check: "Confira o preenchimento no portal e ajuste a formatação dos campos.",
  missing: "A petição não tem os dados exigidos nesta tela. Confira os campos no portal.",
  review: "Confira os dados e conclua a etapa no tribunal. Só você pode assinar e protocolar. Registre o número na Área do advogado.",
  unknown: "Não identifiquei um próximo passo seguro. Avance manualmente no portal e retome a navegação.",
  codex: "Confira a instalação da ponte da Audita e a sessão no aplicativo Codex. Depois, tente novamente.",
  manual: "Você está no controle. Retome quando quiser continuar nesta aba.",
  closed: "A aba do tribunal foi fechada. Volte à fila para iniciar outra sessão.",
  access: "Acesso à petição indisponível. Atualize a fila e confira a sessão do advogado.",
  expired: "A confirmação expirou. Retome para conferir a tela e os dados atuais.",
  limit: "Limite de etapas desta rodada atingido. Confira o portal antes de retomar."
};
let session, confirmationTimer, revision = 0;
const server = () => $("server").value;
const title = job => job.module_label || "Cobranças indevidas · Itaú";
const court = job => job.uf === "DF" ? "TJDFT" : "TJ" + job.uf;
const path = id => "/api/advogados/jobs/" + encodeURIComponent(id);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function api(suffix = "") {
  const response = await fetch(server() + "/api/advogados/jobs" + suffix, {
    credentials: "include", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) throw Object.assign(Error(), { status: response.status });
  return response.json();
}
async function jobs() {
  const data = await api();
  if (data.user?.role !== "lawyer") throw Object.assign(Error(), { status: 403 });
  return data.jobs.filter(job => job.mine === true && job.status === "claimed" && /^[0-9a-f-]{36}$/i.test(job.id));
}
function card(job) {
  const el = $("card").content.firstElementChild.cloneNode(true);
  const choices = Object.hasOwn(portals, job.uf) ? portals[job.uf] : {};
  const keys = Object.keys(choices);
  el.querySelector(".court").textContent = keys.length ? court(job) + (keys.length === 1 ? " · " + systems[keys[0]] : "") : "Portal indisponível";
  el.querySelector("time").textContent = new Date(job.created_at).toLocaleDateString("pt-BR");
  el.querySelector("h2").textContent = title(job);
  el.querySelector(".place").textContent = [job.city, job.uf, "#" + job.id.slice(0,8)].filter(Boolean).join(" · ");
  el.querySelector(".pdf").href = server() + path(job.id) + "/documents/report";
  const select = el.querySelector("select"), button = el.querySelector("button");
  select.hidden = keys.length < 2;
  if (!select.hidden) select.add(new Option("Escolha o sistema da comarca", ""));
  for (const key of keys) select.add(new Option(systems[key], key));
  button.disabled = !select.value;
  select.onchange = () => { button.disabled = !select.value; };
  button.onclick = () => start(job, select.value, choices[select.value]);
  return el;
}
async function load() {
  const current = ++revision;
  clearTimeout(confirmationTimer);
  session = null;
  $("notice").hidden = false;
  $("signin").hidden = true;
  $("signin").href = $("panel").href = server() + "/#advogados";
  $("server").disabled = false;
  $("session").hidden = true;
  $("queue").hidden = false;
  $("refresh").disabled = true;
  $("refresh").hidden = false;
  $("count").hidden = true;
  $("summary").textContent = "Buscando seus atendimentos…";
  $("cards").replaceChildren();
  $("fields").replaceChildren();
  $("confirm").onclick = null;
  try {
    const list = await jobs();
    if (revision !== current) return;
    $("cards").replaceChildren(...list.map(card));
    $("count").textContent = list.length;
    $("count").hidden = false;
    $("summary").textContent = list.length
      ? "Seus casos em aberto. Tribunal sugerido pela UF da petição."
      : "Nenhuma petição em aberto. Assuma um atendimento na Área do advogado e atualize a fila.";
  } catch (e) {
    if (revision !== current) return;
    $("signin").hidden = e.status !== 401;
    $("summary").textContent = e.status === 401 ? "Entre na Área do advogado neste Chrome. Depois, atualize a fila."
      : e.status === 403 ? "A fila é exclusiva para contas com perfil de advogado."
      : "Não foi possível carregar a fila. Confira o servidor e tente atualizar.";
  } finally {
    if (revision === current) $("refresh").disabled = false;
  }
}
function log(message) {
  const li = document.createElement("li");
  li.textContent = message;
  $("log").append(li);
}
function phase(name, message, mode) {
  clearTimeout(confirmationTimer);
  $("continueLocal").hidden = true;
  if (mode === "confirm") confirmationTimer = setTimeout(() => pause("expired"), 60000);
  $("phase").textContent = name;
  $("detail").textContent = message;
  $("fields").replaceChildren();
  $("confirm").hidden = mode !== "confirm";
  $("confirm").onclick = null;
  $("pause").hidden = !["running","confirm"].includes(mode);
  $("resume").hidden = mode !== "resume";
}
function pause(reason) {
  if (!session) return;
  revision++;
  session.token = null;
  if (session.practice && reason === "review") {
    phase("Simulação concluída", "O Codex parou na revisão. Os dados ficaram no simulador e o protocolo está desativado.", "end");
    log("Envio bloqueado na revisão");
    return;
  }
  if (session.public && session.done.length) return;
  phase("Sua vez", reasons[reason] || reasons.unknown, ["closed","access"].includes(reason) ? "end" : "resume");
  $("continueLocal").hidden = !session.public;
}
async function start(job, portal, url) {
  const origin = new URL(url).origin;
  const practice = job === demo && url === simulator;
  const publicTest = job === demo && url === "https://www.tjsp.jus.br/eproc";
  const current = ++revision;
  try {
    const granted = practice || await chrome.permissions.request({ origins: [origin + "/*"] });
    if (revision !== current) return;
    if (!granted) {
      $("summary").textContent = "Permita o acesso ao tribunal ao iniciar para usar a navegação assistida.";
      return;
    }
    session = { id: job.id, origin, portal, url, done: [], practice, public: publicTest };
    $("notice").hidden = job === demo;
    $("queue").hidden = true;
    $("cards").replaceChildren();
    $("refresh").hidden = true;
    $("server").disabled = true;
    $("session").hidden = false;
    $("log").replaceChildren();
    $("show").hidden = true;
    $("show").textContent = practice ? "Ver simulador ↗" : "Ver aba do tribunal ↗";
    $("case").textContent = title(job);
    $("destination").textContent = [court(job), practice ? "Simulação local" : systems[portal], job.city, job === demo ? job.id : "#" + job.id.slice(0,8)].filter(Boolean).join(" · ");
    $("case").focus();
    log(practice ? "Ambiente de teste sem envio" : "Tribunal selecionado · " + new URL(url).hostname);
    await navigate();
  } catch {
    $("summary").textContent = "Não foi possível obter a permissão do tribunal. Tente iniciar outra vez.";
  }
}
async function inspect(s, request, documentId) {
  if (s.practice) return chrome.runtime.sendMessage({ simulatorTab: s.tabId, request: request || {} });
  const target = { tabId: s.tabId };
  if (documentId) target.documentIds = [documentId];
  const [execution] = await chrome.scripting.executeScript({
    target, func: s.public ? publicTjsp : portalStep, args: [s.origin, request || {}]
  });
  return { ...execution.result, documentId: execution.documentId };
}
async function allowed(s) {
  if (s.practice || s.public) return s.id === demo.id;
  return (await jobs()).some(job => job.id === s.id);
}
async function navigate() {
  const s = session;
  const current = ++revision;
  phase("Preparando", "Conferindo a petição e o Codex…", "running");
  let failure = "access";
  try {
    if (!await allowed(s)) throw Error();
    if (revision !== current) return;
    failure = "codex";
    if (!(await chrome.runtime.sendNativeMessage(host, { ping: true }))?.ok) throw Error();
    if (revision !== current) return;
    failure = "origin";
    if (!s.tabId) {
      const tab = await chrome.tabs.create({ url: s.url });
      s.tabId = tab.id;
      if (s !== session) return;
      $("show").hidden = false;
      log(s.practice ? "Simulador aberto" : "Aba do tribunal aberta");
    } else {
      await chrome.tabs.update(s.tabId, { active: true });
    }
    for (let n = 0; n < 10 && revision === current; n++) {
      phase("Navegando", "Verificando os controles disponíveis…", "running");
      await wait(650);
      let tab = await chrome.tabs.get(s.tabId);
      for (let i = 0; i < 150 && tab.status === "loading" && revision === current; i++) {
        if (i === 12) phase("Aguardando a página", "O carregamento está demorando. Você pode assumir o controle.", "running");
        await wait(300);
        tab = await chrome.tabs.get(s.tabId);
      }
      if (revision !== current) return;
      if (!tab.active) return pause("inactive");
      if (tab.status !== "complete") return pause("loading");
      if (!s.practice && (!tab.url || new URL(tab.url).origin !== s.origin)) return pause("origin");
      const view = await inspect(s);
      if (revision !== current) return;
      if (view.stop) return pause(view.stop);
      s.token = view.token;
      const filling = view.options.filter(key => key.startsWith("preencher"));
      const started = s.done.some(key => !key.startsWith("menu"));
      const options = filling.length ? filling : view.options.filter(key => {
        if (key === "proxima") return started;
        if (started && ["novaInicial","novoProcesso","menuPeticionamento","menuProcesso"].includes(key)) return false;
        return !s.done.includes(key);
      });
      if (!options.length) return pause("unknown");
      phase("Codex em ação", "Escolhendo o próximo passo no " + systems[s.portal] + "…", "running");
      failure = "codex";
      const reply = await chrome.runtime.sendNativeMessage(host, { portal: s.portal, options, done: s.done.slice(-30) });
      if (revision !== current) return;
      if (!reply?.action) throw Error();
      const action = reply.action;
      if (!options.includes(action) || (s.public && action !== "acessoPrimeiroGrau")) return pause("unknown");
      failure = "access";
      const pending = { token: view.token, action };
      if (filling.length) {
        const fields = s.practice ? { fullName: "Autora Fictícia Audita", city: "Campinas", uf: "SP", caseValue: 250 }
          : (await api("/" + s.id + "/filing-fields")).fields;
        if (revision !== current) return;
        pending.values = {};
        for (const key of view.fields) {
          if ((key === "caseValue") !== (action === "preencherValor")) continue;
          const raw = fields[key];
          if (key === "caseValue" && Number.isFinite(raw) && raw > 0) pending.values[key] = raw.toFixed(2).replace(".", ",");
          else if (key !== "caseValue" && typeof raw === "string" && raw.trim()) pending.values[key] = raw.trim();
        }
        if (!Object.keys(pending.values).length) return pause("missing");
      }
      if (revision !== current) return;
      if (!s.practice && (filling.length || action === "proxima")) {
        phase("Confira antes de continuar", filling.length
          ? "Estes dados serão inseridos em " + new URL(s.url).hostname + ". Confira a parte e o formulário."
          : "Revise os campos. Avançar pode gravar os dados no tribunal.", "confirm");
        for (const [key,value] of Object.entries(pending.values || {})) {
          const li = document.createElement("li");
          li.textContent = fieldNames[key] + " · " + value;
          $("fields").append(li);
        }
        $("confirm").textContent = steps[action];
        $("confirm").onclick = async () => {
          phase("Conferindo", "Validando a aba e a petição…", "running");
          try {
            if (await execute()) {
              if (filling.length) pause("check");
              else await navigate();
            }
          } catch {
            if (revision === current) pause("access");
          }
        };
        return;
      }
      if (!await execute()) return;
      if (s.public) {
        s.token = null;
        phase("Limite do teste público", "O Codex escolheu o eproc de 1º grau. A navegação automática terminou antes da autenticação. Nenhum dado da petição foi enviado.", "end");
        $("continueLocal").hidden = false;
        return;
      }
      failure = "origin";

      async function execute() {
        if (!await allowed(s)) throw Error();
        if (revision !== current) return false;
        const result = await inspect(s, pending, view.documentId).catch(() => ({ stop: "changed" }));
        if (revision !== current) return false;
        if (!result.ok) { pause(result.stop || "changed"); return false; }
        s.done.push(action);
        log(steps[action] + " ✓");
        return true;
      }
    }
    if (revision === current) pause("limit");
  } catch {
    if (revision === current) pause(failure);
  }
}
$("refresh").onclick = $("back").onclick = $("server").onchange = load;
$("public").onclick = () => start(demo, "eproc", "https://www.tjsp.jus.br/eproc");
$("practice").onclick = $("continueLocal").onclick = () => start(demo, "eproc", simulator);
$("resume").onclick = navigate;
$("pause").onclick = () => pause("manual");
$("show").onclick = () => chrome.tabs.update(session.tabId, { active: true }).catch(() => pause("closed"));
chrome.runtime.onMessage.addListener((message, sender) => {
  if (session?.token && sender.tab?.id === session.tabId && message.interrupted === session.token) pause("manual");
});
chrome.tabs.onRemoved.addListener(id => { if (session?.tabId === id) pause("closed"); });
chrome.tabs.onActivated.addListener(info => {
  if (session?.tabId && info.tabId !== session.tabId && !$("pause").hidden) pause("inactive");
});
window.addEventListener("pagehide", () => { revision++; session = null; });
load();
