import {test} from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync,rmSync,writeFileSync,mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readOffice } from '../services/lawyer-office.mjs';
import { sealIr } from '../services/ir-exemption-domain.mjs';

test('leitura da configuração privada respeita o advogado, o caminho e a chave',()=>{
  const base=mkdtempSync(join(tmpdir(),'audita-office-'));
  try {
    const office={firmName:'Exemplo fictício',payoutAccount:'123456789-1'};
    const key=randomBytes(32);
    assert.equal(readOffice(2,key,base),null);
    mkdirSync(join(base,'legal-providers'));
    const encrypted=sealIr(office,key,'audita:office:1812:2');
    for (const id of [2,3]) writeFileSync(join(base,'legal-providers','office-'+id+'.enc'),encrypted);
    assert.deepEqual(readOffice(2,key,base),office);
    assert.throws(()=>readOffice(2,randomBytes(32),base));
    assert.throws(()=>readOffice(3,key,base));
    assert.throws(()=>readOffice('../3',key,base));
  } finally {rmSync(base,{recursive:true,force:true})}
});
