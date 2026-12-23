// Extrair em memória antes de enviar. O servidor continua recebendo os documentos
// individuais e validando tipo, tamanho e vínculo com o atendimento.
const MB = 1024 * 1024;
const types = { pdf: "application/pdf", csv: "text/csv", txt: "text/plain" };
const invalid = "ZIP inválido ou incompleto. Gere outro ZIP ou selecione os documentos diretamente.";
const limit = "Após abrir o ZIP, selecione até 60 documentos de 12 MB cada e 25 MB no total.";

const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
  return n;
});

async function unpack(bytes, method, size, checksum) {
  let stream = new Blob([bytes]).stream();
  if (method === 8) {
    let unzip;
    try { unzip = new DecompressionStream("deflate-raw"); }
    catch { throw new Error("Este navegador não abre ZIP. Atualize o navegador ou envie os documentos descompactados."); }
    stream = stream.pipeThrough(unzip);
  }
  const reader = stream.getReader();
  const output = new Uint8Array(size);
  let offset = 0, crc = 0xffffffff;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value.length > size - offset) throw new Error(invalid);
      output.set(value, offset);
      offset += value.length;
      for (const byte of value) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
    }
  } catch {
    await reader.cancel().catch(() => {});
    throw new Error(invalid);
  }
  if (offset !== size || ((crc ^ 0xffffffff) >>> 0) !== checksum) throw new Error(invalid);
  return output;
}

async function openZip(file, reserve) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const u16 = i => view.getUint16(i, true);
  const u32 = i => view.getUint32(i, true);
  // Diretório central do ZIP clássico. Os tamanhos no cabeçalho local podem ser zero.
  let end = bytes.length - 22;
  const min = Math.max(0, end - 65535);
  while (end >= min && (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== bytes.length)) end--;
  if (end < min || u16(end + 4) || u16(end + 6) || u16(end + 8) !== u16(end + 10)) throw new Error(invalid);
  const count = u16(end + 10), start = u32(end + 16);
  if (count > 1000 || start + u32(end + 12) !== end) throw new Error(invalid);
  let pos = start, ignored = 0;
  const entries = [];
  for (let i = 0; i < count; i++) {
    if (pos + 46 > end || u32(pos) !== 0x02014b50) throw new Error(invalid);
    const flags = u16(pos + 8), method = u16(pos + 10), crc = u32(pos + 16);
    const length = u32(pos + 20), size = u32(pos + 24), local = u32(pos + 42);
    const nameSize = u16(pos + 28), begin = pos + 46;
    pos = begin + nameSize + u16(pos + 30) + u16(pos + 32);
    if (pos > end || !nameSize || nameSize > 4096) throw new Error(invalid);
    const raw = bytes.subarray(begin, begin + nameSize);
    let path = new TextDecoder().decode(raw);
    if (!(flags & 0x800) && path.includes("�")) path = new TextDecoder("windows-1252").decode(raw);
    const parts = path.split(/[\\/]/);
    const name = parts.at(-1);
    if (!name || parts.includes("__MACOSX") || /^(?:\._|\.DS_Store$|Thumbs\.db$)/i.test(name)) continue;
    if (parts.includes("..") || /[\x00-\x1f]/.test(name)) throw new Error(invalid);
    if (flags & 1) throw new Error("O ZIP contém arquivos protegidos por senha. Envie uma cópia sem senha.");
    if (/\.zip$/i.test(name)) throw new Error("Há outro ZIP dentro deste arquivo. Selecione os ZIPs separadamente.");
    const extension = /\.(pdf|txt|csv)$/i.exec(name)?.[1].toLowerCase();
    if (!extension) { ignored++; continue; }
    reserve(size);
    if (method !== 0 && method !== 8) throw new Error("Use um ZIP comum, sem senha, com compactação padrão.");
    if (local + 30 > start || u32(local) !== 0x04034b50 || u16(local + 8) !== method ||
        u16(local + 6) !== flags || u16(local + 26) !== nameSize) throw new Error(invalid);
    const data = local + 30 + nameSize + u16(local + 28);
    if (data + length > start || !raw.every((b,j) => bytes[local + 30 + j] === b)) throw new Error(invalid);
    entries.push({name, type:types[extension], data, length, method, size, crc});
  }
  if (pos !== end) throw new Error(invalid);
  if (!entries.length) throw new Error("Não encontrei PDF, TXT ou CSV dentro do ZIP.");
  const files = [];
  for (const e of entries) {
    const content = await unpack(bytes.subarray(e.data, e.data + e.length), e.method, e.size, e.crc);
    files.push(new File([content], e.name, { type:e.type, lastModified:e.crc }));
  }
  return {files, ignored};
}

export async function expandChargeFiles(current, incoming) {
  let count = current.length, total = current.reduce((sum,file) => sum + file.size, 0);
  const reserve = size => {
    total += size;
    if (!size || size > 12 * MB || ++count > 60 || total > 25 * MB) throw new Error(limit);
  };
  if (incoming.length > 60 || incoming.reduce((n,file) => n + file.size, 0) > 25 * MB) throw new Error(limit);
  const files = [];
  let ignored = 0;
  for (const file of incoming) {
    if (/\.zip$/i.test(file.name)) {
      const result = await openZip(file, reserve);
      files.push(...result.files);
      ignored += result.ignored;
    } else {
      reserve(file.size);
      files.push(file);
    }
  }
  return {files, ignored};
}
