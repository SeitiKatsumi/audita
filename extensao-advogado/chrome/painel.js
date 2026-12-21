import { navegarComVisao } from "./visao.js";
import { portalStep } from "./portal.js";
import { listarAnexos } from "./portal-df.js";
import { consultaDF, orientacaoDF } from "./circunscricoes.js";
import { portals } from "./tribunais.js";

const $ = id => document.getElementById(id);
const host = "br.com.audita.navegador";
const systems = { eproc: "eproc", pje: "PJe", projudi: "Projudi", esaj: "e-SAJ", tjse: "Portal da Advocacia" };
const steps = {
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
  permission: "Na aba do PJe, pressione Alt+Shift+V para autorizar a visão. Se o atalho estiver indisponível, clique no ícone da Audita nessa aba e retome.",
  api_required: "Clique em Configurar API e informe sua chave da OpenAI para usar o agente e o chat.",
  api_invalid: "A chave não foi aceita. Confira se está completa e ativa na OpenAI.",
  api_permission: "Confira as permissões do projeto para ler modelos, usar o GPT-5.4 mini e criar respostas.",
  api_quota: "Confira o saldo e o limite de gastos do projeto na OpenAI.",
  api_rate: "A API atingiu o limite de requisições. Aguarde e tente novamente.",
  api_storage: "Não foi possível acessar a chave neste perfil do Windows. Reinstale a ponte e configure a chave novamente.",
  api_unavailable: "A API não retornou uma resposta válida. Confira sua conexão e tente novamente.",
  domain: "Permita o acesso ao domínio do tribunal para o agente continuar.",
  blocked: "A ação não passou pela verificação de segurança. Confira a tela e avance manualmente.",
  unchanged: "A tela permaneceu igual. Confira se há uma pendência antes de continuar.",
  pause: "O agente precisa da sua intervenção. Confira a etapa, escolha arquivos ou dados pendentes e retome o agente.",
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
  bridge: "Abra 1-INSTALAR-AUDITA.cmd na pasta extraída da versão atual. Depois, recarregue a Audita em chrome://extensions e verifique a conexão.",
  manual: "Você está no controle. Retome quando quiser continuar nesta aba.",
  closed: "A aba do tribunal foi fechada. Volte à fila para iniciar outra sessão.",
  access: "O acesso ou a versão da petição mudou. Confira sua sessão, atualize Minhas petições e reabra o caso.",
  expired: "A confirmação expirou. Retome para conferir a tela e os dados atuais.",
  limit: "Limite de etapas desta rodada atingido. Confira o portal antes de retomar."
};
let session, confirmationTimer, revision = 0;
const server = "https://app.auditainteligente.com.br";
const title = job => job.module_label || "Cobranças indevidas · Itaú";
const court = job => job.uf === "DF" ? "TJDFT" : "TJ" + job.uf;
const path = id => "/api/advogados/jobs/" + encodeURIComponent(id);
// O cartão recebe a peça em separado. Zero indica pendência e null identifica os outros serviços.
function cardRevision(job) {
  if (!job.card_summary && !job.card_petition && !job.module_label?.startsWith("Cobranças indevidas · ")) return null;
  const version = job.card_petition?.revision;
  return Number.isSafeInteger(version) && version > 0 ? version : 0;
}
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function api(suffix = "") {
  const response = await fetch(server + "/api/advogados/jobs" + suffix, {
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
  const pdf = el.querySelector(".pdf");
  const base = server + path(job.id) + "/documents/";
  const select = el.querySelector("select"), button = el.querySelector("button");
  const version = cardRevision(job);
  if (version === 0) {
    pdf.href = base + "audit";
    pdf.textContent = "Laudo e anexos (sem petição) ↓";
    button.disabled = true;
    const note = document.createElement("p");
    note.className = "note";
    const panel = $("openPanel").cloneNode(false);
    panel.removeAttribute("id");
    panel.textContent = "Abrir Área do advogado";
    note.append("Anexe a petição inicial e informe o valor da causa na Área do advogado. Depois, atualize esta lista.", panel);
    el.append(note);
    return el;
  }
  pdf.href = base + "report";
  if (version) {
    pdf.textContent = "PDF completo ↓";
    const original = pdf.cloneNode(false);
    original.href = base + "petition";
    original.textContent = "Petição original ↓";
    pdf.after(original);
  }
  select.hidden = keys.length < 2;
  if (!select.hidden) select.add(new Option("Escolha o sistema da comarca", ""));
  for (const key of keys) select.add(new Option(systems[key], key));
  button.disabled = !select.value;
  select.onchange = () => { button.disabled = !select.value; };
  if (job.uf === "DF" && choices.pje) {
    pdf.textContent = "PDF completo ↓";
    button.textContent = "Iniciar no PJe";
    button.onclick = () => startDF("inicial", job);
  } else button.onclick = () => start(job, select.value, choices[select.value]);
  return el;
}
async function load() {
  $("notice").hidden = true;
  const current = ++revision;
  $("signin").hidden = true;
  $("signin").href = server + "/#advogados";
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
      : "A Audita online não respondeu. Confira a conexão e atualize a fila.";
  } finally {
    if (revision === current) $("refresh").disabled = false;
  }
}

const why = {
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
  const mode = session ? "peticao" : "fila";
  return { mode, stage: session?.stage || "idle", activity: session?.activity || null, steps: session?.done.slice(-12) || [] };
}
async function ask(text) {
  if (/\bsk-[\w-]{8,}/i.test(text)) {
    response("Por segurança, a chave foi descartada. Use Configurar API no rodapé.");
    return;
  }
  append(el("div", text, "user"));
  const box = pendingReply = response("Preparando resposta…", true);
  updateComposer();
  const chat = [...history, { role: "user", text }].slice(-8);
  if (session?.df && session.stage !== "done") {
    const stage = session.agent ? "Agente visual" : "PJe do TJDFT";
    chat[chat.length-1] = { role: "user", text: ("PJe TJDFT · " + session.df + " · " + stage + "\n" + text).slice(0,2000) };
  }
  const reply = await decide({ chat, context: context() });
  if (pendingReply !== box) return;
  bottom();
  pendingReply = null;
  box.classList.remove("pending");
  const body = box.querySelector("p");
  if (!reply?.answer) {
    box.classList.add("error");
    const failure = apiFailure(reply);
    if (failure) showConnection(failure);
    body.textContent = reply?.error === "unsafe_chat" ? "Remova credenciais ou comandos de terminal e envie a pergunta novamente."
      : reply?.error === "invalid_chat" ? "Reformule sua mensagem em até 2.000 caracteres."
      : reasons[failure || "api_unavailable"];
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
    $("useData").checked = false;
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
  clearCase();
  if ($("engine").dataset.ready === "true") $("engineLabel").textContent = "OpenAI";
  $("explain").hidden = true;
  $("session").hidden = true;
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
  $("panel").href = server + "/#advogados";
  $("openPanel").href = $("panel").href;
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
  if (session && session.stage !== "done") {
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
  } else if (key === "dfOwn" || key === "dfExisting") {
    void startDF(key === "dfOwn" ? "inicial" : "juntada");
  }
}
const commands = new Map([
  ["/petições","petitions"],["/peticoes","petitions"],["minhas petições","petitions"],
  ["/pje","df"], ["nova ação no pje","dfOwn"], ["juntar documentos","dfExisting"],
  ["continuar com o agente","resume"], ["retomar","resume"], ["continuar","resume"],
  ["/pausar","pause"],["pausar","pause"],["parar","pause"],["/retomar","resume"]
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
window.addEventListener("focus", () => {
  if (!$("queue").hidden && !$("signin").hidden && !$("refresh").disabled) void load();
});
$("refresh").onclick = load;
$("closeQueue").onclick = () => { showChat(); input.focus(); bottom(true); };
$("back").onclick = () => { finish(); input.focus(); };
for (const button of document.querySelectorAll("[data-trigger],.suggestions button"))
  button.onclick = () => trigger(button.dataset.trigger || button.id);
$("explain").onclick = () => {
  $("actions").hidePopover();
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
  if (mode === "confirm") confirmationTimer = setTimeout(() => pause("expired"), 60000);
  $("phase").textContent = name;
  $("detail").textContent = message;
  $("fields").replaceChildren();
  $("confirm").hidden = mode !== "confirm";
  $("confirm").onclick = null;
  $("pause").hidden = !["running","confirm"].includes(mode);
  $("back").hidden = !$("pause").hidden;
  $("resume").hidden = mode !== "resume";
  $("resume").textContent = session.df ? "Continuar com o agente" : "Retomar navegação";
  $("dfCase").hidden = !session.df || mode !== "resume";
  if (mode === "end") clearCase();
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
  if (reason?.startsWith("api_") || reason === "bridge") showConnection(reason);
  const message = reasons[reason] || reasons.unknown;
  const end = ["closed","access","review"].includes(reason);
  log(reason === "review" ? "Revisão do advogado" : "Navegação pausada", message);
  phase(reason === "review" ? "Revisão do advogado" : "Sua vez", message, end ? "end" : "resume",
    session.df || reason?.startsWith("api_") || reason === "domain" ? null : reason);
  if (!end && session.df && ["permission","login","origin","inactive"].includes(reason))
    $("resume").textContent = "Usar aba ativa do PJe";
}


const dfOrigin = new URL(portals.DF.pje).origin;
const isPje = tab => tab?.url?.startsWith(dfOrigin + "/pje/");
const decide = request => chrome.runtime.sendNativeMessage(host, { ...request, provider:"openai" }).catch(() => null);
function apiFailure(reply) {
  if (!reply || reply.error === "codex_unavailable") return "bridge";
  const code = reply.error;
  return typeof code === "string" && code.startsWith("api_") && Object.hasOwn(reasons, code) ? code : null;
}
function connection(reply) {
  const failure = apiFailure(reply);
  if (failure) return failure;
  if (!reply.ok || !reply.visual || reply.version !== chrome.runtime.getManifest().version) return "bridge";
  return null;
}
function showConnection(reason) {
  $("engineLabel").textContent = reason === "bridge" ? "Instalar ponte" : reason ? "Configurar API" : "OpenAI";
  $("engine").dataset.ready = String(!reason);
  $("setupApi").hidden = reason !== "api_required";
  $("welcomeHint").textContent = reason === "api_required"
    ? "Configure sua chave da OpenAI para usar o chat e o agente."
    : "Selecione uma petição ou abra o PJe com o agente.";
}
async function currentJob(s) {
  const job = (await jobs()).find(job => job.id === s.id && job.uf === s.uf);
  if (job && s.cardRevision !== 0 && cardRevision(job) === s.cardRevision) return job;
}
async function allowed(s) {
  return !s.id ? !!s.df : !!(await currentJob(s));
}
function startDF(mode, job) {
  start(job, "pje", portals.DF.pje, mode);
}
function start(job, portal, url, df) {
  if (session || !url || url !== portals[job?.uf || "DF"]?.[portal]) return;
  const timeline = $("timeline").content.firstElementChild.cloneNode(true);
  const s = session = { df, id:job?.id, uf:job?.uf, origin:new URL(url).origin, portal, url, done:[],
    cardRevision:job ? cardRevision(job) : null,
    timeline, log:timeline.querySelector("ol") };
  $("cards").replaceChildren();
  $("session").hidden = false;
  $("show").hidden = true;
  $("show").title = "Mostrar aba do tribunal";
  $("show").setAttribute("aria-label", $("show").title);
  const intent = df === "juntada" ? "Juntar documentos" : "Nova ação";
  append(el("div", intent + " · " + (df ? "TJDFT" : court(job)), "user"));
  timeline.querySelector("span").textContent = "Atividade do agente";
  timeline.querySelector(".destination").textContent = systems[portal] + " · " + new URL(url).hostname +
    (job ? " · #" + job.id.slice(0,8) : "");
  append(timeline);
  void resumeAgent();
}

async function resumeAgent(shortcutTab) {
  const s = session;
  if (!s || s.stage && s.stage !== "paused") return;
  const current = ++revision;
  phase("Preparando agente", "Conferindo o acesso ao tribunal…", "running");
  const permission = { origins:[s.origin + "/*"] };
  const granted = await (shortcutTab ? chrome.permissions.contains(permission) :
    chrome.permissions.request(permission)).catch(() => false);
  if (revision !== current) return;
  if (!granted) return pause("domain");
  const error = connection(await decide({ ping:true }));
  if (revision !== current) return;
  showConnection(error);
  if (error) return pause(error);
  if (!s.df) return navigate();
  try {
    if (s.id) {
      const job = await currentJob(s);
      if (revision !== current) return;
      if (!job) return pause("access");
      showDocuments(s, job);
    }
  } catch {
    if (revision === current) pause("access");
    return;
  }
  try {
    const [active] = await chrome.tabs.query({ active:true, currentWindow:true });
    if (revision !== current) return;
    if (shortcutTab && active?.id !== shortcutTab) return pause("inactive");
    if (isPje(active)) {
      const first = !s.tabId;
      if (s.tabId && s.tabId !== active.id) clearAttachment();
      s.tabId = active.id;
      $("show").hidden = false;
      if (active.status !== "complete" || active.pendingUrl) return pause("loading");
      if (!/\/pje\/(login|logout|autentica|sso|assinador)/i.test(active.url)) {
        if (first && s.id && !shortcutTab) {
          phase("PJe aberto", "Confira os documentos e os dados do caso. Pressione Alt+Shift+V na aba do PJe para preparar a prévia.", "resume");
          $("resume").textContent = "Iniciar agente";
          return;
        }
        return runVisual(s, current);
      }
    } else if (!s.tabId) {
      const tab = await chrome.tabs.create({ url:s.url, active:true });
      if (revision !== current) return;
      s.tabId = tab.id;
      $("show").hidden = false;
      log("Abri o PJe do TJDFT", "Primeiro grau · Distrito Federal");
    } else if (active?.id !== s.tabId) {
      return pause("inactive");
    }
    const next = s.df === "juntada" ? "Abra os autos e confira o processo." : "Confira seu perfil de advogado.";
    phase("Aguardando o PJe", "Faça o login no tribunal. " + next +
      " Na aba do PJe, pressione Alt+Shift+V para ver a prévia do agente.", "resume", "login");
    $("resume").textContent = "Já entrei no PJe";
  } catch {
    if (revision === current) pause("origin");
  }
}

async function inspect(s, request, documentId) {
  const target = { tabId: s.tabId };
  if (documentId) target.documentIds = [documentId];
  const [execution] = await chrome.scripting.executeScript({
    target, func:portalStep, args:[s.origin, request || {}]
  });
  return { ...execution.result, documentId: execution.documentId };
}
async function navigate() {
  const s = session;
  const current = ++revision;
  phase("Preparando", "Conferindo a petição…", "running");
  let failure = "access";
  try {
    if (!await allowed(s)) throw Error();
    if (revision !== current) return;
    failure = "origin";
    if (!s.tabId) {
      const tab = await chrome.tabs.create({ url: s.url });
      s.tabId = tab.id;
      if (revision !== current) return;
      $("show").hidden = false;
      log("Aba do tribunal aberta", new URL(s.url).hostname);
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
      if (!tab.url || new URL(tab.url).origin !== s.origin) return pause("origin");
      const view = await inspect(s);
      if (revision !== current) return;
      if (view.stop) return pause(view.stop);
      s.token = view.token;
      s.documentId = view.documentId;
      const filling = view.options.filter(key => key.startsWith("preencher"));
      const started = s.done.some(key => !key.startsWith("menu"));
      const options = filling.length ? filling : view.options.filter(key => {
        if (key === "proxima") return started;
        if (started && ["novaInicial","novoProcesso","menuPeticionamento","menuProcesso"].includes(key)) return false;
        return !s.done.includes(key);
      });
      if (!options.length) return pause("unknown");
      phase("Agente em ação", "Avaliando o " + systems[s.portal] + "…", "running");
      failure = "api_unavailable";
      const reply = await decide({ portal:s.portal, options, done:s.done.slice(-30) });
      if (revision !== current) return;
      if (apiFailure(reply)) return pause(apiFailure(reply));
      if (!reply.action) throw Error();
      const action = reply.action;
      if (!options.includes(action)) return pause("unknown");
      failure = "access";
      const pending = { token: view.token, action };
      if (filling.includes(action)) {
        const { fields } = await api("/" + s.id + "/filing-fields");
        if (revision !== current) return;
        if (fields.uf !== s.uf) return pause("access");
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
      if (filling.includes(action) || action === "proxima") {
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
$("dfClose").onclick = () => { showChat(); input.focus(); };
$("dfQueue").onclick = () => trigger("petitions");
$("districtLink").href = consultaDF;
function clearAttachment() {
  $("attachment").open = false;
  $("fileStatus").textContent = "";
  $("fileFields").hidden = true;
  $("file").replaceChildren();
  $("type").value = $("desc").value = "";
}
function clearCase() {
  clearAttachment();
  $("dfCase").hidden = true;
  $("dfDocs").open = false;
  $("dfDocs").hidden = true;
  $("dfLinks").replaceChildren();
  $("useData").checked = false;
  hideDFData();
}
function showDocuments(s, job) {
  const base = server + path(s.id) + "/documents/";
  const link = (name, file) => Object.assign(el("a", name), { href:base+file, target:"_blank", rel:"noopener noreferrer" });
  $("dfDocs").hidden = false;
  $("dfLinks").replaceChildren(el("strong", job.client_name || title(job)), link("PDF completo ↓", "report"),
    ...(s.cardRevision ? [link("Petição original ↓", "petition")] : []),
    link("Procuração ↓", "powerOfAttorney"), ...(job.sources || []).map((name,i) => link(name || "Original " + (i+1), "source-" + i)));
}
function hideDFData() {
  $("dfValues").replaceChildren();
  $("district").textContent = "";
  $("dfData").textContent = "Conferir dados para o cadastro";
}
$("dfDocs").ontoggle = () => { if (!$("dfDocs").open) hideDFData(); };
$("dfData").onclick = async () => {
  if ($("dfValues").childElementCount) return hideDFData();
  const s = session, current = revision;
  if (!s?.id || !s.df) return;
  $("dfData").disabled = true;
  try {
    const { fields } = await api("/" + s.id + "/filing-fields");
    if (s.cardRevision && !await allowed(s)) throw Error();
    if (revision !== current || !$("dfDocs").open) return;
    if (fields.uf !== "DF") return pause("access");
    $("district").textContent = orientacaoDF(fields);
    for (const [key, name] of Object.entries(fieldNames)) {
      if (!fields[key]) continue;
      const value = key === "caseValue" ? Number(fields[key]).toLocaleString("pt-BR", { minimumFractionDigits:2 }) : fields[key];
      $("dfValues").append(el("dt", name), el("dd", String(value)));
    }
    $("dfData").textContent = "Ocultar dados";
  } catch {
    if (revision === current) pause("access");
  } finally {
    $("dfData").disabled = false;
  }
};
$("readFiles").onclick = async () => {
  const s = session, current = revision;
  if (!s?.df || s.stage !== "paused") return;
  $("readFiles").disabled = true;
  $("fileStatus").textContent = "Conferindo os arquivos…";
  $("fileFields").hidden = true;
  $("file").replaceChildren();
  try {
    const [tab] = await chrome.tabs.query({ active:true, currentWindow:true });
    if (current !== revision) return;
    if (!isPje(tab) || tab.status !== "complete") return pause("inactive");
    if (!await allowed(s)) return revision === current && pause("access");
    if (revision !== current) return;
    const [execution] = await chrome.scripting.executeScript({ target:{tabId:tab.id}, func:listarAnexos, args:[s.df] });
    if (current !== revision) return;
    const files = execution?.result?.files;
    if (!files?.length) throw Error();
    s.tabId = tab.id;
    $("show").hidden = false;
    $("file").replaceChildren(new Option("Escolha um arquivo",""), ...files.map(f=>new Option(f,f)));
    $("fileFields").hidden = false;
    $("fileStatus").textContent = "";
    $("file").focus();
  } catch {
    if (current === revision) $("fileStatus").textContent = "Abra a seção Anexos no PJe e confira se os arquivos foram carregados.";
  } finally {
    $("readFiles").disabled = false;
  }
};
$("file").onchange = () => { $("type").value = $("desc").value = ""; };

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
async function runVisual(s, current) {
  const { signal } = s.agent = new AbortController();
  $("engineLabel").textContent = "Análise visual";
  s.timeline.open = true;
  const authorized = () => allowed(s).catch(() => false);
  const data = {};
  function preview(image) {
    phase("Autorizar esta rodada?", "Confira a prévia. Até 12 imagens em 6 minutos. Pause para interromper.", "confirm");
    $("visionScope").textContent = "Confira o processo. O PJe pode gravar as alterações. " +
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
        phase("Análise visual", "Conferindo a aba…", "running");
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
    else phase("Análise visual · " + (n+1), event === "observe" ? "Conferindo a tela da aba vinculada…"
      : event === "think" ? "Analisando a imagem para escolher a próxima ação…" : visualLabels[event] + "…", "running");
    bottom(true);
  }
  try {
    if (s.id && $("useData").checked) {
      const result = await api("/" + s.id + "/filing-fields").catch(() => null);
      if (revision !== current) return;
      if (result?.fields?.uf !== "DF") return pause("access");
      for (const key of Object.keys(fieldNames)) if (result.fields[key]) data[key] = result.fields[key];
    }
    const file = $("file").value;
    if (file && $("attachment").open) {
      data.attachmentFilename = file;
      if ($("type").value.trim()) data.attachmentType = $("type").value.trim();
      if ($("desc").value.trim()) data.attachmentDescription = $("desc").value.trim();
    }
    const stop = await navegarComVisao({ tabId:s.tabId, mode:s.df,
      data, signal, authorized, preview, notify, decide:async request => {
        const reply = await decide(request);
        const reason = apiFailure(reply);
        if (reason) throw Object.assign(Error(), { reason });
        return reply;
      } });
    if (revision !== current) return;
    pause(stop);
  } catch (error) {
    if (revision === current) pause(error.reason || "changed");
  }
}

$("resume").onclick = () => resumeAgent();
$("pause").onclick = () => pause("manual");
$("show").onclick = () => chrome.tabs.update(session.tabId, { active: true }).catch(() => pause("closed"));
chrome.runtime.onMessage.addListener((message, sender) => {
  if (session?.agent && sender.tab?.id === session.tabId && message.visualInterrupted === true) return pause("manual");
  if (session?.df && session.stage === "paused" && Number.isInteger(message.visaoAutorizada))
    void resumeAgent(message.visaoAutorizada);
  if (session?.token && sender.tab?.id === session.tabId && message.interrupted === session.token) pause("manual");
});
chrome.tabs.onRemoved.addListener(id => {
  if (session?.tabId !== id) return;
  if (session.df) {
    session.tabId = null;
    $("show").hidden = true;
    clearAttachment();
    pause("inactive");
    if (session.stage === "paused") $("resume").textContent = "Abrir PJe";
  } else pause("closed");
});
chrome.tabs.onActivated.addListener(info => {
  if (!session?.tabId || info.tabId === session.tabId) return;
  if (!$("pause").hidden) pause("inactive");
});
chrome.tabs.onUpdated?.addListener((id, change) => {
  if (!session?.agent || id !== session.tabId) return;
  if (change.url && !change.url.startsWith(dfOrigin + "/pje/")) return pause("origin");
  if (session.stage === "confirm" && (change.status === "loading" || change.url)) pause("changed");
});
window.addEventListener("pagehide", finish);
reset();
async function checkConnection(configure) {
  $("engine").disabled = true;
  const error = connection(await decide({ ping:true }));
  $("engine").disabled = false;
  if (session?.agent) return;
  showConnection(error);
  if (!configure) return;
  if (error === "bridge") return response(reasons.bridge);
  apiState(!error);
  apiMessage(error ? "" : "Chave configurada. Você pode testar o acesso ou substituir a chave.");
  $("apiDialog").showModal();
}
function apiState(saved) {
  $("apiVerify").hidden = $("apiRemove").hidden = !saved;
  $("apiSave").textContent = saved ? "Validar e substituir" : "Validar e salvar";
  $("apiKey").placeholder = saved ? "Cole uma nova chave" : "Cole sua chave aqui";
}
function apiMessage(text, error = false) {
  $("apiStatus").textContent = text;
  $("apiStatus").classList.toggle("error", error);
}
async function configureApi(request) {
  $("apiKey").value = "";
  const controls = [...$("apiForm").elements];
  for (const control of controls) control.disabled = true;
  apiMessage(request.remove ? "Removendo…" : "Verificando acesso ao modelo…");
  const reply = await decide(request);
  for (const control of controls) control.disabled = false;
  if (reply?.removed) {
    apiState(false);
    showConnection("api_required");
    apiMessage("Chave removida deste computador. Para revogá-la, acesse a OpenAI.");
  } else {
    const error = connection(reply);
    if (error) {
      apiMessage(reasons[error], true);
      if (request.verify) showConnection(error);
    } else {
      apiState(true);
      showConnection(null);
      apiMessage(request.verify ? "Acesso ao modelo confirmado." : "Chave salva. O chat e o agente já podem usar a API.");
    }
  }
  $("apiClose").focus();
}
$("apiForm").onsubmit = event => {
  event.preventDefault();
  const apiKey = $("apiKey").value.trim();
  void configureApi({ apiKey });
};
$("apiVerify").onclick = () => configureApi({ verify:true });
$("apiRemove").onclick = () => {
  if (confirm("Remover a chave da Audita deste usuário do Windows?")) void configureApi({ remove:true });
};
$("apiClose").onclick = () => $("apiDialog").close();
$("apiDialog").oncancel = event => { if ($("apiClose").disabled) event.preventDefault(); };
$("apiDialog").onclose = () => { $("apiKey").value = ""; };
$("setupApi").onclick = $("engine").onclick = () => checkConnection(true);
void checkConnection(false);
