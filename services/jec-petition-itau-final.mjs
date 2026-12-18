// PETIÇÃO FINALIZADA (18.12) ITAU C JUROS E TARIFAS. Minuta para revisão profissional.
const money = value => Number.isFinite(value)
  ? value.toLocaleString("pt-BR", {minimumFractionDigits: 2, maximumFractionDigits: 2}) : "";

function payoutDetails(owner = {}) {
  const { payoutBank, payoutAgency, payoutType, payoutAccount, payoutPix } = owner;
  if (!payoutBank || !payoutAgency || !payoutAccount) return "dados bancários a informar nos autos";
  return `banco ${payoutBank}, agência ${payoutAgency}, conta ${payoutType || "bancária"} n.º ${payoutAccount}` +
    (payoutPix ? `, chave Pix ${payoutPix}` : "");
}

export function itauCardPetitionText(claimant, legalProvider) {
  const s = claimant.analysisSummary;
  const v = s.values;
  const district = claimant.judicialDistrict || claimant.city || "[comarca]";
  const df = claimant.uf === "DF";
  const months = [...new Set(s.feeMonths || [])].sort();
  const labels = [...new Set(s.feeLabels || [])];
  const partial = v.claim == null || !!s.pendingCount || !!s.missingMonths?.length;
  const monthly = months.map(m => m.split("-").reverse().join("/")).join(", ");
  const contested = labels.length
    ? `A parte autora impugna ${s.disputedCount === 1 ? "um lançamento" : s.disputedCount + " lançamentos"}. Rubricas: ${labels.join(", ")}.${monthly ? " Faturas com lançamentos impugnados: " + monthly + "." : ""}`
    : "As operações de crédito impugnadas constam do relatório anexo.";
  return buildItauFinalPetition({
    COURT_ADDRESS: `EXCELENTÍSSIMO SENHOR DOUTOR JUIZ DE DIREITO DE UM DOS JUIZADOS ESPECIAIS CÍVEIS DA ${df ? "CIRCUNSCRIÇÃO JUDICIÁRIA" : "COMARCA"} DE ${district}/${claimant.uf}`,
    CITY_UF: `${claimant.city}/${claimant.uf}`,
    FULL_NAME: claimant.fullName,
    NATIONALITY: claimant.nationality,
    MARITAL_STATUS: claimant.maritalStatus,
    PROFESSION: claimant.profession,
    RG: claimant.rg,
    DOCUMENT: claimant.document,
    ADDRESS: claimant.address,
    EMAIL: claimant.email,
    PHONE: claimant.phone,
    EVIDENCE_CONTEXT: contested,
    DOCUMENT_AVAILABILITY_CONTEXT: `Foram analisadas ${s.invoiceCount} faturas.` +
      (s.missingMonths?.length ? " Faturas a exibir: " + s.missingMonths.map(m => m.split("-").reverse().join("/")).join(", ") + "." : "") +
      (s.pendingCount ? ` Operações pendentes de conciliação, sem inclusão dos respectivos excessos: ${s.pendingCount}.` : ""),
    CONTRACT_CONFIRMATION_CONTEXT: "Requer-se a apresentação do contrato e dos registros de consentimento individualizado relativos às rubricas impugnadas.",
    PRIOR_COMPLAINT_CONTEXT: "",
    CONSUMER_TESTIMONY_SECTION: "",
    TECHNICAL_REPORT_SECTION: "O Relatório Técnico de Auditoria Financeira discrimina os lançamentos, os encargos proporcionais e as operações de crédito documentadas.",
    MORAL_DAMAGES: money(v.moralDamages),
    CASE_VALUE: money(v.claim),
    DATE: "data de protocolo",
  }, {
    claimant, legalProvider, partial,
    period: s.period ? "de " + s.period : "no período documentado nas faturas",
    hasReport: true,
    moral: v.moralDamages > 0,
    card: v,
    hasInsurance: labels.some(label => /\b(?:seg|seguro|prestamista|proteção|protegida)\b/i.test(label)),
    monthCount: months.length,
    urgent: false,
  });
}

export function buildItauFinalPetition(v, {
  fixed, partial, urgent, period, hasReport, agency, lostProfits, moral,
  claimant, legalProvider, card, monthCount, hasInsurance,
}) {
  const p = legalProvider || {};
  const firm = p.firmName || p.companyName;
  const lawyer = p.fullName && p.oabNumber && p.oabUf ? `${p.fullName}, OAB/${p.oabUf} n.º ${p.oabNumber}` : "";
  const counsel = lawyer || "profissional identificado na procuração anexa";
  const qualification = [counsel, firm && "integrante de " + firm, p.address && "com escritório em " + p.address,
    p.email && "e-mail profissional " + p.email].filter(Boolean).join(", ");
  const refund = card ? (card.fees > 0 ? `com valor nominal de R$ ${money(card.fees)} antes da dobra` : "se apurado e comprovado o pagamento")
    : v.DOUBLE_REFUND ? `no montante de R$ ${v.DOUBLE_REFUND}` : "em montante a apurar mediante exibição documental";
  const supplement = partial
    ? ", acrescido do que a exibição requerida na alínea “f” revelar quanto ao período não abrangido, na forma do artigo 14, § 2.º, da Lei n.º 9.099/1995"
    : "";
  const contestedItems = hasInsurance ? "os lançamentos de seguro e as demais rubricas impugnadas" : "os lançamentos impugnados";
  const undisputed = Number.isFinite(card?.undisputed)
    ? `O valor incontroverso indicado no relatório para a última fatura é de R$ ${money(card.undisputed)}.`
    : "O valor incontroverso depende de conciliação e deve ser confirmado antes do protocolo.";
  const monthText = monthCount ? `Há lançamentos impugnados em ${monthCount} ${monthCount === 1 ? "mês documentado" : "meses documentados"}.` : "";
  const creditProof = card ? "conforme a memória de cálculo anexa, nos limites dos valores comprovadamente pagos"
    : "nos limites do que ficar demonstrado pelas faturas e pelos registros da operação, sem presumir encargos não documentados";
  const paymentLetter = moral ? (urgent ? "p" : "o") : (urgent ? "o" : "n");
  const moralGrounds = moral ? `III.X. DO DANO MORAL

A privação indevida de recursos pode ter consequências que ultrapassam a esfera patrimonial. A extensão do dano deve ser examinada à luz das circunstâncias concretas.

O dever de indenizar decorre do artigo 6.º, inciso VI, e do artigo 14 do Código de Defesa do Consumidor, que impõem ao fornecedor a reparação integral dos danos patrimoniais e morais causados pelo defeito na prestação do serviço, e do artigo 927 do Código Civil. É como o Tribunal de Justiça do Distrito Federal e dos Territórios decide em caso de seguro cobrado sem contratação:

RECURSO INOMINADO. JUIZADO ESPECIAL CÍVEL. DIREITO DO CONSUMIDOR. SEGURO DE VIDA NÃO CONTRATADO. DESCONTO EM FOLHA. VIOLAÇÃO DA BOA-FÉ OBJETIVA. REPETIÇÃO DE INDÉBITO DEVIDA. CONDUTA REITERADA. DANO MORAL CONFIGURADO. QUANTUM. RAZOABILIDADE. RECURSO CONHECIDO E NÃO PROVIDO. [...] 10. Quanto ao dano extrapatrimonial, indubitável que extrapola o mero aborrecimento a conduta reiterada de incluir desconto indevido na pensão de pessoa idosa, quedando clara a necessidade de imposição do dever de indenizar. [...] 11. Considerando a reincidência da recorrente na cobrança indevida, impondo à recorrida o ajuizamento de ação judicial, pela segunda vez, para ter êxito na cessação de descontos não autorizados por ela, o valor fixado na origem a título de indenização se mostra coerente com a situação vivenciada. [...] 12. Recurso conhecido e não provido. Sentença mantida. (TJDFT, 3.ª Turma Recursal, Recurso Inominado 0758261-23.2025.8.07.0016, Acórdão 2065487, Rel. Juiz Marco Antonio do Amaral, julgado em 10/11/2025)

A parte autora não sustenta que o dano se presuma da simples cobrança.${monthText ? " " + monthText : ""} Requer o exame da duração das cobranças, da repercussão sobre sua subsistência e das demais circunstâncias efetivamente demonstradas.

O arbitramento observa o método bifásico. A primeira fase toma o patamar praticado pelo Tribunal competente em casos de mesma natureza; a segunda o ajusta pelas circunstâncias acima. Trata-se de uma só verba, e é por isso que se pede um só valor.

Requer-se, em consequência, a condenação solidária das Requeridas ao pagamento de indenização por dano moral, em valor não inferior a R$ ${v.MORAL_DAMAGES}.` : "";
  const prevention = urgent ? `IV. DA TUTELA DE URGÊNCIA

O que não suporta a espera é um só provimento: a cessação imediata dos lançamentos. Enquanto esta ação tramita, as cobranças impugnadas continuam sendo lançadas todo mês, sobre elas correm encargos, e cada nova parcela amplia o dano que a sentença terá de reparar.

A parte autora impugna a contratação, e as Requeridas detêm os elementos de validação de eventual autorização das cobranças, na forma exposta nos capítulos anteriores.

É assim que o Tribunal de Justiça do Distrito Federal e dos Territórios examina o pedido de suspensão liminar de descontos bancários cuja contratação o consumidor impugna:

AGRAVO DE INSTRUMENTO. CONSUMIDOR E PROCESSUAL CIVIL. PRETENSO NEGÓCIO JURÍDICO DE MÚTUO. DESCONTOS INDEVIDOS. SUSPENSÃO DA EXIGIBILIDADE. TRAMA ARDILOSA PRATICADA POR TERCEIROS. TUTELA DE URGÊNCIA. REQUISITOS PREENCHIDOS NA ORIGEM. RECURSO PROVIDO. [...] 2. Convém mencionar que a relação jurídica substancial em questão se ajustaria, ao menos em tese, aos termos dos artigos 2º e 3º do Código de Defesa do Consumidor, sendo certo que a instituição bancária goza dos melhores meios para demonstrar quem, de fato, teria celebrado o negócio jurídico de mútuo questionado pelas recorrentes, nos moldes da regra prevista no art. 6º, inc. VIII, do CDC. [...] 3. Os elementos de prova coligidos aos autos permitem afirmar, ao menos no presente momento processual, que os negócios jurídicos de mútuo foram celebrados mediante trama perpetrada por terceiro. [...] 4. Recurso conhecido e provido. (TJDFT, 2.ª Turma Cível, Agravo de Instrumento 0740266-45.2025.8.07.0000, Acórdão 2075374, Rel. Des. Alvaro Ciarlini, julgado em 19/11/2025)

O negócio impugnado naquele caso era de mútuo, e aqui se impugnam cobranças bancárias; o que os aproxima é o que decide a medida. Em ambos o consumidor nega a contratação, em ambos o fornecedor detém os melhores meios de demonstrá-la, e é dessa assimetria que o Tribunal extraiu a suficiência dos elementos para suspender os descontos desde logo.

A continuidade dos lançamentos renova o prejuízo enquanto a ação tramita e priva a parte autora da disponibilidade do valor.

A medida é integralmente reversível, e é o que exige o § 3.º do artigo 300 do Código de Processo Civil. Suspender o lançamento não desfaz nada e nada destrói: julgada improcedente a demanda, as Requeridas voltam a cobrar e recuperam as parcelas do período, sem prejuízo algum.

Impõe-se, por isso, a concessão de tutela provisória de urgência, liminarmente e antes da citação, na forma do artigo 300, caput e § 2.º, do Código de Processo Civil, para: (i) determinar que as Requeridas se abstenham, imediatamente, de lançar na conta ou na fatura da parte autora qualquer valor a título das rubricas impugnadas, e de fazer incidir juros, multa e encargos sobre os valores já lançados a esses títulos; e (ii) fixar multa diária em caso de descumprimento, por lançamento indevido, em valor que este Juízo arbitre na forma do artigo 537 do Código de Processo Civil.` : `IV. DA ABSTENÇÃO DE NOVOS LANÇAMENTOS

Reconhecida a inexistência da contratação, requer-se que as Requeridas se abstenham de efetuar novos lançamentos sob as rubricas impugnadas.`;
  const payment = fixed ? `V. DO PAGAMENTO DA CONDENAÇÃO

Requer-se o levantamento da quantia depositada em favor da parte autora, mediante transferência à conta de sua titularidade, ${payoutDetails(claimant)}. Os honorários fixos seguem o contrato celebrado, sem destaque percentual sobre a condenação.` : `V. DO PAGAMENTO DA CONDENAÇÃO E DO DESTAQUE DOS HONORÁRIOS CONTRATUAIS

Julgada procedente a demanda, a quantia da condenação será depositada em juízo, seja no cumprimento voluntário da sentença, seja na execução que se processa no próprio Juizado, na forma do artigo 52 da Lei n.º 9.099/1995. A parte autora, titular do crédito, requer desde já que o levantamento dessa quantia se faça por transferência às duas contas indicadas abaixo, na proporção de 70% (setenta por cento) para a parte autora e 30% (trinta por cento) para o seu advogado.

A divisão corresponde aos honorários contratuais que a parte autora ajustou com o advogado que a representa nesta causa, no percentual de trinta por cento do valor recebido, conforme o contrato de honorários que instrui esta inicial. Titular do crédito, é a própria parte autora quem requer e autoriza que essa parcela seja paga diretamente ao advogado, por dedução da quantia que lhe cabe. O artigo 22, § 4.º, da Lei n.º 8.906/1994 vai no mesmo sentido, ao determinar que os honorários contratados sejam pagos diretamente ao advogado, por dedução da quantia a ser recebida pelo constituinte, quando o contrato é juntado aos autos antes da expedição do mandado de levantamento.

Os setenta por cento da parte autora serão transferidos à conta de sua titularidade, ${v.FULL_NAME}, CPF n.º ${v.DOCUMENT}, ${payoutDetails(claimant)}.

Os trinta por cento do advogado serão transferidos à conta de ${firm || counsel}${p.document ? ", CPF ou CNPJ n.º " + p.document : ""}, ${payoutDetails(p)}.

Requer-se, por isso, que o levantamento da quantia depositada se faça por transferência às contas acima, na proporção de setenta por cento para a parte autora e trinta por cento para o advogado, a título de honorários contratuais, por autorização da parte autora e na forma do artigo 22, § 4.º, da Lei n.º 8.906/1994.`;

  return `${v.COURT_ADDRESS}

${v.FULL_NAME}, ${v.NATIONALITY}, ${v.MARITAL_STATUS}, ${v.PROFESSION}, portador(a) da Carteira de Identidade n.º ${v.RG}, inscrito(a) no Cadastro de Pessoas Físicas sob o n.º ${v.DOCUMENT}, residente e domiciliado(a) em ${v.ADDRESS}, endereço eletrônico ${v.EMAIL}, telefone ${v.PHONE}, representado(a) por seu(sua) advogado(a) ${qualification}, conforme procuração anexa, vem, com fulcro nos artigos 39, inciso III e parágrafo único, 42, parágrafo único, 51, inciso IV e § 1.º, 52 e 54-B do Código de Defesa do Consumidor, no artigo 28 da Lei n.º 14.690/2023, nos artigos 3.º, inciso I, e 4.º, inciso III, da Lei n.º 9.099/1995 e nos artigos 319 e seguintes do Código de Processo Civil, propor a presente

AÇÃO DECLARATÓRIA DE INEXISTÊNCIA DE DÉBITO CUMULADA COM REPETIÇÃO DE INDÉBITO EM DOBRO, RESTITUIÇÃO DE JUROS E ENCARGOS COBRADOS A MAIOR, PERDAS E DANOS${moral ? " E INDENIZAÇÃO POR DANO MORAL" : ""}${urgent ? ", COM PEDIDO DE TUTELA DE URGÊNCIA" : ""}

em face de BANCO ITAUCARD S.A. (Primeira Requerida), pessoa jurídica de direito privado, inscrita no Cadastro Nacional da Pessoa Jurídica sob o n.º 17.192.451/0001-70, com sede na Praça Alfredo Egydio de Souza Aranha, n.º 100, Torre Olavo Setubal, 7.º andar, Parque Jabaquara, São Paulo/SP, CEP 04344-902, emissora e administradora do cartão de crédito em cuja fatura os valores impugnados foram lançados, quando o lançamento se deu em fatura; e, solidariamente, por integrar a mesma cadeia de fornecimento, na forma dos artigos 7.º, parágrafo único, e 25, § 1.º, do Código de Defesa do Consumidor,

ITAÚ UNIBANCO S.A. (Segunda Requerida), pessoa jurídica de direito privado, inscrita no Cadastro Nacional da Pessoa Jurídica sob o n.º 60.701.190/0001-04, com sede na Praça Alfredo Egydio de Souza Aranha, n.º 100, Bloco Torre Olavo Setubal, Parque Jabaquara, São Paulo/SP, CEP 04344-902, instituição depositária da conta de que os valores foram debitados, quando o débito se deu em conta; e, ainda, por integrar o conglomerado que ofertou os serviços em discussão,

pelos fatos e fundamentos jurídicos a seguir expostos.

I. DAS QUESTÕES PRÉVIAS

I.I. DA COMPETÊNCIA

A relação discutida nestes autos é de consumo. A parte autora é destinatária final do serviço bancário, e as Requeridas o fornecem no mercado com habitualidade e mediante remuneração, o que as põe nos conceitos dos artigos 2.º e 3.º da Lei n.º 8.078/1990. A Súmula 297 do Superior Tribunal de Justiça encerrou a discussão sobre o ponto ao enunciar que o Código de Defesa do Consumidor se aplica às instituições financeiras.

Firmada a natureza consumerista, a ação de responsabilidade civil do fornecedor pode ser proposta no domicílio do autor, por opção que o artigo 101, inciso I, do Código de Defesa do Consumidor lhe assegura. O artigo 4.º, inciso III, da Lei n.º 9.099/1995 caminha no mesmo sentido para as demandas de reparação de dano de qualquer natureza, e a parte autora reside nesta circunscrição judiciária, conforme o comprovante de residência que instrui esta inicial.

Quanto ao juízo, a competência do Juizado Especial Cível alcança as causas cujo valor não exceda quarenta salários mínimos, na forma do artigo 3.º, inciso I, da Lei n.º 9.099/1995. A parte autora comparece assistida por advogado, na forma do artigo 9.º da mesma lei.

O pedido de restituição dos juros e encargos cobrados a maior também não torna a causa complexa. O que ele exige é comparar o que as faturas cobraram com o limite legal e com a taxa média divulgada pelo Banco Central, operação a operação, à vista da documentação exibida, como desenvolve o Capítulo III.VIII.

As Requeridas são sociedades anônimas de direito privado e não se enquadram em nenhuma das vedações do artigo 8.º da mesma lei, de modo que o rito comporta o litisconsórcio passivo aqui formado.

Requer-se, por consequência, que a demanda tenha curso perante este Juízo.

I.II. DA DISPENSA DA AUDIÊNCIA DE CONCILIAÇÃO

Em observância ao disposto no artigo 319, inciso VII, do Código de Processo Civil, a parte autora manifesta expressamente o seu desinteresse na realização da audiência de conciliação ou de mediação, e não tem interesse em acordo com as Requeridas. Requer, por isso, que não seja designada a sessão de conciliação prevista no artigo 16 da Lei n.º 9.099/1995, citando-se as Requeridas diretamente para apresentarem defesa e prosseguindo o feito para a instrução e o julgamento.

O pedido se apoia na própria lei do Juizado. O artigo 2.º da Lei n.º 9.099/1995 manda buscar a conciliação sempre que possível, ao lado dos critérios da economia processual e da celeridade, e a conciliação deixa de ser possível quando o autor declara, já na inicial, que não fará acordo. Designar a sessão nessas condições impõe às partes e à pauta do Juizado um ato que se sabe inútil, e retarda o processo sem proveito para ninguém.

O artigo 16 da mesma lei, que manda designar a sessão, lê-se com o artigo 2.º: a sessão existe para a conciliação que a lei manda buscar sempre que possível, e, declarada desde a inicial a impossibilidade, ela perde o objeto.

Não se trata, portanto, do artigo 334 do Código de Processo Civil, cuja aplicação ao Juizado é discutida e cujo § 4.º, inciso I, só afasta a audiência quando ambas as partes manifestam desinteresse. O Código entra no Juizado naquilo que for compatível com os critérios do artigo 2.º da Lei n.º 9.099/1995, como registra o Enunciado 161 do Fórum Nacional de Juizados Especiais, e o que dele aqui se invoca são justamente os princípios que servem a esses critérios.

O primeiro é o da autonomia da vontade, que o artigo 166 do Código de Processo Civil põe entre os que informam a conciliação e a mediação. Acordo é ato de vontade, e a sessão designada contra a vontade expressa do autor não tem como produzi-lo.

O Código manda estimular os métodos consensuais (artigo 3.º, §§ 2.º e 3.º), e não impô-los; a Lei n.º 13.140/2015 diz o mesmo ao enumerar a autonomia da vontade das partes entre os princípios da mediação e ao dispor que ninguém será obrigado a permanecer em procedimento de mediação (artigo 2.º, inciso V e § 2.º).

O segundo é o da razoável duração do processo, que o artigo 5.º, inciso LXXVIII, da Constituição da República assegura e que o artigo 4.º do Código de Processo Civil traduz no direito de obter em prazo razoável a solução integral do mérito.

${urgent ? "Aqui a demora tem preço conhecido: enquanto o processo aguarda a sessão, as cobranças impugnadas continuam a ser lançadas todo mês, como descreve o Capítulo IV, e cada mês de espera é mais um lançamento na conta ou na fatura da parte autora, até que a tutela requerida naquele capítulo o faça cessar, e mais um mês sem a reparação." : ""}

Nada disso expõe o processo a nulidade. Frustrada a conciliação, a própria lei do Juizado conduz o feito à instrução e ao julgamento (artigo 27), e a falta da sessão só invalidaria o processo se causasse prejuízo concreto, que não há quando a autocomposição pode ser buscada em qualquer fase. Foi o que o Tribunal de Justiça do Distrito Federal e dos Territórios decidiu ao afastar a nulidade arguida pela falta da audiência, em ação de consumidor contra instituição financeira:

DIREITO DO CONSUMIDOR E PROCESSUAL CIVIL. APELAÇÃO CÍVEL. AÇÃO DECLARATÓRIA DE NULIDADE OU RESCISÃO DE CONTRATO DE EMPRÉSTIMO. FRAUDE BANCÁRIA. ENGENHARIA SOCIAL. CERCEAMENTO DE DEFESA. PRELIMINAR REJEITADA. AUDIÊNCIA DE CONCILIAÇÃO. AUSÊNCIA DE DESIGNAÇÃO. PREJUÍZO NÃO DEMONSTRADO. NULIDADE AFASTADA. [...] 4. A ausência de audiência de conciliação não gera nulidade quando o réu apresenta resistência inequívoca à pretensão e a parte não demonstra prejuízo concreto decorrente da não realização do ato. [...] Tese de julgamento: [...] 2. A ausência de audiência de conciliação não acarreta nulidade quando não demonstrado prejuízo concreto. (TJDFT, 8.ª Turma Cível, Apelação Cível 0704271-31.2026.8.07.0001, Acórdão 2184511, Rel. Desa. Carmen Bittencourt, julgado em 08/10/2026)

O Superior Tribunal de Justiça decide no mesmo sentido, ao reafirmar que a ausência de realização de audiência de conciliação não é causa de nulidade do processo quando a parte não demonstra prejuízo (AgInt no AREsp 2.637.347, Quarta Turma, Rel. Min. Antonio Carlos Ferreira, julgado em 23/09/2024).

E as Requeridas não perdem oportunidade alguma: cabe ao juiz promover a autocomposição a qualquer tempo, na forma do artigo 139, inciso V, do Código de Processo Civil, que a 1.ª Turma Recursal deste Tribunal aplica no próprio Juizado (Agravo de Instrumento 0701549-95.2023.8.07.9000, Acórdão 1780757), e elas podem apresentar proposta de acordo em qualquer fase do processo.

Entendendo este Juízo que a sessão deve ser mantida, requer a parte autora, subsidiariamente, que ela se realize de forma não presencial, por videoconferência, como autoriza o artigo 22, § 2.º, da mesma lei, incluído pela Lei n.º 13.994/2020.

Requer também, no mesmo plano subsidiário, que as Requeridas sejam citadas para a sessão e intimadas, desde logo, a apresentar defesa no prazo que este Juízo fixar a partir dela, para que o ato sirva também a adiantar o processo, como já se fez nos Juizados deste Tribunal (3.ª Turma Recursal, Recurso Inominado 0726519-07.2025.8.07.0007, Acórdão 2103199).

Independentemente do que se decidir, requer a parte autora que este pedido seja apreciado antes da data de eventual sessão já designada pela Secretaria, na forma do artigo 16, com a intimação da parte autora na pessoa de seu advogado. Mantida a sessão, a parte autora a ela comparecerá, sem prejuízo do desinteresse aqui declarado.

O desinteresse na conciliação não alcança nem prejudica a audiência de instrução e julgamento, que é ato distinto, e a parte autora desde logo requer a produção das provas arroladas no capítulo próprio.

Requer-se, pois, que não seja designada a sessão de conciliação ou, se já designada pela Secretaria, que seja cancelada, apreciando-se este pedido antes da data marcada, com a citação das Requeridas para defesa e o prosseguimento do feito; e, subsidiariamente, mantida a sessão, a sua realização por videoconferência e a intimação das Requeridas para apresentarem defesa no prazo fixado a partir dela.

II. SÍNTESE DOS FATOS

A parte autora estabeleceu relação bancária com o grupo Itaú${agency ? ', vinculada à agência ' + agency : ''}. Ao conferir as cobranças, identificou os lançamentos descritos a seguir.

${v.EVIDENCE_CONTEXT}

${v.DOCUMENT_AVAILABILITY_CONTEXT}

${v.CONTRACT_CONFIRMATION_CONTEXT}

${v.PRIOR_COMPLAINT_CONTEXT}

${v.CONSUMER_TESTIMONY_SECTION}

${v.TECHNICAL_REPORT_SECTION}

Impugnam-se os lançamentos sem autorização e, quando financiados, os juros do crédito rotativo e do parcelamento da fatura, a multa, os juros de mora e o IOF incidentes sobre eles. Quanto ao financiamento do saldo, a controvérsia limita-se aos encargos que excederem os parâmetros demonstrados no Capítulo III.VIII, ${creditProof}.

O caso não é isolado. O Ministério Público do Estado de Minas Gerais e o Instituto Brasileiro de Defesa do Consumidor ajuizaram, contra o grupo econômico das Requeridas, a Ação Civil Coletiva n.º 5085307-63.2016.8.13.0024, exatamente sobre a cobrança de seguros não solicitados em faturas de cartão de crédito.

Aquele litígio terminou em transação assinada em dezembro de 2025, homologada por decisão monocrática do Desembargador Leonardo de Faria Beraldo, da 9.ª Câmara Cível do Tribunal de Justiça de Minas Gerais, em 22 de janeiro de 2026, nos autos da Apelação Cível n.º 1.0000.17.021376-3/010.

Esse instrumento condicionou a devolução administrativa a requisitos próprios. Não se admite que tais condições restrinjam a via judicial.

A parte autora requer a declaração de inexigibilidade das cobranças impugnadas, a restituição do indébito e a reparação dos prejuízos comprovados, sem cumulação de parcelas de mesma origem.

III. DO MÉRITO

III.I. DA INOPONIBILIDADE DO ACORDO COLETIVO AO DIREITO INDIVIDUAL DA PARTE AUTORA

O direito que se deduz nesta ação é individual, e nasceu de lançamentos feitos na conta da parte autora. Ele não foi transacionado, porque quem transigiu foram o Ministério Público de Minas Gerais, o Instituto Brasileiro de Defesa do Consumidor e três sociedades do grupo a que as Requeridas pertencem: Itaú Unibanco Holding S.A., Luizacred S.A. e Financeira Itaú CBD S.A.

A Primeira Requerida é a própria ré daquela ação coletiva, como mostra a decisão que homologou o acordo, e o compromisso de conduta da cláusula 2 abrange as faturas dos cartões emitidos e administrados pela instituição financeira e pelas suas coligadas e subsidiárias, que é a posição dela. A parte autora, porém, não subscreveu aquele instrumento nem foi por ele representada.

A sentença não prejudica quem não é parte, como diz o artigo 506 do Código de Processo Civil. E o Código de Defesa do Consumidor desenha, para a tutela coletiva, um regime que só opera em favor do consumidor: a cobrança de prêmio a consumidores identificáveis é direito individual homogêneo, do artigo 81, parágrafo único, inciso III, e, nessa hipótese, o artigo 103, inciso III, confere à coisa julgada eficácia erga omnes apenas no caso de procedência do pedido, para beneficiar todas as vítimas e seus sucessores. O que beneficia, e só isso, se estende; o que não beneficia, não alcança quem não foi parte.

O artigo 104 do mesmo Código fecha o desenho ao dizer que as ações coletivas não induzem litispendência para as ações individuais. E o argumento é ainda mais simples do que a lei precisa ser: se nem a improcedência de uma ação coletiva prejudica quem não interveio como litisconsorte, na forma do artigo 103, § 2.º, muito menos o prejudica uma transação de que ele não participou.

A parte autora ajuíza esta demanda depois da coletiva e, ao fazê-lo, demonstra pelo próprio ato que não pretende se beneficiar do título coletivo. Persegue o que é seu, pelos critérios da lei.

A Subcláusula 9.1.1 do Instrumento de Transação condiciona o ressarcimento administrativo a três requisitos cumulativos, e o terceiro é uma janela que já se fechou.

Imagem 1: Subcláusula 9.1.1 do Instrumento de Transação, destacada a condição do item 3

O destaque marca a exigência de que a reclamação seja “posterior à 13/06/2011 e anterior à assinatura do presente instrumento por todas as partes”. Quem não reclamou em canal oficial antes daquele marco está fora do ressarcimento administrativo.

O chamamento da cláusula 9 continua aberto, e não é dele que a parte autora se afasta: o grupo obrigou-se a publicar a convocação a partir de 23 de fevereiro de 2026, e dela corre o prazo de dois anos para o consumidor procurar a instituição.

Convém fixar o marco, porque o próprio instrumento o define pela assinatura de todas as partes, e não pela data que ele traz datilografada.

Imagem 2: página de assinaturas do Instrumento de Transação, destacadas a cláusula de eficácia, a data datilografada e a assinatura digital do signatário do grupo das Requeridas

O primeiro destaque traz a ressalva de que a eficácia do instrumento, “para qualquer fim, inclusive sua apresentação em juízo, fica condicionada à assinatura de todas as partes”. O segundo mostra a data datilografada, “Belo Horizonte, 17 de dezembro de 2025”.

O terceiro é o que decide: a assinatura digital lançada pelo grupo das Requeridas está carimbada em 18 de dezembro de 2025, às 10h08min31s, um dia depois das assinaturas datadas do Ministério Público e do Instituto Brasileiro de Defesa do Consumidor, todas de 17 de dezembro de 2025, e nenhuma das assinaturas datadas da página é posterior a esse dia 18. O marco do item 3 da Subcláusula 9.1.1 é, portanto, o dia 18 de dezembro de 2025.

A quitação da cláusula 30 daquele instrumento não muda nada disso. Ela é recíproca entre as Partes signatárias, e a parte autora não é uma delas; pelo artigo 506 do Código de Processo Civil, o que se ajustou entre o Ministério Público, o Instituto Brasileiro de Defesa do Consumidor e as três sociedades do grupo não a alcança. Pela mesma razão, a renúncia da cláusula 31 recai sobre os processos administrativos daquelas Partes, não sobre a pretensão individual de quem nada subscreveu.

Nada disso alcança o direito de ação. A eventual exclusão da parte autora é operacional e vale para o canal que o grupo das Requeridas montou com os órgãos de classe; ela não retira da parte autora a garantia do artigo 5.º, inciso XXXV, da Constituição da República, nem revoga normas de ordem pública e interesse social, que é o que o artigo 1.º do Código de Defesa do Consumidor diz das suas.

Impõe-se, por isso, o reconhecimento de que as condicionantes da Subcláusula 9.1.1 do Instrumento de Transação não são oponíveis à parte autora, seguindo esta demanda pelos critérios legais.

III.II. DA INEXISTÊNCIA DA CONTRATAÇÃO E DO ÔNUS DA PROVA DAS REQUERIDAS

A parte autora contesta a contratação e a autorização dos lançamentos individualizados. Cabe às Requeridas demonstrar a origem e a exigibilidade de cada cobrança.

Quem tem de provar o contrário são as Requeridas, e não por favor processual: é o fornecedor quem detém o instrumento, os registros de contratação e os protocolos do canal por onde ela teria ocorrido. O artigo 6.º, inciso VIII, do Código de Defesa do Consumidor autoriza a inversão do ônus diante da verossimilhança da alegação e da hipossuficiência técnica, e o artigo 373, inciso II, do Código de Processo Civil já atribuía à ré a prova do fato impeditivo, modificativo ou extintivo.

O Tribunal de Justiça do Distrito Federal e dos Territórios decide assim em caso de seguro cobrado sem instrumento:

RECURSO INOMINADO. JUIZADO ESPECIAL CÍVEL. DIREITO DO CONSUMIDOR. SEGURO DE VIDA NÃO CONTRATADO. DESCONTO EM FOLHA. VIOLAÇÃO DA BOA-FÉ OBJETIVA. REPETIÇÃO DE INDÉBITO DEVIDA. CONDUTA REITERADA. DANO MORAL CONFIGURADO. QUANTUM. RAZOABILIDADE. RECURSO CONHECIDO E NÃO PROVIDO. [...] 7. A despeito dos argumentos aventados pela recorrente, imperioso observar que a condição de fornecedora do seguro e recebedora dos valores descontados do contracheque da recorrida a coloca na principal posição da cadeia de consumo. Logo, não há que se falar em culpa exclusiva de terceiro, estando a recorrente sujeita à reponsabilidade objetiva prevista no art. 14 do CDC. [...] 8. No tocante à restituição imposta, imperioso observar que competia à recorrente provar eventual fato impeditivo, modificativo ou extintivo do direito reclamado pela recorrida, nos termos do art. 373, II, do CPC. No entanto, a análise dos autos revela que a recorrente sequer acostou aos autos o instrumento que eventualmente comprovaria a existência de relação contratual entre as partes, de modo que a declaração de nulidade com o consequente dever de restituir o valor indevidamente descontado afigura-se escorreita e com amparo legal. [...] 12. Recurso conhecido e não provido. Sentença mantida. (TJDFT, 3.ª Turma Recursal, Recurso Inominado 0758261-23.2025.8.07.0016, Acórdão 2065487, Rel. Juiz Marco Antonio do Amaral, julgado em 10/11/2025)

O que se exige das Requeridas, portanto, é o instrumento assinado, não um documento que elas próprias emitam. Certificado, apólice e extrato de sistema são declarações unilaterais do fornecedor e nada provam sobre a vontade do consumidor.

Havendo alegação de contratação por meio eletrônico, a prova é a do meio. Ao julgar o Recurso Inominado 0715102-51.2025.8.07.0009, a 3.ª Turma Recursal daquele Tribunal reputou irregular o certificado exibido pela instituição financeira justamente pela “ausência de elementos mínimos de validação da contratação eletrônica, como assinatura digital, biometria facial ou registros de geolocalização e de endereço IP do dispositivo utilizado para a suposta assinatura”. É a falta desses elementos que desqualifica o documento emitido pelo próprio fornecedor.

O padrão de conduta que o grupo econômico a que as Requeridas pertencem assumiu perante o Ministério Público mede a distância entre o que deveria ter acontecido e o que aconteceu.

Imagem 3: cláusulas 4 e 4.4 do Instrumento de Transação, destacadas a obrigação de comunicar a contratação e as sete informações obrigatórias

O primeiro destaque registra a obrigação de garantir que a seguradora comunique a contratação por mensagem de texto, por aplicativo ou por correio eletrônico e disponibilize o documento que a representa. O segundo lista as sete informações que esse documento tem de conter, do nome do produto ao prazo do contrato.

Requer-se a comprovação das comunicações exigíveis em relação aos produtos controvertidos.

A cláusula 23 daquele instrumento condiciona o inadimplemento dessas comunicações ao envio voluntário “por meio de canais que constarem em contrato”. A demonstração de envio e de entrega de eventual comunicação cabe ao fornecedor que a invocar.

E a cláusula 26, que ressalva não haver reconhecimento de culpa, não retira ao instrumento o valor que aqui se lhe dá. O que se invoca não é confissão: é o padrão de conduta que o próprio grupo declarou dever observar, e é contra esse padrão, e não contra uma admissão, que a conduta do caso se mede.

As tarifas seguem a mesma regra, e com norma própria. O artigo 1.º da Resolução n.º 3.919/2010 do Conselho Monetário Nacional só admite a cobrança de tarifa que esteja prevista no contrato firmado com o cliente ou cujo serviço tenha sido previamente autorizado ou solicitado por ele. Sem essa prova, que é das Requeridas, a tarifa não tem causa.

A de avaliação emergencial de crédito é o exemplo mais nítido. A Tabela I anexa àquela resolução descreve o seu fato gerador como a avaliação feita a pedido do cliente, por atendimento pessoal, para despesa acima do limite do cartão, cobrada no máximo uma vez nos últimos trinta dias. E a de retirada em espécie remunera saque que o cliente efetivamente faz na função crédito; sem saque, não há o que remunerar.

As Turmas Recursais do Tribunal de Justiça do Distrito Federal e dos Territórios exigem essa prova do fornecedor, inclusive quando o cartão foi validamente contratado:

EMENTA: DIREITO DO CONSUMIDOR. RECURSOS INOMINADOS. CARTÃO DE CRÉDITO VINCULADO À MARCA DE ESTABELECIMENTO COMERCIAL. SERVIÇOS ACESSÓRIOS NÃO CONTRATADOS. [...] AUSÊNCIA DE PROVA DO CONSENTIMENTO. COBRANÇAS INDEVIDAS. REPETIÇÃO EM DOBRO. [...] RECURSO DA INSTITUIÇÃO DE PAGAMENTO CONHECIDO E NÃO PROVIDO. [...] 10. A contratação do cartão mediante biometria facial encontra-se comprovada, mas tal elemento não demonstra, por si só, a contratação individualizada dos seguros, do serviço de mensagens e dos demais serviços acessórios onerosos posteriormente lançados nas faturas. [...] 12. A própria fornecedora declarou administrativamente que o consumidor não tinha conhecimento da contratação dos seguros e informou ter solicitado o estorno. Também não comprovou informação prévia e destacada sobre a anuidade nem a regularidade da avaliação emergencial de crédito. 13. Mantém-se a repetição em dobro dos valores indevidamente pagos, nos termos do art. 42, parágrafo único, do Código de Defesa do Consumidor, pois a cobrança dos serviços não contratados, sem comprovação de consentimento específico do consumidor, configura conduta contrária à boa-fé objetiva, não tendo a fornecedora demonstrado a ocorrência de engano justificável. [...] (TJDFT, 2.ª Turma Recursal, Recurso Inominado 0705087-92.2026.8.07.0007, Acórdão 2173778, Rel. Juíza Luciana Freire Naves Fernandes Gonçalves, julgado em 09/09/2026)

A 1.ª Turma Recursal decidiu do mesmo modo a tarifa de avaliação emergencial de crédito: cabia à instituição provar a necessidade da análise emergencial e que o consumidor efetivamente excedera o limite, ônus do artigo 373, inciso II, do Código de Processo Civil, e, sem essa prova, manteve a restituição em dobro (Recurso Inominado 0701259-49.2026.8.07.0020, Acórdão 2179443, julgado em 23/09/2026).

Requer-se, em consequência, a declaração de inexistência da relação jurídica e a nulidade de todos os débitos lançados sob aquelas rubricas.

III.III. DA PRÁTICA ABUSIVA DO SERVIÇO NÃO SOLICITADO

O que as Requeridas fizeram tem nome na lei. O artigo 39, inciso III, do Código de Defesa do Consumidor veda ao fornecedor “enviar ou entregar ao consumidor, sem solicitação prévia, qualquer produto, ou fornecer qualquer serviço”, e o parágrafo único do mesmo artigo extrai daí a consequência: os serviços assim prestados “equiparam-se às amostras grátis, inexistindo obrigação de pagamento”.

A norma dispensa qualquer indagação sobre vício de consentimento. Ela não pergunta se o consumidor foi enganado ao aceitar; parte do pressuposto de que ele nada aceitou, e retira do fornecedor o direito de cobrar por aquilo que empurrou. Aplicada ao caso, significa que nem um centavo daquelas rubricas era devido, em nenhum dos meses em que foi lançada.

O artigo 46 do mesmo Código reforça o desfecho ao negar obrigatoriedade aos contratos de que o consumidor não teve conhecimento prévio.

E, se as Requeridas sustentarem contratação de seguro posterior a 11 de dezembro de 2025, quando entrou em vigor a Lei n.º 15.040/2024, terão contra si o artigo 48, que exige a ciência prévia do conteúdo do contrato em suporte duradouro, e o artigo 55, que obriga a seguradora a entregar o documento probatório no prazo de trinta dias contados da aceitação, entrega que o grupo econômico se obrigou a garantir na cláusula 4 do Instrumento de Transação.

Reconhecida a prática abusiva, impõe-se declarar que nenhuma obrigação de pagamento nasceu daquelas cobranças.

III.IV. DA EXIBIÇÃO DOS EXTRATOS E DAS FATURAS PELAS REQUERIDAS

O histórico dos lançamentos e das operações está sob a guarda das Requeridas. A exibição permite verificar o conteúdo das cobranças e o alcance da impugnação.

Não por acaso, esse é um dos poucos pontos em que o Superior Tribunal de Justiça já firmou tese vinculante:

É cabível a inversão do ônus da prova em favor do consumidor para o fim de determinar às instituições financeiras a exibição de extratos bancários, enquanto não estiver prescrita a eventual ação sobre eles, tratando-se de obrigação decorrente de lei e de integração contratual compulsória, não sujeita à recusa ou condicionantes, tais como o adiantamento dos custos da operação pelo correntista e a prévia recusa administrativa da instituição financeira em exibir os documentos, com a ressalva de que ao correntista, autor da ação, incumbe a demonstração da plausibilidade da relação jurídica alegada, com indícios mínimos capazes de comprovar a existência da contratação, devendo, ainda, especificar, de modo preciso, os períodos em que pretenda ver exibidos os extratos. (STJ, Segunda Seção, Tema Repetitivo 411, REsp 1.133.872/PB, Rel. Min. Massami Uyeda, julgado em 14/12/2011, DJe 28/03/2012)

O objeto da exibição compreende o histórico ${period}, na medida necessária ao esclarecimento das rubricas e dos encargos indicados nesta petição.

No plano processual a via é a do artigo 396 do Código de Processo Civil. O artigo 399 do mesmo Código não admite a recusa quando o requerido tem obrigação legal de exibir e quando o documento, por seu conteúdo, é comum às partes, e extrato de conta e fatura de cartão são a definição do documento comum.

Recusando-se as Requeridas, e a recusa será ilegítima pelo próprio artigo 399, ou silenciando elas no prazo do artigo 398, o artigo 400 manda admitir como verdadeiros os fatos que a exibição provaria, isto é, a existência e a extensão dos descontos que a parte autora afirma.

A exibição é prova documental simples e cabe no rito. O que se pede às Requeridas é que juntem documentos que já existem em seus sistemas, discriminando mês a mês os lançamentos das rubricas impugnadas, o nome do produto, o estipulante, o valor de cada parcela e os juros, a multa, os juros de mora e o IOF de cada fatura.

A exibição alcança também o que mede os juros e os encargos: o contrato do cartão de crédito, o demonstrativo do custo efetivo total entregue antes da contratação, que os artigos 52 e 54-B do Código de Defesa do Consumidor e o artigo 7.º da Resolução n.º 4.881/2020 do Conselho Monetário Nacional exigem, e os demonstrativos de cada operação de crédito rotativo e de parcelamento da fatura.

Esses demonstrativos já deveriam constar das faturas: o artigo 2.º-B da Resolução n.º 4.549/2017, incluído pela Resolução n.º 5.112/2023, manda detalhar, operação a operação, o valor original da dívida e o total cobrado a título de juros e encargos. São documentos que as Requeridas produzem por dever regulatório e que estão em seus sistemas.

${partial ? "Quanto ao período que os documentos em poder da parte autora não cobrem, é lícito o pedido genérico, na forma do artigo 14, § 2.º, da Lei n.º 9.099/1995, que o admite quando não for possível determinar desde logo a extensão da obrigação." : ""}

Requer-se, por isso, que as Requeridas sejam intimadas a exibir os extratos e as faturas do período indicado, sob a consequência do artigo 400 do Código de Processo Civil.

III.V. DA PRESCRIÇÃO E DA RENOVAÇÃO MENSAL DA LESÃO

Não há prescrição a reconhecer, e a razão está na natureza da obrigação. Cada desconto mensal é uma lesão autônoma, com data própria, e é dela que nasce a pretensão correspondente. A relação é de trato sucessivo, e o termo inicial do prazo não é a data em que a rubrica apareceu pela primeira vez, mas a de cada lançamento, até o último. O mesmo vale para os juros e encargos: cada fatura que os cobrou é cobrança própria, com data própria.

O Tribunal de Justiça do Distrito Federal e dos Territórios fixou o ponto em caso de seguro cobrado sem contrato:

APELAÇÃO CÍVEL. CONSUMIDOR E PROCESSO CIVIL. DIREITO DO CONSUMIDOR. AÇÃO DECLARATÓRIA DE INEXISTÊNCIA DE DÉBITO C/C REPETIÇÃO DE INDÉBITO. CONTRATAÇÃO NÃO COMPROVADA DE SEGURO DE PROTEÇÃO FINANCEIRA. GRUPO ECONÔMICO. EFEITOS DA REVELIA NÃO PRODUZIDOS. RESPONSABILIDADE SOLIDÁRIA DOS FORNECEDORES. PRESCRIÇÃO E DECADÊNCIA. INOCORRÊNCIA. FATO DO SERVIÇO. TRATO SUCESSIVO. COBRANÇAS INDEVIDAS COMPROVADAS. REPETIÇÃO EM DOBRO. MÁ-FÉ CONFIGURADA. DANO MORAL INEXISTENTE. TAXA SELIC. VIGÊNCIA DA LEI 14.905/2024. SENTENÇA PROFERIDA ANTES DA VIGÊNCIA. SENTENÇA MANTIDA. [...] 3. Tratando-se de obrigação de trato sucessivo, a relação havida entre as partes se renova mês a mês, e o termo inicial para contagem do prazo prescricional relativo ao contrato não seria a data da entabulação desse, mas a data do último desconto afirmado como indevido. [...] 4. Verificada a atuação em parceria das rés, tendo em vista que todas constam na apólice do seguro alegadamente não contratado pela consumidora, conclui-se que integram a mesma cadeia de fornecedores e deve ser reconhecida sua responsabilidade solidária, nos termos do art. 7º, parágrafo único, em composição com o art. 25, § 1º, ambos do CDC, pelos danos causados. [...] 5. A despeito da existência de apólice em seu nome, não foi colacionado aos autos o contrato ou qualquer outro documento assinado pela consumidora, que comprove a celebração do negócio jurídico, bem como sua ciência sobre a contratação ou mesmo anuência sobre as condições do seguro e os valores a serem cobrados, de maneira que as rés não demonstraram a existência de fato extintivo, modificativo ou impeditivo da pretensão autoral, nos termos do art. 373, inciso II, do CPC, impondo-se o reconhecimento das cobranças indevidas em seu cartão de crédito, e a restituição dos valores pagos à autora. (TJDFT, 5.ª Turma Cível, Apelação Cível 0703863-30.2023.8.07.0006, Acórdão 2045148, Rel. Desa. Lucimeire Maria da Silva, julgado em 18/09/2025)

Esse mesmo julgado fixa o segundo ponto deste capítulo: verificada a atuação em parceria dos fornecedores do seguro não contratado, ali demonstrada porque todos constavam da apólice, eles integram a mesma cadeia e respondem solidariamente, na forma dos artigos 7.º, parágrafo único, e 25, § 1.º, do Código de Defesa do Consumidor. Aqui, a parceria está descrita no próprio Instrumento de Transação: pelas cláusulas 4 e 5, é o grupo econômico a que as Requeridas pertencem que oferece os seguros e operacionaliza o lançamento das cobranças nas faturas dos cartões. É o fundamento do litisconsórcio passivo formado nesta inicial.

${moral ? "O acórdão transcrito negou, é certo, o dano moral naquele caso, e disse por quê: ali não se demonstrou que a cobrança tivesse gerado abalo à personalidade da autora. É exatamente a razão pela qual o capítulo do dano moral, adiante, não se apoia em presunção alguma e demonstra, uma a uma, as circunstâncias que estes autos trazem." : ""}

A pretensão declaratória, por sua vez, não se sujeita a prazo algum: ela busca apenas o reconhecimento de que a relação jurídica não existe. Foi o que a 1.ª Turma Recursal daquele Tribunal assentou ao afastar a decadência pronunciada em primeiro grau, nos autos 0706808-86.2025.8.07.0016, julgados em 10 de setembro de 2025, ao dizer que “a pretensão declaratória não está sujeita à decadência”.

Ainda que se entenda incidente o prazo quinquenal do artigo 27 do Código de Defesa do Consumidor, ele se conta, pela letra do dispositivo, “a partir do conhecimento do dano e de sua autoria”, e a parte autora só identificou a rubrica quando conferiu os lançamentos, como o capítulo dos fatos narra. É por isso, também, que o Tribunal competente fixa o termo inicial na data do último desconto, e não na da contratação. E, subsidiariamente, por estrita eventualidade, a condenação há de alcançar ao menos os cinco anos anteriores ao ajuizamento.

Rejeita-se, portanto, qualquer prejudicial de prescrição ou de decadência, alcançando a condenação todos os lançamentos impugnados.

III.VI. DA REPETIÇÃO DO INDÉBITO EM DOBRO

Cobrado em quantia indevida, o consumidor tem direito a receber o dobro do que pagou em excesso, com correção monetária e juros legais, salvo engano justificável. É o que está no parágrafo único do artigo 42 do Código de Defesa do Consumidor, e é o que se pede aqui.

A cobrança de serviços sem autorização, quando comprovada, contraria os deveres de informação e boa-fé do fornecedor.

Desde o julgamento do Tema 929 pela Corte Especial do Superior Tribunal de Justiça, a regra que define a dobra é tese repetitiva, fixada sem modulação de efeitos:

CONSUMIDOR. RECURSO ESPECIAL REPETITIVO. TEMA 929/STJ. REPETIÇÃO EM DOBRO. ART. 42, PARÁGRAFO ÚNICO, DO CDC. [...] 2. Tese e subteses fixadas para o Tema 929/STJ (válidas tanto para contratos de direito privado quanto para contratos que envolvam prestação de serviço público): (i) A restituição em dobro do indébito (art. 42, parágrafo único, do CDC) independe da natureza do elemento volitivo do fornecedor que realizou a cobrança indevida, sendo cabível quando a referida cobrança consubstanciar conduta contrária à boa-fé objetiva. (i.a) A demonstração da omissão ou da recusa do fornecedor - como, por exemplo, em resposta a pedido informal e prévio do consumidor apontando a irregularidade da cobrança - será indício suficiente para embasar a pretensão de repetição em dobro. (i.b) Caberá ao fornecedor, na contestação ou na fase instrutória do processo, demonstrar que não atuou em contrariedade à boa-fé objetiva, isto é, que não agiu de forma desleal ou descuidada. [...] Recurso especial julgado para firmar a tese e, no caso concreto, conhecido em parte e, nessa extensão, provido, a fim de determinar a restituição em dobro ao consumidor. (STJ, Corte Especial, Recurso Especial 1.963.770, Tema Repetitivo 929, Rel. Min. Humberto Martins, julgado em 15/09/2026, DJEN 03/11/2026)

Cabe às Requeridas demonstrar a regularidade das cobranças e a presença de eventual engano justificável.

O Tribunal de Justiça do Distrito Federal e dos Territórios já decidia assim antes da tese: no item 9 do Acórdão 2065487, com apoio nos Embargos de Divergência em Agravo em Recurso Especial n.º 1.501.756/SC, Relator o Ministro Herman Benjamin, julgado em 21 de fevereiro de 2024, bastou a conduta contrária à boa-fé objetiva para a dobra. E já a aplicava a cobranças anteriores a 2021 quando o engano não era justificável: no Acórdão 2117244 a dobra alcançou débitos iniciados em 2017, e no Acórdão 2041366 alcançou contrato averbado em 2015.

Fixada sem modulação, a tese do Tema 929 não reproduz o marco de 2021, que vinha da modulação dos Embargos de Divergência em Recurso Especial n.º 1.413.542/RS, publicados em 30 de março de 2021: ela não separa os lançamentos por data, e a cobrança é de trato sucessivo, de modo que cada lançamento, do primeiro ao último, é cobrança nova e se rege por ela.

No mesmo sentido decide a 3.ª Turma Recursal do Tribunal de Justiça do Distrito Federal e dos Territórios, em caso de seguro não contratado debitado mês a mês:

Ementa: CONSUMIDOR. RECURSO INOMINADO. SEGURO NÃO CONTRATADO. DESCONTOS INDEVIDOS. FALHA NO SERVIÇO BANCÁRIO. RESPONSABILIDADE OBJETIVA. RESTITUIÇÃO DOS VALORES NA FORMA DOBRADA. DANOS MORAIS CARACTERIZADOS. RECURSO DESPROVIDO. [...] 3. A relação é de consumo e as instituições financeiras respondem objetivamente pelos danos causados por vício na prestação de serviços, consoante o disposto no art. 14 do Código de Defesa do Consumidor, ressalvada a culpa exclusiva do consumidor ou de terceiro (art. 14, § 3º, II, do CDC). [...] 4. Prescrição. No caso de relação jurídica de trato sucessivo, os prazos decadencial e prescricional são renovados mês a mês, independentemente da data da contratação. Com efeito, as parcelas são debitadas na conta corrente do autor mês a mês, afastando a decadência do direito e a prescrição da pretensão. Nesse sentido: Acórdão 1390084, Terceira Turma Recursal, Relator: Carlos Alberto Martins Filho, j. 07/12/2021. Prejudicial de mérito rejeitada. [...] 7. Ante a ausência de provas em sentido contrário, reputam-se verossímeis as alegações deduzidas na inicial, daí emergindo a responsabilidade da ré pela restituição dos valores debitados no benefício previdenciário do autor. Evidenciada a fraude na contratação e o desconto indevido em benefício previdenciário, é devida a restituição do valor em dobro, visto que o engano não é justificável e o prejuízo poderia ter sido evitado (Lei n.º 8.078/90, art. 42, parágrafo único). [...] 9. Recurso desprovido. Sentença confirmada pelos próprios fundamentos. (TJDFT, 3.ª Turma Recursal, Recurso Inominado 0715102-51.2025.8.07.0009, Acórdão 2117244, Rel. Juíza Margareth Cristina Becker, julgado em 27/04/2026)

É devida, por consequência, a restituição em dobro de todos os valores comprovadamente pagos em excesso sob as rubricas impugnadas, do primeiro ao último lançamento. E, subsidiariamente, quanto aos lançamentos em que este Juízo reconheça engano justificável, é devida ao menos a restituição na forma simples.

III.VII. DOS JUROS E ENCARGOS QUE INCIDIRAM SOBRE AS COBRANÇAS INDEVIDAS

Os valores impugnados, quando financiados, passaram a compor o saldo sobre o qual incidiram os juros do crédito rotativo ou do parcelamento, a multa, os juros de mora e o IOF. Esses encargos têm a mesma sorte da cobrança que os gerou.

É a regra do artigo 184 do Código Civil: a invalidade da obrigação principal implica a das obrigações acessórias. Juros, multa e mora são acessórios do débito sobre o qual se calculam, e o débito, aqui, nunca existiu, porque o artigo 39, parágrafo único, do Código de Defesa do Consumidor nega qualquer obrigação de pagamento pelo serviço não solicitado.

Nem se poderia falar em mora. Pelo artigo 396 do Código Civil, não havendo fato ou omissão imputável ao devedor, ele não incorre em mora, e não há omissão em deixar de pagar o que nunca se deveu. A multa e os juros moratórios que incidiram sobre essas parcelas não têm causa.

O Tribunal de Justiça do Distrito Federal e dos Territórios decide assim. Diante de seguro cuja contratação o credor não provou, mandou decotar a rubrica e os reflexos dela:

DIREITO CIVIL E PROCESSUAL CIVIL. APELAÇÃO CÍVEL. AÇÃO MONITÓRIA. CÉDULA DE CRÉDITO BANCÁRIO. PROVA ESCRITA IDÔNEA. SEGURO PRESTAMISTA. AUSÊNCIA DE PROVA DA CONTRATAÇÃO. ÔNUS DO CREDOR. DECOTE DA RUBRICA. RECURSO PARCIALMENTE PROVIDO. [...] 8. A existência do contrato de seguro constitui fato constitutivo do crédito correspondente, recaindo o ônus de sua demonstração sobre o credor, por força do art. 373, I, do CPC. Cláusula contratual que apenas declara a faculdade de firmar o seguro não documenta a contratação, e o lançamento contábil elaborado unilateralmente pelo credor comprova que a cobrança foi realizada, mas não que era devida. [...] 2. Incumbe ao credor comprovar documentalmente a contratação do seguro prestamista, ônus que não se satisfaz por cláusula contratual de mera faculdade nem por lançamento contábil de origem unilateral, impondo-se, à falta dessa prova, o decote da rubrica e de seus reflexos. (TJDFT, 6.ª Turma Cível, Apelação Cível 0742973-80.2025.8.07.0001, Acórdão 2176323, Rel. Des. Alfeu Machado, julgado em 09/09/2026)

O caso era de seguro em empréstimo, e aqui se discutem lançamentos em cartão ou conta; o que decide é o mesmo. Sem a prova da contratação, cai a rubrica e cai, com ela, tudo o que sobre ela se calculou.

Os juros, a multa e os juros de mora que incidiram sobre essas parcelas se devolvem em dobro, pela razão do capítulo anterior: nascem da mesma cobrança contrária à boa-fé objetiva, e nenhum deles se apoia em cláusula que agora se anule ou em ponto sobre o qual a jurisprudência divirja.

O IOF tem outra natureza, e é por ela que se pede. Não se pede ao Fisco a repetição de tributo: pede-se às Requeridas a reparação do que a parte autora pagou, a esse título, sobre o financiamento de valores que elas lançaram indevidamente. É dano emergente, que se recompõe na forma simples, pelo artigo 6.º, inciso VI, do Código de Defesa do Consumidor e pelo artigo 402 do Código Civil.

Apuram-se esses reflexos fatura a fatura, na proporção que as cobranças indevidas representavam no saldo financiado. Requer-se, por isso, a restituição em dobro dos juros, da multa e dos juros de mora que incidiram sobre ${contestedItems} e a reparação, na forma simples, do IOF pago sobre eles.

III.VIII. DOS JUROS E ENCARGOS COBRADOS ACIMA DO LIMITE LEGAL E DA TAXA DE MERCADO

O pedido relativo aos encargos excessivos do financiamento das faturas é autônomo e depende de confronto dos valores documentados, operação a operação.

O primeiro é o limite legal. Os limites que o artigo 28 da Lei n.º 14.690/2023 confiou à autorregulação dos emissores não foram aprovados no prazo de noventa dias, e vale, por isso, o seu § 1.º: nas operações de crédito rotativo e de parcelamento da fatura, o total cobrado em cada caso a título de juros e encargos financeiros não pode exceder o valor original da dívida.

O Conselho Monetário Nacional regulamentou o dispositivo pela Resolução n.º 5.112/2023, que incluiu os artigos 2.º-A a 2.º-D na Resolução n.º 4.549/2017. Ali se definem os encargos abrangidos, que são a multa, os juros de mora e as tarifas e comissões incidentes à operação, e o valor original da dívida, que se apura a cada nova operação de financiamento do saldo.

O limite alcança as operações realizadas depois daquele prazo de noventa dias, qualquer que seja a data do contrato do cartão (artigo 2.º-D). E, quando o saldo do rotativo migra para o parcelamento, o valor original é o montante inicial do rotativo, e os encargos se contam desde o início dele (artigo 2.º-A, parágrafo único).

O que, em cada operação, ultrapassou esse teto foi cobrado contra a lei e se devolve em dobro. Aqui não há cláusula a anular nem divergência a resolver: o limite é legal e objetivo, e cobrar além dele é a conduta contrária à boa-fé objetiva que o Tema 929 sanciona com a dobra.

O segundo parâmetro é a taxa média de mercado. O Superior Tribunal de Justiça admite a revisão dos juros remuneratórios quando a abusividade, capaz de pôr o consumidor em desvantagem exagerada, fica demonstrada diante das peculiaridades do caso (Tema Repetitivo 27), com fundamento nos artigos 6.º, inciso V, e 51, inciso IV e § 1.º, do Código de Defesa do Consumidor.

Em cartão de crédito, aquele Tribunal manteve a abusividade reconhecida pela taxa excessivamente superior à média de mercado da mesma espécie e época, somada à falta de prova que justificasse a discrepância (REsp 2.217.940, Terceira Turma, Rel. Min. Ricardo Villas Bôas Cueva, julgado em 25/08/2025).

O Tribunal de Justiça do Distrito Federal e dos Territórios toma a taxa média como parâmetro de razoabilidade e, diante de discrepância expressiva sem justificativa idônea, manda adequar os juros a ela (7.ª Turma Cível, Apelação Cível 0706011-04.2025.8.07.0019, Acórdão 2161348, julgado em 05/08/2026). E reconhece, nessa mesma situação, a conduta contrária à boa-fé que impõe a dobra:

Direito do consumidor. Ação revisional de contrato bancário. Apelação cível. Repetição do indébito. Discrepância acentuada entre taxa contratada e taxa média de mercado. Boa-fé objetiva violada. Engano justificável afastado. Restituição em dobro. Cabimento. [...] 5 - A repetição em dobro prevista no artigo 42, parágrafo único, do Código de Defesa do Consumidor prescinde de dolo, bastando conduta contrária à boa-fé objetiva, ressalvada a hipótese de engano justificável. 6 - A taxa de juros contratada supera em aproximadamente 5,84 vezes a taxa média de mercado divulgada pelo Banco Central do Brasil, discrepância que, associada à ausência de documento que demonstre as variáveis de composição do risco justificadoras do patamar fixado, configura conduta objetivamente contrária à boa-fé, à semelhança de precedente desta Corte em caso análogo. 7 - Configurada a conduta contrária à boa-fé objetiva, não subsiste o engano justificável, impondo-se a restituição em dobro dos valores pagos em excesso. IV. Dispositivo e tese 8 - Recurso conhecido e provido. (TJDFT, 5.ª Turma Cível, Apelação Cível 0701425-23.2026.8.07.0007, Acórdão 2168799, Rel. Desa. Leonor Aguena, julgado em 03/09/2026)

O terceiro parâmetro é o dever de informação. Na outorga de crédito, o fornecedor tem de informar ao consumidor, prévia e adequadamente, a taxa efetiva de juros, os acréscimos e o custo efetivo total, e a fatura tem de indicar esse custo (artigos 52 e 54-B, caput e § 3.º, do Código de Defesa do Consumidor). Sem essa informação, nenhuma taxa se presume aceita.

A consequência está na própria lei. O parágrafo único do artigo 54-D do mesmo Código autoriza a redução dos juros, dos encargos e de qualquer acréscimo ao principal quando descumpridos esses deveres. Não exibido o demonstrativo do custo efetivo total que o artigo 7.º da Resolução n.º 4.881/2020 manda inserir de forma destacada no contrato, a redução cabe, e a gravidade da omissão justifica levá-la ao menos à taxa média de mercado.

Pelo mesmo Código, a multa de mora não pode superar dois por cento do valor da prestação (artigo 52, § 1.º), e o que a fatura cobrou acima disso se devolve. Quanto à capitalização mensal, ela só é permitida quando expressamente pactuada (Súmula 539 do Superior Tribunal de Justiça): se o contrato exibido não a pactuar nem trouxer taxa anual superior ao duodécuplo da mensal, nos termos da Súmula 541, os juros se recalculam sem ela.

A subtese (i.c) do Tema 929 trata como engano justificável a cobrança apoiada em cláusula depois declarada nula, e as Requeridas a invocarão contra a dobra do excesso sobre a taxa média. Ela não alcança a taxa cobrada sem a informação prévia que a lei exige. A comparação com a média, por si só, não comprova abuso. A divergência deve ser examinada à luz do contrato, das condições de risco e do custo efetivo total.

Na forma do artigo 330, §§ 2.º e 3.º, do Código de Processo Civil, a parte autora discrimina as obrigações que controverte: os juros remuneratórios, a multa e os juros de mora das operações de crédito rotativo e de parcelamento da fatura ${period}, no que excederam os parâmetros acima. ${undisputed} A parcela incontroversa deve continuar a ser paga no tempo e modo contratados.

Para que nada se conte duas vezes, a apuração segue uma ordem fixa, operação a operação. Primeiro, a base sai depurada das cobranças indevidas e dos encargos devolvidos no capítulo anterior, e das tarifas cuja restituição se pede na alínea “h”, que não entram na conta do teto. Depois, sobre essa mesma base, medem-se os dois excessos: o que passou do valor original da dívida e o que passou da taxa média e da multa de dois por cento, somado à capitalização não pactuada. Em cada operação devolve-se o maior dos dois, nunca a soma.

E os pedidos deste capítulo são destacáveis dos demais: se este Juízo entender que exigem perícia incompatível com o rito, requer-se que a complexidade seja reconhecida só quanto a eles, com a extinção na forma do artigo 51, inciso II, da Lei n.º 9.099/1995, aplicada apenas a esses pedidos (artigo 354, parágrafo único, do Código de Processo Civil), prosseguindo o feito quanto ao restante.

Requer-se, em consequência, a restituição em dobro do que excedeu o limite do artigo 28, § 1.º, da Lei n.º 14.690/2023 e a revisão dos juros remuneratórios à taxa média de mercado, com a restituição do excesso, da multa acima de dois por cento e da capitalização não pactuada, em dobro ou, subsidiariamente, na forma simples.

III.IX. DAS PERDAS E DANOS E DO DANO EMERGENTE

A subtração de um valor não custa apenas o valor. Custa também o que aquele dinheiro faria se tivesse permanecido com quem era seu, e é disso que trata o artigo 402 do Código Civil ao mandar reparar o que o credor efetivamente perdeu e o que razoavelmente deixou de lucrar, na extensão que o artigo 403 delimita ao efeito direto e imediato do inadimplemento.

Pede-se aqui somente o que exceder a recomposição legal, e é essa a hipótese do parágrafo único do artigo 404 do Código Civil, que autoriza a indenização suplementar quando se prova que os juros da mora não cobrem o prejuízo. Correção monetária e juros já devolvem o valor da moeda e remuneram a mora, e a parte autora não os postula duas vezes.

O que se postula, em acréscimo, é o prejuízo que a privação produziu além disso, e que a parte autora demonstrará por documento: encargos de crédito rotativo acionados pela falta do valor retirado, juros de cheque especial, compromisso desfeito por insuficiência de saldo. Ficam fora daqui os juros e encargos que incidiram sobre as próprias cobranças indevidas e os cobrados acima do limite legal ou da taxa de mercado, que se pedem nos Capítulos III.VII e III.VIII, para que nada se conte duas vezes.

A despesa com o Relatório Técnico de Auditoria Financeira somente integra o pedido de dano emergente quando efetivamente suportada pela parte autora e comprovada nos autos.

Requer-se, por isso, a condenação das Requeridas ao pagamento das perdas e danos e do dano emergente comprovados nestes autos, na forma dos artigos 186, 402, 403, 404, parágrafo único, e 927 do Código Civil.

${moralGrounds}

${moral ? "III.XI." : "III.X."} DA CORREÇÃO MONETÁRIA E DOS JUROS DE MORA

Os valores retirados devem voltar recompostos. A correção monetária incide desde a data de cada desconto ou pagamento, porque é aí que se verifica o efetivo prejuízo, como enuncia a Súmula 43 do Superior Tribunal de Justiça; e os juros de mora correm do mesmo marco, na forma da Súmula 54 do mesmo Tribunal, já que a responsabilidade por cobrança sem contrato é extracontratual.

O critério, porém, mudou no curso dos fatos, e a peça o diz para que a conta não se faça duas vezes. Para o período anterior à vigência da Lei n.º 14.905/2024 aplicam-se a correção pelo índice usual e os juros de um por cento ao mês.

Para o período posterior, a correção é pela variação do Índice Nacional de Preços ao Consumidor Amplo, na forma do parágrafo único do artigo 389 do Código Civil, e os juros correspondem à taxa legal do artigo 406, § 1.º, do mesmo Código, que é a taxa Selic deduzido aquele índice. Os dois critérios não se cumulam no mesmo período.

O Tribunal competente tem contado os juros da citação em casos análogos, e é preciso dizê-lo. A Súmula 54 do Superior Tribunal de Justiça, porém, fixa a fluência a partir do evento danoso na responsabilidade extracontratual, e cada retirada feita sem contrato é um ato ilícito autônomo, com data própria: é desse marco que a mora nasce. Subsidiariamente, contem-se os juros da citação.

${moral ? "Quanto ao dano moral, a correção monetária incide a partir do arbitramento, na forma da Súmula 362 do Superior Tribunal de Justiça." : ""}

Pede-se, assim, que a condenação observe os critérios acima, período a período.

${prevention}

${payment}

VI. DOS PEDIDOS E REQUERIMENTOS

${urgent ? `Em sede de tutela de urgência, na forma do Capítulo IV:

a) a abstenção imediata, pelas Requeridas, de qualquer lançamento na conta ou na fatura da parte autora a título das rubricas impugnadas, e de fazer incidir juros, multa e encargos sobre os valores já lançados a esses títulos, sob pena de multa diária por lançamento, em valor que este Juízo arbitre;

No mérito, requer a parte autora:` : `No mérito, requer a parte autora:

a) a abstenção de novos lançamentos sob as rubricas impugnadas, na forma do Capítulo IV;`}

b) a dispensa da sessão de conciliação, diante do desinteresse expresso da parte autora na audiência de conciliação ou de mediação e em qualquer acordo, na forma do Capítulo I.II, com o cancelamento da sessão que a Secretaria já tenha designado e a apreciação deste pedido antes da data marcada, e com a citação das Requeridas, na pessoa de quem de direito, para apresentarem defesa e comparecerem à audiência de instrução e julgamento, sob as penas do artigo 20 da Lei n.º 9.099/1995; e, subsidiariamente, mantida a sessão de conciliação, a citação também para ela, a sua realização por videoconferência, na forma do artigo 22, § 2.º, da mesma lei e a intimação das Requeridas para apresentarem defesa no prazo que este Juízo fixar a partir da sessão;

c) o reconhecimento da inoponibilidade à parte autora das condicionantes da Subcláusula 9.1.1 do Instrumento de Transação celebrado na Ação Civil Coletiva n.º 5085307-63.2016.8.13.0024, seguindo esta demanda pelos critérios legais;

d) a inversão do ônus da prova, na forma do artigo 6.º, inciso VIII, do Código de Defesa do Consumidor;

e) a exibição, pelas Requeridas, do instrumento contratual assinado pela parte autora ou do registro inequívoco de sua manifestação de vontade, com os elementos de validação do meio eletrônico, sob a consequência do artigo 400 do Código de Processo Civil;

f) a exibição, pelas Requeridas, dos extratos da conta e das faturas do cartão, mês a mês, ${period}, com a discriminação do nome do produto, do estipulante e do valor de cada parcela lançada sob as rubricas impugnadas e dos juros, da multa, dos juros de mora e do IOF de cada fatura, bem como do contrato do cartão de crédito, do demonstrativo do custo efetivo total entregue antes da contratação e dos demonstrativos de cada operação de crédito rotativo e de parcelamento da fatura, com o valor original da dívida e o total de juros e encargos cobrados, na forma dos artigos 396, 397 e 399, incisos I e III, do Código de Processo Civil, sob a consequência do artigo 400;

g) a declaração de inexistência da relação jurídica relativa às rubricas impugnadas e a nulidade de todos os débitos delas decorrentes, inclusive os juros e encargos que sobre eles incidiram;

h) a condenação solidária das Requeridas à restituição em dobro de todos os valores comprovadamente pagos em excesso sob as rubricas impugnadas, na forma do artigo 42, parágrafo único, do Código de Defesa do Consumidor, corrigidos desde cada desconto, na forma da Súmula 43 do Superior Tribunal de Justiça, e acrescidos de juros de mora desde cada evento danoso, na forma da Súmula 54 do mesmo Tribunal, ${refund}${supplement}; ou, subsidiariamente, quanto aos lançamentos em que este Juízo reconheça engano justificável, a restituição na forma simples, e, ainda subsidiariamente, a restituição das parcelas dos cinco anos anteriores ao ajuizamento;

i) a condenação solidária das Requeridas à restituição em dobro dos juros, da multa e dos juros de mora que incidiram sobre ${contestedItems} e à reparação, na forma simples, do IOF pago sobre eles, na forma do Capítulo III.VII, ${creditProof}, com os acréscimos da alínea “h”; ou, subsidiariamente, a restituição desses juros e encargos na forma simples;

j) a condenação solidária das Requeridas à restituição em dobro de tudo o que, em cada operação de crédito rotativo e de parcelamento da fatura realizada depois do prazo do artigo 28, § 1.º, da Lei n.º 14.690/2023, excedeu, a título de juros e encargos financeiros, o valor original da dívida, apurado sobre a base sem as cobranças indevidas, seus reflexos e as tarifas restituídas na alínea “h”, na forma do Capítulo III.VIII, ${creditProof}; ou, subsidiariamente, a restituição na forma simples;

k) a revisão dos juros remuneratórios cobrados no crédito rotativo e no parcelamento da fatura à taxa média de mercado divulgada pelo Banco Central para a modalidade e o período, e a condenação solidária das Requeridas à restituição em dobro do excesso, da multa de mora cobrada acima de dois por cento e da capitalização não pactuada, na forma do Capítulo III.VIII e ${creditProof}; ou, subsidiariamente, a restituição na forma simples; sendo que, em cada operação, as alíneas “j” e “k” não se somam: devolve-se o maior dos dois excessos; e, se este Juízo reconhecer complexidade nos pedidos das alíneas “j” e “k”, a extinção apenas deles, na forma do artigo 51, inciso II, da Lei n.º 9.099/1995 e do artigo 354, parágrafo único, do Código de Processo Civil, prosseguindo o feito quanto aos demais;

l) a condenação solidária das Requeridas ao pagamento das perdas e danos, compreendidos o dano emergente comprovado com a elaboração do Relatório Técnico de Auditoria Financeira e o prejuízo que exceder a correção monetária e os juros de mora, na forma dos artigos 186, 402, 403, 404, parágrafo único, e 927 do Código Civil, sem duplicidade de verbas${lostProfits > 0 ? ", incluídos os lucros cessantes de R$ " + v.LOST_PROFITS : ""};

${moral ? `m) a condenação solidária das Requeridas ao pagamento de indenização por dano moral, em valor não inferior a R$ ${v.MORAL_DAMAGES}, corrigido a partir do arbitramento, na forma da Súmula 362 do Superior Tribunal de Justiça;` : ""}

${moral ? "n" : "m"}) que a correção monetária e os juros de mora observem, para o período anterior à vigência da Lei n.º 14.905/2024, o índice usual e a taxa de um por cento ao mês, e, para o posterior, a variação do Índice Nacional de Preços ao Consumidor Amplo e a taxa legal do artigo 406, § 1.º, do Código Civil, sem cumulação no mesmo período, correndo os juros de cada desconto ou, subsidiariamente, da citação;

${urgent ? `${moral ? "o" : "n"}) a confirmação, na sentença, da tutela de urgência requerida no Capítulo IV;` : ""}

${fixed ? `${paymentLetter}) que a quantia da condenação seja transferida à parte autora, conforme o Capítulo V.` : `${paymentLetter}) que, depositada a quantia da condenação, o seu levantamento se faça por transferência às contas indicadas no Capítulo V, na proporção de 70% (setenta por cento) para a parte autora e 30% (trinta por cento) para o seu advogado, a título de honorários contratuais, por autorização da parte autora e na forma do artigo 22, § 4.º, da Lei n.º 8.906/1994.`}

${hasReport ? `As verbas documentadas constam do Relatório Técnico de Auditoria Financeira${partial ? ", ressalvado o complemento que a exibição da alínea “f” revelar" : ""}. As restituições em dobro e simples são alternativas e não se somam.` : ""}

VII. DAS PROVAS

Requer a parte autora a produção de todas as provas em direito admitidas, na forma do artigo 369 do Código de Processo Civil, especialmente a documental, a documental superveniente, o depoimento pessoal dos representantes legais das Requeridas e a prova testemunhal, com até três testemunhas por parte, que comparecerão independentemente de intimação, na forma do artigo 34 da Lei n.º 9.099/1995.

Requer, ainda, a exibição documental deduzida nas alíneas “e” e “f” do capítulo anterior, cuja finalidade é demonstrar a inexistência do ato de vontade e apurar a extensão exata dos lançamentos impugnados e dos juros e encargos cobrados.

Requer-se a juntada dos seguintes documentos, conforme disponíveis e pertinentes ao caso:

a) procuração e comprovante de residência;

b) documento de identificação e inscrição no Cadastro de Pessoas Físicas da parte autora;

c) extratos e faturas em que constam os lançamentos impugnados, as taxas de juros, o custo efetivo total e os encargos cobrados;

d) extratos que demonstram os encargos de crédito rotativo e de cheque especial acionados pela retirada indevida, quando houver;

e) Relatório Técnico de Auditoria Financeira (Indébito e Perdas e Danos), com a apuração dos juros e encargos cobrados a maior, e comprovante da despesa com a sua elaboração, quando houver;

f) comprovante da reclamação formulada perante as Requeridas, quando houver;

g) Instrumento de Transação celebrado na Ação Civil Coletiva n.º 5085307-63.2016.8.13.0024 e a decisão que o homologou;

h) contrato de honorários celebrado entre a parte autora e o advogado indicado no Capítulo V;

i) contrato do cartão de crédito e demonstrativo do custo efetivo total, quando em poder da parte autora.

Requer-se o deferimento das provas acima especificadas.

VIII. DAS PUBLICAÇÕES E INTIMAÇÕES

As intimações dirigidas a quem não acompanha o processo são causa de nulidade e de perda de prazo, e o artigo 272, §§ 2.º e 5.º, do Código de Processo Civil exige, por isso, que a publicação contenha o nome do advogado indicado pela parte, com o número de sua inscrição na Ordem dos Advogados do Brasil.

Requer a parte autora, em consequência, que todas as publicações, intimações e notificações relativas a este feito sejam realizadas exclusivamente em nome do(a) advogado(a) ${counsel}, sob pena de nulidade.

IX. DO VALOR DA CAUSA

${v.CASE_VALUE && v.CASE_VALUE !== "a apurar" ? `Dá-se à causa o valor de R$ ${v.CASE_VALUE}${hasReport ? ", correspondente ao total geral apurado no Relatório Técnico de Auditoria Financeira" : ""}.` : "Valor da causa pendente de apuração e revisão antes do protocolo."}

Nestes termos,

Pede deferimento.

${v.CITY_UF}, ${v.DATE}.

${lawyer || "Advogado(a) da parte autora — conferir nome e inscrição na OAB"}`;
}
