import { navegarComVisao } from "./visao.js";
import { portalStep } from "./portal.js";
import { portalDF } from "./portal-df.js";
import { consultaDF, orientacaoDF } from "./circunscricoes.js";
import { examples } from "./exemplos.js";
import { portals } from "./tribunais.js";

const $ = id => document.getElementById(id);
const host = "br.com.audita.navegador";
const [demo] = examples;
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
  permission: "Com a aba vinculada ativa, pressione Alt+Shift+V ou clique no ícone da Audita. Depois, inicie o agente.",
  blocked: "A ação não passou pela verificação de segurança. Confira a tela e avance manualmente.",
  unchanged: "A tela permaneceu igual. Confira se há uma pendência antes de continuar.",
  pause: "O Codex precisa da sua intervenção. Confira a etapa, escolha arquivos ou dados pendentes e retome o agente.",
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
  if (job.uf === "DF" && choices.pje) {
    el.querySelector(".pdf").textContent = "PDF completo ↓";
    button.textContent = "Iniciar no PJe";
    button.onclick = () => startDF("inicial", job);
  } else button.onclick = () => start(job, select.value, choices[select.value]);
  return el;
}
function exampleCard(job) {
  const article = el("article");
  const choices = portals[job.uf];
  const system = choices.pje ? "pje" : Object.keys(choices)[0];
  const amount = job.caseValue.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const place = job.city + ", " + job.uf;
  const meta = el("div", null, "meta");
  meta.append(el("span", court(job) + " · " + systems[system], "court"), el("span", amount));
  const details = el("details");
  details.append(el("summary", "Ler petição fictícia"), el("p", [
    "TESTE · NÃO PROTOCOLAR", job.id + " · Petição inicial",
    "Ao Juizado Especial Cível de " + place,
    "Parte autora · " + job.fullName, job.facts,
    "Pedido · " + job.request, "Valor da causa · " + amount
  ].join("\n\n")));
  const actions = el("div", null, "actions");
  const simulate = el("button", "Simular", "primary");
  simulate.onclick = () => start(job, system, simulator);
  // Só o cenário público do TJSP tem automação. Os demais são links externos.
  const open = el(job === demo ? "button" : "a", "Abrir " + court(job) + " ↗");
  if (job === demo) open.onclick = () => trigger("public");
  else Object.assign(open, { href: choices[system], target: "_blank", rel: "noopener noreferrer" });
  actions.append(open, simulate);
  article.append(meta, el("h2", job.title), el("p", place, "place"), details, actions);
  return article;
}
async function load() {
  $("source").textContent = $("server").selectedOptions[0].textContent;
  $("notice").hidden = true;
  const current = ++revision;
  $("signin").hidden = true;
  $("signin").href = server() + "/#advogados";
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
    $("notice").hidden = !list.length;
    $("count").textContent = list.length;
    $("count").hidden = false;
    $("summary").textContent = list.length
      ? "Seus casos em aberto. Tribunal sugerido pela UF da petição."
      : "Nenhuma petição em aberto. Assuma um atendimento na Área do advogado e atualize a fila.";
  } catch (e) {
    if (revision !== current) return;
    $("signin").hidden = e.status !== 401;
    $("summary").textContent = e.status === 401 ? "Entre com sua conta de advogado neste perfil do Chrome e atualize a fila."
      : e.status === 403 ? "A fila é exclusiva para contas com perfil de advogado."
      : server().startsWith("http:") ? "Servidor local indisponível. Use Trocar servidor para conectar à Audita online."
      : "A Audita online não respondeu. Confira a conexão e atualize a fila.";
  } finally {
    if (revision === current) $("refresh").disabled = false;
  }
}

const why = {
  acessoPrimeiroGrau: "O link cível menciona o JEC e aponta para o eproc de primeiro grau.",
  menuProcesso: "O menu de processos dá acesso ao cadastro de uma nova ação.",
  menuPeticionamento: "O portal oferece uma área própria para peticionamento.",
  novaInicial: "A tela oferece uma petição inicial, o tipo de pedido selecionado.",
  novoProcesso: "A petição inicial começa com o cadastro de um novo processo.",
  dadosProcesso: "O cadastro tem uma seção de dados do processo.",
  autores: "A parte autora precisa de uma seção própria para evitar trocar as partes.",
  preencherAutor: "Identifiquei campos vazios da parte autora. Os campos já preenchidos foram preservados.",
  preencherValor: "O formulário tem um campo vazio para o valor da causa.",
  documentos: "Os arquivos exigem sua revisão antes da anexação.",
  proxima: "O formulário oferece uma próxima etapa e passou pelas verificações dos campos obrigatórios."
};
const input = $("prompt");
const feed = $("feed");
let history = [], pendingReply = null;
const el = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
function bottom(force = false) {
  if (force || feed.scrollHeight - feed.scrollTop - feed.clientHeight < 160)
    requestAnimationFrame(() => { feed.scrollTop = feed.scrollHeight; });
}
function showChat() {
  $("queue").hidden = $("dfStart").hidden = true;
  $("welcome").hidden = Boolean($("messages").childElementCount);
  $("messages").hidden = false;
}
function append(node) {
  $("messages").append(node);
  showChat();
  bottom(true);
}
function response(text, pending = false) {
  const box = el("div", null, pending ? "answer pending" : "answer");
  const row = el("div", null, "row");
  row.append(document.querySelector("header img").cloneNode(), "Audita");
  box.append(row, el("p", text));
  append(box);
  return box;
}
function updateComposer() {
  $("explain").disabled = !!pendingReply;
  $("send").disabled = !pendingReply && !input.value.trim();
  $("send").title = pendingReply ? "Parar resposta" : "Enviar mensagem";
  $("send").setAttribute("aria-label", $("send").title);
  $("send").querySelector("use").setAttribute("href", pendingReply ? "#i-cross" : "#i-send");
  input.required = !pendingReply;
}
function stopReply() {
  if (!pendingReply) return;
  pendingReply.classList.remove("pending");
  pendingReply.querySelector("p").textContent = "Resposta interrompida.";
  pendingReply = null;
  updateComposer();
}
function context() {
  const mode = !session ? "fila" : session.practice ? "simulador" : session.public ? "publico" : "peticao";
  return { mode, stage: session?.stage || "idle", activity: session?.activity || null, steps: session?.done.slice(-12) || [] };
}
async function ask(text) {
  append(el("div", text, "user"));
  const box = pendingReply = response("Preparando resposta…", true);
  updateComposer();
  const chat = [...history, { role: "user", text }].slice(-8);
  if (session?.df && session.stage !== "done") {
    // Somente os nomes fixos do roteiro. Nenhum campo ou nome de arquivo acompanha a mensagem.
    const stage = session.agent ? "Agente visual" : dfSteps[session.df][$("dfStep").selectedIndex][0];
    chat[chat.length-1] = { role: "user", text: ("PJe TJDFT · " + session.df + " · " + stage + "\n" + text).slice(0,2000) };
  }
  const reply = await chrome.runtime.sendNativeMessage(host, { chat, context: context() }).catch(() => null);
  if (pendingReply !== box) return;
  bottom();
  pendingReply = null;
  box.classList.remove("pending");
  const body = box.querySelector("p");
  if (!reply?.answer) {
    box.classList.add("error");
    body.textContent = reply?.error === "unsafe_chat" ? "Remova credenciais ou comandos de terminal e envie a pergunta novamente."
      : reply?.error === "invalid_chat" ? "Reformule sua mensagem em até 2.000 caracteres."
      : "Não recebi a resposta do Codex. Confira a ponte local e sua sessão no Codex.";
    const retry = el("button", "Editar pergunta");
    retry.onclick = () => { if (!input.value) input.value = text; updateComposer(); input.focus(); };
    box.append(retry);
  } else {
    history = [...chat, { role: "assistant", text: reply.answer }].slice(-7);
    body.textContent = reply.answer;
    const copy = el("button", "Copiar");
    copy.onclick = async () => {
      try { await navigator.clipboard.writeText(reply.answer); copy.textContent = "Copiado"; }
      catch { window.getSelection().selectAllChildren(body); copy.textContent = "Use Ctrl+C"; }
      setTimeout(() => { copy.textContent = "Copiar"; }, 2200);
    };
    box.append(copy);
  }
  updateComposer();
}

function cancelObservation() {
  if (session?.agent) {
    session.agent.abort();
    session.agent = null;
    hidePreview();
    $("dfGuide").hidden = false;
    $("engineLabel").textContent = "Guia do PJe";
    $("useData").checked = false;
  }
  if (session?.dfAction) {
    void sendDF(session, { action: "cancel" }).catch(() => {});
    session.dfAction = false;
  }
  if (session?.token) {
    void inspect(session, { cancel: true, token: session.token }, session.documentId).catch(() => {});
    session.token = null;
  }
}
function finish() {
  revision++;
  clearTimeout(confirmationTimer);
  cancelObservation();
  if (session && session.stage !== "done") log("Navegação encerrada");
  session = null;
  $("dfGuide").hidden = true;
  $("dfDocs").open = false;
  $("dfInstruction").textContent = "";
  for (const id of ["dfLinks", "dfValues", "dfTools"]) $(id).replaceChildren();
  $("engineLabel").textContent = "Codex";
  $("explain").hidden = true;
  $("session").hidden = true;
  $("server").disabled = false;
  $("fields").replaceChildren();
  $("confirm").onclick = null;
  showChat();
}
function reset() {
  finish();
  stopReply();
  history = [];
  $("messages").replaceChildren();
  $("cards").replaceChildren();
  $("count").hidden = true;
  $("options").hidePopover();
  $("panel").href = server() + "/#advogados";
  input.value = "";
  updateComposer();
  showChat();
  input.focus();
}
function trigger(key) {
  $("actions").hidePopover();
  if (key === "pause" || key === "resume") {
    if (session && !$(key).hidden) $(key).click();
    else response(key === "pause" ? "Não há navegação em andamento." : "Não há uma etapa pausada para retomar.");
    return;
  }
  if (session && session.stage !== "done" && !(session.public && session.stage === "paused" && key === "practice")) {
    response("Encerre a navegação atual antes de iniciar outra. Use Pausar para assumir o controle.");
    return;
  }
  finish();
  if (key === "df") {
    $("welcome").hidden = $("messages").hidden = true;
    $("dfStart").hidden = false;
    feed.scrollTop = 0;
    $("dfClose").focus();
  } else if (key === "petitions") {
    $("welcome").hidden = $("messages").hidden = true;
    $("queue").hidden = false;
    feed.scrollTop = 0;
    $("closeQueue").focus();
    void load();
  } else if (key === "public") void start(demo, "eproc", "https://www.tjsp.jus.br/eproc");
  else if (key === "practice") void start(demo, "eproc", simulator);
}
const commands = new Map([
  ["/petições","petitions"],["/peticoes","petitions"],["minhas petições","petitions"],
  ["/pje","df"],["/tjsp","public"],["/simular","practice"],["simular preenchimento","practice"],
  ["/pausar","pause"],["pausar","pause"],["parar","pause"],["/retomar","resume"],["retomar","resume"]
]);
$("composer").onsubmit = event => {
  event.preventDefault();
  if (pendingReply) { stopReply(); return; }
  const text = input.value.trim();
  if (!text) return;
  input.value = "";
  updateComposer();
  const command = commands.get(text.toLowerCase());
  if (command) return trigger(command);
  if (text === "/") { $("actions").showPopover(); return; }
  void ask(text);
};
input.oninput = updateComposer;
input.onkeydown = event => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    if (!pendingReply) $("composer").requestSubmit();
  }
};
$("settings").popoverTargetElement = $("options");
$("plus").popoverTargetElement = $("actions");
$("new").onclick = reset;
const sampleUF = $("sampleUF");
for (const job of [...examples].sort((a, b) => a.uf.localeCompare(b.uf))) {
  sampleUF.add(new Option(job.uf + " · " + job.city, job.uf));
}
function filterSamples() {
  const selected = examples.filter(job => !sampleUF.value || job.uf === sampleUF.value);
  $("examples").replaceChildren(...selected.map(exampleCard));
}
sampleUF.onchange = filterSamples;
filterSamples();
$("changeServer").onclick = () => { $("options").showPopover(); $("server").focus(); };
$("server").onchange = () => {
  const queue = !$("queue").hidden;
  reset();
  if (queue) trigger("petitions");
};
window.addEventListener("focus", () => {
  if (!$("queue").hidden && !$("signin").hidden && !$("refresh").disabled) void load();
});
$("refresh").onclick = load;
$("closeQueue").onclick = () => { showChat(); input.focus(); bottom(true); };
$("back").onclick = () => { finish(); input.focus(); };
for (const button of document.querySelectorAll("[data-trigger],.suggestions button"))
  button.onclick = () => trigger(button.dataset.trigger || button.id);
$("continueLocal").onclick = () => trigger("practice");
$("explain").onclick = () => {
  $("actions").hidePopover();
  if (session?.df && !pendingReply) {
    response(session.agent ? $("detail").textContent : $("dfInstruction").textContent);
    return $("messages").lastElementChild.scrollIntoView();
  }
  if (session && !pendingReply) void ask("Explique a etapa atual, o motivo e o que eu preciso fazer agora.");
};

function log(message, detail) {
  const item = el("li", message);
  if (detail) item.append(el("p", detail));
  bottom();
  session.log.append(item);
}
function phase(name, message, mode, activity = null) {
  clearTimeout(confirmationTimer);
  session.activity = activity;
  $("explain").hidden = false;
  session.stage = ({running:"running",confirm:"confirm",resume:"paused",end:"done"})[mode];
  $("session").dataset.stage = session.stage;
  $("continueLocal").hidden = true;
  if (mode === "confirm") confirmationTimer = setTimeout(() => pause("expired"), 60000);
  $("phase").textContent = name;
  $("detail").textContent = message;
  $("fields").replaceChildren();
  $("confirm").hidden = mode !== "confirm";
  $("confirm").onclick = null;
  $("pause").hidden = !["running","confirm"].includes(mode);
  $("back").hidden = !$("pause").hidden;
  $("resume").hidden = mode !== "resume" || !!session.df;
  if (session.df) {
    $("dfGuide").inert = mode === "running" || mode === "confirm";
    $("dfGuide").setAttribute("aria-busy", String(mode === "running"));
    if (mode === "end") {
      $("dfGuide").hidden = true;
      $("dfValues").replaceChildren();
      $("dfLinks").replaceChildren();
      $("dfTools").replaceChildren();
    }
  }
  if (mode === "end") {
    session.timeline.open = false;
    response(message);
    $("detail").textContent = "";
  }
  bottom();
}
function pause(reason) {
  if (!session || session.stage === "done") return;
  revision++;
  cancelObservation();
  if (session.practice && !session.df && reason === "review") {
    log("Envio bloqueado", "A simulação termina na revisão. Nenhum arquivo sai da extensão.");
    phase("Simulação concluída", "Preenchi os dados de teste e parei na revisão. O botão Protocolar está desativado.", "end", "review");
    return;
  }
  const message = session.df && reason === "inactive" ? "Abra a aba vinculada e tente novamente. Se o PJe abriu outra aba, vincule-a após conferir o processo."
    : session.df && reason === "manual" ? "Ação interrompida. Confira a tela antes de tentar novamente."
    : session.df && reason === "unknown" ? "Não encontrei um campo seguro nesta etapa. Continue manualmente e confira os dados."
    : session.df && ["changed","expired","loading","origin","login","required"].includes(reason) ? "Confira a tela na aba vinculada. Após resolver a pendência, use novamente a ação desta etapa."
    : reasons[reason] || reasons.unknown;
  log("Navegação pausada", message);
  phase("Sua vez", message, ["closed","access"].includes(reason) ? "end" : "resume", session.df ? null : reason);
  if (session.df && !$("dfGuide").hidden) requestAnimationFrame(() => $("dfGuide").scrollIntoView({block:"start"}));
  $("continueLocal").hidden = !session.public;
}
async function start(job, portal, url) {
  const origin = new URL(url).origin;
  const practice = examples.includes(job) && url === simulator;
  const publicTest = job === demo && url === "https://www.tjsp.jus.br/eproc";
  if (examples.includes(job) && !practice && !publicTest) return;
  const current = ++revision;
  const granted = practice || await chrome.permissions.request({ origins: [origin + "/*"] }).catch(() => false);
  if (revision !== current) return;
  if (!granted) {
    response("Para abrir o portal com o cursor da Audita, inicie novamente e permita acesso ao domínio do tribunal no Chrome.");
    return;
  }
  const timeline = $("timeline").content.firstElementChild.cloneNode(true);
  session = { sample: practice ? job : null, id: job.id, origin, portal, url, done: [], practice, public: publicTest, timeline, log: timeline.querySelector("ol") };
  $("cards").replaceChildren();
  $("server").disabled = true;
  $("session").hidden = false;
  $("show").hidden = true;
  $("show").title = practice ? "Mostrar simulador" : "Mostrar aba do tribunal";
  $("show").setAttribute("aria-label", $("show").title);
  const intent = practice ? "Simular preenchimento" : publicTest ? "Testar acesso ao TJSP" : "Iniciar petição · " + court(job);
  append(el("div", intent, "user"));
  response(practice ? "Vou preencher a petição fictícia de " + job.city + " no simulador local. Acompanhe o cursor na outra aba."
    : publicTest ? "Vou localizar o acesso cível de 1º grau no TJSP e parar antes do login. Não vou enviar a petição."
    : "Vou abrir o " + systems[portal] + " e pedir sua confirmação antes de preencher campos ou avançar.");
  timeline.querySelector("span").textContent = practice ? "Simulação local" : "Navegação no " + court(job);
  timeline.querySelector(".destination").textContent = examples.includes(job) ? job.id + " · " + job.city : systems[portal] + " · #" + job.id.slice(0,8);
  append(timeline);
  await navigate();
}
async function inspect(s, request, documentId) {
  if (s.practice) return chrome.runtime.sendMessage({ simulatorTab: s.tabId, demoId: s.id, request: request || {} });
  const target = { tabId: s.tabId };
  if (documentId) target.documentIds = [documentId];
  const [execution] = await chrome.scripting.executeScript({
    target, func: portalStep, args: [s.origin, { ...request, publicTjsp: s.public, inicialDF: s.df === "inicial" }]
  });
  return { ...execution.result, documentId: execution.documentId };
}
async function allowed(s) {
  if (s.df) {
    if (!s.id) return true;
    return (await jobs()).some(job => job.id === s.id && job.uf === "DF");
  }
  if (s.practice) return s.url === simulator && examples.includes(s.sample) && s.sample.id === s.id;
  if (s.public) return s.id === demo.id;
  return (await jobs()).some(job => job.id === s.id);
}
async function navigate() {
  const s = session;
  const current = ++revision;
  phase("Preparando", s.df ? "Conferindo a aba e o atendimento…" : "Conferindo a petição e o Codex…", "running");
  let failure = "access";
  try {
    if (!await allowed(s)) throw Error();
    if (revision !== current) return;
    if (!s.df) {
      failure = "codex";
      if (!(await chrome.runtime.sendNativeMessage(host, { ping: true }))?.ok) throw Error();
    }
    if (revision !== current) return;
    failure = "origin";
    if (s.df) {
      if (!s.tabId) return phase("Vincule a aba", "Abra o formulário certo e clique em Vincular aba ativa do PJe.", "resume");
      if (!await activeDF(s)) return revision === current && pause("inactive");
    } else if (!s.tabId) {
      const tab = await chrome.tabs.create({ url: s.url });
      s.tabId = tab.id;
      if (s !== session) return;
      $("show").hidden = false;
      log(s.practice ? "Simulador aberto" : "Aba do tribunal aberta", s.practice ? "Os dados fictícios ficam no simulador." : new URL(s.url).hostname);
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
      s.documentId = view.documentId;
      const filling = view.options.filter(key => key.startsWith("preencher"));
      const started = s.done.some(key => !key.startsWith("menu"));
      const options = s.df ? view.options.filter(k => s.intent.includes(k)) : filling.length ? filling : view.options.filter(key => {
        if (key === "proxima") return started;
        if (started && ["novaInicial","novoProcesso","menuPeticionamento","menuProcesso"].includes(key)) return false;
        return !s.done.includes(key);
      });
      if (!options.length) return pause("unknown");
      let action;
      if (s.df) {
        action = s.intent.find(key => view.options.includes(key));
        if (!action) return pause("unknown");
      } else {
        phase("Codex em ação", "Avaliando " + (s.practice ? "o simulador" : "o " + systems[s.portal]) + "…", "running");
        failure = "codex";
        const reply = await chrome.runtime.sendNativeMessage(host, { portal: s.portal, options, done: s.done.slice(-30) });
        if (revision !== current) return;
        if (!reply?.action) throw Error();
        action = reply.action;
      }
      if (!options.includes(action) || (s.public && action !== "acessoPrimeiroGrau")) return pause("unknown");
      failure = "access";
      const pending = { token: view.token, action };
      if (filling.includes(action)) {
        const fields = s.practice ? s.sample
          : (await api("/" + s.id + "/filing-fields")).fields;
        if (revision !== current) return;
        if (s.df && fields.uf !== "DF") return pause("access");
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
      if (!s.practice && (filling.includes(action) || action === "proxima")) {
        phase("Confira antes de continuar", filling.length
          ? "Estes dados serão inseridos em " + new URL(s.url).hostname + ". Confira a parte e o formulário."
          : "Revise os campos. Avançar pode gravar os dados no tribunal.", "confirm", action);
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
      if (s.df) {
        phase("Confira o PJe", "Confira a tela aberta antes de continuar no roteiro.", "resume");
        return;
      }
      if (s.public) {
        s.token = null;
        phase("Limite do teste público", "Abri o acesso cível de 1º grau e parei antes da autenticação. Para ver o preenchimento, continue no simulador.", "end");
        $("continueLocal").hidden = false;
        return;
      }
      failure = "origin";

      async function execute() {
        phase(steps[action], why[action], "running", action);
        const preview = await inspect(s, { preview: true, token: view.token, action, keys: Object.keys(pending.values || {}) }, view.documentId)
          .catch(() => ({ stop: "changed" }));
        if (revision !== current) return false;
        if (!preview.ok) { pause(preview.stop || "changed"); return false; }
        if (!await allowed(s)) throw Error();
        if (revision !== current) return false;
        phase(steps[action], "Executando na aba selecionada…", "running", action);
        const result = await inspect(s, pending, view.documentId).catch(() => ({ stop: "changed" }));
        if (revision !== current) return false;
        if (!result.ok) { pause(result.stop || "changed"); return false; }
        s.done.push(action);
        log(steps[action], why[action]);
        return true;
      }
    }
    if (revision === current) pause("limit");
  } catch {
    if (revision === current) pause(failure);
  }
}
// O roteiro acompanha decisões do advogado. Avançar aqui nunca avança o PJe.
const dfLogin = ["Acesso e conferência", "Entre no PJe de primeiro grau com seu certificado e conclua a autenticação. Se já entrou, use a aba aberta. Confira o perfil e o caso antes de prosseguir.", "login"];
const dfDocs = [
  ["Arquivo da petição", "Em Sua petição, marque Arquivo PDF. No primeiro Adicionar, escolha somente o PDF revisado da peça no computador.", "pdf"],
  ["Conferir a petição", "Confira o nome e abra a prévia da peça no PJe. Verifique o destinatário, as partes, o conteúdo e o sigilo. Se o carregamento falhou, resolva antes de continuar."],
  ["Adicionar anexos", "Em Anexos, use o outro Adicionar. Escolha apenas os documentos necessários. Confira se há duplicatas ou arquivos privados indevidos."],
  ["Classificar anexos", "Em cada linha, escolha o tipo correto, informe uma descrição e confira o sigilo. Verifique se o PJe aceitou todos os arquivos.", "anexo"],
  ["Revisão e assinatura", "Confira os autos, as partes, o teor, o sigilo e a lista de arquivos. Assinar documentos pode efetivar a juntada. Só assine pessoalmente com o certificado se quiser concluir.", "assinatura"]
];
const dfEnd = ["Conferir nos autos", "Localize a peça e os anexos nos autos. Guarde o recibo. Se não encontrar a confirmação, consulte o andamento antes de repetir. Para acompanhar, confira a opção de incluir o processo no Push e o e-mail autorizado.", "fim"];
const dfSteps = {
  juntada: [
    dfLogin,
    ["Processo existente", "Localize o processo pelo número no PJe. Confira o número, o órgão e as partes nos autos. Abra Juntar documentos. Se os autos abrirem em outra aba, vincule essa aba."],
    ["Tipo da peça", "Na seção Juntar documentos, confira se a peça é do tipo Petição. Revise a descrição, o número opcional e o sigilo.", "tipo"],
    ...dfDocs, dfEnd
  ],
  inicial: [
    dfLogin,
    ["Jurisdição e classe", "Confira o comprovante de residência e o endereçamento da inicial. Se houver divergência, corrija a peça antes de continuar. No menu Processo, abra Novo processo e confira matéria, jurisdição e classe antes de incluir.", "novo"],
    ["Assuntos", "Escolha e vincule os assuntos do pedido. Confira o principal e verifique se todos correspondem à peça."],
    ["Partes", "Cadastre o polo ativo. Confira a identificação e o endereço. Depois confira o polo passivo e os representantes separadamente.", "autor"],
    ["Características", "Confira o valor da causa na inicial. Revise justiça gratuita, urgência, prioridade, sigilo e demais opções do caso.", "valor"],
    ["Petição inicial", "Abra Incluir petições e documentos. Confira se o documento principal está como Petição Inicial. Preserve os campos já preenchidos pelo PJe.", "tipo"],
    ...dfDocs,
    ["Protocolar inicial", "Confira os dados específicos, os avisos, a competência e o resumo. Só você pode acionar Protocolar no PJe. Guarde o número do processo e o comprovante."],
    dfEnd
  ]
};
const dfLink = (text, href) => Object.assign(el("a", text), { href, target: "_blank", rel: "noopener noreferrer" });
const dfButton = (text, onclick) => Object.assign(el("button", text), { onclick });
const dfOrigin = new URL(portals.DF.pje).origin;
const dfTrain = chrome.runtime.getURL("treino-df.html");
$("dfClose").onclick = () => { showChat(); input.focus(); };
$("dfQueue").onclick = () => trigger("petitions");
$("dfOwn").onclick = () => startDF("inicial");
$("dfExisting").onclick = () => startDF("juntada");
$("dfPractice").onclick = () => startDF("juntada", null, true);
$("visualAttachment").onclick = () => {
  renderDF(dfSteps[session.df].findIndex(step => step[2] === "anexo"));
  $("dfTools").querySelector("button").focus();
};
$("dfStep").onchange = () => renderDF($("dfStep").selectedIndex);
$("dfPrev").onclick = () => renderDF($("dfStep").selectedIndex - 1);
$("dfNext").onclick = () => {
  const index = $("dfStep").selectedIndex + 1;
  if (index < $("dfStep").length) renderDF(index);
  else finish();
};

async function startDF(df, job = null, practice = false) {
  finish();
  const current = revision;
  const timeline = $("timeline").content.firstElementChild.cloneNode(true);
  const s = session = { df, practice, portal: "pje", id: job?.id, origin: dfOrigin, url: practice ? dfTrain : portals.DF.pje,
    timeline, log: timeline.querySelector("ol"), done: [] };
  $("cards").replaceChildren();
  $("server").disabled = true;
  $("show").hidden = true;
  $("session").hidden = false;
  $("dfTitle").textContent = df === "inicial" ? "Nova ação · TJDFT" : "Juntada · TJDFT";
  $("dfMode").textContent = practice ? "Treino local" : job ? "#" + job.id.slice(0,8) : "PDF próprio";
  $("engineLabel").textContent = "Guia do PJe";
  $("dfDocs").hidden = !job;
  $("useCase").hidden = !job;
  $("useData").checked = false;
  $("visionHelp").textContent = (practice ? "Na aba de treino" : "Após vincular a aba do PJe") +
    ", pressione Alt+Shift+V. Confira a prévia antes de compartilhar imagens da aba com o Codex.";
  $("dfData").textContent = "Conferir dados para o cadastro";
  $("dfStep").replaceChildren(...dfSteps[df].map(([name], i) => new Option((i+1) + ". " + name, i)));
  $("dfProgress").max = $("dfStep").length;
  timeline.open = false;
  timeline.querySelector("span").textContent = "Atividade da Audita";
  timeline.querySelector(".destination").textContent = $("dfTitle").textContent + " · " + $("dfMode").textContent;
  append(timeline);
  phase("Preparando", "Conferindo o atendimento…", "running");
  try {
    if (job) {
      const fresh = (await jobs()).find(j => j.id === s.id && j.uf === "DF");
      if (revision !== current) return;
      if (!fresh) return pause("access");
      const base = server() + path(s.id) + "/documents/";
      $("dfLinks").append(el("strong", fresh.client_name || title(fresh)), dfLink("PDF completo ↓", base + "report"),
        dfLink("Procuração ↓", base + "powerOfAttorney"),
        ...(fresh.sources || []).map((name, i) => dfLink(name || "Original " + (i+1), base + "source-" + i)));
    }
    if (practice) {
      const tab = await chrome.tabs.create({ url: dfTrain });
      if (revision !== current) return;
      s.tabId = tab.id;
      $("show").hidden = false;
      $("show").title = "Mostrar treino";
      $("show").setAttribute("aria-label", $("show").title);
    }
    $("dfGuide").hidden = false;
    renderDF(0);
  } catch {
    if (revision === current) pause(job ? "access" : "closed");
  }
}

async function fieldsDF(target) {
  const s = session, current = revision;
  if (!s?.df || !s.id) return;
  try {
    const { fields } = await api("/" + s.id + "/filing-fields");
    if (revision !== current || !target.isConnected || s !== session) return;
    if (fields.uf !== "DF") return pause("access");
    if (target === $("dfValues") && !$("dfDocs").open) return;
    if (target !== $("dfValues")) {
      target.textContent = orientacaoDF(fields);
      return;
    }
    for (const [key, name] of Object.entries(fieldNames)) {
      if (!fields[key]) continue;
      const value = key === "caseValue" ? Number(fields[key]).toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : fields[key];
      target.append(el("dt", name), el("dd", String(value)));
    }
    $("dfData").textContent = "Ocultar dados";
  } catch {
    if (s === session && revision === current) pause("access");
  }
}
function hideDFData() {
  $("dfValues").replaceChildren();
  $("dfData").textContent = "Conferir dados para o cadastro";
}
$("dfDocs").ontoggle = () => { if (!$("dfDocs").open) hideDFData(); };
$("dfData").onclick = async () => {
  if ($("dfValues").childElementCount) return hideDFData();
  $("dfData").disabled = true;
  try { await fieldsDF($("dfValues")); }
  finally { $("dfData").disabled = false; }
};

function renderDF(index) {
  const s = session, [, instruction, key] = dfSteps[s.df][index];
  const tools = $("dfTools"), train = s.practice;
  $("dfStep").selectedIndex = index;
  $("visualAttachment").hidden = train || key === "anexo";
  $("dfProgress").value = index + 1;
  $("dfPrev").disabled = !index;
  $("dfNext").textContent = key === "fim" ? "Encerrar roteiro" : "Próxima orientação";
  $("dfInstruction").textContent = train ? ({
    login: "O treino abriu uma tela fictícia de Juntar documentos. Siga o roteiro nessa aba. Não há acesso ao tribunal ou aos seus arquivos.",
    pdf: "Selecione Arquivo PDF e confirme. Na aba de treino, clique no primeiro Adicionar para simular a peça.",
    anexo: "Aplique o tipo e depois a descrição da certidão fictícia. Confirme cada alteração e clique em Conferir treino na outra aba.",
    assinatura: "Confira o resultado do treino. Assinar documentos está desativado.",
    fim: "Fim do treino. Nenhuma petição foi enviada ao tribunal."
  })[key] || (index === 1 ? "A tela de treino já representa os autos abertos em Juntar documentos." : instruction) : instruction;
  s.attachment = null;
  tools.replaceChildren();
  const add = (label, fn) => tools.append(dfButton(label, fn));
  if (!train && key === "login") {
    tools.append(dfLink("Abrir PJe de 1º grau ↗", s.url),
      el("p", "Com a aba do tribunal aberta após o login, vincule-a abaixo. Autorize apenas pje.tjdft.jus.br. Repita se os autos abrirem em outra aba."));
  }
  if (key === "novo") {
    if (s.id) {
      const hint = el("p", "Conferindo o bairro…");
      tools.append(hint);
      void fieldsDF(hint);
    }
    tools.append(dfLink("Consultar circunscrição no TJDFT ↗", consultaDF));
    add("Localizar Processo ou Novo processo", () => { s.intent = ["novoProcesso", "menuProcesso"]; void navigate(); });
  }
  if (s.id && (key === "autor" || key === "valor")) {
    const action = key === "autor" ? "preencherAutor" : "preencherValor";
    add("Verificar campos para " + steps[action].toLowerCase(), () => { s.intent = [action]; void navigate(); });
  }
  if (key === "tipo" || key === "pdf") {
    const option = key === "pdf" ? "Arquivo PDF" : s.df === "inicial" ? "Petição Inicial" : "Petição";
    add("Selecionar “" + option + "”", () => applyDF({ action: key }, option));
  }
  if (key === "anexo") {
    const field = (title, value = "") => {
      const label = el("label", title);
      const input = Object.assign(el("input"), { value, maxLength: 200, autocomplete: "off" });
      label.append(input);
      tools.append(label);
      return input;
    };
    if (!train) add("Ler nomes dos anexos desta aba", async () => {
      if (!s.tabId) return phase("Vincule a aba", "Vincule a aba do processo para conferir os anexos.", "resume");
      const current = ++revision;
      phase("Conferindo anexos", "Os nomes ficarão apenas neste painel.", "running");
      try {
        if (!await allowed(s)) throw Error();
        if (revision !== current) return;
        const active = await activeDF(s);
        if (revision !== current) return;
        if (!active) return pause("inactive");
        const result = await sendDF(s, { action: "listar" }).catch(() => null);
        if (revision !== current) return;
        if (!result?.files?.length) return phase("Confira os anexos", "Não consegui identificar a lista com segurança. Siga no PJe.", "resume");
        const select = el("select");
        select.setAttribute("aria-label", "Anexo visível no PJe");
        select.add(new Option("Selecione o arquivo", ""));
        result.files.forEach((name, i) => select.add(new Option((i+1) + ". " + name, i)));
        select.onchange = () => {
          row.value = select.selectedIndex || "";
          file.value = result.files[select.selectedIndex-1] || "";
          type.value = desc.value = "";
        };
        tools.querySelector("select")?.remove();
        tools.querySelector("button").after(select);
        phase("Confira os nomes", "Selecione um arquivo. Informe o tipo e a descrição antes de aplicar.", "resume");
        select.focus();
      } catch {
        if (revision === current) pause("access");
      }
    });
    const row = field("Posição do anexo na lista", "1");
    Object.assign(row, { type: "number", min: "1", max: "100" });
    const file = field("Nome exato do arquivo no PJe", train ? "certidao.pdf" : "");
    const type = field("Tipo conforme a lista do PJe", train ? "Documento de Comprovação" : "");
    const desc = field("Descrição do anexo", train ? "Certidão fictícia" : "");
    s.attachment = { file, type, desc };
    for (const [k, label, input] of [["type","Aplicar tipo",type],["description","Aplicar descrição",desc]]) {
      add(label, () => {
        if (!row.value || !row.reportValidity() || !file.value.trim() || !input.value.trim())
          return phase("Confira o anexo", "Informe a posição, o nome do arquivo e o campo que vai aplicar.", "resume");
        applyDF({ action: "anexo", index: Number(row.value)-1, expected: file.value.trim(), [k]: input.value.trim() },
          "Anexo " + row.value + " · " + file.value.trim() + " · " + input.value.trim());
      });
    }
  }
  if (!train && (tools.querySelector("button") || key === "login")) {
    tools.append(dfButton("Vincular aba ativa do PJe", connectDF));
  }
  if (!train && key === "fim" && s.id) tools.append(dfLink("Registrar número na Área do advogado ↗", server() + "/#advogados"));
  phase((index+1) + " de " + $("dfStep").length, train ? "Treino local · envio bloqueado" : "Confira a etapa no PJe. Você controla a assinatura e o envio.", "resume");
  $("dfStep").focus({ preventScroll: true });
  requestAnimationFrame(() => (key === "anexo" ? $("dfTools") : $("dfGuide")).scrollIntoView({ block: "start" }));
}

async function activeDF(s) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || tab.status !== "complete") return false;
  if (s.practice) return tab.id === s.tabId && (!tab.url || tab.url === dfTrain);
  return tab.url?.startsWith(dfOrigin + "/pje/") && (!s.tabId || s.tabId === tab.id) && tab;
}
async function connectDF() {
  const s = session, current = ++revision;
  phase("Vinculando", "Verificando o domínio do PJe…", "running");
  const granted = await chrome.permissions.request({ origins:[dfOrigin + "/*"] }).catch(() => false);
  if (revision !== current || session !== s) return;
  if (!granted) return phase("Guia manual", "Sem permissão, use o roteiro e preencha diretamente no PJe.", "resume");
  const tab = await activeDF({}).catch(() => null);
  if (revision !== current || session !== s) return;
  if (!tab) return phase("Aba não vinculada", "Após o login, abra a aba do PJe de 1º grau do TJDFT e tente novamente.", "resume");
  if (s.tabId && s.tabId !== tab.id) renderDF($("dfStep").selectedIndex);
  s.tabId = tab.id;
  $("show").hidden = false;
  $("show").title = "Mostrar aba do PJe";
  $("show").setAttribute("aria-label", $("show").title);
  log("Aba do PJe vinculada");
  phase("Aba vinculada", "Confira o processo aberto antes de usar as ações do roteiro.", "resume");
}
async function sendDF(s, request) {
  request = { ...request, mode: s.df, practice: s.practice };
  if (s.practice) return chrome.runtime.sendMessage({ treinoDF: true, simulatorTab: s.tabId, request });
  const [execution] = await chrome.scripting.executeScript({ target: { tabId: s.tabId }, func: portalDF, args: [request] });
  return execution.result;
}
function applyDF(request, label) {
  const s = session, current = ++revision;
  if (!s.tabId) return phase("Vincule a aba", "Abra o formulário certo e clique em Vincular aba ativa do PJe.", "resume");
  phase("Confira antes de aplicar", s.practice ? "Somente na aba de treino." : "Confira o número, as partes e a aba do TJDFT. O PJe pode gravar a alteração imediatamente.", "confirm");
  $("fields").append(el("li", label));
  $("confirm").textContent = "Confirmar alteração";
  $("confirm").onclick = async () => {
    phase("Conferindo", "Verificando a tela e o campo…", "running");
    try {
      if (!await allowed(s)) throw Error();
      if (revision !== current) return;
      if (!await activeDF(s)) return revision === current && pause("inactive");
      if (revision !== current) return;
      s.dfAction = true;
      const result = await sendDF(s, request).catch(() => null);
      if (revision !== current) return;
      s.dfAction = false;
      const message = result?.message || "A tela mudou. Confira o campo manualmente.";
      log(result?.ok ? "Campo preenchido" : "Conferência manual", message);
      phase(result?.ok ? "Confira a seleção" : "Sua vez", message, "resume");
    } catch {
      if (revision === current) pause("access");
    }
  };
}

const visualLabels = {
  click:"Clicar no controle", select:"Selecionar tipo", fill:"Preencher campo",
  scrollDown:"Rolar para baixo", scrollUp:"Rolar para cima"
};
function hidePreview() {
  $("vision").hidden = true;
  $("visionImage").removeAttribute("src");
  $("zoom").setAttribute("aria-pressed","false");
  $("zoom").textContent = "Ampliar imagem";
}
$("zoom").onclick = () => {
  const zoom = $("zoom").getAttribute("aria-pressed") !== "true";
  $("zoom").setAttribute("aria-pressed",String(zoom));
  $("zoom").textContent = zoom ? "Reduzir imagem" : "Ampliar imagem";
};
$("visualStart").onclick = async () => {
  const s = session;
  if (!s?.df || s.stage !== "paused") return;
  if (!s.tabId) {
    if (s.practice) return pause("closed");
    await connectDF();
    if (s !== session || !s.tabId || s.stage !== "paused") return;
  }
  const current = ++revision;
  const { signal } = s.agent = new AbortController();
  $("dfGuide").hidden = true;
  $("engineLabel").textContent = "Codex visual";
  s.timeline.open = true;
  phase("Preparando agente", "Conferindo a ponte local do Codex…", "running");
  const decide = request => chrome.runtime.sendNativeMessage(host, request).catch(() => null);
  const authorized = () => allowed(s).catch(() => false);
  const data = {};
  function preview(image) {
    phase("Autorizar esta rodada?", "Confira a prévia. Até 12 imagens em 6 minutos. Pause para interromper.", "confirm");
    $("visionScope").textContent = s.practice ? "Somente a aba fictícia do treino. Não há conexão com o tribunal."
      : "Confira o processo. O PJe pode gravar as alterações. " +
        (Object.keys(data).length ? "A Audita poderá aplicar os dados autorizados no formulário. " : "") +
        "Você escolhe arquivos, assina e protocola.";
    $("visionImage").src = image;
    $("vision").hidden = false;
    $("confirm").textContent = "Compartilhar e iniciar";
    requestAnimationFrame(() => $("vision").scrollIntoView({ block:"start" }));
    return new Promise(resolve => {
      signal.addEventListener("abort", () => resolve(false), { once:true });
      $("confirm").onclick = () => {
        hidePreview();
        phase("Codex visual", "Conferindo a aba…", "running");
        log("Rodada autorizada", "Acompanhando a aba vinculada.");
        resolve(true);
      };
    });
  }
  function notify(event,n,action,target) {
    if (event === "done") {
      const label = fieldNames[target] || ({attachmentType:"Tipo do anexo", attachmentDescription:"Descrição do anexo"})[target] || target;
      log("Passo " + (n+1) + " · " + visualLabels[action], label);
    }
    else phase("Codex visual · " + (n+1), event === "observe" ? "Conferindo a tela da aba vinculada…"
      : event === "think" ? "Analisando a imagem para escolher a próxima ação…" : visualLabels[event] + "…", "running");
    bottom(true);
  }
  try {
    if (!(await decide({ ping:true }))?.visual) return revision === current && pause("codex");
    if (revision !== current) return;
    if (s.id && $("useData").checked) {
      const result = await api("/" + s.id + "/filing-fields").catch(() => null);
      if (revision !== current) return;
      if (result?.fields?.uf !== "DF") return pause("access");
      for (const key of Object.keys(fieldNames)) if (result.fields[key]) data[key] = result.fields[key];
    }
    if (s.practice) Object.assign(data, { attachmentFilename:"certidao.pdf", attachmentType:"Documento de Comprovação", attachmentDescription:"Certidão fictícia" });
    else if (s.attachment?.file.value.trim()) {
      const { file, type, desc } = s.attachment;
      data.attachmentFilename = file.value.trim();
      if (type.value.trim()) data.attachmentType = type.value.trim();
      if (desc.value.trim()) data.attachmentDescription = desc.value.trim();
    }
    const stop = await navegarComVisao({ tabId:s.tabId, mode:s.practice ? "treino" : s.df,
      data, signal, authorized, preview, notify, decide });
    if (revision !== current) return;
    if (stop === "trained") {
      cancelObservation();
      log("O simulador confirmou a juntada fictícia");
      return phase("Treino concluído", "O treino confirmou a peça e um anexo fictícios. Nenhum documento foi assinado ou enviado.", "end");
    }
    pause(stop === "review" && s.practice ? "unknown" : stop);
  } catch (error) {
    if (revision === current) pause(error.reason || "changed");
  }
};

$("resume").onclick = navigate;
$("pause").onclick = () => pause("manual");
$("show").onclick = () => chrome.tabs.update(session.tabId, { active: true }).catch(() => pause("closed"));
chrome.runtime.onMessage.addListener((message, sender) => {
  if (session?.agent && sender.tab?.id === session.tabId && message.visualInterrupted === true) return pause("manual");
  if (session?.df && session.tabId && message.visaoAutorizada === session.tabId && session.stage === "paused")
    $("visionHelp").textContent = "Atalho recebido. Inicie o agente e confira a prévia antes de compartilhar imagens com o Codex.";
  if (session?.token && sender.tab?.id === session.tabId && message.interrupted === session.token) pause("manual");
});
chrome.tabs.onRemoved.addListener(id => {
  if (session?.tabId !== id) return;
  if (session.df && !session.practice) {
    pause("inactive");
    session.tabId = null;
    $("show").hidden = true;
  } else pause("closed");
});
chrome.tabs.onActivated.addListener(info => {
  if (session?.tabId && info.tabId !== session.tabId && !$("pause").hidden) pause("inactive");
});
chrome.tabs.onUpdated?.addListener((id, change) => {
  if (session?.agent && id === session.tabId && change.url && !session.practice &&
      !change.url.startsWith(dfOrigin + "/pje/")) return pause("origin");
  if (session?.df && id === session.tabId && (change.status === "loading" || change.url) &&
      (session.stage === "confirm" || session.dfAction)) pause("changed");
});
window.addEventListener("pagehide", finish);
reset();
