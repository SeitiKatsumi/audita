const CHAT_PATH = "/chat";
const PLANS_PATH = "/planos";
const SUPER_ADMIN_PATH = "/super-admin";

// Browsers seek through a video with single byte ranges. Ignore unsupported multipart requests.
export function resolveVideoRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header);
  if (!match || (!match[1] && !match[2])) return { status: 200, start: 0, end: size - 1 };

  const [, first, last] = match;
  const start = first ? Number(first) : Math.max(0, size - Number(last));
  const end = first && last ? Math.min(Number(last), size - 1) : size - 1;
  if (start > end) return { status: 416 };
  return { status: 206, start, end };
}

export function resolveUiRoute(pathname) {
  const path = String(pathname || "/");
  if (["/advogados", "/advogados/", "/advogado", "/advogados.html"].includes(path)) return { type: "redirect", location: "/#advogados" };

  if (path === "/chat/") {
    return {
      type: "redirect",
      location: CHAT_PATH,
    };
  }

  if (path === "/" || path === "/index.html" || path === CHAT_PATH) {
    return {
      type: "file",
      path: "/index.html",
    };
  }

  if (path === `${PLANS_PATH}/`) {
    return {
      type: "redirect",
      location: PLANS_PATH,
    };
  }

  if (path === PLANS_PATH) {
    return {
      type: "file",
      path: "/plans.html",
    };
  }

  if (path === `${SUPER_ADMIN_PATH}/`) {
    return {
      type: "redirect",
      location: SUPER_ADMIN_PATH,
    };
  }

  if (path === SUPER_ADMIN_PATH) {
    return {
      type: "file",
      path: "/super-admin.html",
    };
  }

  return {
    type: "file",
    path,
  };
}
