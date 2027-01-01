// Lista de transações: procurar, trocar a categoria e criar regras.
import { app } from '../app.js';
import { reaplicar, salvarRegra } from '../categorizador.js';
import { brl, dataCompleta, diaMes, nomeMes, normalizar, somarMeses } from '../formato.js';
import { html, opcoes } from '../html.js';
import { desfazerLote, foiDigitada } from '../importador.js';

/** 'Compra no débito - PADARIA CENTRAL' -> 'padaria central' (sugestão de texto para a regra) */
const sugerirTexto = descricao => normalizar(descricao.replace(/^.*?(?: - |: )/, '')
  .replace(/[-(]*\s*parcela.*$/i, ''));

/** ', Nubank' ou ', cartão Nubank' */
const origem = t => {
  const nome = `${t.conta === 'cartao' ? 'cartão ' : ''}${t.banco}`.trim();
  return nome && `, ${nome}`;
};

function lista() {
  const { dados, mes, estado } = app;
  const busca = normalizar(estado.busca);
  const itens = dados.transacoes.filter(t => t.competencia === mes
    && (!estado.categoria || t.categoria === estado.categoria) && normalizar(t.descricao).includes(busca))
    .sort((a, b) => b.data.localeCompare(a.data));
  if (!itens.length) return html`<p>Nenhuma transação encontrada em ${nomeMes(mes)}.</p>`;
  return html`<ul class="lista">${itens.map(t => html`<li><button data-acao="editar" data-chave="${t.chave}">
    <span><strong>${t.descricao}</strong><small>${diaMes(t.data)}, ${t.categoria}${origem(t)}</small></span>
    <span class="${t.valor > 0 ? 'entrada-dinheiro' : ''}">${t.valor > 0 ? '+' : ''}${brl(t.valor)}</span></button></li>`)}</ul>`;
}

export default {
  desenhar: ({ dados, mes, estado }) => html`
    <div class="meses"><button data-acao="mudarMes" data-n="-1" aria-label="Mês anterior">‹</button>
      <h1>${nomeMes(mes)}</h1><button data-acao="mudarMes" data-n="1" aria-label="Próximo mês">›</button></div>
    <div class="filtros"><input type="search" placeholder="Buscar" aria-label="Buscar" value="${estado.busca}" data-digita="busca">
      <select data-muda="categoria" aria-label="Categoria"><option value="">Todas</option>
        ${opcoes(dados.categorias.map(c => c.nome), estado.categoria)}</select></div>
    <div id="resultado">${lista()}</div>`,

  acoes: {
    mudarMes({ n }) { app.mes = somarMeses(app.mes, Number(n)); app.desenhar(); },
    editar({ chave }) {
      const t = app.dados.transacoes.find(t => t.chave === chave);
      app.estado.chave = chave;
      app.abrirFolha(brl(t.valor), html`<p>${t.descricao}<br><small>${dataCompleta(t.data)}${
        t.conta === 'cartao' ? `, fatura de ${nomeMes(t.competencia)}` : ''}</small></p>
        <form data-form="categoria">
          <label>Categoria<select name="categoria">${opcoes(app.dados.categorias.map(c => c.nome), t.categoria)}</select></label>
          <label class="marcar"><input type="checkbox" name="sempre">Usar sempre que a descrição tiver</label>
          <input name="texto" aria-label="Texto da regra" value="${sugerirTexto(t.descricao)}">
          <button class="principal" type="submit">Salvar</button>
          ${foiDigitada(app.dados, t) && html`<button type="button" class="perigo" data-acao="apagarLancamento">Apagar</button>`}</form>`);
    },
    apagarLancamento() {
      desfazerLote(app.dados, app.dados.transacoes.find(t => t.chave === app.estado.chave).lote);
      return app.salvar('Lançamento apagado.');
    },
  },
  formularios: {
    async categoria({ categoria, sempre, texto }) {
      const t = app.dados.transacoes.find(t => t.chave === app.estado.chave);
      let outras = 0;
      if (sempre) {
        if (!salvarRegra(app.dados, texto, categoria)) throw new Error('Escreva o texto da regra.');
        outras = reaplicar(app.dados);
      }
      Object.assign(t, { categoria, manual: true });
      await app.salvar(sempre ? `Regra criada. ${outras} transações mudaram.` : 'Categoria salva.');
    },
  },
  mudancas: {
    // Atualiza só a lista, para o teclado não fechar enquanto você digita.
    busca(campo) { app.estado.busca = campo.value; document.getElementById('resultado').innerHTML = lista(); },
    categoria(campo) { app.estado.categoria = campo.value; document.getElementById('resultado').innerHTML = lista(); },
  },
};
