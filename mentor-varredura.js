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
    atestado: /(atestado(s)? de capacidade tecnica|atestado(s)? tecnico(s)?|comprovacao de aptidao|acervo tecnico|certidao de acervo|\bcat\b[^.]{0,60}(crea|capacidade|acervo)|experiencia (anterior|comprovada|minima)|quantitativo minimo[^.]{0,80}atestado)/,
    hidrostatico: /(teste hidrostatico|ensaio hidrostatico|reteste hidrostatico|prova hidrostatica)/,
    inmetroCredenciado: /(inmetro[^.]{0,120}(credenci|registro|certific|conformidade|oficina|extintor|manutencao|recarga)|(credenci|registro|certific)[^.]{0,120}inmetro|oficina credenciada|empresa credenciada|certificado de conformidade|selo (do )?inmetro)/,
    recargaExtintor: /((recarga|manutencao|recondicionamento)[^.]{0,60}extintor|extintor[^.]{0,60}(recarga|manutencao|recondicionamento))/,
    certificadoEspecial: /(certificado especial|credenciamento (junto|no|perante)|empresa credenciada|oficina credenciada|registro (no|junto ao) (inmetro|corpo de bombeiros))/,
    subProibida: /(subcontratacao[^.]{0,60}(proibida|vedada|nao permitida|nao autorizada|nao sera admitida)|(proibida|vedada)[^.]{0,60}subcontratacao|nao (sera|e) permitida a subcontratacao)/,
    subPermitida: /(subcontratacao[^.]{0,60}(permitida|admitida|autorizada)|(permitida|admitida|autorizada)[^.]{0,60}subcontratacao|podera subcontratar|subcontratacao parcial)/,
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

  function carregarScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src; s.onload = resolve; s.onerror = reject;
      document.head.appendChild(s);
    });
  }
  function garantirPdf() {
    if (!pdfPromise) pdfPromise = carregarScript(PDF_JS).then(function () {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER;
    });
    return pdfPromise;
  }
  function garantirOcr() {
    if (!ocrPromise) ocrPromise = carregarScript(TESSERACT_JS);
    return ocrPromise;
  }
  function fetchJson(url) {
    return fetch(url, { headers: { accept: 'application/json' } }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status + ' em ' + url);
      return r.json();
    });
  }
  function extrairCompra(link) {
    var m = String(link || '').match(/editais\/(\d+)\/(\d{4})\/(\d+)/);
    return m ? { cnpj: m[1], ano: m[2], sequencial: m[3] } : null;
  }
  function baseCompra(c) {
    return 'https://pncp.gov.br/api/pncp/v1/orgaos/' + c.cnpj + '/compras/' + c.ano + '/' + c.sequencial;
  }
  function textoDoPdf(bytes, onProgresso) {
    return garantirPdf().then(function () {
      return window.pdfjsLib.getDocument({ data: bytes }).promise;
    }).then(function (pdf) {
      var paginas = [];
      var fila = Promise.resolve();
      var precisaOcr = [];
      for (var p = 1; p <= pdf.numPages; p++) {
        (function (num) {
          fila = fila.then(function () {
            if (onProgresso) onProgresso('Lendo página ' + num + '/' + pdf.numPages + '…');
            return pdf.getPage(num).then(function (page) {
              return page.getTextContent().then(function (tc) {
                var txt = tc.items.map(function (i) { return i.str; }).join(' ');
                paginas[num - 1] = txt;
                if (txt.replace(/\s/g, '').length < 80) precisaOcr.push({ num: num, page: page });
              });
            });
          });
        })(p);
      }
      return fila.then(function () {
        if (!precisaOcr.length) return paginas.join('\n');
        return garantirOcr().then(function () {
          var filaOcr = Promise.resolve();
          precisaOcr.forEach(function (item) {
            filaOcr = filaOcr.then(function () {
              if (onProgresso) onProgresso('PDF digitalizado: OCR da página ' + item.num + '/' + pdf.numPages + '…');
              var viewport = item.page.getViewport({ scale: 2 });
              var canvas = document.createElement('canvas');
              canvas.width = viewport.width; canvas.height = viewport.height;
              return item.page.render({ canvasContext: canvas.getContext('2d'), viewport: viewport }).promise.then(function () {
                return window.Tesseract.recognize(canvas, 'por');
              }).then(function (res) {
                paginas[item.num - 1] = res.data.text || '';
              });
            });
          });
          return filaOcr.then(function () { return paginas.join('\n'); });
        });
      });
    });
  }
  function lerDocumento(doc, onProgresso) {
    var chave = 'tm-mentor-doc:' + doc.url;
    try {
      var salvo = localStorage.getItem(chave);
      if (salvo) return Promise.resolve(salvo);
    } catch (e) {}
    return fetch('/api/mentor-doc?url=' + encodeURIComponent(doc.url)).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status + ' ao baixar documento');
      return r.json();
    }).then(function (dados) {
      var bin = atob(dados.base64);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      var cabecalho = String.fromCharCode.apply(null, Array.prototype.slice.call(bytes, 0, 4));
      if (cabecalho.indexOf('%PDF') === 0) return textoDoPdf(bytes, onProgresso);
      return new TextDecoder('utf-8').decode(bytes);
    }).then(function (texto) {
      try { localStorage.setItem(chave, texto); } catch (e) {}
      return texto;
    });
  }

  function lista(titulo, itens, cor) {
    if (!itens.length) return '';
    return '<div data-mv-secao="' + esc(titulo) + '" style="margin:10px 0"><strong style="color:' + cor + '">' + esc(titulo) + '</strong><ul style="margin:6px 0 0 18px;padding:0">' +
      itens.map(function (i) { return '<li style="margin:4px 0">' + esc(i) + '</li>'; }).join('') + '</ul></div>';
  }
  var STATUS_CHECKLIST = {
    ok: ['JÁ OK', '#4ade80'], enviar: ['TALES ENVIAR', '#facc15'],
    confirmar: ['CONFIRMAR', '#facc15'], nao_tem: ['NÃO TEM — BLOQUEIO', '#f87171']
  };
  function campoFin(id, rotulo, valor) {
    return '<label style="display:block;font-size:12px;opacity:.9">' + esc(rotulo) +
      '<input id="' + id + '" type="number" step="any" value="' + esc(valor) + '" style="width:100%;margin-top:4px;padding:8px;border-radius:8px;border:1px solid #334155;background:#0f172a;color:#e2e8f0"></label>';
  }
  function render(panel, card, dados, a) {
    var corVeredito = a.veredito === 'NÃO ENTRAR' ? '#f87171' : (a.veredito === 'PODE ENTRAR' ? '#4ade80' : '#facc15');
    var f = a.financeiro;
    var checklistHtml = '<div data-mv-secao="Checklist" style="margin:10px 0"><strong>Checklist de documentos deste edital</strong>' +
      a.checklist.map(function (i) {
        var st = STATUS_CHECKLIST[i.status] || STATUS_CHECKLIST.confirmar;
        return '<div style="margin:8px 0;padding:8px;border:1px solid #334155;border-radius:8px">' +
          '<span style="color:' + st[1] + ';font-weight:700">' + st[0] + '</span> — ' + esc(i.item) +
          '<div style="opacity:.85;margin-top:3px">' + esc(i.detalhe) + '</div>' +
          (i.trecho ? '<div style="opacity:.7;margin-top:4px;font-size:12px">Evidência (' + esc(i.documento) + '): “' + esc(i.trecho.slice(0, 280)) + '”</div>' : '') +
          '</div>';
      }).join('') + '</div>';
    var evidenciasHtml = a.evidencias.length
      ? '<div data-mv-secao="Evidências" style="margin:10px 0"><strong>Evidências nos documentos (trecho literal)</strong>' +
        a.evidencias.map(function (e) {
          return '<div style="margin:8px 0;padding:8px;border-left:3px solid #38bdf8;background:rgba(56,189,248,.08)"><strong>' + esc(e.rotulo) + '</strong> — ' + esc(e.documento) + '<div style="margin-top:4px">“' + esc(e.trecho.slice(0, 420)) + '”</div></div>';
        }).join('') + '</div>'
      : '<p style="opacity:.8">Nenhum trecho de risco localizado nos documentos lidos deste edital.</p>';
    var docsHtml = dados.documentos.length
      ? '<p style="opacity:.85">Documentos varridos deste card: ' + dados.documentos.map(function (d) { return esc(d.titulo); }).join(' · ') + ' (' + a.totalCaracteres.toLocaleString('pt-BR') + ' caracteres lidos).</p>'
      : '<p style="color:#facc15">Nenhum documento localizado no PNCP para este card — análise só pelo objeto.</p>';
    var itensHtml = dados.itens && dados.itens.length
      ? '<p style="opacity:.85">Itens do PNCP: ' + dados.itens.slice(0, 12).map(function (i) { return esc(i.descricao || i.nome || ''); }).filter(Boolean).join(' · ') + '</p>' : '';
    panel.querySelector('.tm-mentor-conteudo').innerHTML =
      '<div data-mv-secao="Veredito" style="font-size:20px;font-weight:800;color:' + corVeredito + '">Veredito: ' + esc(a.veredito) + '</div>' +
      '<p style="opacity:.9">' + esc(card.orgao_nome || card.orgao || '') + ' · ' + esc(a.cidade || 'cidade não informada') +
      ' · ' + esc(card.modalidade_nome || ROBO.modalidadesNomes[a.modalidadeId] || '') + ' · ' + brl(a.valor) +
      (card.data_fim || card.data_sessao ? ' · prazo ' + dataBR(card.data_fim || card.data_sessao) : '') + '</p>' +
      '<p style="opacity:.85">Alinhamento robô: cidade ' + (a.alinhamentoRobo.cidadeOk ? 'no escopo' : 'FORA do escopo') +
      ' · modalidade ' + (a.alinhamentoRobo.modalidadeOk ? 'aceita' : 'NÃO aceita') +
      ' · teto ' + brl(ROBO.tetoAbsoluto) + ' ' + (a.alinhamentoRobo.tetoOk ? 'respeitado' : 'ESTOURADO') +
      (a.alinhamentoRobo.palavra ? ' · palavra: ' + esc(a.alinhamentoRobo.palavra) : '') +
      (a.alinhamentoRobo.exclusao ? ' · exclusão citada: ' + esc(a.alinhamentoRobo.exclusao) : '') +
      ' · subcontratação: ' + esc(a.subcontratacao.replace('_', ' ')) + '.</p>' +
      lista('Por que não entrar', a.bloqueios, '#f87171') +
      lista('Pode', a.pode, '#4ade80') +
      lista('Não pode', a.naoPode, '#f87171') +
      lista('Condições', a.condicoes, '#facc15') +
      evidenciasHtml + checklistHtml +
      '<div data-mv-secao="Distância e lucro" style="margin:10px 0"><strong>Base São José dos Campos → ' + esc(a.cidade || '?') + '</strong>' +
      '<p style="margin:6px 0">' + (a.distanciaKm == null ? 'Distância não estimada automaticamente — confirmar rota e pedágio.' : 'Cerca de ' + a.distanciaKm + ' km por trecho (estimativa rodoviária; confirmar rota/pedágio).') +
      ' Deslocamento do cenário: ' + brl(f.deslocamento) + '.</p>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">' +
      campoFin('mv-valor', 'Valor / preço lançado (R$)', f.valor) +
      campoFin('mv-custo-direto', 'Custo direto (%)', f.custoDiretoPct) +
      campoFin('mv-impostos', 'Impostos/taxas (%)', f.impostosPct) +
      campoFin('mv-deslocamento', 'Deslocamento total (R$)', f.deslocamento) +
      campoFin('mv-outros', 'Outros custos (R$)', f.outrosCustos) +
      '</div>' +
      '<p style="margin:8px 0">Lucro do cenário: <strong style="color:' + (f.lucro >= f.lucroMinimo ? '#4ade80' : '#f87171') + '">' + brl(f.lucro) + '</strong>' +
      ' · piso obrigatório ' + brl(f.lucroMinimo) + ' · custo total máximo p/ fechar o piso: <strong>' + brl(f.custoTotalMaximo) + '</strong>.</p>' +
      '<button type="button" data-mv-recalcular style="padding:8px 14px;border-radius:8px;border:0;background:#0ea5e9;color:#fff;font-weight:700">Recalcular com custos reais</button></div>' +
      docsHtml + itensHtml +
      '<details data-mv-secao="Transcrição" style="margin:10px 0"><summary style="cursor:pointer;font-weight:700">Transcrição da voz (gerada deste edital)</summary>' +
      '<p class="mv-transcricao" style="margin:8px 0;line-height:1.5">' + esc(a.transcricaoVoz) + '</p></details>' +
      '<p style="opacity:.75;font-size:12px">Análise gerada dos documentos deste card. Confira trechos e checklist antes de propor; custo direto/impostos são cenário editável, não cotação.</p>';
    panel.dataset.tmVeredito = a.veredito;
    panel._tmAnalise = a;
    window.TM_MENTOR_ANALISES = window.TM_MENTOR_ANALISES || {};
    window.TM_MENTOR_ANALISES[String(card.id || card.numero || a.cidade)] = a;
  }

  function carregar(panel, card) {
    var conteudo = panel.querySelector('.tm-mentor-conteudo');
    var compraRef = extrairCompra(card.link_pncp || card.link_edital || '');
    if (!compraRef) {
      var semLink = analisarEdital(card, []);
      panel._tmDados = { documentos: [], itens: [], textos: [] };
      render(panel, card, panel._tmDados, semLink);
      return Promise.resolve(semLink);
    }
    var chave = compraRef.cnpj + '/' + compraRef.ano + '/' + compraRef.sequencial;
    if (cache.has(chave)) {
      var pronto = cache.get(chave);
      panel._tmDados = pronto.dados;
      render(panel, card, pronto.dados, analisarEdital(card, pronto.dados.textos));
      return Promise.resolve(panel._tmAnalise);
    }
    conteudo.innerHTML = '<p>🔎 Mentor varrendo os documentos deste edital no PNCP…</p>';
    var base = baseCompra(compraRef);
    return Promise.all([
      fetchJson(base).catch(function () { return {}; }),
      fetchJson(base + '/itens?pagina=1&tamanhoPagina=100').catch(function () { return []; }),
      fetchJson(base + '/arquivos').catch(function () { return []; })
    ]).then(function (res) {
      var arquivos = Array.isArray(res[2]) ? res[2] : [];
      var documentos = arquivos.map(function (arq, i) {
        return {
          titulo: arq.titulo || arq.nome || ('Documento ' + (i + 1)),
          url: arq.url || ('https://pncp.gov.br/pncp-api/v1/orgaos/' + compraRef.cnpj + '/compras/' + compraRef.ano + '/' + compraRef.sequencial + '/arquivos/' + (arq.sequencialDocumento || i + 1))
        };
      });
      var textos = [];
      var fila = Promise.resolve();
      documentos.forEach(function (doc) {
        fila = fila.then(function () {
          conteudo.innerHTML = '<p>📄 Lendo “' + esc(doc.titulo) + '” deste edital…</p>';
          return lerDocumento(doc, function (msg) {
            conteudo.innerHTML = '<p>📄 ' + esc(doc.titulo) + ': ' + esc(msg) + '</p>';
          }).then(function (texto) {
            textos.push({ titulo: doc.titulo, texto: texto });
          }).catch(function (erro) {
            textos.push({ titulo: doc.titulo, texto: '' });
            console.warn('[Mentor] documento não lido', doc.titulo, erro);
          });
        });
      });
      return fila.then(function () {
        var dados = { compra: res[0], itens: Array.isArray(res[1]) ? res[1] : [], documentos: documentos, textos: textos };
        cache.set(chave, { dados: dados });
        panel._tmDados = dados;
        render(panel, card, dados, analisarEdital(card, textos));
        return panel._tmAnalise;
      });
    }).catch(function (erro) {
      console.warn('[Mentor] varredura falhou', erro);
      var provisorio = analisarEdital(card, []);
      panel._tmDados = { documentos: [], itens: [], textos: [] };
      render(panel, card, panel._tmDados, provisorio);
      return provisorio;
    });
  }

  function abrirPanel(botao) {
    var cardEl = botao.closest('[data-card], .card, article, li, section') || botao.parentElement;
    var panel = cardEl.querySelector('.tm-mentor-panel');
    if (!panel) {
      panel = document.createElement('div');
      panel.className = 'tm-mentor-panel';
      panel.style.cssText = 'margin:14px 0;padding:14px;border:1px solid #1e3a5f;border-radius:14px;background:#0b1220;color:#e2e8f0;text-align:left';
      panel.innerHTML = '<div style="display:flex;justify-content:space-between;gap:10px;align-items:center">' +
        '<strong>🧭 Mentor TM — análise deste edital</strong>' +
        '<button type="button" class="btn-ouvir-mentor" style="padding:8px 14px;border-radius:999px;border:0;background:#7c3aed;color:#fff;font-weight:700">🔊 Ouvir Mentor</button></div>' +
        '<div class="tm-mentor-conteudo" style="margin-top:10px;line-height:1.45"></div>';
      cardEl.appendChild(panel);
      panel.addEventListener('click', function (ev) {
        if (!ev.target.closest('[data-mv-recalcular]')) return;
        var num = function (id) { var el = panel.querySelector('#' + id); return el ? Number(el.value) : 0; };
        var dados = panel._tmDados || { documentos: [], itens: [], textos: [] };
        var nova = analisarEdital(panel._tmCard, dados.textos, { financeiro: {
          valor: num('mv-valor'), custoDiretoPct: num('mv-custo-direto'), impostosPct: num('mv-impostos'),
          deslocamento: num('mv-deslocamento'), outrosCustos: num('mv-outros')
        } });
        render(panel, panel._tmCard, dados, nova);
      });
    }
    var card = {};
    try { card = JSON.parse(botao.dataset.card || cardEl.dataset.card || '{}'); } catch (e) {}
    if (!card.objeto) {
      var tituloEl = cardEl.querySelector('h1,h2,h3,h4');
      card.objeto = tituloEl ? tituloEl.textContent.trim() : '';
    }
    panel._tmCard = card;
    return carregar(panel, card).then(function (a) {
      panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return a;
    });
  }

  document.addEventListener('click', function (ev) {
    var botao = ev.target.closest('[data-acao="mentor"], .tm-mentor-btn');
    if (!botao) return;
    ev.preventDefault();
    abrirPanel(botao);
  }, true);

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
