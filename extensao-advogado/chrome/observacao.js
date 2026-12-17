// Executada no mundo isolado da própria aba. Não devolve texto nem valores ao modelo.
export async function observar({ mode, op, token }) {
  const local = mode === "treino";
  const old = globalThis.auditaVisao;
  const gesture = globalThis.auditaGesto;
  if (op === "cancel") {
    if (old?.token === token) old.controller.abort();
    if (gesture?.token === token) gesture.stop();
    return {};
  }
  if (window.top !== window || document.hidden) return { reason: "inactive" };
  if (local ? location.href !== chrome.runtime.getURL("treino-df.html") :
    location.origin !== "https://pje.tjdft.jus.br" || !location.pathname.startsWith("/pje/")) return { reason: "origin" };
  if (op === "check") {
    if (!old || old.token !== token || !old.valid()) return {ok:false};
    old.clearMark();
    return {ok:true};
  }
  old?.controller.abort();
  gesture?.stop();

  const visible = e => e.getClientRects().length && e.checkVisibility({ checkOpacity:true, checkVisibilityCSS:true });
  const blocked = () => /\/(login|logout|autentica|sso|certificado|senha|token|assinador)/i.test(location.pathname) ||
    [...document.querySelectorAll("h1,h2,h3,[role=heading],legend")].some(e => visible(e) &&
      /^(entrar|login|sessão expirada|autenticação|certificado digital|senha|token|captcha)\b/i.test(e.innerText.trim())) ||
    [...document.querySelectorAll('input[type=password],input[autocomplete="one-time-code"],[class*="captcha" i],iframe[src*="captcha" i],input[autocomplete=username]')].some(visible);
  if (!document.body || blocked()) return { reason: "login" };
  if (local && document.getElementById("resultado")?.textContent.startsWith("Treino concluído")) return { completed:true };
  if (document.readyState !== "complete" || document.visibilityState !== "visible" || visualViewport?.scale !== 1)
    return { reason:"loading" };
  const { innerWidth:width, innerHeight:height, scrollX:left, scrollY:top } = window;
  const href = location.href;
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const signal = controller.signal;
  // O advogado pode intervir inclusive entre duas capturas, durante a atualização do formulário.
  const input = new AbortController();
  const stop = () => {
    input.abort();
    clearTimeout(expire);
    if (globalThis.auditaGesto?.token === token) delete globalThis.auditaGesto;
  };
  const expire = setTimeout(stop, 125000);
  globalThis.auditaGesto = { token, stop };
  function interrupt(event) {
    if (!event.isTrusted) return;
    stop();
    cancel();
    chrome.runtime?.sendMessage({visualInterrupted:true}).catch(() => {});
  }
  for (const event of ["pointerdown","keydown","wheel","touchstart"])
    window.addEventListener(event, interrupt, {capture:true, passive:true, signal:input.signal});
  // Marca transitória para recusar um frame de outra aba, mesmo se o usuário trocar e voltar.
  const colors = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => 24 + b % 208);
  const mark = document.createElement("div");
  mark.setAttribute("aria-hidden","true");
  mark.style.cssText = "all:initial!important;position:fixed!important;left:0!important;top:0!important;width:48px!important;height:10px!important;pointer-events:none!important;z-index:2147483647!important;display:flex!important";
  const root = mark.attachShadow({ mode:"closed" });
  for (let i = 0; i < 12; i += 3) {
    const box = document.createElement("div");
    box.style.cssText = "width:12px;height:10px;background:rgb(" + colors.slice(i,i+3) + ")";
    root.append(box);
  }
  document.documentElement.append(mark);
  const fields = [...document.querySelectorAll("input:not([type=hidden]),select,textarea")].filter(visible);
  const unchanged = fields.map(e => {
    const v = e.value, c = e.checked;
    return () => e.isConnected && e.value === v && e.checked === c;
  });
  const watcher = new MutationObserver(records => {
    const own = n => n === mark || n.nodeType === 1 && n.hasAttribute("data-audita-cursor");
    if (records.some(r => !(r.type === "childList" && [...r.addedNodes,...r.removedNodes].every(own)))) cancel();
  });
  const valid = () => !signal.aborted && !document.hidden && location.href === href &&
    width === innerWidth && height === innerHeight && left === scrollX && top === scrollY &&
    !blocked() && unchanged.every(f => f());
  const release = () => {
    watcher.disconnect();
    clearTimeout(timer);
    mark.remove();
    if (globalThis.auditaVisao?.token === token) delete globalThis.auditaVisao;
    controller.abort();
  };
  const timer = setTimeout(cancel, 125000);
  globalThis.auditaVisao = { token, controller, valid, release, clearMark: () => mark.remove() };
  signal.addEventListener("abort", release, { once:true });
  for (const event of ["pagehide","visibilitychange","keydown","pointerdown","input","change","wheel","scroll","resize"])
    window.addEventListener(event, cancel, {capture:true, passive:true,signal});
  watcher.observe(document.documentElement, { childList:true, subtree:true, attributes:true, characterData:true });
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  if (!valid()) { cancel(); return { reason:"changed" }; }

  const masks = [], points = [];
  function cover(rect, filled=false) {
    const { x,y,width:w,height:h } = rect;
    if (w && h && x+w > 0 && y+h > 0 && x < width && y < height) masks.push([x,y,w,h,filled]);
  }
  if (!local) {
    // Máscara preventiva. Imagens podem conter dados que o DOM não identifica.
    for (const e of document.querySelectorAll('img,iframe,canvas,object,video,embed,svg,[contenteditable=true],input[type=file],[style*="url(" i]'))
      if (visible(e)) cover(e.getBoundingClientRect());
    for (const e of fields) {
      if (["radio","checkbox","file"].includes(e.type)) continue;
      if (["submit","button","reset"].includes(e.type) && /^(Adicionar|Assinar documentos|Protocolar( inicial)?|Salvar|Enviar|Avançar|Voltar|Cancelar|Confirmar|Limpar|Próximo|Incluir)$/i.test(e.value.trim())) continue;
      if (e.tagName === "SELECT" && /^(Selecione[. …]*|Petição( Inicial)?)$/i.test(e.selectedOptions[0]?.text.trim())) continue;
      if (e.value || e.placeholder) cover(e.getBoundingClientRect(), !!e.value);
    }
    const ui = /^(?:processo|documento|petição|incluir|novo|nova|juntar|juntada|cadastrar|anexo|adicionar|arquivo|pdf|tipo|descrição|inicial|iniciais|intermediária|editor|texto|sua|selecione|opcional|número|sigiloso|sigilo|assinatura|assinar|protocolar|protocolo|salvar|avançar|próximo|próxima|voltar|cancelar|limpar|confirmar|enviar|fechar|excluir|remover|alterar|atualizar|peticionar|ações|menu|painel|advogado|dados|assunto|parte|característica|polo|ativo|passivo|autor|autora|requerente|réu|requerido|representante|valor|causa|classe|matéria|judicial|competência|jurisdição|nome|completo|cpf|cnpj|telefone|email|e-mail|cep|logradouro|cidade|endereço|bairro|complemento|uf|específicos|detalhes|consulta|pesquisar|autos|pje|tjdft|segredo|justiça|indicar|principal|outros|anexar|certificado|digital|entrar|login|obrigatório|de|dos|das|do|da|e|em|ao|no|na)s?$/iu;
    const walker = document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (walker.nextNode()) {
      const node = walker.currentNode, e = node.parentElement, text = node.nodeValue.trim();
      if (!text || !e || e.closest("script,style,option,textarea,svg") || text.length <= 90 && text.split(/[\s:*().\/–]+/).every(word => !word || ui.test(word))) continue;
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) cover(r);
      if (masks.length > 2200) { cancel(); return {reason:"blocked"}; }
    }
  }
  // Pontos de referência geométricos para a visão, sem informar uma lista de ações.
  for (const el of document.querySelectorAll('button,input,select,textarea,a,[role=button],[role=tab],[role=menuitem]')) {
    if (!visible(el) || el.matches(":disabled,[readonly]")) continue;
    const r = el.getBoundingClientRect(), x = r.left+r.width/2, y = r.top+r.height/2;
    if (x < 0 || x >= width || y < 0 || y >= height || !el.contains(document.elementFromPoint(x,y))) continue;
    points.push([x,y,r.width,r.height]);
  }
  return { width,height,colors,masks,points };
}
