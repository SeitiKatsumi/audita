import {test} from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync,rmSync,readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readOffice,installOffice } from '../services/lawyer-office.mjs';

test('perfil do escritório é cifrado por advogado e a instalação não substitui os dados vigentes',()=>{
  const base=mkdtempSync(join(tmpdir(),'audita-office-'));
  try {
    const office={firmName:'Exemplo fictício',payoutAccount:'123456789-1'};
    const key=randomBytes(32);
    assert.equal(readOffice(2,key,base),null);
    assert.deepEqual(installOffice(2,key,office,base),office);
    assert.deepEqual(installOffice(2,key,{payoutAccount:'000'},base),office);
    assert.doesNotMatch(readFileSync(join(base,'legal-providers','office-2.enc'),'utf8'),/123456789-1|payoutAccount/);
    assert.throws(()=>readOffice(2,randomBytes(32),base));
    assert.equal(readOffice(3,key,base),null);
    assert.throws(()=>readOffice('../3',key,base));
  } finally {rmSync(base,{recursive:true,force:true})}
});
