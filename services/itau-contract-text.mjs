import { ITAU_CHARGE_PRICING } from "./billing-catalog.service.mjs";

// Texto integral do modelo fornecido pelo usuário em 28/10/2026.
export const ITAU_CONTRACT_PARAGRAPHS = [
  "CONTRATO DE PRESTAÇÃO DE SERVIÇOS ADVOCATÍCIOS COM HONORÁRIOS DE ÊXITO",
  "Pelo presente instrumento particular, de um lado:",
  "CLIENTE/CONTRATANTE: [nome completo], [nacionalidade], [estado civil], [profissão], portador(a) do RG nº [________] e inscrito(a) no CPF nº [________], residente e domiciliado(a) em [endereço completo], telefone [________], e-mail [________];",
  "e, de outro lado:",
  "ADVOGADO(A)/CONTRATADO(A): [nome completo ou sociedade de advocacia], inscrito(a) na OAB/[UF] sob n° [________], CPF/CNPJ nº [________], com endereço profissional em [________], telefone [________] e e-mail [________];",
  "resolvem celebrar este contrato, conforme as cláusulas seguintes.",
  "CLÁUSULA 1 — DO CONTEXTO E DO RELATÓRIO DE AUDITORIA",
  "1.1. O CLIENTE declara que recebeu ou solicitou à IA AUDITA relatório de auditoria financeira identificado como [título/número], datado de [data], referente a [banco, empresa, contrato, operação ou cobrança], no qual foram apontados possíveis valores ou direitos a investigar.",
  "1.2. O valor indicado no relatório, se houver, é estimativo e sujeito à conferência. O relatório não equivale a decisão judicial, reconhecimento de dívida pela parte contrária ou garantia de recebimento.",
  "1.3. Compete ao ADVOGADO analisar os documentos originais, verificar cálculos e pressupostos, avaliar a legislação aplicável, os prazos, as provas e a viabilidade jurídica do caso. O ADVOGADO poderá recomendar providência extrajudicial, ação judicial, outra medida cabível ou a não propositura da ação, justificando sua orientação ao CLIENTE.",
  "1.4. A IA AUDITA não é parte deste contrato, não representa o CLIENTE, não presta os serviços jurídicos aqui contratados e não garante o resultado. A contratação ocorre diretamente entre CLIENTE e ADVOGADO.",
  "CLÁUSULA 2 — DO OBJETO E DO ESCOPO",
  "2.1. O CLIENTE contrata o ADVOGADO para prestar serviços jurídicos relacionados à análise e eventual recuperação de valores referentes a:",
  "- Parte contrária: [nome/razão social e CPF/CNPJ, se conhecidos];",
  "- Contrato, conta ou operação: [identificação];",
  "- Período discutido: [________];",
  "- Tema da controvérsia: [________];",
  "- Valor estimado no relatório: R$ [________], sujeito à apuração.",
  "2.2. Uma vez confirmada a viabilidade e autorizada a medida pelo CLIENTE, os serviços poderão incluir:",
  "a) análise do relatório e da documentação fornecida;",
  "b) orientação sobre provas, riscos, prazos e estratégia;",
  "c) tentativa de solução extrajudicial e elaboração de notificação, se recomendável;",
  "d) elaboração e ajuizamento de ação relacionada ao objeto acima;",
  "e) acompanhamento do processo, com apresentação de manifestações e demais peças necessárias;",
  "f) defesa dos interesses do CLIENTE em incidentes e manifestações processuais ligados ao caso;",
  "g) participação em audiências relacionadas à demanda, se designadas;",
  "h) interposição de recursos e apresentação de contrarrazões, quando cabíveis e tecnicamente recomendáveis, inclusive perante tribunais superiores, respeitados os requisitos legais de admissibilidade;",
  "i) liquidação, cumprimento de sentença ou execução necessários à cobrança do crédito;",
  "j) acompanhamento do recebimento e prestação de contas.",
  "2.3. Não estão incluídos serviços relativos a outros contratos, fatos ou processos sem relação com o objeto deste instrumento, nem ações autônomas, defesas criminais, recursos excepcionais sem cabimento ou procedimentos administrativos independentes. Esses serviços dependerão de novo ajuste escrito.",
  "2.4. O ADVOGADO não fica obrigado a ajuizar ação que, após análise profissional, considere inviável, temerária ou inadequada. Nessa hipótese, informará a conclusão ao CLIENTE e não haverá honorários de êxito sem recuperação de valores, sem prejuízo de despesas previamente autorizadas.",
  "CLÁUSULA 3 — DAS OBRIGAÇÕES DO ADVOGADO",
  "3.1. São obrigações do ADVOGADO:",
  "a) atuar com diligência, independência técnica, lealdade e observância do sigilo profissional;",
  "b) manter o CLIENTE informado sobre fatos relevantes, decisões e propostas de acordo;",
  "c) explicar, em linguagem compreensível, os riscos relevantes do caso;",
  "d) não aceitar acordo em nome do CLIENTE sem autorização expressa quanto aos seus termos;",
  "e) apresentar prestação de contas dos valores que eventualmente receber em nome do CLIENTE;",
  "f) informar eventual conflito de interesses ou impedimento profissional que possa afetar a atuação.",
  "3.2. A atuação advocatícia é obrigação de meio. O ADVOGADO não garante vitória, prazo de tramitação, valor de indenização, deferimento de recurso ou efetivo pagamento pela parte contrária.",
  "CLÁUSULA 4 — DAS OBRIGAÇÕES DO CLIENTE",
  "4.1. São obrigações do CLIENTE:",
  "a) entregar documentos completos, legíveis e verdadeiros;",
  "b) informar todos os fatos relevantes, inclusive os que possam ser desfavoráveis à sua pretensão;",
  "c) responder às solicitações do ADVOGADO em tempo hábil;",
  "d) comparecer a audiências ou atos para os quais sua presença seja necessária;",
  "e) manter endereço, telefone e e-mail atualizados;",
  "f) informar imediatamente ao ADVOGADO qualquer contato, proposta, acordo ou pagamento feito diretamente pela parte contrária;",
  "g) pagar as despesas previstas neste contrato que tenham sido autorizadas.",
  "4.2. O CLIENTE declara estar ciente de que a omissão, inexatidão ou entrega tardia de informações e documentos pode prejudicar a análise ou a condução do caso.",
  "CLÁUSULA 5 — DOS HONORÁRIOS CONTRATUAIS DE ÊXITO",
  "5.1. Pelos serviços profissionais contratados, o CLIENTE pagará ao ADVOGADO honorários de êxito correspondentes a 30% (trinta por cento) dos valores pecuniários efetivamente recebidos ou disponibilizados, seja por acordo judicial ou extrajudicial, pagamento voluntário, decisão judicial, execução ou qualquer outra forma de recuperação.",
  "5.2. Se o recebimento ocorrer em parcelas, os honorários serão pagos proporcionalmente à razão de 30% (trinta por cento) de cada parcela efetivamente recebida.",
  "5.3. A base de cálculo dos honorários incidirá sobre o valor bruto em dinheiro efetivamente recuperado (compreendendo principal, juros, correção monetária e eventuais indenizações). Excluem-se da base de cálculo:",
  "a) Honorários de sucumbência pertencentes exclusivamente ao ADVOGADO;",
  "b) Reembolso de despesas processuais comprovadamente adiantadas pelo CLIENTE;",
  "c) Valores apenas estimados ou reconhecidos em decisão, mas ainda não pagos ou disponibilizados;",
  "d) Benefícios não pecuniários (como redução/perdão de dívida ou obrigações de fazer/não fazer), salvo ajuste escrito posterior que defina base e forma de cálculo.",
  "5.4. Quanto ao fluxo e prazo de pagamento:",
  "a) Sendo os valores depositados em conta do ADVOGADO, este efetuará a retenção do percentual contratual (30%) e realizará o repasse imediato do saldo remanescente (70%) diretamente à conta bancária do CLIENTE;",
  "b) Sendo os valores recebidos diretamente pelo CLIENTE, este deverá informar imediatamente o ADVOGADO e efetuar o pagamento dos honorários correspondentes de forma imediata, contados do efetivo recebimento ou disponibilização do crédito.",
  "5.5. A presente contratação não prevê pagamento inicial de honorários contratuais. Caso não haja recuperação efetiva de valores, nenhum honorário de êxito será devido ao ADVOGADO, sem prejuízo da responsabilidade do CLIENTE pelas despesas processuais e por eventual condenação em sucumbência, conforme a legislação vigente.",
  "5.6. O percentual pactuado foi fixado em observância às normas éticas da advocacia, à complexidade da causa, ao proveito econômico almejado e aos parâmetros de moderação estabelecidos pela Tabela de Honorários da Seccional da OAB competente.",
  "CLÁUSULA 6 — DOS HONORÁRIOS DE SUCUMBÊNCIA",
  "6.1. Os honorários de sucumbência eventualmente fixados judicialmente em favor do ADVOGADO pertencem ao profissional, nos termos do art. 23 da Lei nº 8.906/1994 e do art. 85 do Código de Processo Civil, e não se confundem com os honorários contratuais previstos neste instrumento.",
  "6.2. A soma dos honorários contratuais de êxito e dos honorários de sucumbência observará as regras éticas aplicáveis, especialmente o art. 50 do Código de Ética e Disciplina da OAB, que estabelece limites para a contratação por quota litis.",
  "6.3. O CLIENTE declara estar ciente de que poderá haver condenação ao pagamento de honorários de sucumbência à parte contrária e de despesas processuais, conforme o resultado e as regras aplicáveis. Eventual gratuidade da justiça não elimina automaticamente todos os riscos, devendo o ADVOGADO explicar seus efeitos no caso concreto.",
  "CLÁUSULA 7 — DAS CUSTAS E DESPESAS",
  "7.1. Não estão incluídos nos honorários contratuais as custas judiciais, taxas, despesas de cartório, perícias, assistentes técnicos, cópias, autenticações, deslocamentos, diligências ou outros gastos necessários.",
  "7.2. As despesas serão previamente informadas e, sempre que possível, submetidas à aprovação do CLIENTE. O ADVOGADO não é obrigado a antecipá-las com recursos próprios.",
  "7.3. O CLIENTE será responsável pelo pagamento das despesas autorizadas, mediante apresentação dos comprovantes correspondentes.",
  "7.4. O ADVOGADO poderá avaliar a possibilidade de pedido de gratuidade da justiça, mas a concessão depende de decisão judicial e não é garantida.",
  "CLÁUSULA 8 — DOS ACORDOS E DA AUTORIZAÇÃO DO CLIENTE",
  "8.1. A celebração de acordo depende de autorização expressa do CLIENTE, após informação sobre valor, forma de pagamento, prazo e alcance da quitação.",
  "8.2. O ADVOGADO não poderá renunciar a direito, desistir da ação, reconhecer pedido ou aceitar acordo em nome do CLIENTE sem os poderes necessários e a autorização correspondente.",
  "8.3. A realização de acordo diretamente entre CLIENTE e parte contrária não afasta os honorários contratuais incidentes sobre os valores efetivamente recebidos em razão do objeto deste contrato.",
  "CLÁUSULA 9 — DO RECEBIMENTO DE VALORES E DA PRESTAÇÃO DE CONTAS",
  "9.1. Os valores recuperados serão preferencialmente pagos diretamente ao CLIENTE.",
  "9.2. O ADVOGADO somente poderá receber valores, dar quitação ou praticar ato equivalente se estiver autorizado por procuração com poderes específicos, conforme a legislação processual.",
  "9.3. Se o ADVOGADO receber valores em nome do CLIENTE, deverá apresentar prestação de contas discriminada, indicando o montante recebido, os honorários contratuais, as despesas comprovadas e o saldo devido ao CLIENTE.",
  "9.4. O saldo pertencente ao CLIENTE será repassado em até 5 (cinco) dias úteis após a efetiva disponibilidade dos recursos, salvo impedimento bancário, judicial ou operacional devidamente informado.",
  "9.5. O CLIENTE autoriza que o contrato de honorários seja apresentado no processo para requerer, quando legalmente cabível, o pagamento direto ou o destaque dos honorários contratados, observadas as exigências aplicáveis.",
  "CLÁUSULA 10 — DA PROCURAÇÃO E DOS PODERES ESPECIAIS",
  "10.1. Este contrato não substitui a procuração. O CLIENTE deverá outorgar instrumento próprio ao ADVOGADO para representação judicial ou extrajudicial.",
  "10.2. Poderes especiais — como receber citação, confessar, reconhecer a procedência do pedido, transigir, desistir, renunciar ao direito discutido, receber valores e dar quitação — deverão constar expressamente da procuração, conforme o art. 105 do Código de Processo Civil.",
  "10.3. A autorização para receber valores ou dar quitação não será presumida apenas pela assinatura deste contrato.",
  "CLÁUSULA 11 — DO SIGILO E DO TRATAMENTO DE DADOS",
  "11.1. As partes comprometem-se a tratar documentos e dados pessoais apenas para finalidades relacionadas à análise, contratação e execução dos serviços, observadas as obrigações de sigilo profissional e a legislação aplicável.",
  "11.2. O tratamento de dados observará, no que couber, a Lei nº 13.709/2018 — Lei Geral de Proteção de Dados Pessoais (LGPD), inclusive quanto à adoção de medidas de segurança adequadas.",
  "11.3. O compartilhamento de documentos com tribunais, órgãos públicos, peritos, correspondentes ou outros profissionais somente ocorrerá quando necessário à execução dos serviços, ao cumprimento de obrigação legal ou mediante autorização adequada.",
  "11.4. Este contrato não autoriza, por si só, o envio dos documentos do CLIENTE à IA AUDITA ou a terceiros sem finalidade relacionada ao serviço e fundamento adequado.",
  "CLÁUSULA 12 — DA VIGÊNCIA, REVOGAÇÃO E RENÚNCIA",
  "12.1. Este contrato entra em vigor na data de sua assinatura e permanece vigente até a conclusão dos serviços descritos na Cláusula 2, salvo encerramento antecipado.",
  "12.2. O CLIENTE poderá revogar a procuração, e o ADVOGADO poderá renunciar ao mandato, observadas as obrigações legais e profissionais relativas à comunicação e à preservação dos interesses do CLIENTE.",
  "12.3. Em caso de encerramento antes da conclusão, serão devidos os honorários proporcionais ao trabalho efetivamente realizado e os honorários incidentes sobre eventual êxito posterior atribuível, total ou parcialmente, aos serviços já prestados, conforme o art. 22, § 5º, da Lei nº 8.906/1994 e os termos deste contrato.",
  "12.4. A apuração de eventual valor proporcional deverá considerar as atividades realizadas, a etapa do caso e o resultado posteriormente obtido, sem cobrança automática de 30% sobre valor meramente estimado ou não recebido.",
  "12.5. Permanecem devidos os reembolsos de despesas autorizadas e comprovadas.",
  "CLÁUSULA 13 — DAS COMUNICAÇÕES",
  "13.1. As comunicações poderão ocorrer pelos endereços, telefones e e-mails indicados no início deste instrumento, inclusive por meios eletrônicos que permitam comprovar o envio ou o recebimento.",
  "13.2. Cada parte deverá informar mudança de endereço ou contato. Até essa comunicação, serão considerados válidos os dados anteriormente fornecidos.",
  "CLÁUSULA 14 — DAS DISPOSIÇÕES GERAIS",
  "14.1. Qualquer alteração do objeto, dos honorários ou das condições deste contrato deverá ser feita por escrito e aceita pelas partes.",
  "14.2. A eventual tolerância de uma parte quanto ao descumprimento de obrigação não implica renúncia de direito ou alteração contratual.",
  "14.3. Se alguma cláusula for considerada inválida ou inexequível, as demais continuarão em vigor, na medida permitida pela legislação.",
  "14.4. O contrato escrito de honorários constitui título executivo nos termos do art. 24 da Lei nº 8.906/1994, observados os requisitos legais.",
  "CLÁUSULA 15 — DA LEGISLAÇÃO APLICÁVEL E DO FORO",
  "15.1. Aplicam-se a este contrato, especialmente, a Lei nº 8.906/1994 — Estatuto da Advocacia e da OAB; o Código de Ética e Disciplina da OAB, aprovado pela Resolução CFOAB nº 2/2015; a Lei nº 13.105/2015 — Código de Processo Civil; a Lei nº 13.709/2018 — LGPD; e, subsidiariamente, as normas pertinentes do Código Civil.",
  "15.2. Fica eleito o foro da Comarca de [cidade/UF], ressalvadas as regras legais de competência aplicáveis ao caso.",
  "E, por estarem de acordo, as partes assinam este instrumento em [número] vias de igual teor, juntamente com duas testemunhas.",
  "[Cidade/UF], ____ de __________________ de ______.",
  "CLIENTE/CONTRATANTE",
  "Nome: ____________________________________",
  "CPF: _____________________________________",
  "Assinatura: ________________________________",
  "ADVOGADO(A)/CONTRATADO(A)",
  "Nome: ____________________________________",
  "OAB/[UF]: _________________________________",
  "Assinatura: ________________________________",
  "TESTEMUNHA 1",
  "Nome: ____________________________________",
  "CPF: _____________________________________",
  "Assinatura: ________________________________",
  "TESTEMUNHA 2",
  "Nome: ____________________________________",
  "CPF: _____________________________________",
  "Assinatura: ________________________________"
];

export const OTHER_BANK_CONTRACT_VERSION = "2026-12-18-contract-6";
export const SUCCESS_CONTRACT_VERSION = "2026-12-23-contract-7";
export const hasOfficeTerms = version => [OTHER_BANK_CONTRACT_VERSION, SUCCESS_CONTRACT_VERSION].includes(version);

export function resolveItauContract(contract) {
  if (contract === undefined) return undefined;
  const { fullPrice, subscriberPrice, discountPercent, successFeePercent } = ITAU_CHARGE_PRICING;
  if (contract?.mode === "success" && [undefined, 0].includes(contract.priceCents)) {
    return { mode: "success", successFeePercent, costsCovered: false, revision: contract.otherBank ? OTHER_BANK_CONTRACT_VERSION : SUCCESS_CONTRACT_VERSION };
  }
  if (contract?.mode === "fixed" && [fullPrice.cents, subscriberPrice.cents].includes(contract.priceCents)) {
    return {
      mode: "fixed",
      priceCents: contract.priceCents,
      discountPercent: contract.priceCents === subscriberPrice.cents ? discountPercent : 0,
    };
  }
  throw Object.assign(new Error("Confira a modalidade e o valor da contratação."), { code: "JEC_CONTRACT_INVALID" });
}

// O modelo histórico permanece íntegro. Os termos comerciais novos vêm do registro de aceite.
export function itauContractParagraphs(contract) {
  if (!contract) return ITAU_CONTRACT_PARAGRAPHS;
  const { mode, priceCents, discountPercent, successFeePercent } = contract;
  const fixed = mode === "fixed";
  const money = cents => "R$ " + (cents / 100).toFixed(2).replace(".", ",");
  const paragraphs = ITAU_CONTRACT_PARAGRAPHS.slice();
  if (!fixed && hasOfficeTerms(contract.revision)) {
    // Os dois modelos têm as mesmas 15 cláusulas, com o repasse na 9.6.
    const clause10 = paragraphs.findIndex(line => line.startsWith("CLÁUSULA 10 "));
    paragraphs.splice(clause10, 0, "9.6. Os valores recuperados em razão deste contrato serão creditados na conta bancária de titularidade do ADVOGADO, [conta do advogado], e o saldo pertencente ao CLIENTE, correspondente a 70% (setenta por cento) dos valores recebidos, será repassado para a conta corrente de titularidade do CLIENTE: [conta do cliente].");
    return paragraphs;
  }
  const start = paragraphs.findIndex(line => line.startsWith("CLÁUSULA 5 "));
  const end = paragraphs.findIndex(line => line.startsWith("CLÁUSULA 6 "));
  const fees = fixed ? [
    "CLÁUSULA 5 — DOS HONORÁRIOS CONTRATUAIS FIXOS",
    `5.1. O preço fixo dos serviços contratados é de ${money(priceCents)}${discountPercent ? `, já aplicado o desconto de ${discountPercent}% para assinantes da IA AUDITA` : ""}, em pagamento único.`,
    "5.2. O pagamento realizado na contratação quita os honorários fixos. Não há cobrança adicional sobre as quantias recuperadas, inclusive em caso de acordo.",
  ] : [
    "CLÁUSULA 5 — DOS HONORÁRIOS CONTRATUAIS DE ÊXITO",
    `5.1. Não há entrada nem tarifa da IA AUDITA pelo processo. O CLIENTE pagará ao ADVOGADO exclusivamente ${successFeePercent}% do valor bruto em dinheiro efetivamente recebido, por acordo, pagamento voluntário, decisão judicial ou execução. Sem recuperação de valores, não há honorários contratuais.`,
    "5.2. Em caso de recuperação parcial, o percentual incidirá apenas sobre o montante efetivamente recebido.",
    "5.3. A base de cálculo inclui principal, juros, correção monetária e indenizações. Exclui estimativas, valores ainda não recebidos, benefícios não pecuniários, honorários de sucumbência e reembolsos de despesas.",
    "5.4. Se receber os valores, o ADVOGADO reterá apenas o percentual contratado e repassará o saldo ao CLIENTE. Se receber diretamente, o CLIENTE comunicará o recebimento e pagará os honorários correspondentes.",
    "5.5. Custas e obrigações perante terceiros são tratadas nas Cláusulas 6 e 7.",
  ];
  paragraphs.splice(start, end - start, ...fees);
  if (fixed) paragraphs[0] = "CONTRATO DE PRESTAÇÃO DE SERVIÇOS ADVOCATÍCIOS COM HONORÁRIOS FIXOS";
  const revisions = fixed ? {
    "2.4.": "O ADVOGADO informará ao CLIENTE se considerar inviável, temerário ou inadequado o ajuizamento da ação, sem obrigação de ajuizá-la.",
    "6.2.": "O resultado da ação não altera o preço fixo da Cláusula 5.",
    "8.3.": "O acordo direto entre CLIENTE e parte contrária não altera os honorários fixos.",
    "9.3.": "Se receber valores em nome do CLIENTE, o ADVOGADO prestará contas do recebimento e do repasse, sem nova retenção de honorários contratuais.",
    "9.5.": "Os honorários fixos pagos não poderão ser descontados do crédito do CLIENTE.",
    "12.3.": "Em caso de encerramento antecipado, as partes apurarão o valor proporcional ao trabalho realizado, limitado ao preço fixo da Cláusula 5, considerando os pagamentos efetuados.",
    "12.4.": "O resultado posterior não gera cobrança adicional.",
  } : {
    "12.3.": "Em caso de encerramento antecipado, eventuais honorários proporcionais ao trabalho realizado dependerão da efetiva recuperação de valores, inclusive posterior, nos termos da Cláusula 5.",
    "12.4.": "Nenhum honorário contratual incidirá sobre estimativas ou quantias não recebidas.",
  };
  if (!fixed && contract.costsCovered) {
    // Os aceites anteriores não têm esta cobertura. Preserve o texto assinado nesses casos.
    Object.assign(revisions, {
      "2.4.": "O ADVOGADO avaliará a viabilidade da ação. Se não recomendar o ajuizamento, explicará os motivos ao CLIENTE, sem cobrança.",
      "5.5.": "Não há compra separada do relatório nem adiantamento de despesas pelo CLIENTE. Se o CLIENTE não receber valores, nada pagará pelos serviços ou custos do processo.",
      "6.3.": "Uma decisão judicial pode atribuir custas ou honorários de sucumbência ao CLIENTE. Este contrato não vincula o juízo ou terceiros. Entre as partes, o ADVOGADO assume esses valores conforme a Cláusula 7.",
      "7.1.": "O ADVOGADO credenciado assume, com ou sem êxito, todas as custas judiciais e despesas necessárias ao processo contratado, inclusive taxas, perícias, diligências, preparo de recursos e eventual sucumbência devida à parte contrária.",
      "7.2.": "O ADVOGADO pagará essas despesas sem exigir adiantamento, reembolso ou desconto do crédito do CLIENTE. Se o CLIENTE for cobrado diretamente, deverá avisar o ADVOGADO para que providencie o pagamento no prazo ou restitua integralmente o valor pago.",
      "7.3.": "Multas pessoais impostas ao CLIENTE por má-fé não são custos do processo cobertos por este contrato.",
      "9.3.": "O ADVOGADO prestará contas dos valores recebidos, dos honorários contratados e do saldo a repassar ao CLIENTE, sem descontar despesas.",
      "12.5.": "Não haverá reembolso de despesas pelo CLIENTE, mesmo em caso de encerramento antecipado.",
    });
  }
  return paragraphs.map(line => {
    if (contract.costsCovered && line.startsWith("g) pagar as despesas")) {
      return "g) informar prontamente ao ADVOGADO qualquer cobrança relativa ao processo.";
    }
    const number = line.split(" ", 1)[0];
    return revisions[number] ? `${number} ${revisions[number]}` : line;
  });
}
