// PETIÇÃO FINALIZADA - ITAU 16.11.2026. Uso com procuração, antes da revisão pelo advogado.
export function buildItauFinalPetition(v, {
  fixed, partial, urgent, period, hasReport, agency, lostProfits, moral,
}) {
  const refund = v.DOUBLE_REFUND
    ? `no montante de R$ ${v.DOUBLE_REFUND}`
    : "em montante a apurar mediante exibição documental";
  const supplement = partial
    ? ", acrescido do que a exibição requerida na alínea “f” revelar quanto ao período não abrangido, na forma do artigo 14, § 2.º, da Lei n.º 9.099/1995"
    : "";
  const moralGrounds = moral ? `III.VIII. DO DANO MORAL

A lesão aqui não se esgota no patrimônio. Retirar da conta de alguém, mês após mês, um valor que ele não autorizou é dispor do que lhe pertence sem lhe pedir licença, e a repetição do gesto é o que o transforma de aborrecimento em ofensa.

O dever de indenizar decorre do artigo 6.º, inciso VI, e do artigo 14 do Código de Defesa do Consumidor, que impõem ao fornecedor a reparação integral dos danos patrimoniais e morais causados pelo defeito na prestação do serviço, e do artigo 927 do Código Civil. É como o Tribunal de Justiça do Distrito Federal e dos Territórios decide em caso de seguro cobrado sem contratação:

RECURSO INOMINADO. JUIZADO ESPECIAL CÍVEL. DIREITO DO CONSUMIDOR. SEGURO DE VIDA NÃO CONTRATADO. DESCONTO EM FOLHA. VIOLAÇÃO DA BOA-FÉ OBJETIVA. REPETIÇÃO DE INDÉBITO DEVIDA. CONDUTA REITERADA. DANO MORAL CONFIGURADO. QUANTUM. RAZOABILIDADE. RECURSO CONHECIDO E NÃO PROVIDO. [...] 10. Quanto ao dano extrapatrimonial, indubitável que extrapola o mero aborrecimento a conduta reiterada de incluir desconto indevido na pensão de pessoa idosa, quedando clara a necessidade de imposição do dever de indenizar. [...] 11. Considerando a reincidência da recorrente na cobrança indevida, impondo à recorrida o ajuizamento de ação judicial, pela segunda vez, para ter êxito na cessação de descontos não autorizados por ela, o valor fixado na origem a título de indenização se mostra coerente com a situação vivenciada. [...] 12. Recurso conhecido e não provido. Sentença mantida. (TJDFT, 3.ª Turma Recursal, Recurso Inominado 0758261-23.2025.8.07.0016, Acórdão 2065487, Rel. Juiz Marco Antonio do Amaral, julgado em 10/11/2025)

O dano não se presume da simples cobrança. Para sua aferição, requer-se que sejam consideradas a duração e a extensão dos descontos documentados, suas repercussões concretas e as providências comprovadamente adotadas pela parte autora.

O arbitramento observa o método bifásico. A primeira fase toma o patamar praticado pelo Tribunal competente em casos de mesma natureza; a segunda o ajusta pelas circunstâncias acima, à vista da prova produzida. Trata-se de uma só verba, e é por isso que se pede um só valor.

Requer-se, em consequência, a condenação solidária das Requeridas ao pagamento de indenização por dano moral, em valor não inferior a R$ ${v.MORAL_DAMAGES}.` : "";

  const prevention = urgent ? `IV. DA TUTELA DE URGÊNCIA

O que não suporta a espera é um só provimento: a cessação imediata dos lançamentos. Segundo o relato da parte autora, a cobrança persiste e cada nova parcela amplia o dano que a sentença terá de reparar.

A probabilidade do direito salta dos próprios documentos. A parte autora nega a contratação, e incumbe às Requeridas exibir instrumento assinado, apólice entregue ou registro de aceite; os capítulos anteriores demonstram que o ônus dessa prova é delas e que o TJDFT vem julgando dessa forma em casos de idêntico objeto. Soma-se a isso o compromisso que o grupo econômico a que as Requeridas pertencem assumiu perante o Ministério Público de não cobrar seguro não solicitado.

É assim que o Tribunal de Justiça do Distrito Federal e dos Territórios examina o pedido de suspensão liminar de descontos bancários cuja contratação o consumidor impugna:

AGRAVO DE INSTRUMENTO. CONSUMIDOR E PROCESSUAL CIVIL. PRETENSO NEGÓCIO JURÍDICO DE MÚTUO. DESCONTOS INDEVIDOS. SUSPENSÃO DA EXIGIBILIDADE. TRAMA ARDILOSA PRATICADA POR TERCEIROS. TUTELA DE URGÊNCIA. REQUISITOS PREENCHIDOS NA ORIGEM. RECURSO PROVIDO. [...] 2. Convém mencionar que a relação jurídica substancial em questão se ajustaria, ao menos em tese, aos termos dos artigos 2º e 3º do Código de Defesa do Consumidor, sendo certo que a instituição bancária goza dos melhores meios para demonstrar quem, de fato, teria celebrado o negócio jurídico de mútuo questionado pelas recorrentes, nos moldes da regra prevista no art. 6º, inc. VIII, do CDC. [...] 3. Os elementos de prova coligidos aos autos permitem afirmar, ao menos no presente momento processual, que os negócios jurídicos de mútuo foram celebrados mediante trama perpetrada por terceiro. [...] 4. Recurso conhecido e provido. (TJDFT, 2.ª Turma Cível, Agravo de Instrumento 0740266-45.2025.8.07.0000, Acórdão 2075374, Rel. Des. Alvaro Ciarlini, julgado em 19/11/2025)

O negócio impugnado naquele caso era de mútuo, e aqui é de seguro; o que os aproxima é o que decide a medida. Em ambos o consumidor nega a contratação, em ambos o fornecedor detém os melhores meios de demonstrá-la, e é dessa assimetria que o Tribunal extraiu a suficiência dos elementos para suspender os descontos desde logo.

O perigo de dano mede-se em parcelas. Cada mês de tramitação retira da parte autora mais uma parcela, no valor que o Relatório Técnico de Auditoria Financeira registra mês a mês. A recomposição futura não devolve a disponibilidade do valor no intervalo.

A medida é integralmente reversível, e é o que exige o § 3.º do artigo 300 do Código de Processo Civil. Suspender o lançamento não desfaz nada e nada destrói: julgada improcedente a demanda, as Requeridas voltam a cobrar e recuperam as parcelas do período, sem prejuízo algum.

Impõe-se, por isso, a concessão de tutela provisória de urgência, liminarmente e antes da citação, na forma do artigo 300, caput e § 2.º, do Código de Processo Civil, para: (i) determinar que as Requeridas se abstenham, imediatamente, de lançar na conta ou na fatura da parte autora qualquer valor a título do seguro ou serviço impugnado; e (ii) fixar multa diária em caso de descumprimento, por lançamento indevido, em valor que este Juízo arbitre na forma do artigo 537 do Código de Processo Civil.` : `IV. DA ABSTENÇÃO DE NOVOS LANÇAMENTOS

Reconhecida a inexistência da contratação, requer-se que as Requeridas se abstenham de efetuar novos lançamentos a título do seguro ou serviço impugnado.`;

  const payment = fixed ? `V. DO PAGAMENTO DA CONDENAÇÃO

Requer-se o levantamento da quantia depositada em favor da parte autora, mediante transferência para conta de sua titularidade a ser indicada nos autos. Os honorários fixos seguem o contrato celebrado, sem destaque percentual sobre a condenação.` : `V. DO PAGAMENTO DA CONDENAÇÃO E DO DESTAQUE DOS HONORÁRIOS CONTRATUAIS

Julgada procedente a demanda, a quantia da condenação será depositada em juízo, seja no cumprimento voluntário da sentença, seja na execução que se processa no próprio Juizado, na forma do artigo 52 da Lei n.º 9.099/1995. A parte autora, titular do crédito, requer desde já que o levantamento dessa quantia se faça por transferência às contas a serem indicadas nos autos, na proporção de 70% (setenta por cento) para a parte autora e 30% (trinta por cento) para o seu advogado.

A divisão corresponde aos honorários contratuais que a parte autora ajustou com o advogado que a representa nesta causa, no percentual de trinta por cento do valor recebido, conforme o contrato de honorários que instrui esta inicial. Titular do crédito, é a própria parte autora quem requer e autoriza que essa parcela seja paga diretamente ao advogado, por dedução da quantia que lhe cabe. O artigo 22, § 4.º, da Lei n.º 8.906/1994 vai no mesmo sentido, ao determinar que os honorários contratados sejam pagos diretamente ao advogado, por dedução da quantia a ser recebida pelo constituinte, quando o contrato é juntado aos autos antes da expedição do mandado de levantamento.

As partes beneficiárias informarão nos autos os dados bancários ou as chaves Pix de sua titularidade para as respectivas transferências.

Requer-se, por isso, que o levantamento da quantia depositada se faça por transferência às respectivas contas, na proporção de setenta por cento para a parte autora e trinta por cento para o advogado, a título de honorários contratuais, por autorização da parte autora e na forma do artigo 22, § 4.º, da Lei n.º 8.906/1994.`;
  const paymentLetter = moral ? (urgent ? "m" : "l") : (urgent ? "l" : "k");
  const paymentRequest = fixed
    ? `${paymentLetter}) que a quantia da condenação seja transferida à parte autora, conforme o Capítulo V.`
    : `${paymentLetter}) que, depositada a quantia da condenação, o seu levantamento se faça por transferência às contas previstas no Capítulo V, na proporção de 70% (setenta por cento) para a parte autora e 30% (trinta por cento) para o seu advogado, a título de honorários contratuais, por autorização da parte autora e na forma do artigo 22, § 4.º, da Lei n.º 8.906/1994.`;

  return `${v.COURT_ADDRESS}

${v.FULL_NAME}, ${v.NATIONALITY}, ${v.MARITAL_STATUS}, ${v.PROFESSION}, portador(a) da Carteira de Identidade n.º ${v.RG}, inscrito(a) no Cadastro de Pessoas Físicas sob o n.º ${v.DOCUMENT}, residente e domiciliado(a) em ${v.ADDRESS}, endereço eletrônico ${v.EMAIL}, telefone ${v.PHONE}, representado(a) por seu(sua) advogado(a) qualificado(a) na procuração anexa, vem, com fulcro nos artigos 39, inciso III e parágrafo único, e 42, parágrafo único, do Código de Defesa do Consumidor, nos artigos 3.º, inciso I, e 4.º, inciso III, da Lei n.º 9.099/1995 e nos artigos 319 e seguintes do Código de Processo Civil, propor a presente

AÇÃO DECLARATÓRIA DE INEXISTÊNCIA DE DÉBITO CUMULADA COM REPETIÇÃO DE INDÉBITO EM DOBRO${moral ? ", PERDAS E DANOS E INDENIZAÇÃO POR DANO MORAL" : " E PERDAS E DANOS"}${urgent ? ", COM PEDIDO DE TUTELA DE URGÊNCIA" : ""}

em face de BANCO ITAUCARD S.A. (Primeira Requerida), pessoa jurídica de direito privado, inscrita no Cadastro Nacional da Pessoa Jurídica sob o n.º 17.192.451/0001-70, com sede na Praça Alfredo Egydio de Souza Aranha, n.º 100, Torre Olavo Setubal, 7.º andar, Parque Jabaquara, São Paulo/SP, CEP 04344-902, emissora e administradora do cartão de crédito em cuja fatura o prêmio foi lançado, quando o lançamento se deu em fatura; e, solidariamente, por integrar a mesma cadeia de fornecimento, na forma dos artigos 7.º, parágrafo único, e 25, § 1.º, do Código de Defesa do Consumidor,

ITAÚ UNIBANCO S.A. (Segunda Requerida), pessoa jurídica de direito privado, inscrita no Cadastro Nacional da Pessoa Jurídica sob o n.º 60.701.190/0001-04, com sede na Praça Alfredo Egydio de Souza Aranha, n.º 100, Bloco Torre Olavo Setubal, Parque Jabaquara, São Paulo/SP, CEP 04344-902, instituição depositária da conta de que os valores foram debitados, quando o débito se deu em conta; e, ainda, por integrar o conglomerado que ofertou o seguro e se beneficiou da cobrança,

pelos fatos e fundamentos jurídicos a seguir expostos.

I. DAS QUESTÕES PRÉVIAS

I.I. DA COMPETÊNCIA

A relação discutida nestes autos é de consumo. A parte autora é destinatária final do serviço bancário, e as Requeridas o fornecem no mercado com habitualidade e mediante remuneração, o que as põe nos conceitos dos artigos 2.º e 3.º da Lei n.º 8.078/1990. A Súmula 297 do Superior Tribunal de Justiça encerrou a discussão sobre o ponto ao enunciar que o Código de Defesa do Consumidor se aplica às instituições financeiras.

Firmada a natureza consumerista, a ação de responsabilidade civil do fornecedor pode ser proposta no domicílio do autor, por opção que o artigo 101, inciso I, do Código de Defesa do Consumidor lhe assegura. O artigo 4.º, inciso III, da Lei n.º 9.099/1995 caminha no mesmo sentido para as demandas de reparação de dano de qualquer natureza, e a parte autora reside nesta circunscrição judiciária, conforme o comprovante de residência que instrui esta inicial.

Quanto ao juízo, a competência do Juizado Especial Cível alcança as causas cujo valor não exceda quarenta salários mínimos, na forma do artigo 3.º, inciso I, da Lei n.º 9.099/1995. A parte autora comparece assistida por advogado, como o artigo 9.º da mesma lei faculta nas causas de até vinte salários mínimos e exige nas de valor superior.

As Requeridas são sociedades anônimas de direito privado e não se enquadram em nenhuma das vedações do artigo 8.º da mesma lei, de modo que o rito comporta o litisconsórcio passivo aqui formado.

Requer-se, por consequência, que a demanda tenha curso perante este Juízo.

I.II. DA DISPENSA DA AUDIÊNCIA DE CONCILIAÇÃO

Em observância ao disposto no artigo 319, inciso VII, do Código de Processo Civil, a parte autora manifesta expressamente o seu desinteresse na realização da audiência de conciliação ou de mediação, e não tem interesse em acordo com as Requeridas. Requer, por isso, que não seja designada a sessão de conciliação prevista no artigo 16 da Lei n.º 9.099/1995, citando-se as Requeridas diretamente para apresentarem defesa e prosseguindo o feito para a instrução e o julgamento.

O pedido se apoia na própria lei do Juizado. O artigo 2.º da Lei n.º 9.099/1995 manda buscar a conciliação sempre que possível, ao lado dos critérios da economia processual e da celeridade, e a conciliação deixa de ser possível quando o autor declara, já na inicial, que não fará acordo. Designar a sessão nessas condições impõe às partes e à pauta do Juizado um ato que se sabe inútil, e retarda o processo sem proveito para ninguém.

Entendendo este Juízo que a sessão deve ser mantida, requer a parte autora, subsidiariamente, que ela se realize de forma não presencial, por videoconferência, como autoriza o artigo 22, § 2.º, da mesma lei.

O desinteresse na conciliação não alcança nem prejudica a audiência de instrução e julgamento, que é ato distinto, e a parte autora desde logo requer a produção das provas arroladas no capítulo próprio.

Requer-se, pois, que não seja designada a sessão de conciliação, com a citação das Requeridas para defesa e o prosseguimento do feito, e, subsidiariamente, mantida a sessão, a sua realização por videoconferência.

II. SÍNTESE DOS FATOS

A parte autora estabeleceu relação bancária com o grupo Itaú${agency ? ", vinculada à agência " + agency : ""}. Ao conferir os lançamentos, identificou cobranças que não reconhece.

${v.EVIDENCE_CONTEXT}

${v.DOCUMENT_AVAILABILITY_CONTEXT}

${v.CONTRACT_CONFIRMATION_CONTEXT}

${v.PRIOR_COMPLAINT_CONTEXT}

${v.CONSUMER_TESTIMONY_SECTION}

${v.TECHNICAL_REPORT_SECTION}

O caso não é isolado. O Ministério Público do Estado de Minas Gerais e o Instituto Brasileiro de Defesa do Consumidor ajuizaram, contra o grupo econômico das Requeridas, a Ação Civil Coletiva n.º 5085307-63.2016.8.13.0024, exatamente sobre a cobrança de seguros não solicitados em faturas de cartão de crédito.

Aquele litígio terminou em transação assinada em dezembro de 2025, homologada por decisão monocrática do Desembargador Leonardo de Faria Beraldo, da 9.ª Câmara Cível do Tribunal de Justiça de Minas Gerais, em 22 de janeiro de 2026, nos autos da Apelação Cível n.º 1.0000.17.021376-3/010.

A devolução administrativa prevista no instrumento depende, entre outros requisitos, de reclamação anterior à sua assinatura. Discute-se aqui o direito individual da parte autora, independentemente do enquadramento nessa via.

A parte autora pede a declaração de inexistência do débito, a devolução em dobro do que foi retirado e a reparação dos danos demonstrados nos autos.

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

O chamamento da cláusula 9 continua aberto, e não é dele que a parte autora se afasta: o grupo obrigou-se a publicar a convocação a partir de 23 de fevereiro de 2026, e dela corre o prazo de dois anos para o consumidor procurar a instituição. A habilitação posterior não supre a exigência de reclamação anterior à assinatura do instrumento.

Convém fixar o marco, porque o próprio instrumento o define pela assinatura de todas as partes, e não pela data que ele traz datilografada.

Imagem 2: página de assinaturas do Instrumento de Transação, destacadas a cláusula de eficácia, a data datilografada e a assinatura digital do signatário do grupo das Requeridas

O primeiro destaque traz a ressalva de que a eficácia do instrumento, “para qualquer fim, inclusive sua apresentação em juízo, fica condicionada à assinatura de todas as partes”. O segundo mostra a data datilografada, “Belo Horizonte, 17 de dezembro de 2025”.

O terceiro é o que decide: a assinatura digital lançada pelo grupo das Requeridas está carimbada em 18 de dezembro de 2025, às 10h08min31s, um dia depois das assinaturas datadas do Ministério Público e do Instituto Brasileiro de Defesa do Consumidor, todas de 17 de dezembro de 2025, e nenhuma das assinaturas datadas da página é posterior a esse dia 18. O marco do item 3 da Subcláusula 9.1.1 é, portanto, o dia 18 de dezembro de 2025.

A quitação da cláusula 30 daquele instrumento não muda nada disso. Ela é recíproca entre as Partes signatárias, e a parte autora não é uma delas; pelo artigo 506 do Código de Processo Civil, o que se ajustou entre o Ministério Público, o Instituto Brasileiro de Defesa do Consumidor e as três sociedades do grupo não a alcança. Pela mesma razão, a renúncia da cláusula 31 recai sobre os processos administrativos daquelas Partes, não sobre a pretensão individual de quem nada subscreveu.

Nada disso alcança o direito de ação. A restrição do acordo é operacional e vale para o canal que o grupo das Requeridas montou com os órgãos de classe; ela não retira da parte autora a garantia do artigo 5.º, inciso XXXV, da Constituição da República, nem revoga normas de ordem pública e interesse social, que é o que o artigo 1.º do Código de Defesa do Consumidor diz das suas.

Impõe-se, por isso, o reconhecimento de que as condicionantes da Subcláusula 9.1.1 do Instrumento de Transação não são oponíveis à parte autora, seguindo esta demanda pelos critérios legais.

III.II. DA INEXISTÊNCIA DA CONTRATAÇÃO E DO ÔNUS DA PROVA DAS REQUERIDAS

A parte autora impugna a existência de contratação válida do seguro ou serviço e a autorização dos débitos identificados.

Quem tem de provar o contrário são as Requeridas, e não por favor processual: é o fornecedor quem detém o instrumento, os registros de contratação e os protocolos do canal por onde ela teria ocorrido. O artigo 6.º, inciso VIII, do Código de Defesa do Consumidor autoriza a inversão do ônus diante da verossimilhança da alegação e da hipossuficiência técnica, e o artigo 373, inciso II, do Código de Processo Civil já atribuía à ré a prova do fato impeditivo, modificativo ou extintivo.

O Tribunal de Justiça do Distrito Federal e dos Territórios decide assim em caso de seguro cobrado sem instrumento:

RECURSO INOMINADO. JUIZADO ESPECIAL CÍVEL. DIREITO DO CONSUMIDOR. SEGURO DE VIDA NÃO CONTRATADO. DESCONTO EM FOLHA. VIOLAÇÃO DA BOA-FÉ OBJETIVA. REPETIÇÃO DE INDÉBITO DEVIDA. CONDUTA REITERADA. DANO MORAL CONFIGURADO. QUANTUM. RAZOABILIDADE. RECURSO CONHECIDO E NÃO PROVIDO. [...] 7. A despeito dos argumentos aventados pela recorrente, imperioso observar que a condição de fornecedora do seguro e recebedora dos valores descontados do contracheque da recorrida a coloca na principal posição da cadeia de consumo. Logo, não há que se falar em culpa exclusiva de terceiro, estando a recorrente sujeita à reponsabilidade objetiva prevista no art. 14 do CDC. [...] 8. No tocante à restituição imposta, imperioso observar que competia à recorrente provar eventual fato impeditivo, modificativo ou extintivo do direito reclamado pela recorrida, nos termos do art. 373, II, do CPC. No entanto, a análise dos autos revela que a recorrente sequer acostou aos autos o instrumento que eventualmente comprovaria a existência de relação contratual entre as partes, de modo que a declaração de nulidade com o consequente dever de restituir o valor indevidamente descontado afigura-se escorreita e com amparo legal. [...] 12. Recurso conhecido e não provido. Sentença mantida. (TJDFT, 3.ª Turma Recursal, Recurso Inominado 0758261-23.2025.8.07.0016, Acórdão 2065487, Rel. Juiz Marco Antonio do Amaral, julgado em 10/11/2025)

O que se exige das Requeridas, portanto, é o instrumento assinado, não um documento que elas próprias emitam. Certificado, apólice e extrato de sistema são declarações unilaterais do fornecedor e nada provam sobre a vontade do consumidor.

Havendo alegação de contratação por meio eletrônico, a prova é a do meio. Ao julgar o Recurso Inominado 0715102-51.2025.8.07.0009, a 3.ª Turma Recursal daquele Tribunal reputou irregular o certificado exibido pela instituição financeira justamente pela “ausência de elementos mínimos de validação da contratação eletrônica, como assinatura digital, biometria facial ou registros de geolocalização e de endereço IP do dispositivo utilizado para a suposta assinatura”. É a falta desses elementos que desqualifica o documento emitido pelo próprio fornecedor.

O padrão de conduta que o grupo econômico a que as Requeridas pertencem assumiu perante o Ministério Público mede a distância entre o que deveria ter acontecido e o que aconteceu.

Imagem 3: cláusulas 4 e 4.4 do Instrumento de Transação, destacadas a obrigação de comunicar a contratação e as sete informações obrigatórias

O primeiro destaque registra a obrigação de garantir que a seguradora comunique a contratação por mensagem de texto, por aplicativo ou por correio eletrônico e disponibilize o documento que a representa. O segundo lista as sete informações que esse documento tem de conter, do nome do produto ao prazo do contrato.

Cabe às Requeridas comprovar o envio dessas comunicações e a efetiva manifestação de vontade da parte autora.

A cláusula 23 daquele instrumento condiciona o inadimplemento dessas comunicações ao envio voluntário “por meio de canais que constarem em contrato”. Ela regula a multa ajustada entre os signatários, e não a prova da contratação nesta ação: cabe a quem sustenta a contratação identificar e comprovar os canais utilizados.

E a cláusula 26, que ressalva não haver reconhecimento de culpa, não retira ao instrumento o valor que aqui se lhe dá. O que se invoca não é confissão: é o padrão de conduta que o próprio grupo declarou dever observar, e é contra esse padrão, e não contra uma admissão, que a conduta do caso se mede.

Requer-se, em consequência, a declaração de inexistência da relação jurídica e a nulidade de todos os débitos lançados sob aquela rubrica.

III.III. DA PRÁTICA ABUSIVA DO SERVIÇO NÃO SOLICITADO

O que as Requeridas fizeram tem nome na lei. O artigo 39, inciso III, do Código de Defesa do Consumidor veda ao fornecedor “enviar ou entregar ao consumidor, sem solicitação prévia, qualquer produto, ou fornecer qualquer serviço”, e o parágrafo único do mesmo artigo extrai daí a consequência: os serviços assim prestados “equiparam-se às amostras grátis, inexistindo obrigação de pagamento”.

A norma dispensa qualquer indagação sobre vício de consentimento. Ela não pergunta se o consumidor foi enganado ao aceitar; parte do pressuposto de que ele nada aceitou, e retira do fornecedor o direito de cobrar por aquilo que empurrou. Aplicada ao caso, significa que nem um centavo daquela rubrica era devido, em nenhum dos meses em que foi lançada.

O artigo 46 do mesmo Código reforça o desfecho ao negar obrigatoriedade aos contratos de que o consumidor não teve conhecimento prévio.

E, se as Requeridas sustentarem contratação posterior a 11 de dezembro de 2025, quando entrou em vigor a Lei n.º 15.040/2024, terão contra si o artigo 48, que exige a ciência prévia do conteúdo do contrato em suporte duradouro, e o artigo 55, que obriga a seguradora a entregar o documento probatório no prazo de trinta dias contados da aceitação, entrega que o grupo econômico se obrigou a garantir na cláusula 4 do Instrumento de Transação.

Reconhecida a prática abusiva, impõe-se declarar que nenhuma obrigação de pagamento nasceu daquela cobrança.

III.IV. DA EXIBIÇÃO DOS EXTRATOS E DAS FATURAS PELAS REQUERIDAS

Os extratos da conta e as faturas do cartão estão em poder das Requeridas, que os produziram, e o dever de exibi-los não nasce de favor: é, nas palavras do Superior Tribunal de Justiça, obrigação decorrente de lei e de integração contratual compulsória. O artigo 6.º, inciso III, do Código de Defesa do Consumidor põe a informação adequada e clara entre os direitos básicos de quem contrata, e preço e características do serviço são justamente o que os lançamentos impugnados registram.

Não por acaso, esse é um dos poucos pontos em que o Superior Tribunal de Justiça já firmou tese vinculante:

É cabível a inversão do ônus da prova em favor do consumidor para o fim de determinar às instituições financeiras a exibição de extratos bancários, enquanto não estiver prescrita a eventual ação sobre eles, tratando-se de obrigação decorrente de lei e de integração contratual compulsória, não sujeita à recusa ou condicionantes, tais como o adiantamento dos custos da operação pelo correntista e a prévia recusa administrativa da instituição financeira em exibir os documentos, com a ressalva de que ao correntista, autor da ação, incumbe a demonstração da plausibilidade da relação jurídica alegada, com indícios mínimos capazes de comprovar a existência da contratação, devendo, ainda, especificar, de modo preciso, os períodos em que pretenda ver exibidos os extratos. (STJ, Segunda Seção, Tema Repetitivo 411, REsp 1.133.872/PB, Rel. Min. Massami Uyeda, julgado em 14/12/2011, DJe 28/03/2012)

Os documentos que instruem esta inicial demonstram a relação bancária e individualizam os lançamentos impugnados. Requer-se a exibição dos extratos e faturas ${period}.

No plano processual a via é a do artigo 396 do Código de Processo Civil. O artigo 399 do mesmo Código não admite a recusa quando o requerido tem obrigação legal de exibir e quando o documento, por seu conteúdo, é comum às partes, e extrato de conta e fatura de cartão são a definição do documento comum.

Recusando-se as Requeridas, e a recusa será ilegítima pelo próprio artigo 399, ou silenciando elas no prazo do artigo 398, o artigo 400 manda admitir como verdadeiros os fatos que a exibição provaria, isto é, a existência e a extensão dos descontos que a parte autora afirma.

A exibição é prova documental simples e cabe no rito. O que se pede às Requeridas é que juntem documentos que já existem em seus sistemas, discriminando mês a mês os lançamentos da rubrica impugnada, o nome do produto, o estipulante e o valor de cada parcela. O Relatório Técnico de Auditoria Financeira apurou o que os extratos em poder da parte autora permitiam apurar; a exibição serve a completar o período que ela não tem. A soma final é trabalho sobre esses documentos, e não perícia a cargo do Juízo.

${partial ? "Quanto ao período que os documentos em poder da parte autora não cobrem, é lícito o pedido genérico, na forma do artigo 14, § 2.º, da Lei n.º 9.099/1995, que o admite quando não for possível determinar desde logo a extensão da obrigação. A quantia apurada no Relatório Técnico de Auditoria Financeira cobre o período dos extratos em poder da parte autora e é, nessa medida, provisória quanto ao restante. Completada a exibição, a extensão se determina nos próprios autos, e a sentença sai líquida, como o parágrafo único do artigo 38 da mesma lei exige." : ""}

Requer-se, por isso, que as Requeridas sejam intimadas a exibir os extratos e as faturas do período indicado, sob a consequência do artigo 400 do Código de Processo Civil.

III.V. DA PRESCRIÇÃO E DA RENOVAÇÃO MENSAL DA LESÃO

Não há prescrição a reconhecer, e a razão está na natureza da obrigação. Cada desconto mensal é uma lesão autônoma, com data própria, e é dela que nasce a pretensão correspondente. A relação é de trato sucessivo, e o termo inicial do prazo não é a data em que a rubrica apareceu pela primeira vez, mas a de cada lançamento, até o último.

O Tribunal de Justiça do Distrito Federal e dos Territórios fixou o ponto em caso de seguro cobrado sem contrato:

APELAÇÃO CÍVEL. CONSUMIDOR E PROCESSO CIVIL. DIREITO DO CONSUMIDOR. AÇÃO DECLARATÓRIA DE INEXISTÊNCIA DE DÉBITO C/C REPETIÇÃO DE INDÉBITO. CONTRATAÇÃO NÃO COMPROVADA DE SEGURO DE PROTEÇÃO FINANCEIRA. GRUPO ECONÔMICO. EFEITOS DA REVELIA NÃO PRODUZIDOS. RESPONSABILIDADE SOLIDÁRIA DOS FORNECEDORES. PRESCRIÇÃO E DECADÊNCIA. INOCORRÊNCIA. FATO DO SERVIÇO. TRATO SUCESSIVO. COBRANÇAS INDEVIDAS COMPROVADAS. REPETIÇÃO EM DOBRO. MÁ-FÉ CONFIGURADA. DANO MORAL INEXISTENTE. TAXA SELIC. VIGÊNCIA DA LEI 14.905/2024. SENTENÇA PROFERIDA ANTES DA VIGÊNCIA. SENTENÇA MANTIDA. [...] 3. Tratando-se de obrigação de trato sucessivo, a relação havida entre as partes se renova mês a mês, e o termo inicial para contagem do prazo prescricional relativo ao contrato não seria a data da entabulação desse, mas a data do último desconto afirmado como indevido. [...] 4. Verificada a atuação em parceria das rés, tendo em vista que todas constam na apólice do seguro alegadamente não contratado pela consumidora, conclui-se que integram a mesma cadeia de fornecedores e deve ser reconhecida sua responsabilidade solidária, nos termos do art. 7º, parágrafo único, em composição com o art. 25, § 1º, ambos do CDC, pelos danos causados. [...] 5. A despeito da existência de apólice em seu nome, não foi colacionado aos autos o contrato ou qualquer outro documento assinado pela consumidora, que comprove a celebração do negócio jurídico, bem como sua ciência sobre a contratação ou mesmo anuência sobre as condições do seguro e os valores a serem cobrados, de maneira que as rés não demonstraram a existência de fato extintivo, modificativo ou impeditivo da pretensão autoral, nos termos do art. 373, inciso II, do CPC, impondo-se o reconhecimento das cobranças indevidas em seu cartão de crédito, e a restituição dos valores pagos à autora. (TJDFT, 5.ª Turma Cível, Apelação Cível 0703863-30.2023.8.07.0006, Acórdão 2045148, Rel. Desa. Lucimeire Maria da Silva, julgado em 18/09/2025)

Esse mesmo julgado fixa o segundo ponto deste capítulo: verificada a atuação em parceria dos fornecedores do seguro não contratado, ali demonstrada porque todos constavam da apólice, eles integram a mesma cadeia e respondem solidariamente, na forma dos artigos 7.º, parágrafo único, e 25, § 1.º, do Código de Defesa do Consumidor. Aqui, a parceria está descrita no próprio Instrumento de Transação: pelas cláusulas 4 e 5, é o grupo econômico a que as Requeridas pertencem que oferece os seguros e operacionaliza o lançamento das cobranças nas faturas dos cartões. É o fundamento do litisconsórcio passivo formado nesta inicial.

${moral ? "O acórdão transcrito negou, é certo, o dano moral naquele caso, e disse por quê: ali não se demonstrou que a cobrança tivesse gerado abalo à personalidade da autora. É exatamente a razão pela qual o capítulo do dano moral, adiante, não se apoia em presunção alguma e demonstra, uma a uma, as circunstâncias que estes autos trazem." : ""}

A pretensão declaratória, por sua vez, não se sujeita a prazo algum: ela busca apenas o reconhecimento de que a relação jurídica não existe. Foi o que a 1.ª Turma Recursal daquele Tribunal assentou ao afastar a decadência pronunciada em primeiro grau, nos autos 0706808-86.2025.8.07.0016, julgados em 10 de setembro de 2025, ao dizer que “a pretensão declaratória não está sujeita à decadência”.

Ainda que se entenda incidente o prazo quinquenal do artigo 27 do Código de Defesa do Consumidor, ele se conta, pela letra do dispositivo, “a partir do conhecimento do dano e de sua autoria”, e a parte autora só identificou a rubrica quando conferiu os lançamentos, como o capítulo dos fatos narra. É por isso, também, que o TJDFT fixa o termo inicial na data do último desconto, e não na da contratação. E, subsidiariamente, por estrita eventualidade, a condenação há de alcançar ao menos os cinco anos anteriores ao ajuizamento.

Rejeita-se, portanto, qualquer prejudicial de prescrição ou de decadência, alcançando a condenação todos os lançamentos impugnados.

III.VI. DA REPETIÇÃO DO INDÉBITO EM DOBRO

Cobrado em quantia indevida, o consumidor tem direito a receber o dobro do que pagou em excesso, com correção monetária e juros legais, salvo engano justificável. É o que está no parágrafo único do artigo 42 do Código de Defesa do Consumidor, e é o que se pede aqui.

Engano justificável não houve. As Requeridas não podem alegar erro escusável sobre uma cobrança que lhes incumbe documentar, à vista do compromisso expresso de não cobrar seguro não solicitado em fatura de cartão de crédito. A cláusula 2 daquele instrumento abrange as faturas dos cartões emitidos e administrados pela instituição financeira e pelas suas coligadas e subsidiárias, que é a posição da Primeira Requerida.

A jurisprudência do Superior Tribunal de Justiça fixou que a dobra é cabível sempre que a cobrança indevida represente conduta contrária à boa-fé objetiva, qualquer que seja o elemento volitivo do fornecedor. É o entendimento atual que o Tribunal de Justiça do Distrito Federal e dos Territórios registra no item 9 do Acórdão 2065487, ao referir o Embargos de Divergência em Agravo em Recurso Especial n.º 1.501.756/SC, Relator o Ministro Herman Benjamin, julgado em 21 de fevereiro de 2024. E aquele Tribunal aplica a dobra também a cobranças anteriores a 2021 quando o engano não é justificável: no Acórdão 2117244 a dobra alcançou débitos iniciados em 2017, e no Acórdão 2041366 alcançou contrato averbado em 2015.

A Corte Especial do Superior Tribunal de Justiça modulou, é verdade, os efeitos da tese, e a modulação se enfrenta de frente. O TJDFT a descreve no item 32 do Acórdão 2041366, ao registrar que a modulação se fez “de modo que o entendimento fixado fosse aplicado aos indébitos de natureza contratual não pública cobrados após a data da publicação daquele acórdão”, e ali identifica o julgado modulado como os Embargos de Divergência em Recurso Especial n.º 1.413.542/RS, publicado em 30 de março de 2021.

A aplicação da modulação deve considerar a prova da contratação e a conduta das Requeridas em cada cobrança.

Em se tratando de obrigação de trato sucessivo, cada lançamento é uma cobrança nova: os posteriores a 30 de março de 2021 estão, em qualquer leitura, dentro do alcance da tese.

No mesmo sentido decide a 3.ª Turma Recursal do Tribunal de Justiça do Distrito Federal e dos Territórios, em caso de mesmo objeto, seguro não contratado debitado mês a mês:

Ementa: CONSUMIDOR. RECURSO INOMINADO. SEGURO NÃO CONTRATADO. DESCONTOS INDEVIDOS. FALHA NO SERVIÇO BANCÁRIO. RESPONSABILIDADE OBJETIVA. RESTITUIÇÃO DOS VALORES NA FORMA DOBRADA. DANOS MORAIS CARACTERIZADOS. RECURSO DESPROVIDO. [...] 3. A relação é de consumo e as instituições financeiras respondem objetivamente pelos danos causados por vício na prestação de serviços, consoante o disposto no art. 14 do Código de Defesa do Consumidor, ressalvada a culpa exclusiva do consumidor ou de terceiro (art. 14, § 3º, II, do CDC). [...] 4. Prescrição. No caso de relação jurídica de trato sucessivo, os prazos decadencial e prescricional são renovados mês a mês, independentemente da data da contratação. Com efeito, as parcelas são debitadas na conta corrente do autor mês a mês, afastando a decadência do direito e a prescrição da pretensão. Nesse sentido: Acórdão 1390084, Terceira Turma Recursal, Relator: Carlos Alberto Martins Filho, j. 07/12/2021. Prejudicial de mérito rejeitada. [...] 7. Ante a ausência de provas em sentido contrário, reputam-se verossímeis as alegações deduzidas na inicial, daí emergindo a responsabilidade da ré pela restituição dos valores debitados no benefício previdenciário do autor. Evidenciada a fraude na contratação e o desconto indevido em benefício previdenciário, é devida a restituição do valor em dobro, visto que o engano não é justificável e o prejuízo poderia ter sido evitado (Lei n.º 8.078/90, art. 42, parágrafo único). [...] 9. Recurso desprovido. Sentença confirmada pelos próprios fundamentos.

(TJDFT, 3.ª Turma Recursal, Recurso Inominado 0715102-51.2025.8.07.0009, Acórdão 2117244, Rel. Juíza Margareth Cristina Becker, julgado em 27/04/2026)

É devida, por consequência, a restituição em dobro de todos os valores debitados sob a rubrica impugnada, do primeiro ao último lançamento. E, subsidiariamente, quanto aos lançamentos que este Juízo entenda fora do alcance da tese modulada, é devida ao menos a restituição na forma simples.

III.VII. DAS PERDAS E DANOS E DO DANO EMERGENTE

A subtração de um valor não custa apenas o valor. Custa também o que aquele dinheiro faria se tivesse permanecido com quem era seu, e é disso que trata o artigo 402 do Código Civil ao mandar reparar o que o credor efetivamente perdeu e o que razoavelmente deixou de lucrar, na extensão que o artigo 403 delimita ao efeito direto e imediato do inadimplemento.

Pede-se aqui somente o que exceder a recomposição legal, e é essa a hipótese do parágrafo único do artigo 404 do Código Civil, que autoriza a indenização suplementar quando se prova que os juros da mora não cobrem o prejuízo. Correção monetária e juros já devolvem o valor da moeda e remuneram a mora, e a parte autora não os postula duas vezes.

O que se postula, em acréscimo, é o prejuízo que a privação produziu além disso, na medida em que demonstrado por documentos, como encargos de crédito rotativo acionados pela falta do valor retirado, juros de cheque especial, compromisso desfeito por insuficiência de saldo.

A despesa com a elaboração do Relatório Técnico de Auditoria Financeira, se comprovada, integra o dano emergente na medida em que decorra diretamente do ato ilícito, nos termos dos artigos 186, 402, 403 e 927 do Código Civil.

Requer-se, por isso, a condenação das Requeridas ao pagamento das perdas e danos e do dano emergente comprovados nestes autos, na forma dos artigos 186, 402, 403, 404, parágrafo único, e 927 do Código Civil.

${moralGrounds}

${moral ? "III.IX." : "III.VIII."} DA CORREÇÃO MONETÁRIA E DOS JUROS DE MORA

Os valores retirados devem voltar recompostos. A correção monetária incide desde a data de cada desconto, porque é aí que se verifica o efetivo prejuízo, como enuncia a Súmula 43 do Superior Tribunal de Justiça; e os juros de mora correm do mesmo marco, na forma da Súmula 54 do mesmo Tribunal, já que a responsabilidade por cobrança sem contrato é extracontratual.

O critério, porém, mudou no curso dos fatos, e a peça o diz para que a conta não se faça duas vezes. Para o período anterior à vigência da Lei n.º 14.905/2024 aplicam-se a correção pelo índice usual e os juros de um por cento ao mês.

Para o período posterior, a correção é pela variação do Índice Nacional de Preços ao Consumidor Amplo, na forma do parágrafo único do artigo 389 do Código Civil, e os juros correspondem à taxa legal do artigo 406, § 1.º, do mesmo Código, que é a taxa Selic deduzido aquele índice. Os dois critérios não se cumulam no mesmo período.

O TJDFT tem contado os juros da citação em casos análogos, e é preciso dizê-lo. A Súmula 54 do Superior Tribunal de Justiça, porém, fixa a fluência a partir do evento danoso na responsabilidade extracontratual, e cada retirada feita sem contrato é um ato ilícito autônomo, com data própria: é desse marco que a mora nasce. Subsidiariamente, contem-se os juros da citação.

${moral ? "Quanto ao dano moral, a correção monetária incide a partir do arbitramento, na forma da Súmula 362 do Superior Tribunal de Justiça." : ""}

Pede-se, assim, que a condenação observe os critérios acima, período a período.

${prevention}

${payment}

VI. DOS PEDIDOS E REQUERIMENTOS

${urgent ? `Em sede de tutela de urgência, na forma do Capítulo IV:

a) a abstenção imediata, pelas Requeridas, de qualquer lançamento na conta ou na fatura da parte autora a título do seguro ou serviço impugnado, sob pena de multa diária por lançamento, em valor que este Juízo arbitre;

No mérito, requer a parte autora:` : `No mérito, requer a parte autora:

a) a abstenção de novos lançamentos a título do seguro ou serviço impugnado, na forma do Capítulo IV;`}

b) a dispensa da sessão de conciliação, diante do desinteresse expresso da parte autora na audiência de conciliação ou de mediação e em qualquer acordo, na forma do Capítulo I.II, com a citação das Requeridas, na pessoa de quem de direito, para apresentarem defesa e comparecerem à audiência de instrução e julgamento, sob as penas do artigo 20 da Lei n.º 9.099/1995; e, subsidiariamente, mantida a sessão de conciliação, a citação também para ela e a sua realização por videoconferência, na forma do artigo 22, § 2.º, da mesma lei;

c) o reconhecimento da inoponibilidade à parte autora das condicionantes da Subcláusula 9.1.1 do Instrumento de Transação celebrado na Ação Civil Coletiva n.º 5085307-63.2016.8.13.0024, seguindo esta demanda pelos critérios legais;

d) a inversão do ônus da prova, na forma do artigo 6.º, inciso VIII, do Código de Defesa do Consumidor;

e) a exibição, pelas Requeridas, do instrumento contratual assinado pela parte autora ou do registro inequívoco de sua manifestação de vontade, com os elementos de validação do meio eletrônico, sob a consequência do artigo 400 do Código de Processo Civil;

f) a exibição, pelas Requeridas, dos extratos da conta e das faturas do cartão, mês a mês, ${period}, com a discriminação do nome do produto, do estipulante e do valor de cada parcela lançada sob a rubrica impugnada, na forma dos artigos 396, 397 e 399, incisos I e III, do Código de Processo Civil, sob a consequência do artigo 400;

g) a declaração de inexistência da relação jurídica relativa ao seguro ou serviço impugnado e a nulidade de todos os débitos dele decorrentes;

h) a condenação solidária das Requeridas à restituição em dobro de todos os valores debitados sob a rubrica impugnada, na forma do artigo 42, parágrafo único, do Código de Defesa do Consumidor, corrigidos desde cada desconto, na forma da Súmula 43 do Superior Tribunal de Justiça, e acrescidos de juros de mora desde cada evento danoso, na forma da Súmula 54 do mesmo Tribunal, ${refund}${supplement}; ou, subsidiariamente, quanto aos lançamentos que este Juízo entenda fora do alcance da tese modulada, a restituição na forma simples, e, ainda subsidiariamente, a restituição das parcelas dos cinco anos anteriores ao ajuizamento;

i) a condenação solidária das Requeridas ao pagamento das perdas e danos, compreendidos o dano emergente comprovado com a elaboração do Relatório Técnico de Auditoria Financeira e o prejuízo que exceder a correção monetária e os juros de mora, na forma dos artigos 186, 402, 403, 404, parágrafo único, e 927 do Código Civil, conforme a prova do prejuízo, sem duplicidade de verbas${lostProfits > 0 ? ", incluídos os lucros cessantes de R$ " + v.LOST_PROFITS : ""};

${moral ? `j) a condenação solidária das Requeridas ao pagamento de indenização por dano moral, em valor não inferior a R$ ${v.MORAL_DAMAGES}, corrigido a partir do arbitramento, na forma da Súmula 362 do Superior Tribunal de Justiça;` : ""}

${moral ? "k" : "j"}) que a correção monetária e os juros de mora observem, para o período anterior à vigência da Lei n.º 14.905/2024, o índice usual e a taxa de um por cento ao mês, e, para o posterior, a variação do Índice Nacional de Preços ao Consumidor Amplo e a taxa legal do artigo 406, § 1.º, do Código Civil, sem cumulação no mesmo período, correndo os juros de cada desconto ou, subsidiariamente, da citação;

${urgent ? `${moral ? "l" : "k"}) a confirmação, na sentença, da tutela de urgência requerida no Capítulo IV;` : ""}

${paymentRequest}

${hasReport ? `A memória de cálculo discrimina as verbas apuradas e o total atribuído à causa${partial ? ", ressalvado o complemento que a exibição da alínea “f” revelar" : ""}.` : ""}

VII. DAS PROVAS

Requer a parte autora a produção de todas as provas em direito admitidas, na forma do artigo 369 do Código de Processo Civil, especialmente a documental, a documental superveniente, o depoimento pessoal dos representantes legais das Requeridas e a prova testemunhal, com até três testemunhas por parte, que comparecerão independentemente de intimação, na forma do artigo 34 da Lei n.º 9.099/1995.

Requer, ainda, a exibição documental deduzida nas alíneas “e” e “f” do capítulo anterior, cuja finalidade é demonstrar a inexistência do ato de vontade e apurar a extensão exata dos lançamentos impugnados.

Para instrução da inicial, requer-se a juntada dos seguintes documentos, conforme a disponibilidade e a pertinência ao caso:

a) procuração e comprovante de residência;

b) documento de identificação e inscrição no Cadastro de Pessoas Físicas da parte autora;

c) extratos e faturas em que constam os lançamentos impugnados;

d) extratos que demonstram os encargos de crédito rotativo e de cheque especial acionados pela retirada indevida, quando houver;

e) Relatório Técnico de Auditoria Financeira (Indébito e Perdas e Danos) e comprovante da despesa com a sua elaboração, quando houver;

f) comprovante da reclamação formulada perante as Requeridas, quando houver;

g) Instrumento de Transação celebrado na Ação Civil Coletiva n.º 5085307-63.2016.8.13.0024 e a decisão que o homologou;

h) contrato de honorários celebrado entre a parte autora e o advogado.

Requer-se o deferimento das provas acima especificadas.

VIII. DAS PUBLICAÇÕES E INTIMAÇÕES

As intimações dirigidas a quem não acompanha o processo são causa de nulidade e de perda de prazo, e o artigo 272, §§ 2.º e 5.º, do Código de Processo Civil exige, por isso, que a publicação contenha o nome do advogado indicado pela parte, com o número de sua inscrição na Ordem dos Advogados do Brasil.

Requer a parte autora, em consequência, que todas as publicações, intimações e notificações relativas a este feito sejam realizadas exclusivamente em nome do(a) advogado(a) indicado(a) na procuração, conforme a identificação e a inscrição na OAB constantes do instrumento de mandato, sob pena de nulidade.

IX. DO VALOR DA CAUSA

Dá-se à causa o valor de R$ ${v.CASE_VALUE}${hasReport ? ", correspondente ao total geral apurado no Relatório Técnico de Auditoria Financeira" : ""}.

Nestes termos,

Pede deferimento.

${v.CITY_UF}, ${v.DATE}.

Advogado(a) da parte autora\nNome, OAB/UF e assinatura pendentes de vinculação`;
}
