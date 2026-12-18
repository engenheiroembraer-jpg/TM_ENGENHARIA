/* TM Engenharia — Mentor / Varredura dinâmica por card (alinhado ao robô de licitações).
   Para CADA card (7, 10 ou quantos houver): busca compra, itens e documentos
   daquele edital no PNCP, lê TR/anexos (texto ou OCR pt-BR) e gera, só a partir
   daqueles documentos: veredito assertivo, pode / não pode / condições,
   evidência em trecho, checklist de documentos do Tales, distância da base
   (São José dos Campos) e piso de lucro de R$ 2.500. Sem roteiro fixo e sem
   caso pré-gravado: SAESA é só mais um card analisado pela mesma regra.
   Perfil Tales: empresa nova (abertura set/2026), sem atestado de capacidade
   técnica; engenheiro mecânico, segurança do trabalho, bombeiro profissional
   civil, CREA; documentos de abertura/Junta e SICAF ok; NÃO tem campo de
   treinamento de brigada e não quer — treinamento só in loco; NÃO tem
   credenciamento de teste hidrostático/INMETRO. Se o edital exigir certificado
   especial ou hidrostático sem subcontratação: NÃO ENTRAR. */
(function () {
  'use strict';

  /* ===== Alinhamento com robo_licitacoes_sjc_8.py (não divergir sem o Tales) ===== */
  var ROBO = {
    tetoAbsoluto: 150000,
    faixaAtencao: 80000,
    modalidades: [8, 6, 4, 5, 7],
    modalidadesNomes: { 8: 'Dispensa', 6: 'Pregão Eletrônico', 4: 'Concorrência Eletrônica', 5: 'Concorrência Presencial', 7: 'Pregão Presencial' },
    cidades: ['SAO JOSE DOS CAMPOS','TAUBATE','JACAREI','PINDAMONHANGABA','GUARATINGUETA','UBATUBA','SAO SEBASTIAO','ILHABELA','CARAGUATATUBA','CACAPAVA','LORENA','CRUZEIRO','APARECIDA','TREMEMBE','SAO LUIZ DO PARAITINGA','CAMPOS DO JORDAO','PARAIBUNA','JAMBEIRO','REDENCAO DA SERRA','NATIVIDADE DA SERRA','SILVEIRAS','CACHOEIRA PAULISTA','CANAS','POTIM','SANTA BRANCA','SALESOPOLIS','QUELUZ','BANANAL','ARAPEI','SAO JOSE DO BARREIRO','SAO PAULO','SANTOS','MOGI DAS CRUZES','SUZANO','ARUJA','SANTA ISABEL','POA','FERRAZ DE VASCONCELOS','ITAQUAQUECETUBA','GUARULHOS','BERTIOGA','CAMPINAS','JUNDIAI','SOROCABA','INDAIATUBA','ATIBAIA','BRAGANCA PAULISTA','SANTO ANDRE','SAO BERNARDO DO CAMPO','SAO CAETANO DO SUL','DIADEMA','MAUA','RIBEIRAO PIRES','OSASCO','BARUERI','COTIA','TABOAO DA SERRA','EMBU DAS ARTES'],
    palavrasInclusao: ['avcb','clcb','alvara do corpo de bombeiros','projeto tecnico','seguranca contra incendio','brigada de incendio','treinamento de brigada','plano de emergencia','pgr','programa de gerenciamento de riscos','pcmso','ltcat','laudo tecnico','engenharia de seguranca','seguranca do trabalho','extintor','hidrante','alarme de incendio','spda','para-raios','nr-','norma regulamentadora','engenharia mecanica','responsavel tecnico','bombeiro civil'],
    exclusoesFortes: ['aquisicao de material','compra de material','fornecimento de material','obra civil','reforma predial','limpeza e conservacao','vigilancia patrimonial','locacao de veiculos','desenvolvimento de software','alimentacao escolar','transporte escolar','posto de trabalho','mao de obra exclusiva','nr-13','nr 13','caldeira','vaso de pressao','clinica propria','campo de treinamento proprio']
  };

  var PERFIL = {
    base: 'São José dos Campos',
    abertura: 'setembro/2026',
    temAtestadoCapacidadeTecnica: false,
    temCredenciamentoHidrostaticoInmetro: false,
    temCampoTreinamentoBrigada: false,
    treinamentoSomenteInLoco: true,
    documentosJuntaSicafOk: true,
    formacao: 'engenheiro mecânico, segurança do trabalho e bombeiro profissional civil, com CREA',
    pisoLucro: 2500,
    custoKm: 1.2
  };

  var COORDS = {
    'SAO JOSE DOS CAMPOS': [-23.2237, -45.9009], 'TAUBATE': [-23.0264, -45.5553],
    'JACAREI': [-23.3053, -45.9658], 'PINDAMONHANGABA': [-22.9239, -45.4617],
    'GUARATINGUETA': [-22.8164, -45.1939], 'CACAPAVA': [-23.0996, -45.7063],
    'LORENA': [-22.7308, -45.1239], 'CRUZEIRO': [-22.5764, -44.9639],
    'APARECIDA': [-22.8481, -45.2319], 'TREMEMBE': [-22.9572, -45.5447],
    'CAMPOS DO JORDAO': [-22.7397, -45.5914], 'CACHOEIRA PAULISTA': [-22.6628, -45.0131],
    'CARAGUATATUBA': [-23.6204, -45.4131], 'UBATUBA': [-23.4339, -45.0711],
    'SAO SEBASTIAO': [-23.8061, -45.4003], 'ILHABELA': [-23.7783, -45.3581],
    'SAO PAULO': [-23.5505, -46.6333], 'GUARULHOS': [-23.4538, -46.5333],
    'MOGI DAS CRUZES': [-23.5225, -46.1883], 'SUZANO': [-23.5428, -46.3108],
    'SANTOS': [-23.9608, -46.3336], 'CAMPINAS': [-22.9056, -47.0608],
    'JUNDIAI': [-23.1864, -46.8842], 'SOROCABA': [-23.5015, -47.4526],
    'INDAIATUBA': [-23.0903, -47.2181], 'ATIBAIA': [-23.1169, -46.5503],
    'BRAGANCA PAULISTA': [-22.9525, -46.5419], 'SANTO ANDRE': [-23.6639, -46.5383],
    'SAO BERNARDO DO CAMPO': [-23.6914, -46.5550], 'SAO CAETANO DO SUL': [-23.6239, -46.5548],
    'DIADEMA': [-23.6864, -46.6203], 'MAUA': [-23.6678, -46.4614],
    'OSASCO': [-23.5325, -46.7917], 'BARUERI': [-23.5106, -46.8761],
    'COTIA': [-23.6039, -46.9192], 'TABOAO DA SERRA': [-23.6019, -46.7697],
    'EMBU DAS ARTES': [-23.6486, -46.8522], 'RIBEIRAO PIRES': [-23.7103, -46.4139],
    'ARUJA': [-23.3964, -46.3222], 'SANTA ISABEL': [-23.3153, -46.2236],
    'POA': [-23.5286, -46.3450], 'FERRAZ DE VASCONCELOS': [-23.5408, -46.3689],
    'ITAQUAQUECETUBA': [-23.4864, -46.3486], 'BERTIOGA': [-23.8539, -46.1389],
    'PARAIBUNA': [-23.3858, -45.6597], 'JAMBEIRO': [-23.2539, -45.6903],
    'SANTA BRANCA': [-23.3972, -45.8869], 'SALESOPOLIS': [-23.5322, -45.8469]
  };

  var PDF_JS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
  var PDF_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  var TESSERACT_JS = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  var cache = new Map();
  var pdfPromise = null;
  var ocrPromise = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function norm(s) {
    return String(s || '').split('').map(function (ch) {
      var base = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      return base.length ? base.charAt(0) : ' ';
    }).join('');
  }
  function cidadeNorm(s) { return norm(s).toUpperCase().replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim(); }
  function brl(v) {
    var n = Number(v);
    if (!isFinite(n)) return '—';
    return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }
  function dataBR(v) {
    if (!v) return '—';
    var d = new Date(v);
    return isNaN(d.getTime()) ? String(v) : d.toLocaleString('pt-BR');
  }
  function distanciaSJC(cidade) {
    var destino = COORDS[cidadeNorm(cidade)];
    if (!destino) return null;
    var origem = COORDS['SAO JOSE DOS CAMPOS'];
    var rad = Math.PI / 180;
    var dLat = (destino[0] - origem[0]) * rad;
    var dLon = (destino[1] - origem[1]) * rad;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(origem[0] * rad) * Math.cos(destino[0] * rad) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    var reta = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.max(0, Math.round(reta * 1.3));
  }

  function buscar(textos, regex, raio) {
    for (var i = 0; i < textos.length; i++) {
      var t = textos[i];
      var n = norm(t.texto);
      var m = regex.exec(n);
      if (m) {
        var ini = Math.max(0, m.index - (raio || 110));
        var fim = Math.min(t.texto.length, m.index + m[0].length + (raio || 150));
        return {
          documento: t.titulo || ('Documento ' + (i + 1)),
          trecho: t.texto.slice(ini, fim).replace(/\s+/g, ' ').trim()
        };
      }
    }
    return null;
  }

  var RE = {
    atestado: /(atestado(s)? de capacidade tecnica|atestado(s)? tecnico(s)?|comprovacao de aptidao|acervo tecnico|certidao de acervo|\bcat\b[^.]{0,60}(crea|capacidade|acervo)|quantitativo minimo[^.]{0,80}atestado)/,
    hidrostatico: /(teste hidrostatico|ensaio hidrostatico|reteste hidrostatico|prova hidrostatica)/,
    inmetroCredenciado: /(inmetro[^.]{0,120}(credenci|registro|certific|conformidade|oficina|extintor|manutencao|recarga)|(credenci|registro|certific)[^.]{0,120}inmetro|oficina credenciada|empresa credenciada|certificado de conformidade|selo (do )?inmetro)/,
    recargaExtintor: /((recarga|manutencao|recondicionamento)[^.]{0,60}extintor|extintor[^.]{0,60}(recarga|manutencao|recondicionamento))/,
    certificadoEspecial: /(certificado especial|credenciamento (junto|no|perante)|empresa credenciada|oficina credenciada|registro (no|junto ao) (inmetro|corpo de bombeiros))/,
    subProibida: /(subcontratacao[^.]{0,60}(proibida|vedada|nao permitida|nao autorizada|nao sera admitida)|(proibida|vedada)[^.]{0,60}subcontratacao|nao (sera|e) permitida a subcontratacao)/,
    subPermitida: /(subcontratacao[^.]{0,60}(permitida|admitida|autorizada)|(permitida|admitida|autorizada)[^.]{0,60}subcontratacao)/,
    brigada: /(treinamento[^.]{0,60}brigada|brigada[^.]{0,60}treinamento|formacao de brigada|capacitacao[^.]{0,60}brigada|curso de brigada)/,
    campoTreinamento: /(campo de treinamento|centro de treinamento da contratada|pista de treinamento|instalacoes da contratada[^.]{0,80}treinamento|treinamento[^.]{0,80}(instalacoes|dependencias|local) da contratada|estrutura propria[^.]{0,60}treinamento)/,
    inLoco: /(in loco|nas dependencias da contratante|nas instalacoes da contratante|no local da contratante|dependencias do orgao|instalacoes do orgao)/,
    medico: /(medico do trabalho|pcmso|exames? (ocupacionais|clinicos|admissionais|periodicos|demissionais))/,
    clinicaPropria: /(clinica propria|unidade propria de saude|alvara sanitario[^.]{0,60}(licitante|contratada)|\bcnes\b|registro no crm|responsavel tecnico medico)/,
    garantia: /(garantia (de proposta|contratual|de execucao)|seguro[- ]garantia)/,
    visita: /(visita tecnica|vistoria previa|declaracao de conhecimento)/,
    meEpp: /(exclusiv[oa] para (me|epp|microempresa|empresa de pequeno porte)|participacao exclusiva[^.]{0,40}(me|epp))/,
    consorcioProibido: /(consorcio[^.]{0,50}(proibido|vedado|nao permitido)|(proibida|vedada)[^.]{0,50}consorcio)/
  };

  function gerarChecklist(textos, flags) {
    var itens = [];
    function add(item, status, detalhe, regex) {
      var ev = regex ? buscar(textos, regex) : null;
      if (regex && !ev) return;
      itens.push({ item: item, status: status, detalhe: detalhe, trecho: ev ? ev.trecho : '', documento: ev ? ev.documento : '' });
    }
    add('Contrato social / ato constitutivo registrado na Junta', 'ok', 'Documentos de abertura/Junta ok — enviar cópia atualizada.', /(contrato social|ato constitutivo|junta comercial|registro empresarial)/);
    add('Cartão CNPJ', 'ok', 'Empresa aberta em set/2026 — enviar cartão atualizado.', /\bcnpj\b/);
    add('SICAF atualizado', 'ok', 'SICAF ok — conferir validade dos níveis antes de enviar.', /\bsicaf\b/);
    add('Certidões: federal, estadual, municipal, FGTS e trabalhista', 'enviar', 'Tales: baixar todas atualizadas e conferir validade na data da sessão.', /(certidao|regularidade fiscal|fgts|certidao negativa|debitos trabalhistas)/);
    add('Registro da empresa e do responsável técnico no CREA + ART', 'enviar', 'Tales: enviar certidão CREA da TM e do RT; ART do serviço após contratação.', /(\bcrea\b|responsavel tecnico|anotacao de responsabilidade tecnica|\bart\b)/);
    add('Diploma / certificados do Tales (mecânica, segurança do trabalho, bombeiro civil)', 'enviar', 'Enviar só os que este edital pedir; conferir se exige especialização específica.', /(diploma|engenheiro mecanico|seguranca do trabalho|bombeiro (profissional )?civil|certificado de conclusao)/);
    add('Declarações (ME/EPP, fato impeditivo, menor aprendiz) e proposta assinada', 'enviar', 'Assinar no modelo do edital; preço nunca abaixo do piso de lucro.', /(declaracao|proposta comercial|proposta de precos)/);
    add('Balanço / capital social / patrimônio líquido', 'confirmar', 'Empresa nova: Tales confirma se o índice pedido fecha com o balanço de abertura.', /(balanco patrimonial|capital social|patrimonio liquido|indices contabeis)/);
    add('Garantia de proposta / execução', 'confirmar', 'Tales: cotar seguro-garantia e embutir no custo antes de precificar.', RE.garantia);
    add('Visita técnica / declaração de conhecimento do local', 'confirmar', 'Agendar ou assinar a declaração, conforme o edital; fotografar o local.', RE.visita);
    if (flags.atestado) add('Atestado de capacidade técnica / CAT', 'nao_tem', 'TM nova (set/2026) ainda não tem atestado — bloqueio, não é documento que se emite.', RE.atestado);
    if (flags.especial) add('Credenciamento INMETRO / teste hidrostático / certificado especial', 'nao_tem', 'TM não tem esse credenciamento e não entra dependendo de subcontratação.', /(inmetro|hidrostatico|certificado de conformidade|oficina credenciada|recarga[^.]{0,60}extintor)/);
    if (flags.campo) add('Campo / centro de treinamento de brigada próprio', 'nao_tem', 'Tales não tem campo e não quer: treinamento só in loco.', RE.campoTreinamento);
    if (flags.clinicaPropria) add('Clínica própria / alvará sanitário / CNES / CRM', 'nao_tem', 'TM não tem estrutura clínica própria.', RE.clinicaPropria);
    if (!itens.length) {
      itens.push({ item: 'Habilitação completa do aviso/TR', status: 'confirmar', detalhe: 'Nenhuma exigência documental foi localizada no texto lido — Tales confirma no aviso antes de montar a proposta.', trecho: '', documento: '' });
    }
    return itens;
  }

  function analisarEdital(card, textosEntrada, opcoes) {
    card = card || {};
    opcoes = opcoes || {};
    var textos = (textosEntrada || []).map(function (t, i) {
      return typeof t === 'string' ? { titulo: 'Documento ' + (i + 1), texto: t } : { titulo: t.titulo || ('Documento ' + (i + 1)), texto: t.texto || '' };
    });
    var objeto = String(card.objeto || card.titulo || '');
    var cidade = String(card.cidade || card.municipio || '');
    var valor = Number(card.valor || 0);
    var modalidadeId = Number(card.modalidade_id || 0);
    var textosComObjeto = [{ titulo: 'Objeto do card', texto: objeto }].concat(textos);
    var totalChars = textos.reduce(function (s, t) { return s + t.texto.length; }, 0);
    var documentosLidos = totalChars >= 500;

    var bloqueios = [], condicoes = [], pode = [], naoPode = [], evidencias = [];
    function evidencia(rotulo, ev) { if (ev) evidencias.push({ rotulo: rotulo, documento: ev.documento, trecho: ev.trecho }); }

    var cidadeOk = ROBO.cidades.indexOf(cidadeNorm(cidade)) >= 0;
    if (cidade && cidadeOk) pode.push('Cidade dentro do escopo do robô: ' + cidade + '.');
    else if (cidade) bloqueios.push('Cidade fora do escopo do robô (' + cidade + ') — o robô não deveria ter trazido este card.');
    else condicoes.push('Cidade não informada no card — confirmar se está no escopo do robô.');

    var modalidadeOk = !modalidadeId || ROBO.modalidades.indexOf(modalidadeId) >= 0;
    if (modalidadeId && modalidadeOk) pode.push('Modalidade aceita pelo robô: ' + (ROBO.modalidadesNomes[modalidadeId] || card.modalidade_nome || modalidadeId) + '.');
    else if (modalidadeId) bloqueios.push('Modalidade fora das aceitas pelo robô (Dispensa, Pregão e Concorrência): ' + (card.modalidade_nome || modalidadeId) + '.');

    if (valor > ROBO.tetoAbsoluto) bloqueios.push('Valor ' + brl(valor) + ' acima do teto absoluto do robô (' + brl(ROBO.tetoAbsoluto) + ').');
    else if (valor >= ROBO.faixaAtencao) condicoes.push('Valor na faixa de atenção do robô (' + brl(ROBO.faixaAtencao) + '–' + brl(ROBO.tetoAbsoluto) + '): conferir capital de giro e garantia.');
    else if (valor > 0) pode.push('Valor dentro do teto do robô: ' + brl(valor) + '.');
    else condicoes.push('Valor sob consulta/zerado: só precificar garantindo lucro mínimo de ' + brl(PERFIL.pisoLucro) + '.');

    var objetoNorm = norm(objeto);
    var palavra = ROBO.palavrasInclusao.filter(function (p) { return objetoNorm.indexOf(p) >= 0; })[0];
    var exclusao = ROBO.exclusoesFortes.filter(function (p) { return objetoNorm.indexOf(p) >= 0; })[0];
    if (palavra) pode.push('Objeto casa com as palavras do robô ("' + palavra + '")' + (card.categoria ? ' — categoria: ' + card.categoria + '.' : '.'));
    else if (card.categoria) pode.push('Categoria do robô: ' + card.categoria + ' (palavra-chave não apareceu no objeto resumido).');
    else condicoes.push('Objeto não casa com as palavras de inclusão do robô — conferir se é serviço da TM antes de gastar tempo.');
    if (exclusao && !palavra) bloqueios.push('Objeto cai nas exclusões fortes do robô ("' + exclusao + '") sem serviço de segurança/engenharia junto.');
    else if (exclusao) condicoes.push('Objeto também cita exclusão do robô ("' + exclusao + '"): conferir lote/item principal e não assumir fornecimento/obra fora do perfil.');

    var prazo = card.data_fim || card.data_sessao || '';
    if (prazo) {
      var dias = (new Date(prazo).getTime() - Date.now()) / 86400000;
      if (isFinite(dias) && dias < 0) bloqueios.push('Prazo já encerrado em ' + dataBR(prazo) + '.');
      else if (isFinite(dias) && dias <= 3) condicoes.push('Prazo curto: encerra em ' + dataBR(prazo) + ' — só entrar com documentos já separados.');
    }

    var evSubProibida = buscar(textos, RE.subProibida);
    var evSubPermitida = buscar(textos, RE.subPermitida);
    var subcontratacao = evSubProibida ? 'proibida' : (evSubPermitida ? 'permitida' : 'nao_localizada');
    evidencia('Subcontratação', evSubProibida || evSubPermitida);

    var evAtestado = buscar(textos, RE.atestado);
    if (evAtestado) {
      bloqueios.push('Edital exige atestado de capacidade técnica/CAT e a TM, aberta em set/2026, ainda não tem atestado. NÃO ENTRAR.');
      naoPode.push('Comprovar capacidade técnica com atestado/CAT neste edital.');
      evidencia('Atestado / CAT', evAtestado);
    } else if (documentosLidos) {
      pode.push('Nenhuma exigência de atestado/CAT localizada nos documentos lidos — compatível com empresa nova.');
    }

    var evHidro = buscar(textosComObjeto, RE.hidrostatico);
    var evInmetro = buscar(textosComObjeto, RE.inmetroCredenciado);
    var evRecarga = buscar(textosComObjeto, RE.recargaExtintor);
    var evCertEspecial = buscar(textos, RE.certificadoEspecial);
    var especial = !!(evHidro || evInmetro || evRecarga || evCertEspecial);
    if (especial) {
      var tipoEspecial = evHidro ? 'teste hidrostático' : (evRecarga ? 'manutenção/recarga de extintores (exige registro/credenciamento INMETRO)' : 'certificado/credenciamento especial (INMETRO)');
      evidencia('Exigência especial', evHidro || evInmetro || evRecarga || evCertEspecial);
      naoPode.push('Executar ' + tipoEspecial + ' com estrutura própria: a TM não tem esse credenciamento.');
      if (subcontratacao === 'permitida') {
        condicoes.push('Edital exige ' + tipoEspecial + ' e permite subcontratação expressamente: só entrar se o Tales aprovar a exceção e cotar empresa credenciada ANTES da proposta, com preço fechado. Sem isso, NÃO ENTRAR.');
      } else {
        bloqueios.push('Edital exige ' + tipoEspecial + ' e a TM não tem credenciamento INMETRO/hidrostático. Subcontratação ' + (subcontratacao === 'proibida' ? 'proibida no edital' : 'não localizada/autorizada nos documentos') + ': NÃO ENTRAR. Não precificar contando com parceiro.');
      }
    }

    var evBrigada = buscar(textosComObjeto, RE.brigada);
    var evCampo = buscar(textos, RE.campoTreinamento);
    var evInLoco = buscar(textos, RE.inLoco);
    if (evCampo) {
      bloqueios.push('Edital exige campo/centro de treinamento da contratada. O Tales não tem campo e não quer: treinamento só in loco. NÃO ENTRAR.');
      naoPode.push('Oferecer campo/centro de treinamento de brigada.');
      evidencia('Campo de treinamento', evCampo);
    } else if (evBrigada && evInLoco) {
      pode.push('Treinamento de brigada in loco / nas dependências da contratante — do jeito que o Tales trabalha.');
      evidencia('Treinamento in loco', evInLoco);
    } else if (evBrigada) {
      condicoes.push('Há treinamento de brigada e o local não ficou claro nos documentos: confirmar por escrito que será in loco antes da proposta. Se pedirem campo próprio, NÃO ENTRAR.');
      evidencia('Treinamento de brigada', evBrigada);
    }

    var evClinica = buscar(textos, RE.clinicaPropria);
    var evMedico = buscar(textosComObjeto, RE.medico);
    if (evClinica) {
      bloqueios.push('Edital exige clínica própria/alvará sanitário/CNES/CRM da licitante — estrutura que a TM não tem. NÃO ENTRAR.');
      naoPode.push('Atender com clínica própria credenciada.');
      evidencia('Clínica própria', evClinica);
    } else if (evMedico) {
      if (subcontratacao === 'proibida') bloqueios.push('Há exames/médico do trabalho e a subcontratação é proibida: sem rede credenciada própria, NÃO ENTRAR.');
      else condicoes.push('Há médico do trabalho/exames: fechar rede credenciada e preço antes da proposta (a TM não tem clínica).');
      evidencia('Médico / exames', evMedico);
    }

    var evGarantia = buscar(textos, RE.garantia);
    if (evGarantia) { condicoes.push('Há garantia exigida: cotar e embutir no custo.'); evidencia('Garantia', evGarantia); }
    var evVisita = buscar(textos, RE.visita);
    if (evVisita) { condicoes.push('Há visita técnica/declaração de conhecimento: agendar ou assinar conforme o edital.'); evidencia('Visita técnica', evVisita); }
    var evMeEpp = buscar(textos, RE.meEpp);
    if (evMeEpp) { pode.push('Participação exclusiva ME/EPP localizada — conferir enquadramento da TM.'); evidencia('ME/EPP', evMeEpp); }
    var evConsorcio = buscar(textos, RE.consorcioProibido);
    if (evConsorcio) { condicoes.push('Consórcio proibido neste edital — proposta só em nome da TM.'); evidencia('Consórcio', evConsorcio); }

    if (!documentosLidos) condicoes.push('Documentos deste edital ainda não foram lidos por completo (texto insuficiente): veredito provisório pelo objeto do card. Não enviar proposta sem varrer TR/anexos.');
    pode.push('Formação do Tales aderente ao perfil buscado: ' + PERFIL.formacao + '.');
    pode.push('Documentos de abertura/Junta e SICAF ok.');

    var km = distanciaSJC(cidade);
    var finEntrada = opcoes.financeiro || {};
    var financeiro = {
      valor: Number(finEntrada.valor != null ? finEntrada.valor : valor) || 0,
      custoDiretoPct: Number(finEntrada.custoDiretoPct != null ? finEntrada.custoDiretoPct : 55),
      impostosPct: Number(finEntrada.impostosPct != null ? finEntrada.impostosPct : 12),
      deslocamento: Number(finEntrada.deslocamento != null ? finEntrada.deslocamento : (km == null ? 350 : Math.max(80, Math.round(km * 2 * PERFIL.custoKm)))),
      outrosCustos: Number(finEntrada.outrosCustos || 0),
      lucroMinimo: PERFIL.pisoLucro
    };
    financeiro.custoDireto = financeiro.valor * financeiro.custoDiretoPct / 100;
    financeiro.impostos = financeiro.valor * financeiro.impostosPct / 100;
    financeiro.lucro = financeiro.valor - financeiro.custoDireto - financeiro.impostos - financeiro.deslocamento - financeiro.outrosCustos;
    financeiro.custoTotalMaximo = financeiro.valor - financeiro.lucroMinimo;
    if (km == null && cidade) condicoes.push('Distância de São José dos Campos até ' + cidade + ' não estimada automaticamente: Tales confirma rota, pedágio e tempo antes de precificar.');
    if (financeiro.valor > 0 && financeiro.lucro < financeiro.lucroMinimo) {
      bloqueios.push('Lucro do cenário ' + brl(financeiro.lucro) + ' abaixo do piso de ' + brl(financeiro.lucroMinimo) + '. NÃO ENTRAR nestes números: só reabrir com custo real documentado que feche custo total até ' + brl(financeiro.custoTotalMaximo) + ' (edite o cenário com custos reais).');
    } else if (financeiro.valor > 0) {
      condicoes.push('Cenário fecha lucro de ' + brl(financeiro.lucro) + ' (piso ' + brl(financeiro.lucroMinimo) + '): confirmar custo direto real antes de lançar — custo total não pode passar de ' + brl(financeiro.custoTotalMaximo) + '.');
    }

    var checklist = gerarChecklist(textos, {
      atestado: !!evAtestado, especial: especial, campo: !!evCampo, clinicaPropria: !!evClinica
    });
    var enviar = checklist.filter(function (i) { return i.status === 'enviar' || i.status === 'confirmar'; });
    if (enviar.length) condicoes.push('Tales precisa enviar/confirmar ' + enviar.length + ' item(ns) do checklist deste edital antes da proposta.');

    var veredito = bloqueios.length ? 'NÃO ENTRAR' : (condicoes.length ? 'PODE COM CONDIÇÕES' : 'PODE ENTRAR');
    var analise = {
      veredito: veredito,
      bloqueios: bloqueios, condicoes: condicoes, pode: pode, naoPode: naoPode,
      evidencias: evidencias, checklist: checklist, financeiro: financeiro,
      distanciaKm: km, cidade: cidade, valor: valor, modalidadeId: modalidadeId,
      subcontratacao: subcontratacao, documentosLidos: documentosLidos,
      totalCaracteres: totalChars,
      alinhamentoRobo: { cidadeOk: cidadeOk, modalidadeOk: modalidadeOk, tetoOk: !(valor > ROBO.tetoAbsoluto), palavra: palavra || '', exclusao: exclusao || '' }
    };
    analise.transcricaoVoz = gerarTranscricao(card, analise);
    return analise;
  }

  function gerarTranscricao(card, a) {
    card = card || {};
    var partes = [];
    var nome = String(card.orgao_nome || card.orgao || 'órgão não informado');
    partes.push('Tales, analisei este edital de ' + (a.cidade || 'cidade não informada') + ', do órgão ' + nome + (card.numero ? ', número ' + card.numero : '') + '.');
    partes.push('Veredito: ' + a.veredito + '.');
    if (a.bloqueios.length) partes.push('Motivo principal: ' + a.bloqueios[0]);
    if (a.evidencias.length) partes.push('Evidência no documento ' + a.evidencias[0].documento + ': ' + a.evidencias[0].trecho.slice(0, 260));
    if (a.pode.length) partes.push('O que joga a favor: ' + a.pode.slice(0, 3).join(' '));
    if (a.naoPode.length) partes.push('O que você não pode assumir: ' + a.naoPode.join(' '));
    if (a.veredito !== 'NÃO ENTRAR' && a.condicoes.length) partes.push('Condições antes de propor: ' + a.condicoes.slice(0, 3).join(' '));
    var enviar = a.checklist.filter(function (i) { return i.status === 'enviar' || i.status === 'confirmar'; }).map(function (i) { return i.item; });
    if (enviar.length) partes.push('Documentos que você precisa enviar ou confirmar neste edital: ' + enviar.join('; ') + '.');
    if (a.distanciaKm != null) partes.push('Distância estimada da base, em São José dos Campos: cerca de ' + a.distanciaKm + ' quilômetros por trecho.');
    if (a.financeiro.valor > 0) partes.push('Valor de referência ' + brl(a.financeiro.valor) + '. Para manter o lucro mínimo de ' + brl(a.financeiro.lucroMinimo) + ', o custo total não pode passar de ' + brl(a.financeiro.custoTotalMaximo) + '. No cenário atual, o lucro estimado é ' + brl(a.financeiro.lucro) + '.');
    partes.push(a.veredito === 'NÃO ENTRAR'
      ? 'Próximo passo: não gastar tempo com proposta neste edital. Registrar o motivo e partir para a próxima oportunidade.'
      : 'Próximo passo: separar o checklist, confirmar os custos reais e só lançar proposta se o lucro mínimo fechar.');
    return partes.join(' ').replace(/\s+/g, ' ').slice(0, 2400);
  }

  
  /* ===== Infraestrutura do painel (mesma integração do Cockpit) ===== */
  function injectStyle() {
    if (document.getElementById('mv-style')) return;
    var s = document.createElement('style');
    s.id = 'mv-style';
    s.textContent =
      '.mv-panel{margin:14px 0;padding:14px;border:1px solid #1e3a5f;border-radius:14px;background:#0b1220;color:#e2e8f0;text-align:left;line-height:1.45}' +
      '.mv-panel h3{margin:0 0 8px;font-size:17px}.mv-status{opacity:.9}.mv-alerta{padding:10px;border-radius:10px;font-weight:800;margin:10px 0}' +
      '.mv-alerta.verde{background:rgba(34,197,94,.15);color:#4ade80}.mv-alerta.amarelo{background:rgba(234,179,8,.15);color:#facc15}' +
      '.mv-alerta.vermelho{background:rgba(239,68,68,.15);color:#f87171}.mv-risco{margin:8px 0;padding:8px;border-left:3px solid #38bdf8;background:rgba(56,189,248,.08)}' +
      '.mv-check{margin:8px 0;padding:8px;border:1px solid #334155;border-radius:8px}.mv-lucro{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:10px 0}' +
      '.mv-lucro label{font-size:12px;opacity:.92}.mv-lucro input{width:100%;margin-top:4px;padding:8px;border-radius:8px;border:1px solid #334155;background:#0f172a;color:#e2e8f0}' +
      '.mv-piso{font-weight:700}.mv-acoes{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.mv-acoes button{padding:8px 14px;border-radius:999px;border:0;background:#1d4ed8;color:#fff;font-weight:700;cursor:pointer}' +
      '.mv-acoes button[data-mv="ouvir"]{background:#7c3aed}.mv-panel details{margin:10px 0}.mv-transcricao{line-height:1.5}';
    document.head.appendChild(s);
  }
  function relabel() {
    document.querySelectorAll('[data-acao="mentor"]').forEach(function (b) {
      if (b.textContent.indexOf('Mentor') < 0) b.textContent = '🧭 Mentor';
    });
  }
  function fetchTimeout(url, ms) {
    var ctrl = ('AbortController' in window) ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, ms || 30000) : null;
    return fetch(url, ctrl ? { signal: ctrl.signal } : undefined).then(function (r) {
      if (timer) clearTimeout(timer);
      return r;
    }, function (e) { if (timer) clearTimeout(timer); throw e; });
  }
  function carregarScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src; s.onload = resolve; s.onerror = reject;
      document.head.appendChild(s);
    });
  }
  var pdfPromise = null, ocrWorkerPromise = null;
  function garantirPdf() {
    if (!pdfPromise) pdfPromise = carregarScript(PDF_JS).then(function () {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER;
    });
    return pdfPromise;
  }
  function garantirOcr() {
    if (!ocrWorkerPromise) ocrWorkerPromise = carregarScript(TESSERACT_JS).then(function () {
      return window.Tesseract.createWorker ? window.Tesseract.createWorker('por') : null;
    });
    return ocrWorkerPromise;
  }
  function ocrCanvas(canvas) {
    return garantirOcr().then(function (worker) {
      if (worker && worker.recognize) return worker.recognize(canvas).then(function (r) { return r.data.text || ''; });
      return window.Tesseract.recognize(canvas, 'por').then(function (r) { return r.data.text || ''; });
    });
  }
  function extrairTextoPdf(buffer, orcamento, progresso) {
    return garantirPdf().then(function () {
      return window.pdfjsLib.getDocument({ data: new Uint8Array(buffer) }).promise;
    }).then(function (pdf) {
      var paginas = [], fila = Promise.resolve();
      for (var p = 1; p <= pdf.numPages; p++) {
        (function (num) {
          fila = fila.then(function () {
            return pdf.getPage(num).then(function (page) {
              return page.getTextContent().then(function (tc) {
                var txt = tc.items.map(function (i) { return i.str; }).join(' ');
                paginas[num - 1] = txt;
                if (txt.replace(/\s/g, '').length >= 80 || orcamento.restante <= 0) return null;
                orcamento.restante--;
                if (progresso) progresso('PDF digitalizado: OCR da página ' + num + '/' + pdf.numPages + '…');
                var viewport = page.getViewport({ scale: 2 });
                var canvas = document.createElement('canvas');
                canvas.width = viewport.width; canvas.height = viewport.height;
                return page.render({ canvasContext: canvas.getContext('2d'), viewport: viewport }).promise.then(function () {
                  return ocrCanvas(canvas);
                }).then(function (ocr) { paginas[num - 1] = ocr; });
              });
            });
          });
        })(p);
      }
      return fila.then(function () { return paginas.join('\n'); });
    });
  }
  function prioridadeDoc(titulo) {
    var t = norm(titulo);
    if (t.indexOf('termo de referencia') >= 0) return 0;
    if (t.indexOf('especifica') >= 0) return 1;
    if (t.indexOf('aviso') >= 0 || t.indexOf('edital') >= 0) return 2;
    if (t.indexOf('anexo') >= 0) return 3;
    return 4;
  }
  function lerDocumento(ids, doc, orcamento, progresso, forcar) {
    var chaveCache = 'mv-ocr-' + ids.chave + '-' + doc.seq;
    if (!forcar) {
      try {
        var salvo = JSON.parse(localStorage.getItem(chaveCache) || 'null');
        if (salvo && salvo.texto) return Promise.resolve(salvo.texto);
      } catch (e) {}
    }
    var url = '/api/mentor-doc?cnpj=' + encodeURIComponent(ids.cnpj) + '&ano=' + encodeURIComponent(ids.ano) +
      '&seq=' + encodeURIComponent(ids.seq) + '&arquivo=' + encodeURIComponent(doc.seq);
    return fetchTimeout(url, 60000).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status + ' ao baixar documento');
      return r.arrayBuffer();
    }).then(function (buffer) {
      var bytes = new Uint8Array(buffer);
      var cabecalho = String.fromCharCode.apply(null, Array.prototype.slice.call(bytes, 0, 4));
      if (cabecalho.indexOf('%PDF') === 0) return extrairTextoPdf(buffer, orcamento, progresso);
      return new TextDecoder('utf-8').decode(bytes);
    }).then(function (texto) {
      try { localStorage.setItem(chaveCache, JSON.stringify({ texto: texto, em: Date.now() })); } catch (e) {}
      return texto;
    });
  }
  function idsDoBotao(botao) {
    var bruto = String(botao.getAttribute('data-id') || '');
    var partes = bruto.split('_');
    if (partes.length >= 3) return { cnpj: partes[0], ano: partes[1], seq: partes[2], chave: bruto };
    var card = botao.closest('article') || botao.parentElement;
    var link = card ? card.querySelector('a[href*="editais/"]') : null;
    var m = link ? String(link.href).match(/editais\/(\d+)\/(\d{4})\/(\d+)/) : null;
    return m ? { cnpj: m[1], ano: m[2], seq: m[3], chave: m[1] + '_' + m[2] + '_' + m[3] } : null;
  }
  var licitacoesPromise = null; function localDoCard(ids) { if (!licitacoesPromise) licitacoesPromise = fetch('licitacoes.json?v=' + Date.now()).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; }); return licitacoesPromise.then(function (listaLocal) { listaLocal = Array.isArray(listaLocal) ? listaLocal : (listaLocal.licitacoes || []); for (var i = 0; i < listaLocal.length; i++) { var item = listaLocal[i]; if (String(item.id || '') === ids.chave) return item; var link = String(item.link_pncp || item.link_edital || ''); if (link.indexOf('/' + ids.cnpj + '/' + ids.ano + '/' + ids.seq) >= 0) return item; } return {}; }); } function mesclarCard(local, compra) {
    compra = compra || {};
    var unidade = compra.unidadeOrgao || {};
    var orgao = compra.orgaoEntidade || {};
    return {
      id: local.id || '', categoria: local.categoria || '',
      objeto: local.objeto || compra.objetoCompra || local.titulo || '',
      titulo: local.titulo || '',
      valor: Number(local.valor || compra.valorTotalEstimado || 0),
      cidade: local.cidade || local.municipio || unidade.municipioNome || '',
      municipio: local.municipio || unidade.municipioNome || '', uf: local.uf || unidade.ufSigla || '',
      orgao: local.orgao || orgao.razaoSocial || '', orgao_nome: local.orgao_nome || orgao.razaoSocial || local.orgao || '',
      numero: local.numero || ((compra.numeroCompra || '') + (compra.anoCompra ? '/' + compra.anoCompra : '')),
      modalidade_id: Number(local.modalidade_id || compra.modalidadeId || 0),
      modalidade_nome: local.modalidade_nome || compra.modalidadeNome || '',
      data_fim: local.data_fim || compra.dataEncerramentoProposta || '',
      data_sessao: local.data_sessao || compra.dataAberturaProposta || '',
      link_pncp: local.link_pncp || '', link_edital: local.link_edital || ''
    };
  }
  function listaHtml(titulo, itens) {
    if (!itens.length) return '';
    return '<div data-mv-secao="' + esc(titulo) + '"><strong>' + esc(titulo) + '</strong><ul style="margin:6px 0 10px 18px;padding:0">' +
      itens.map(function (i) { return '<li style="margin:4px 0">' + esc(i) + '</li>'; }).join('') + '</ul></div>';
  }
  var STATUS_CHECKLIST = { ok: ['JÁ OK', '#4ade80'], enviar: ['TALES ENVIAR', '#facc15'], confirmar: ['CONFIRMAR', '#facc15'], nao_tem: ['NÃO TEM — BLOQUEIO', '#f87171'] };
  function campoFin(nome, rotulo, valor) {
    return '<label>' + esc(rotulo) + '<input data-mv-in="' + nome + '" type="number" step="any" value="' + esc(valor) + '"></label>';
  }
  function render(panel, card, dados, a) {
    var classe = a.veredito === 'NÃO ENTRAR' ? 'vermelho' : (a.veredito === 'PODE ENTRAR' ? 'verde' : 'amarelo');
    var f = a.financeiro;
    panel.innerHTML =
      '<div class="mv-head"><h3>🧭 Mentor TM — ' + esc(card.orgao_nome || card.orgao || 'este edital') + (a.cidade ? ' · ' + esc(a.cidade) : '') + '</h3></div>' +
      '<div class="mv-alerta ' + classe + '" data-mv-veredito>Veredito: ' + esc(a.veredito) + '</div>' +
      '<p>' + esc(card.modalidade_nome || ROBO.modalidadesNomes[a.modalidadeId] || '') + ' · ' + brl(a.valor) +
      (card.data_fim || card.data_sessao ? ' · prazo ' + dataBR(card.data_fim || card.data_sessao) : '') + '</p>' +
      '<p>Alinhamento robô: cidade ' + (a.alinhamentoRobo.cidadeOk ? 'no escopo' : 'FORA do escopo') +
      ' · modalidade ' + (a.alinhamentoRobo.modalidadeOk ? 'aceita' : 'NÃO aceita') +
      ' · teto ' + brl(ROBO.tetoAbsoluto) + ' ' + (a.alinhamentoRobo.tetoOk ? 'respeitado' : 'ESTOURADO') +
      (a.alinhamentoRobo.palavra ? ' · palavra: ' + esc(a.alinhamentoRobo.palavra) : '') +
      (a.alinhamentoRobo.exclusao ? ' · exclusão citada: ' + esc(a.alinhamentoRobo.exclusao) : '') +
      ' · subcontratação: ' + esc(a.subcontratacao.replace('_', ' ')) + '.</p>' +
      listaHtml('Por que não entrar', a.bloqueios) +
      listaHtml('Pode', a.pode) + listaHtml('Não pode', a.naoPode) + listaHtml('Condições', a.condicoes) +
      (a.evidencias.length ? '<div data-mv-secao="Evidências"><strong>Evidências nos documentos (trecho literal)</strong>' +
        a.evidencias.map(function (e) {
          return '<div class="mv-risco"><strong>' + esc(e.rotulo) + '</strong> — ' + esc(e.documento) + '<div>“' + esc(e.trecho.slice(0, 420)) + '”</div></div>';
        }).join('') + '</div>' : '<p>Nenhum trecho de risco localizado nos documentos lidos deste edital.</p>') +
      '<div data-mv-secao="Checklist"><strong>Checklist de documentos deste edital</strong>' +
      a.checklist.map(function (i) {
        var st = STATUS_CHECKLIST[i.status] || STATUS_CHECKLIST.confirmar;
        return '<div class="mv-check"><span style="color:' + st[1] + ';font-weight:700">' + st[0] + '</span> — ' + esc(i.item) +
          '<div>' + esc(i.detalhe) + '</div>' +
          (i.trecho ? '<div style="opacity:.75;font-size:12px">Evidência (' + esc(i.documento) + '): “' + esc(i.trecho.slice(0, 280)) + '”</div>' : '') + '</div>';
      }).join('') + '</div>' +
      '<div data-mv-secao="Distância e lucro"><strong>Base São José dos Campos → ' + esc(a.cidade || '?') + '</strong>' +
      '<p>' + (a.distanciaKm == null ? 'Distância não estimada automaticamente — confirmar rota e pedágio.' : 'Cerca de ' + a.distanciaKm + ' km por trecho (estimativa rodoviária; confirmar rota/pedágio).') + '</p>' +
      '<div class="mv-lucro">' +
      campoFin('valor', 'Valor / preço lançado (R$)', f.valor) +
      campoFin('custoDiretoPct', 'Custo direto (%)', f.custoDiretoPct) +
      campoFin('impostosPct', 'Impostos/taxas (%)', f.impostosPct) +
      campoFin('deslocamento', 'Deslocamento total (R$)', f.deslocamento) +
      campoFin('outrosCustos', 'Outros custos (R$)', f.outrosCustos) +
      '</div>' +
      '<p class="mv-piso">Lucro do cenário: <span data-mv-out="lucro">' + brl(f.lucro) + '</span> · piso obrigatório ' + brl(f.lucroMinimo) +
      ' · custo total máximo p/ fechar o piso: <span data-mv-out="custoMaximo">' + brl(f.custoTotalMaximo) + '</span>.</p></div>' +
      '<p>Documentos varridos deste card: ' + (dados.documentos.length ? dados.documentos.map(function (d) { return esc(d.titulo); }).join(' · ') : 'nenhum localizado no PNCP') +
      ' (' + a.totalCaracteres.toLocaleString('pt-BR') + ' caracteres lidos).</p>' +
      (dados.itens && dados.itens.length ? '<p>Itens do PNCP: ' + dados.itens.slice(0, 12).map(function (i) { return esc(i.descricao || i.nome || ''); }).filter(Boolean).join(' · ') + '</p>' : '') +
      '<div class="mv-acoes">' +
      '<button type="button" data-mv="ouvir">🔊 Ouvir Mentor</button>' +
      '<button type="button" data-mv="parar">⏹ Parar</button>' +
      '<button type="button" data-mv="refazer">↻ Refazer varredura</button>' +
      '<button type="button" data-mv="fechar">Fechar</button></div>' +
      '<details data-mv-secao="Transcrição"><summary>Transcrição da voz (gerada deste edital)</summary>' +
      '<p class="mv-transcricao">' + esc(a.transcricaoVoz) + '</p></details>' +
      '<p style="opacity:.75;font-size:12px">Análise gerada dos documentos deste card. Confira trechos e checklist antes de propor; custo direto/impostos são cenário editável, não cotação.</p>';
    panel.dataset.tmVeredito = a.veredito;
    panel._mvAudio = a.transcricaoVoz;
    panel._mvResultado = a;
    panel._tmAnalise = a;
    panel._tmCard = card;
    panel._tmDados = dados;
    window.TM_MENTOR_ANALISES = window.TM_MENTOR_ANALISES || {};
    window.TM_MENTOR_ANALISES[String(card.id || card.numero || a.cidade)] = a;
  }
  function falar(texto) {
    try {
      var ss = window.speechSynthesis;
      if (!ss) return;
      ss.cancel();
      var u = new SpeechSynthesisUtterance(texto);
      u.lang = 'pt-BR'; u.rate = 0.98;
      ss.speak(u);
    } catch (e) {}
  }
  function pararFala() { try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) {} }
  function statusPanel(panel, msg) {
    panel.innerHTML = '<div class="mv-head"><h3>🧭 Mentor TM — varredura deste edital</h3></div><p class="mv-status">' + esc(msg) + '</p>';
  }
  function buscarBase(bases) { function tentar(sufixo, indice) { if (indice >= bases.length) return Promise.reject(new Error('PNCP indisponível')); return fetchTimeout(bases[indice] + sufixo, 30000).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).catch(function () { return tentar(sufixo, indice + 1); }); } return Promise.all([tentar('', 0).catch(function () { return {}; }), tentar('/itens?pagina=1&tamanhoPagina=100', 0).catch(function () { return []; }), tentar('/arquivos', 0)]).then(function (res) { return { compra: res[0], itens: Array.isArray(res[1]) ? res[1] : [], arquivos: Array.isArray(res[2]) ? res[2] : [] }; }); } function executar(panel, ids, forcar) {
    panel._mvIds = ids;
    statusPanel(panel, '🔎 Mentor varrendo os documentos deste edital no PNCP…');
    var bases = [
      'https://pncp.gov.br/api/consulta/v1/orgaos/' + ids.cnpj + '/compras/' + ids.ano + '/' + ids.seq,
      'https://pncp.gov.br/pncp-api/v1/orgaos/' + ids.cnpj + '/compras/' + ids.ano + '/' + ids.seq
    ];
    return buscarBase(bases).then(function (res) {
      var documentos = res.arquivos.map(function (arq, i) {
        return {
          seq: arq.sequencialDocumento || arq.sequencial || (i + 1),
          titulo: arq.titulo || arq.nome || ('Documento ' + (i + 1))
        };
      }).sort(function (x, y) { return prioridadeDoc(x.titulo) - prioridadeDoc(y.titulo); });
      var textos = [], orcamento = { restante: 24 }, fila = Promise.resolve();
      documentos.forEach(function (doc) {
        fila = fila.then(function () {
          statusPanel(panel, '📄 Lendo “' + doc.titulo + '” deste edital…');
          return lerDocumento(ids, doc, orcamento, function (msg) {
            statusPanel(panel, '📄 ' + doc.titulo + ': ' + msg);
          }, forcar).then(function (texto) {
            textos.push({ titulo: doc.titulo, texto: texto });
          }).catch(function (erro) {
            console.warn('[Mentor] documento não lido', doc.titulo, erro);
            textos.push({ titulo: doc.titulo, texto: '' });
          });
        });
      });
      return fila.then(function () {
        return localDoCard(ids).then(function (local) { var card = mesclarCard(local, res.compra);
        var dados = { compra: res.compra, itens: res.itens, documentos: documentos, textos: textos };
        var analise = analisarEdital(card, textos);
        render(panel, card, dados, analise);
        falar(analise.transcricaoVoz); return analise; });
      });
    }).catch(function (erro) {
      console.warn('[Mentor] varredura falhou', erro);
      return localDoCard(ids).then(function (local) { var card = mesclarCard(local, {});
      var dados = { compra: {}, itens: [], documentos: [], textos: [] };
      var provisorio = analisarEdital(card, []);
      render(panel, card, dados, provisorio); return provisorio; });
    });
  }
  function aoClicarMentor(botao) {
    injectStyle();
    var article = botao.closest('article') || botao.parentElement;
    var existente = article.querySelector('.mv-panel');
    if (existente) {
      existente.style.display = existente.style.display === 'none' ? '' : 'none';
      if (existente.style.display === 'none') pararFala();
      return;
    }
    var ids = idsDoBotao(botao);
    var panel = document.createElement('div');
    panel.className = 'mv-panel';
    article.appendChild(panel);
    if (!ids) {
      statusPanel(panel, 'Não localizei CNPJ/ano/sequencial deste card para buscar os documentos no PNCP.');
      return;
    }
    executar(panel, ids, false).then(function () {
      panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }
  document.addEventListener('click', function (ev) {
    var botaoMentor = ev.target.closest('[data-acao="mentor"]');
    if (botaoMentor) { ev.preventDefault(); aoClicarMentor(botaoMentor); return; }
    var acao = ev.target.closest('[data-mv]');
    if (!acao) return;
    var panel = acao.closest('.mv-panel');
    if (!panel) return;
    var tipo = acao.getAttribute('data-mv');
    if (tipo === 'ouvir') { ev.preventDefault(); falar(panel._mvAudio || ''); }
    else if (tipo === 'parar') { ev.preventDefault(); pararFala(); }
    else if (tipo === 'fechar') { ev.preventDefault(); pararFala(); panel.style.display = 'none'; }
    else if (tipo === 'refazer') { ev.preventDefault(); pararFala(); executar(panel, panel._mvIds, true); }
  }, true);
  document.addEventListener('change', function (ev) {
    var input = ev.target.closest ? ev.target.closest('[data-mv-in]') : null;
    if (!input) return;
    var panel = input.closest('.mv-panel');
    if (!panel || !panel._tmCard) return;
    var financeiro = {};
    panel.querySelectorAll('[data-mv-in]').forEach(function (el) {
      financeiro[el.getAttribute('data-mv-in')] = Number(el.value);
    });
    var dados = panel._tmDados || { documentos: [], itens: [], textos: [] };
    render(panel, panel._tmCard, dados, analisarEdital(panel._tmCard, dados.textos, { financeiro: financeiro }));
  }, true);
  injectStyle();
  relabel();
  if (window.MutationObserver) new MutationObserver(relabel).observe(document.documentElement, { childList: true, subtree: true });

  window.TM_MENTOR = {
    PERFIL: PERFIL, ROBO: ROBO,
    analisarEdital: analisarEdital,
    gerarChecklist: gerarChecklist,
    gerarTranscricao: gerarTranscricao,
    distanciaSJC: distanciaSJC,
    normalizar: norm
  };
  window.__tmMentorVarredura = true;
})();
