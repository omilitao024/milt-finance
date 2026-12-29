// Contas fixas do mês, dívidas e parcelas.
import { app } from '../app.js';
import { dividasAtivas, saldoDivida } from '../calculos.js';
import { brl, lerValor, mesAtual, nomeMes, paraCampo, somarMeses } from '../formato.js';
import { html, opcoes } from '../html.js';

const SUGESTOES = ['Aluguel', 'Energia', 'Água', 'Gás', 'Internet', 'Celular'];
const proximoId = lista => Math.max(0, ...lista.map(x => x.id)) + 1;
const achar = (lista, id) => lista.find(x => x.id === Number(id));

export const campoValor = (nome, rotulo, centavos) => html`<label>${rotulo}
  <input name="${nome}" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${paraCampo(centavos)}" required></label>`;
const campoNumero = (nome, rotulo, valor, min, max) => html`<label>${rotulo}
  <input name="${nome}" type="number" inputmode="numeric" min="${min}" max="${max}" value="${valor}" required></label>`;

/** Lê um campo de dinheiro ou explica o que está errado. */
export function valorDigitado(texto, minimo = 1) {
  const valor = lerValor(texto);
  if (valor === null || valor < minimo) throw new Error('Digite um valor como 800 ou 99,90.');
  return valor;
}

function formularioConta(c) {
  app.estado.id = c.id;
  const despesas = app.dados.categorias.filter(x => x.tipo === 'despesa').map(x => x.nome);
  app.abrirFolha(c.id ? c.nome : 'Nova conta fixa', html`<form data-form="conta">
    <label>Nome<input name="nome" value="${c.nome}" autocomplete="off" required></label>
    <label>Categoria<select name="categoria">${opcoes(despesas, c.categoria)}</select></label>
    <div class="lado">${campoValor('valor', 'Valor por mês', c.valor)}${campoNumero('dia', 'Dia do vencimento', c.dia ?? 10, 1, 31)}</div>
    <button class="principal" type="submit">Salvar</button>
    ${c.id && html`<button type="button" class="perigo" data-acao="apagarConta">Apagar</button>`}</form>`);
}

function formularioDivida(d) {
  app.estado.id = d.id;
  app.abrirFolha(d.id ? d.nome : 'Nova dívida', html`
    ${d.id && d.pagas < d.total && html`<p>Pagas ${d.pagas} de ${d.total}. Falta ${brl(saldoDivida(d))}.</p>
      <button class="principal" data-acao="pagarParcela">Paguei mais uma parcela</button>`}
    <form data-form="divida"><label>Nome<input name="nome" value="${d.nome}" placeholder="ex.: Celular novo" autocomplete="off" required></label>
    <div class="lado">${campoValor('parcela', 'Valor da parcela', d.parcela)}${campoNumero('dia', 'Dia do vencimento', d.dia ?? 10, 1, 31)}</div>
    <div class="lado">${campoNumero('total', 'Total de parcelas', d.total ?? 10, 1, 600)}${campoNumero('pagas', 'Já pagas', d.pagas ?? 0, 0, 600)}</div>
    <label class="marcar"><input type="checkbox" name="noCartao" ${d.noCartao ?? true ? html`checked` : ''}>A parcela vem na fatura do cartão</label>
    <p class="nota">Desmarque para empréstimo ou carnê, e use a categoria Dívidas nesses pagamentos.</p>
    <button class="${d.id ? '' : 'principal'}" type="submit">Salvar</button>
    ${d.id && html`<button type="button" class="perigo" data-acao="apagarDivida">Apagar</button>`}</form>`);
}

export default {
  desenhar({ dados }) {
    const { contas, dividas, config } = dados;
    const total = contas.reduce((s, c) => s + c.valor, 0);
    const faltando = SUGESTOES.filter(n => dados.categorias.some(c => c.nome === n) && !contas.some(c => c.categoria === n));
    const ativas = dividasAtivas(dados);
    const saldo = dividas.reduce((s, d) => s + saldoDivida(d), 0);
    const ultima = Math.max(0, ...ativas.map(d => d.total - d.pagas));
    return html`<h1>Contas</h1>
    <section><h2>Contas fixas</h2>
      ${total > 0 && html`<p><strong>${brl(total)}</strong> por mês${config.renda > 0 && html`, ${Math.round(100 * total / config.renda)}% da renda`}.</p>`}
      <ul class="lista">${[...contas].sort((a, b) => a.dia - b.dia).map(c => html`<li><button data-acao="editarConta" data-id="${c.id}">
          <span><strong>${c.nome}</strong><small>dia ${c.dia}</small></span><span>${brl(c.valor)}</span></button></li>`)}
        ${faltando.map(n => html`<li><button data-acao="novaConta" data-nome="${n}"><span>${n}</span><span class="link">Definir valor</span></button></li>`)}</ul>
      <button data-acao="novaConta">Adicionar outra conta</button></section>
    <section><h2>Dívidas e parcelas</h2>
      ${dividas.length ? html`<p>Falta pagar <strong>${brl(saldo)}</strong>${ultima > 0
          && html`. Uma parcela por mês a partir de agora, a última cai em ${nomeMes(somarMeses(mesAtual(), ultima - 1))}`}.</p>
        <ul class="lista">${dividas.map(d => html`<li><button data-acao="editarDivida" data-id="${d.id}">
          <span><strong>${d.nome}</strong><small>${d.pagas} de ${d.total} pagas${d.noCartao ? ', no cartão' : ''}</small></span>
          <span>${brl(saldoDivida(d))}<small>${brl(d.parcela)} por mês</small></span>
          <span class="medidor"><i style="width:${100 * d.pagas / d.total}%"></i></span></button></li>`)}</ul>`
        : html`<p>Cadastre compras parceladas e empréstimos para acompanhar quanto falta.</p>`}
      <button data-acao="novaDivida">Adicionar dívida</button></section>
    <section><h2>E se o aluguel mudar?</h2><p>Compare quanto sobra com R$ 700, R$ 900 ou outro valor.</p>
      <button data-acao="menu" data-tela="simular">Simular aluguel</button></section>`;
  },
  acoes: {
    novaConta: ({ nome }) => formularioConta({ nome, categoria: nome }),
    editarConta: ({ id }) => formularioConta(achar(app.dados.contas, id)),
    apagarConta: () => {
      app.dados.contas = app.dados.contas.filter(c => c.id !== app.estado.id);
      return app.salvar('Conta apagada.');
    },
    novaDivida: () => formularioDivida({}),
    editarDivida: ({ id }) => formularioDivida(achar(app.dados.dividas, id)),
    pagarParcela: () => {
      achar(app.dados.dividas, app.estado.id).pagas++;
      return app.salvar('Parcela registrada.');
    },
    apagarDivida: () => {
      app.dados.dividas = app.dados.dividas.filter(d => d.id !== app.estado.id);
      return app.salvar('Dívida apagada.');
    },
  },
  formularios: {
    async conta({ nome, categoria, valor, dia }) {
      const conta = { nome: nome.trim(), categoria, valor: valorDigitado(valor), dia: Number(dia) };
      guardar(app.dados.contas, conta);
      await app.salvar('Conta salva.');
    },
    async divida({ nome, parcela, dia, total, pagas, noCartao }) {
      if (Number(pagas) > Number(total)) throw new Error('As parcelas pagas não podem passar do total.');
      guardar(app.dados.dividas, { nome: nome.trim(), noCartao: Boolean(noCartao), parcela: valorDigitado(parcela),
        total: Number(total), pagas: Number(pagas), dia: Number(dia) });
      await app.salvar('Dívida salva.');
    },
  },
};

/** Atualiza o item em edição ou acrescenta um novo. */
function guardar(lista, item) {
  const atual = achar(lista, app.estado.id);
  if (atual) Object.assign(atual, item);
  else lista.push({ id: proximoId(lista), ...item });
}
