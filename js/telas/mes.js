// Tela inicial: quanto sobra, para onde foi cada real e, em abas, o calendário, as categorias
// e as contas do mês.
import { aindaAPagar, alertas, cadaReal, calendario, compromissos, dataNoMes, intensidade,
  resumoMes } from '../calculos.js';
import { app } from '../app.js';
import { brl, diaMes, diaPorExtenso, hoje, mesAtual, nomeMes, somarMeses } from '../formato.js';
import { html, opcoes } from '../html.js';
import { lancar } from '../importador.js';
import { saldoNosBancos } from '../sincronizador.js';
import { valorDigitado } from './contas.js';
import transacoes from './transacoes.js';

const ABAS = [['calendario', 'Calendário'], ['categorias', 'Categorias'], ['contas', 'Contas']];

/** 100 quadradinhos: cada um é 1 centavo de cada real da renda. */
function quadro(partes, destaque) {
  let n = 0;
  const celulas = partes.flatMap(p => Array.from({ length: p.centavos }, () => html`<i class="${p.grupo}${
    destaque && destaque !== p.nome ? ' apagado' : ''}" style="--n:${n++}"></i>`));
  const texto = partes.map(p => `${p.nome}: ${p.centavos}`).join(', ');
  return html`<div class="quadro ${app.estado.recemAberto ? 'surgindo' : ''}" role="img"
    aria-label="De cada real, em centavos: ${texto}">${celulas}</div>`;
}

// --- Calendário ------------------------------------------------------------------------

function celula(dia, escolhido, renda) {
  const atrasada = dia.contas.some(c => c.situacao === 'Atrasada');
  const resumo = [diaPorExtenso(dia.data), dia.gasto > 0 && `gastou ${brl(dia.gasto)}`,
    dia.entrada > 0 && `entrou ${brl(dia.entrada)}`,
    dia.contas.length > 0 && `${dia.contas.length} ${atrasada ? 'em atraso' : 'a vencer'}`].filter(Boolean).join(', ');
  return html`<button data-acao="dia" data-data="${dia.data}" aria-label="${resumo}" aria-pressed="${dia.data === escolhido}"
    class="n${intensidade(dia.gasto, renda)}${dia.data === hoje() ? ' hoje' : ''}">${Number(dia.data.slice(8))}<span aria-hidden="true">${
      dia.entrada > 0 && html`<i class="entrou"></i>`}${dia.contas.length > 0 && html`<i class="vence ${atrasada ? 'atrasada' : ''}"></i>`}</span></button>`;
}

const linha = t => t.compras
  ? html`<li class="fatura"><details><summary><span><strong>${t.descricao}</strong><small>${t.compras.length} ${t.compras.length === 1 ? 'compra' : 'compras'}, toque para ver</small></span>
      <span>${brl(t.valor)}</span></summary><ul class="detalhe">${t.compras.map(c => html`
        <li><span>${diaMes(c.data)}</span><span>${c.descricao}</span><span>${brl(-c.valor)}</span></li>`)}</ul></details></li>`
  : html`<li><button data-acao="editar" data-chave="${t.chave}"><span><strong>${t.descricao}</strong><small>${t.categoria}</small></span>
      <span class="${t.valor > 0 ? 'entrada-dinheiro' : ''}">${t.valor > 0 ? '+' : ''}${brl(t.valor)}</span></button></li>`;

function detalheDoDia(dia) {
  const futuro = dia.data > hoje();
  return html`<div class="dia"><h2>${dia.data === hoje() ? `Hoje, ${diaPorExtenso(dia.data)}` : diaPorExtenso(dia.data)}</h2>
    <p>${futuro ? 'Sobra prevista' : 'Sobra no fim do dia'}: <strong class="${dia.sobra < 0 ? 'ruim' : ''}">${brl(dia.sobra)}</strong></p>
    ${dia.itens.length + dia.contas.length > 0 ? html`<ul class="lista">${dia.contas.map(c => html`<li><span><strong>${c.nome}</strong>
        <small class="${c.situacao === 'Atrasada' ? 'ruim' : ''}">${c.situacao}</small></span><span>${brl(c.valor)}</span></li>`)}
      ${dia.itens.map(linha)}</ul>` : html`<p class="nota">${futuro ? 'Nenhuma conta vence neste dia.' : 'Nenhum movimento neste dia.'}</p>`}
    ${!futuro && html`<button data-acao="novo" data-data="${dia.data}">Lançar gasto ou entrada</button>`}</div>`;
}

function abaCalendario(r) {
  const dias = calendario(app.dados, r.mes);
  const escolhido = app.estado.dia ?? (r.mes === mesAtual() ? hoje() : null);
  const dia = dias.find(d => d.data === escolhido);
  const vazias = new Date(`${r.mes}-01T12:00`).getDay(); // casas antes do dia 1, com domingo primeiro
  const final = dias.at(-1).sobra;
  return html`<dl class="trio"><div><dt>Entradas</dt><dd>${brl(r.entradas)}</dd></div>
      <div><dt>Saídas</dt><dd>${brl(r.total)}</dd></div>
      <div><dt>${r.mes < mesAtual() ? 'Sobrou' : 'Sobra prevista'}</dt><dd class="${final < 0 ? 'ruim' : ''}">${brl(final)}</dd></div></dl>
    <div class="calendario" role="group" aria-label="Dias de ${nomeMes(r.mes)}">
      ${['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map(d => html`<small aria-hidden="true">${d}</small>`)}
      ${Array.from({ length: vazias }, () => html`<span></span>`)}${dias.map(d => celula(d, escolhido, r.renda))}</div>
    <p class="nota legenda"><span>Gasto menor <i class="n1"></i><i class="n2"></i><i class="n3"></i><i class="n4"></i> maior</span>
      <span><i class="entrou"></i> entrada</span><span><i class="vence"></i> conta a vencer</span></p>
    ${dia ? detalheDoDia(dia) : html`<p class="nota">Toque em um dia para ver o que aconteceu nele.</p>`}`;
}

// --- Categorias ------------------------------------------------------------------------

function categoria(c, partes, r) {
  const aberta = app.estado.aberta === c.nome;
  const centavos = partes.find(p => p.nome === c.nome)?.centavos ?? 0;
  const uso = c.limite ? c.total / c.limite : 0;
  const itens = aberta ? app.dados.transacoes
    .filter(t => t.competencia === r.mes && t.categoria === c.nome).sort((a, b) => b.data.localeCompare(a.data)) : [];
  return html`<li><button data-acao="abrir" data-nome="${c.nome}" aria-expanded="${aberta}">
      <span class="cor ${c.fixa ? 'fixo' : 'variavel'}"></span>
      <span><strong>${c.nome}</strong><small>${centavos === 1 ? '1 centavo' : `${centavos} centavos`} de cada real</small></span>
      <span><strong>${brl(c.total)}</strong>${c.limite && html`<small class="${uso > 1 ? 'ruim' : ''}">limite ${brl(c.limite)}</small>`}</span>
      ${c.limite && html`<span class="medidor ${uso > 1 ? 'cheio' : ''}"><i style="width:${Math.min(100, Math.max(0, uso * 100))}%"></i></span>`}
    </button>${aberta && html`<ul class="detalhe">${itens.map(t => html`
      <li><span>${diaMes(t.data)}</span><span>${t.descricao}</span><span>${brl(-t.valor)}</span></li>`)}</ul>`}</li>`;
}

const abaCategorias = (r, partes) => !r.porCategoria.length ? html`<p>Nenhum gasto em ${nomeMes(r.mes)}.</p>`
  : html`<p>Gasto total de <strong>${brl(r.total)}</strong>, de uma renda de ${brl(r.renda)}.</p>
    <ul class="lista categorias">${r.porCategoria.map(c => categoria(c, partes, r))}</ul>
    ${r.faturaIgnorada > 0 && html`<p class="nota">O pagamento de fatura de ${brl(r.faturaIgnorada)} não foi somado,
      porque as compras do cartão (${brl(r.comprasCartao)}) já estão nas categorias.</p>`}`;

// --- Contas ----------------------------------------------------------------------------

function abaContas(r, contas, falta) {
  return html`${falta > 0 && html`<p>Faltam <strong>${brl(falta)}</strong>. Pagando tudo,
      ${r.sobra - falta < 0 ? html`faltarão <strong class="ruim">${brl(falta - r.sobra)}</strong>` : html`sobram <strong>${brl(r.sobra - falta)}</strong>`}.</p>`}
    ${contas.length ? html`<ul class="lista">${contas.map(c => html`<li><span><strong>${c.nome}</strong><small>dia ${c.dia}</small></span>
        <span>${brl(c.valor)}<small class="${c.situacao === 'Atrasada' ? 'ruim' : ''}">${c.situacao}</small></span></li>`)}</ul>
        <p class="nota">Uma conta fica paga quando há um gasto na categoria dela no mês.</p>`
      : html`<p>Cadastre aluguel, energia e as outras contas para saber quanto ainda falta pagar.</p>`}
    <button data-acao="menu" data-tela="contas">${contas.length ? 'Editar contas' : 'Cadastrar contas'}</button>
    <button data-acao="menu" data-tela="simular">Simular outro aluguel</button>`;
}

/** Contas atrasadas ou que vencem nos próximos 7 dias. */
function pendencias(contas, mes) {
  if (mes !== mesAtual()) return null;
  const limite = dataNoMes(mes, Number(hoje().slice(8)) + 7);
  const proximas = contas.filter(c => c.situacao !== 'Paga' && c.vence <= limite);
  if (!proximas.length) return null;
  const atrasadas = proximas.filter(c => c.situacao === 'Atrasada').length;
  return html`<button class="faixa pendencia ${atrasadas ? 'ruim' : ''}" data-acao="aba" data-aba="contas">
    <span><strong>${proximas.length === 1 ? '1 pendência' : `${proximas.length} pendências`}</strong>
      <small>${atrasadas ? `${atrasadas} em atraso` : 'Vencem nos próximos 7 dias'}</small></span><span>${brl(aindaAPagar(proximas))}</span></button>`;
}

/** Saldo de cada conta conectada. */
function saldos(dados) {
  const contas = saldoNosBancos(dados);
  if (!contas.length) return null;
  const problema = dados.conexao.bancos.some(b => b.problema);
  return html`<button class="faixa saldos ${problema ? 'ruim' : ''}" data-acao="menu" data-tela="bancos">${contas.map(c => html`
    <span><small>${c.banco}</small><strong>${brl(c.saldo)}</strong></span>`)}${problema && html`<small class="ruim">Um banco precisa ser reconectado</small>`}</button>`;
}

/** Guarda a mudança, redesenha e devolve o foco ao botão tocado. */
function mudar(mudanca, seletor) {
  Object.assign(app.estado, { recemAberto: false }, mudanca);
  app.desenhar();
  if (seletor) document.querySelector(seletor)?.focus({ preventScroll: true });
}

export default {
  desenhar({ dados, mes, estado }) {
    const r = resumoMes(dados, mes);
    const partes = cadaReal(r);
    const contas = compromissos(dados, mes);
    const emAberto = mes >= mesAtual(); // em mês encerrado não há o que prever
    const falta = emAberto ? aindaAPagar(contas) : 0;
    const aba = estado.aba ?? 'calendario';

    return html`<section class="painel">
      <div class="meses"><button data-acao="mudarMes" data-n="-1" aria-label="Mês anterior">‹</button>
        <h1>${nomeMes(mes)}</h1><button data-acao="mudarMes" data-n="1" aria-label="Próximo mês">›</button></div>
      <p class="sobra">${r.sobra < 0 ? 'Passou da renda' : emAberto ? 'Sobra até agora' : 'Sobrou'}
        <strong>${brl(Math.abs(r.sobra))}</strong></p>
      ${quadro(partes, aba === 'categorias' && estado.aberta)}
      <p class="nota">Cada quadradinho é 1 centavo de cada real ${r.sobra < 0 ? 'que você gastou' : 'da sua renda'}.</p>
      <dl><div><dt><span class="cor fixo"></span>Fixo</dt><dd>${brl(r.fixo)}</dd></div>
        <div><dt><span class="cor variavel"></span>Variável</dt><dd>${brl(r.variavel)}</dd></div></dl>
    </section>

    ${!dados.transacoes.length && html`<section class="chamada"><h2>Traga seu primeiro extrato</h2>
      <p>Conecte o Inter e o Nubank para receber tudo sozinho, ou importe um extrato baixado no app do banco.</p>
      <button class="principal" data-acao="menu" data-tela="bancos">Conectar bancos</button>
      <button data-acao="menu" data-tela="importar">Importar extrato</button></section>`}

    ${mes === mesAtual() && saldos(dados)}
    ${pendencias(contas, mes)}
    ${alertas(r).map(a => html`<p class="faixa ${a.estourou ? 'ruim' : ''}">${a.estourou
      ? html`<strong>${a.nome}</strong> passou ${brl(a.total - a.limite)} do limite de ${brl(a.limite)}.`
      : html`<strong>${a.nome}</strong> está perto do limite. Restam ${brl(a.limite - a.total)}.`}</p>`)}

    <section><div class="abas" role="group" aria-label="Ver o mês por">${ABAS.map(([id, nome]) => html`
        <button data-acao="aba" data-aba="${id}" aria-pressed="${aba === id}">${nome}</button>`)}</div>
      ${aba === 'categorias' ? abaCategorias(r, partes) : aba === 'contas' ? abaContas(r, contas, falta) : abaCalendario(r)}</section>`;
  },
  acoes: {
    mudarMes({ n }) { app.mes = somarMeses(app.mes, Number(n)); mudar({ dia: null, aberta: null }, `[data-acao=mudarMes][data-n="${n}"]`); },
    aba: ({ aba }) => mudar({ aba }, `.abas [data-aba=${aba}]`),
    dia: ({ data }) => mudar({ dia: data }, `[data-data="${data}"]`),
    abrir: ({ nome }) => mudar({ aberta: app.estado.aberta === nome ? null : nome }, `[data-acao=abrir][data-nome="${CSS.escape(nome)}"]`),
    editar: transacoes.acoes.editar,
    apagarLancamento: transacoes.acoes.apagarLancamento,
    novo({ data }) {
      app.estado.dia = data;
      app.abrirFolha(`Lançar em ${diaPorExtenso(data)}`, html`<form data-form="lancar">
        <fieldset class="escolha"><legend class="oculto">Tipo</legend>
          <label><input type="radio" name="tipo" value="saida" checked>Gasto</label>
          <label><input type="radio" name="tipo" value="entrada">Entrada</label></fieldset>
        <label>Valor<input name="valor" inputmode="decimal" autocomplete="off" placeholder="0,00" required></label>
        <label>Descrição<input name="descricao" autocomplete="off" placeholder="ex.: Padaria" required></label>
        <label>Categoria<select name="categoria"><option value="">Escolher pelas regras</option>
          ${opcoes(app.dados.categorias.map(c => c.nome))}</select></label>
        <p class="nota">Use para dinheiro vivo ou para não esperar o extrato. Compras no crédito entram pela fatura.</p>
        <button class="principal" type="submit">Lançar</button></form>`);
    },
  },
  formularios: {
    categoria: transacoes.formularios.categoria,
    async lancar({ tipo, valor, descricao, categoria }) {
      const centavos = Math.abs(valorDigitado(valor));
      if (!descricao.trim()) throw new Error('Escreva uma descrição, como Padaria.');
      lancar(app.dados, { data: app.estado.dia, descricao: descricao.trim(), categoria,
        valor: tipo === 'entrada' ? centavos : -centavos });
      await app.salvar('Lançamento salvo.');
    },
  },
};
