import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { isAbsolute, join } from "node:path";

const repository = "HKCU\\Software\\Classes\\Local Settings\\Software\\Microsoft\\Windows\\CurrentVersion\\AppModel\\Repository\\Packages";
const packagePattern = /^OpenAI\.Codex_[\d.]+_(?:x64|arm64|x86)__2p2nqsd0c76g0$/i;

export function run(file, args) {
  return execFileSync(file, args, {
    encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"], timeout: 10000,
  }).trim();
}

export function registry(args) {
  return run(join(process.env.SystemRoot, "System32", "reg.exe"), args);
}

function storeExecutables() {
  try {
    const keys = registry(["query", repository, "/f", "OpenAI.Codex_*__2p2nqsd0c76g0", "/k"]);
    const packages = keys.split(/\r?\n/).map(line => line.trim().split("\\").pop())
      .filter(name => packagePattern.test(name)).sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
    return packages.flatMap(name => {
      try {
        const info = registry(["query", repository + "\\" + name, "/v", "PackageRootFolder"]);
        const root = info.match(/^\s*PackageRootFolder\s+REG_SZ\s+(.+)$/mi)?.[1].trim();
        if (root?.toLowerCase().endsWith("\\windowsapps\\" + name.toLowerCase())) {
          return [join(root, "app", "resources", "codex.exe")];
        }
      } catch { /* A Store pode estar substituindo esta versão. */ }
      return [];
    });
  } catch {
    return [];
  }
}

// O Chrome pode manter um PATH antigo após uma atualização da Store.
// Nunca procure o executável na pasta de extração ou no diretório de trabalho.
export function findCodex() {
  const pathDirs = (process.env.PATH || "").split(";").map(dir => dir.replace(/^"|"$/g, "")).filter(isAbsolute);
  const candidates = [...storeExecutables(), ...pathDirs.map(dir => join(dir, "codex.exe"))];
  for (const path of new Set(candidates)) {
    if (!isAbsolute(path) || !existsSync(path)) continue;
    try {
      if (run(path, ["--version"]).startsWith("codex-cli ")) return path;
    } catch { /* Tente o próximo executável. */ }
  }
  throw Error("Instale ou atualize o aplicativo Codex, entre na sua conta e tente novamente.");
}
