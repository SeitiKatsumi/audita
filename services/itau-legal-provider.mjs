import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

// Arquivo privado do servidor. Nunca aceite os dados do escritório pelo formulário.
export function getItauLegalProvider(file = process.env.AUDITA_LEGAL_PROVIDER_FILE || join(homedir(), '.audita', 'legal-provider-1812.json')) {
  let provider;
  try {
    provider = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw new Error('Não foi possível ler a configuração do escritório.');
  }
  const keys = ['lawyerEmail','firmName','fullName','document','oabUf','oabNumber','email','address','phone',
    'nationality','maritalStatus','payoutBank','payoutAgency','payoutAccount','payoutPix'];
  if (!keys.every(k => typeof provider?.[k] === 'string' && provider[k].trim()) ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(provider.lawyerEmail)) {
    throw new Error('Configuração do escritório incompleta.');
  }
  return provider;
}
