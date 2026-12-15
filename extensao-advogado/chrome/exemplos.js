// As peças de demonstração nunca entram na fila documental.
export const examples = [
  {
    id: "DEMO-SP-001", uf: "SP", city: "Campinas", title: "Cobrança indevida",
    fullName: "Autora Fictícia Audita", caseValue: 250,
    facts: "A Empresa Fictícia de Testes registrou uma segunda cobrança de R$ 250,00 por uma compra já paga. A autora solicitou a correção, mas o segundo débito permaneceu.",
    request: "Reconhecer a duplicidade e restituir o valor debitado em excesso."
  },
  {
    id: "DEMO-MG-002", uf: "MG", city: "Belo Horizonte", title: "Produto não entregue",
    fullName: "Autora Exemplo Minas", caseValue: 890,
    facts: "A autora pagou R$ 890,00 por uma mesa na Loja Fictícia MG. O prazo de entrega terminou e a loja não devolveu o pagamento após o cancelamento.",
    request: "Declarar encerrado o contrato e devolver o valor da compra."
  },
  {
    id: "DEMO-DF-003", uf: "DF", city: "Brasília", title: "Serviço cancelado",
    fullName: "Autor Exemplo Brasília", caseValue: 360,
    facts: "A Prestadora Fictícia DF confirmou o cancelamento de uma assinatura. Mesmo assim, cobrou mais três mensalidades de R$ 120,00, pagas por débito automático.",
    request: "Cessar as cobranças e restituir as três mensalidades."
  }
];

// Um caso por UF. O sistema indica apenas o destino da demonstração.
const regional = [
  ["AC", "Rio Branco", "Frete duplicado", 72, "A loja cobrou duas vezes o frete da mesma encomenda.", "Restituir o segundo frete."],
  ["AL", "Maceió", "Reserva cancelada", 640, "A pousada cancelou a estadia e reteve o sinal.", "Devolver o sinal da reserva."],
  ["AM", "Manaus", "Conserto incompleto", 480, "A oficina recebeu antecipadamente e devolveu o aparelho sem conserto.", "Devolver o preço do serviço."],
  ["AP", "Macapá", "Aula cancelada", 180, "A escola cancelou o curso antes da primeira aula.", "Reembolsar a matrícula."],
  ["BA", "Salvador", "Bagagem danificada", 515, "A transportadora entregou uma mala avariada. O orçamento de reparo corresponde ao valor pedido.", "Ressarcir o reparo da mala."],
  ["CE", "Fortaleza", "Assinatura renovada", 239.90, "A plataforma renovou um plano anual após o pedido de cancelamento.", "Cancelar a renovação e restituir a anuidade."],
  ["ES", "Vitória", "Entrega parcial", 315, "Foram pagos quatro itens. Apenas três foram entregues.", "Restituir o valor do item faltante."],
  ["GO", "Goiânia", "Sinal de locação", 750, "A locadora recebeu o sinal e informou que o veículo estava indisponível.", "Devolver o sinal recebido."],
  ["MA", "São Luís", "Cobrança de instalação", 149, "A operadora cobrou por instalação anunciada como gratuita.", "Restituir a instalação paga."],
  ["MS", "Campo Grande", "Peça incompatível", 390, "A peça entregue não correspondia ao modelo solicitado. A loja recebeu a devolução.", "Reembolsar o preço pago."],
  ["MT", "Cuiabá", "Evento adiado", 275, "O evento mudou de data e a organização não processou o reembolso solicitado.", "Restituir o ingresso."],
  ["PA", "Belém", "Compra extraviada", 680, "A remessa foi extraviada e a loja não reenviou o produto.", "Devolver o preço da compra."],
  ["PB", "João Pessoa", "Pacote de serviços", 325, "O fornecedor encerrou as atividades com cinco atendimentos pagos pendentes.", "Restituir o saldo não utilizado."],
  ["PE", "Recife", "Móvel com defeito", 1250, "A loja recolheu uma estante defeituosa e não entregou a substituta.", "Restituir o valor da estante."],
  ["PI", "Teresina", "Taxa não contratada", 112, "A fatura incluiu um serviço adicional que a parte autora não solicitou.", "Excluir o serviço e devolver o valor pago."],
  ["PR", "Curitiba", "Reparo em garantia", 420, "O fornecedor cobrou por um reparo previsto no termo de garantia apresentado.", "Reembolsar o custo do reparo."],
  ["RJ", "Rio de Janeiro", "Passagem cancelada", 960, "A empresa cancelou a viagem e não realizou o estorno prometido.", "Restituir o preço da passagem."],
  ["RN", "Natal", "Passeio suspenso", 280, "O passeio foi suspenso pela agência, sem nova data disponível.", "Devolver o adiantamento."],
  ["RO", "Porto Velho", "Pagamento em duplicidade", 169.50, "O estabelecimento confirmou duas transações para um único pedido.", "Estornar a transação adicional."],
  ["RR", "Boa Vista", "Equipamento devolvido", 549, "O fornecedor cobrou por um equipamento já devolvido mediante recibo.", "Reembolsar a cobrança paga."],
  ["RS", "Porto Alegre", "Encomenda incorreta", 810, "Foi entregue um produto diferente. A loja recolheu a encomenda sem fazer a troca.", "Devolver o preço pago."],
  ["SC", "Florianópolis", "Hospedagem indisponível", 1450, "A acomodação reservada estava ocupada e a hospedagem não foi fornecida.", "Restituir a reserva integralmente."],
  ["SE", "Aracaju", "Serviço interrompido", 195, "O serviço pré-pago ficou indisponível durante o mês contratado.", "Restituir a mensalidade."],
  ["TO", "Palmas", "Material não fornecido", 370, "O curso foi realizado sem a entrega do material adquirido separadamente.", "Devolver o valor referente ao material."]
];
for (const [uf, city, title, caseValue, facts, request] of regional) {
  examples.push({
    id: "DEMO-" + uf + "-" + String(examples.length + 1).padStart(3, "0"),
    uf, city, title, fullName: "Parte Fictícia Audita " + uf, caseValue,
    facts: "Parte ré fictícia · Empresa Exemplo " + uf + ". " + facts, request
  });
}
