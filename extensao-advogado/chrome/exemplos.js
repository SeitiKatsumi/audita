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
