import { observar } from "./observacao.js";
import { acaoVisual } from "./acao-visual.js";

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const fail = reason => { throw Object.assign(new Error("Sessão interrompida"), { reason }); };

// A captura do Chrome pertence à janela. A marca prova que ela veio do documento observado.
export async function prepararImagem(png, view) {
  const image = new Image();
  image.src = png;
  await image.decode();
  const { width, height, colors, masks, points } = view;
  const scale = image.width / width;
  if (Math.abs(height * scale - image.height) > 4 || scale < 0.4) fail("changed");
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext("2d", { willReadFrequently:true });
  ctx.drawImage(image, 0, 0);
  for (let i = 0; i < 4; i++) {
    const pixel = ctx.getImageData(Math.floor((6+12*i)*scale),Math.floor(5*scale),1,1).data;
    if ([0,1,2].some(k => Math.abs(colors[3*i+k] - pixel[k]) > 18)) fail("changed");
  }
  ctx.scale(scale,scale);
  ctx.fillStyle = "#edf2f5";
  ctx.fillRect(0,0,50,12);
  for (const [x,y,w,h,filled] of masks) {
    ctx.fillStyle = "#dae2e8";
    ctx.fillRect(x-2,y-2,w+4,h+4);
    if (filled && w > 30) {
      ctx.fillStyle = "#4c6175";
      ctx.font = "14px system-ui";
      ctx.fillText("•••", x+5, y+h/2+4);
    }
  }
  // Coordenadas de referência desenhadas sobre a captura. Não substituem a leitura da imagem.
  ctx.font = "bold 11px monospace";
  for (const [x,y,w,h] of points) {
    const text = Math.round(1000*x/width) + "," + Math.round(1000*y/height);
    const size = ctx.measureText(text).width + 5;
    const a = Math.max(0, Math.min(width-size, w < 70 ? x-size/2 : x+w/2-size));
    const b = y+h/2+13 < height ? y+h/2 : Math.max(0,y-h/2-13);
    ctx.fillStyle = "#005952";
    ctx.fillRect(a,b,size,13);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(text,a+2,b+10);
  }
  const out = document.createElement("canvas");
  for (let limit = 1800; limit >= 820; limit -= 230) {
    const ratio = Math.min(1,limit/Math.max(canvas.width,canvas.height));
    out.width = Math.round(canvas.width*ratio);
    out.height = Math.round(canvas.height*ratio);
    out.getContext("2d").drawImage(canvas,0,0,out.width,out.height);
    const src = out.toDataURL("image/png");
    if (src.startsWith("data:image/png;") && src.length < 2*1024*1024) return src;
  }
  fail("blocked");
}

const actions = ["click","fill","select","scrollDown","scrollUp","wait","review","pause"];
function validate(answer, fields, mode) {
  if (!answer || Object.keys(answer).sort().join(",") !== "action,value,x,y") fail("api_unavailable");
  const { action, x, y, value } = answer;
  if (!actions.includes(action) || ![x,y].every(n => Number.isInteger(n) && n >= 0 && n <= 1000)) fail("blocked");
  if (action === "select") {
    const type = mode === "inicial" ? "Petição Inicial" : "Petição";
    if (value !== type && !(value === "attachmentType" && fields.includes(value))) fail("blocked");
  } else if (action === "fill" ? !fields.includes(value) || value === "attachmentType" : value !== "") fail("blocked");
}

export async function navegarComVisao({ tabId, mode, data, signal, authorized, preview, notify, decide }) {
  if (!["inicial","juntada"].includes(mode)) fail("blocked");
  const fields = Object.keys(data).filter(k => k !== "attachmentFilename");
  const history = [];
  const start = Date.now();
  let previous, current, waits = 0;
  function alive() {
    if (signal.aborted) fail("manual");
    if (Date.now() - start > 6*60*1000) fail("limit");
  }
  async function tab() {
    alive();
    const [active] = await chrome.tabs.query({ active:true, currentWindow:true });
    if (active?.id !== tabId) fail("inactive");
    if (!active.url) fail("permission");
    if (active.url.startsWith("https://sso.cloud.pje.jus.br/")) fail("login");
    if (!active.url.startsWith("https://pje.tjdft.jus.br/pje/")) fail("origin");
    if (/\/(?:login|logout|autentica|sso|certificado|senha|token|assinador)/i.test(new URL(active.url).pathname)) fail("login");
    if (active.pendingUrl || active.status !== "complete") fail("loading");
    if (!(await chrome.windows.get(active.windowId)).focused) fail("inactive");
    alive();
    return active;
  }
  async function run(op, frame, request = {}) {
    const args = { ...request, token:frame.token, op, mode };
    const target = { tabId };
    if (frame.documentId) target.documentIds = [frame.documentId];
    const [execution] = await chrome.scripting.executeScript({
      target, func: op === "act" ? acaoVisual : observar, args:[args]
    }).catch(error => {
      if (/permission|cannot access|not allowed|permissão/i.test(error?.message)) fail("permission");
      if (/no tab|tab was closed/i.test(error?.message)) fail("closed");
      fail("changed");
    });
    if (!execution) fail("changed");
    frame.documentId = execution.documentId;
    return execution.result;
  }
  const cancel = () => { if (current) void run("cancel",current).catch(() => {}); };
  signal.addEventListener("abort",cancel,{ once:true });
  async function check(frame) {
    await tab();
    const state = await run("check",frame);
    if (!state?.ok) fail(state?.reason || "changed");
    alive();
  }
  try {
    for (let n=0; n<12; n++) {
      alive();
      notify("observe", n);
      if (!await authorized()) fail("access");
      const active = await tab();
      const frame = current = { token:crypto.randomUUID() };
      const view = await run("observe",frame);
      if (!view?.colors) fail(view?.reason || "changed");
      await tab();
      const png = await chrome.tabs.captureVisibleTab(active.windowId,{ format:"png" }).catch(()=>fail("permission"));
      await check(frame);
      const image = await prepararImagem(png,view);
      alive();
      if (previous === image && history.length && !history.at(-1).startsWith("wait:")) fail("unchanged");
      if (!n && !await preview(image)) fail("manual");
      if (!n && !await authorized()) fail("access");
      await check(frame);
      notify("think",n);
      const answer = await decide({visual:true,mode,fields,history:[...history],image});
      alive();
      validate(answer,fields,mode);
      await check(frame);
      const {action,x,y,value} = answer;
      if (action === "review" || action === "pause") return action;
      if (action === "wait") {
        if (++waits > 2) fail("unchanged");
        cancel();
      } else {
        waits = 0;
        if (!await authorized()) fail("access");
        await check(frame);
        notify(action,n);
        const payload = {};
        if (action === "fill" || value === "attachmentType") payload[value] = data[value];
        if (value.startsWith("attachment")) payload.attachmentFilename = data.attachmentFilename;
        const result = await run("act",frame,{action,x,y,value,data:payload});
        alive();
        if (!result?.ok) fail(result?.reason || "blocked");
        notify("done", n, action, result.label || value);
      }
      history.push(action + ":" + x + ":" + y);
      previous = image;
      await wait(850);
    }
    return "limit";
  } finally {
    signal.removeEventListener("abort",cancel);
    cancel();
  }
}
