import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { openIr } from './ir-exemption-domain.mjs';

export function readOffice(id, key, base='/audita-private') {
  if (!/^[1-9][0-9]*$/.test(String(id))) throw new Error('Identificação profissional inválida.');
  const path=join(base,'legal-providers','office-'+id+'.enc');
  if (!existsSync(path)) return null;
  return openIr(readFileSync(path,'utf8'),key,'audita:office:1812:'+id);
}
