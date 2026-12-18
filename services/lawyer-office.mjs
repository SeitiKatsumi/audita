import { openIr, sealIr } from './ir-exemption-domain.mjs';
import { readFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const context = id => 'audita:office:1812:'+id;
const location = (id, base) => {
  if (!/^[1-9][0-9]*$/.test(String(id))) throw new Error('Identificação profissional inválida.');
  return join(base, 'legal-providers', 'office-'+id+'.enc');
};

export function readOffice(id, key, base='/audita-private') {
  const path=location(id,base);
  if (!existsSync(path)) return null;
  return openIr(readFileSync(path,'utf8'),key,context(id));
}

export function installOffice(id, key, provider, base='/audita-private') {
  const path=location(id,base);
  if (!key || !existsSync(base)) throw new Error('Configuração privada indisponível.');
  mkdirSync(join(base,'legal-providers'),{recursive:true,mode:0o700});
  try {
    writeFileSync(path,sealIr(provider,key,context(id)),{encoding:'utf8',flag:'wx',mode:0o600});
  } catch(error) {
    if (error.code!=='EEXIST') throw error;
  }
  return readOffice(id,key,base);
}
