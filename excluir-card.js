/* TM Engenharia — botão Excluir edital no card.
   Tales (matriz) exclui com confirmação + PIN; o servidor grava em
   cancelados.json (Blob) e em excluidos, some para todos os aparelhos
   (notebook/celular do pai) e o robô não traz de volta. */
(function () {
  'use strict';
  var excluidos = new Set();
  var ID_TESTE = 'TESTE_EXCLUIR_CARD';

  var css = document.createElement('style');
  css.textContent =
    '.btn-excluir-card{grid-column:1/-1;background:#fff;color:#b3261e;border:1px solid #f0b8b3;border-radius:10px;padding:11px 10px;font:inherit;font-weight:700;cursor:pointer}' +
    '.btn-excluir-card:active{background:#fdecea}' +
    '.tm-excluir-overlay{position:fixed;inset:0;background:rgba(10,20,35,.55);z-index:9999;display:flex;align-items:center;justify-content:center;padding:18px}' +
    '.tm-excluir-caixa{background:#fff;border-radius:16px;max-width:440px;width:100%;padding:22px;box-shadow:0 18px 50px rgba(0,0,0,.35);font-family:inherit}' +
    '.tm-excluir-caixa h3{margin:0 0 10px;color:#b3261e}' +
    '.tm-excluir-caixa p{margin:0 0 12px;line-height:1.45}' +
    '.tm-excluir-pin{width:100%;box-sizing:border-box;padding:12px;border:1px solid #c9d4e2;border-radius:10px;font-size:18px;letter-spacing:4px;text-align:center}' +
    '.tm-excluir-erro{color:#b3261e;font-weight:700;min-height:20px;margin-top:8px}' +
    '.tm-excluir-botoes{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:14px}' +
    '.tm-excluir-botoes button{padding:13px 10px;border-radius:10px;border:0;font:inherit;font-weight:800;cursor:pointer}' +
    '.tm-excluir-cancelar{background:#eef2f7;color:#17365d}' +
    '.tm-excluir-confirmar{background:#b3261e;color:#fff}' +
    '.tm-excluir-toast{position:fixed;left:50%;transform:translateX(-50%);bottom:22px;z-index:10000;background:#17365d;color:#fff;padding:13px 18px;border-radius:12px;font-weight:700;box-shadow:0 10px 30px rgba(0,0,0,.3);max-width:92vw;text-align:center}';
  document.head.appendChild(css);

  function toast(msg) {
    var t = document.createElement('div');
    t.className = 'tm-excluir-toast';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 4200);
  }

  function idDoCard(card) {
    var el = card.querySelector('[data-id]');
    return el ? String(el.getAttribute('data-id') || '') : '';
  }

  function decorar() {
    document.querySelectorAll('.card').forEach(function (card) {
      var id = idDoCard(card);
      if (!id) return;
      if (excluidos.has(id)) { card.style.display = 'none'; return; }
      if (card.querySelector('.btn-excluir-card')) return;
      var acoes = card.querySelector('.acoes');
      if (!acoes) return;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-excluir-card';
      btn.textContent = '\uD83D\uDDD1 Excluir edital';
      btn.setAttribute('aria-label', 'Excluir este edital para todos');
      btn.addEventListener('click', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        abrirConfirmacao(card, id);
      });
      acoes.appendChild(btn);
    });
  }

  function abrirConfirmacao(card, id) {
    var tituloEl = card.querySelector('.card-title');
    var orgaoEl = card.querySelector('.card-orgao');
    var titulo = tituloEl ? tituloEl.textContent.trim() : id;
    var orgao = orgaoEl ? orgaoEl.textContent.trim() : '';

    var overlay = document.createElement('div');
    overlay.className = 'tm-excluir-overlay';
    overlay.innerHTML =
      '<div class="tm-excluir-caixa" role="dialog" aria-modal="true">' +
      '<h3>Excluir este edital?</h3>' +
      '<p class="tm-excluir-alvo"></p>' +
      '<p>Ele some para <strong>todos</strong> (notebook e celular do pai), fica gravado no servidor em <strong>cancelados.json</strong> e o robô <strong>não traz de volta</strong>.</p>' +
      '<label>PIN do Tales (matriz)<br><input class="tm-excluir-pin" type="password" inputmode="numeric" autocomplete="off" placeholder="PIN"></label>' +
      '<div class="tm-excluir-erro"></div>' +
      '<div class="tm-excluir-botoes">' +
      '<button type="button" class="tm-excluir-cancelar">Cancelar</button>' +
      '<button type="button" class="tm-excluir-confirmar">Excluir para todos</button>' +
      '</div></div>';
    overlay.querySelector('.tm-excluir-alvo').textContent = (orgao ? orgao + ' — ' : '') + titulo;
    document.body.appendChild(overlay);

    var pinInput = overlay.querySelector('.tm-excluir-pin');
    var erro = overlay.querySelector('.tm-excluir-erro');
    var btnConfirmar = overlay.querySelector('.tm-excluir-confirmar');
    pinInput.focus();

    function fechar() { overlay.remove(); }
    overlay.querySelector('.tm-excluir-cancelar').addEventListener('click', fechar);
    overlay.addEventListener('click', function (ev) { if (ev.target === overlay) fechar(); });
    pinInput.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') btnConfirmar.click(); });

    btnConfirmar.addEventListener('click', function () {
      var pin = pinInput.value.trim();
      if (!pin) { erro.textContent = 'Digite o PIN do Tales (matriz).'; pinInput.focus(); return; }
      btnConfirmar.disabled = true;
      btnConfirmar.textContent = 'Excluindo...';
      erro.textContent = '';
      fetch('/api/disputas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-tm-pin': pin, 'x-tm-pin-tipo': 'matriz' },
        body: JSON.stringify({ acao: 'excluir', id: id, pin: pin, perfil: 'matriz', titulo: titulo, orgao: orgao })
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (dados) {
          if (!r.ok || !dados.ok) throw new Error(dados.erro || 'Não foi possível excluir agora.');
          return dados;
        });
      }).then(function () {
        excluidos.add(id);
        card.style.display = 'none';
        fechar();
        toast('Edital excluído para todos e gravado no servidor. O robô não traz de volta.');
        setTimeout(function () { location.reload(); }, 1600);
      }).catch(function (e) {
        btnConfirmar.disabled = false;
        btnConfirmar.textContent = 'Excluir para todos';
        erro.textContent = e.message || 'Não foi possível excluir agora.';
      });
    });
  }

  function inserirCardTeste() {
    if (!/[?&]testeExcluir=1/.test(location.search)) return;
    if (document.getElementById('card-teste-excluir')) return;
    var lista = document.querySelector('.grid, #lista, .lista, main');
    if (!lista) return;
    var card = document.createElement('article');
    card.className = 'card';
    card.id = 'card-teste-excluir';
    card.innerHTML =
      '<div class="card-top"><span class="badge">TESTE</span></div>' +
      '<div class="card-orgao">TM ENGENHARIA — CARD DE TESTE</div>' +
      '<h3 class="card-title">Card teste para excluir (reversível, não é edital real)</h3>' +
      '<p>Use o botão Excluir edital para testar confirmação e PIN sem tocar na SAESA.</p>' +
      '<div class="acoes"><button type="button" class="btn" data-id="' + ID_TESTE + '">Card de teste</button></div>';
    lista.insertBefore(card, lista.firstChild);
    if (excluidos.has(ID_TESTE)) {
      card.style.display = 'none';
      toast('Card de teste já está excluído no servidor (cancelados.json).');
    }
  }

  var licitacoesCache = null; function atualizarContadores() { var p = licitacoesCache || (licitacoesCache = fetch('/licitacoes.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; })); p.then(function (itens) { if (!Array.isArray(itens)) itens = itens.licitacoes || []; var hoje = new Date(); hoje.setHours(0,0,0,0); var ativos = itens.filter(function (i) { var prazo = new Date(i.data_fim || i.data_sessao || i.prazo || ''); return !excluidos.has(String(i.id)) && (isNaN(prazo) || prazo >= hoje); }); function setStat(id, txt) { var el = document.getElementById(id); if (el && el.textContent !== txt) el.textContent = txt; } setStat('stat-count', String(ativos.length)); setStat('resultado', ativos.length + (ativos.length === 1 ? ' licitação ativa' : ' licitações ativas')); var total = ativos.reduce(function (s, i) { return s + (Number(i.valor || i.valor_estimado) || 0); }, 0); setStat('stat-total', !total ? 'R$ 0,00' : (total >= 1000000 ? 'R$ ' + (total/1000000).toFixed(2).replace('.', ',') + ' mi' : total.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))); var futuros = ativos.map(function (i) { return { i: i, prazo: new Date(i.data_fim || i.data_sessao || i.prazo || '') }; }).filter(function (x) { return !isNaN(x.prazo); }).sort(function (a, b) { return a.prazo - b.prazo; }); if (futuros.length) { setStat('stat-prazo', Math.ceil((futuros[0].prazo - hoje) / 86400000) + ' dias'); setStat('stat-prazo-cidade', (futuros[0].i.cidade || '') + (futuros[0].i.uf ? ' · ' + futuros[0].i.uf : '')); } else { setStat('stat-prazo', '0 dias'); setStat('stat-prazo-cidade', 'nenhum prazo'); } setStat('stat-cidades', String(new Set(ativos.map(function (i) { return i.cidade; }).filter(Boolean)).size)); }); } function carregarExcluidos() {
    return fetch('/api/disputas?cancelados=1', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (dados) {
        if (dados && Array.isArray(dados.ids)) dados.ids.forEach(function (id) { excluidos.add(String(id)); });
      })
      .catch(function () { })
      .then(function () { inserirCardTeste(); decorar(); atualizarContadores(); });
  }

  var agendado = null;
  new MutationObserver(function () {
    if (agendado) return;
    agendado = setTimeout(function () { agendado = null; inserirCardTeste(); decorar(); atualizarContadores(); }, 250);
  }).observe(document.documentElement, { childList: true, subtree: true });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', carregarExcluidos);
  else carregarExcluidos();
})();
