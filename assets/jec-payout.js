export const successVersion = "2026-12-23-contract-7";
export const successNotice = "Sem entrada. Os honorários são de 30% do valor recebido. Despesas autorizadas e comprovadas ficam a seu cargo. Pode haver custas e sucumbência mesmo sem recuperação.";
export const otherBankVersion = "2026-12-18-contract-6";
export const payoutNotice = "O contrato prevê que o advogado receba os valores recuperados, retenha os honorários de 30% e repasse os 70% restantes à sua conta.";
export const otherBankPayoutNotice = "A petição pede 70% para você e 30% para o advogado, em contas separadas. Se o escritório receber o total, deverá prestar contas e repassar sua parte conforme o contrato, sem descontar os honorários novamente.";

export function payoutFields(claimant, escape, wide = "wide") {
  const input = (name, label, max) =>
    `<label><span>${label}</span><input name="${name}" maxlength="${max}" autocomplete="off" value="${escape(claimant[name] || "")}"></label>`;
  return `<div class="${wide}"><strong>Conta para recebimento <small>opcional</small></strong>
    <p>Use uma conta do titular. Se preferir, deixe os campos em branco e informe os dados ao advogado antes do protocolo. Nunca informe senha ou número do cartão.</p></div>
    ${input("payoutBank","Banco e código",120)}
    ${input("payoutAgency","Agência para recebimento",20)}
    <label><span>Tipo de conta</span><select name="payoutType"><option value="">Selecione</option>
      <option value="corrente" ${claimant.payoutType === "corrente" ? "selected" : ""}>Corrente</option>
      <option value="poupança" ${claimant.payoutType === "poupança" ? "selected" : ""}>Poupança</option></select></label>
    ${input("payoutAccount","Conta com dígito",30)}
    ${input("payoutPix","Chave Pix do titular (opcional)",128)}`;
}
export function readPayout(data) {
  return Object.fromEntries(["payoutBank","payoutAgency","payoutType","payoutAccount","payoutPix"]
    .map(name => [name, String(data.get(name) || "").trim()]).filter(([,value]) => value));
}
