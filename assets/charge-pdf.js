// O iPhone pode abrir um PDF em tela cheia mesmo com o atributo download.
// Prepare o arquivo antes do toque que chama o compartilhamento nativo.
export function appleMobile(nav = navigator) {
  return /iPhone|iPad|iPod/i.test(nav.userAgent) ||
    (nav.platform === "MacIntel" && nav.maxTouchPoints > 1);
}

export function canSharePdf(file, nav = navigator) {
  try {
    return typeof nav.share === "function" && nav.canShare?.({files: [file]}) === true;
  } catch {
    return false;
  }
}

export function downloadChargePdf(blob, filename) {
  if (appleMobile() && typeof HTMLDialogElement !== "undefined") {
    return showApplePdf(blob, filename);
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

export function bindChargePdfLinks(stage) {
  if (!appleMobile() || typeof HTMLDialogElement === "undefined") return;
  stage.addEventListener("click", event => {
    const link = event.target.closest(".charge-completion-actions a");
    if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    showApplePdf(link.href, link.download || "documento-completo-audita.pdf");
  });
}

async function showApplePdf(source, filename) {
  const dialog = document.createElement("dialog");
  dialog.className = "charge-pdf-sheet";
  dialog.setAttribute("aria-label", "PDF da análise");
  dialog.innerHTML = `
    <div class="charge-pdf-tools">
      <button type="button" data-close>Voltar</button>
      <button type="button" data-save disabled>Salvar PDF</button>
    </div>
    <p role="status">Preparando PDF…</p>
    <div class="charge-pdf-page"></div>
    <div class="charge-pdf-links">
      <a target="_blank" rel="noopener noreferrer" hidden>Abrir no navegador</a>
      <a download hidden>Baixar PDF</a>
    </div>`;
  const save = dialog.querySelector("[data-save]");
  const status = dialog.querySelector('[role="status"]');
  const [open, download] = dialog.querySelectorAll("a");
  const controller = new AbortController();
  let url;
  const close = () => dialog.close();
  dialog.querySelector("[data-close]").onclick = close;
  dialog.addEventListener("close", () => {
    controller.abort();
    window.removeEventListener("audita:auth-changed", close);
    if (url) URL.revokeObjectURL(url);
    dialog.remove();
  }, {once:true});
  window.addEventListener("audita:auth-changed", close);
  document.body.append(dialog);
  dialog.showModal();
  try {
    let blob = source;
    if (typeof source === "string") {
      const response = await fetch(source, {signal:controller.signal, cache:"no-store", mode:"same-origin"});
      if (!response.ok || !response.headers.get("content-type")?.startsWith("application/pdf")) throw new Error();
      blob = await response.blob();
    }
    if (!dialog.open) return;
    if (!blob.size) throw new Error();
    const file = new File([blob], filename, {type:"application/pdf"});
    url = URL.createObjectURL(file);
    open.href = typeof source === "string" ? source.replace(/([?&])download=1$/, "") : url;
    download.href = typeof source === "string" && source.endsWith("download=1") ? source : url;
    download.download = filename;
    open.hidden = download.hidden = false;
    const frame = document.createElement("iframe");
    frame.title = "Prévia do PDF";
    frame.src = url;
    dialog.querySelector(".charge-pdf-page").append(frame);
    const share = canSharePdf(file);
    const fallback = "Se o PDF abrir no Safari, toque em Compartilhar e escolha “Salvar em Arquivos”.";
    status.textContent = share ? "Toque em Salvar PDF e escolha “Salvar em Arquivos”." : fallback;
    save.disabled = false;
    save.onclick = async () => {
      if (!share) return download.click();
      save.disabled = true;
      try {
        await navigator.share({files:[file]});
      } catch (error) {
        if (error.name !== "AbortError") status.textContent = "Use Baixar PDF. " + fallback;
      } finally {
        save.disabled = false;
      }
    };
  } catch {
    if (dialog.open) status.textContent = "Não foi possível abrir o PDF. Volte e tente novamente.";
  }
}
