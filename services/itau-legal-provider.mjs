import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

// O modelo do Itaú só completa o cadastro local quando a fila já vinculou o mesmo escritório.
export function itauOfficeForCase(contract, lawyer, registered, file = process.env.AUDITA_ITAU_OFFICE_FILE || join(homedir(), '.audita', 'itau-office-2312.json')) {
  if (contract?.mode !== 'success' || contract.otherBank) return registered;
  const model = getItauLegalProvider(file);
  if (!model || model.lawyerEmail.toLowerCase() !== lawyer.email.toLowerCase()) return registered;
  if (!registered) return model;
  const digits = value => String(value).replace(/\D/g, '');
  if (registered.lawyerEmail.toLowerCase() !== lawyer.email.toLowerCase() ||
      digits(registered.document) !== digits(model.document) ||
      registered.oabUf !== model.oabUf || digits(registered.oabNumber) !== digits(model.oabNumber)) return registered;
  // Um cadastro existente sempre prevalece, inclusive para conta, titular e chave Pix.
  const {district, postalCode, city, uf} = model;
  return {district, postalCode, city, uf, ...registered};
}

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
