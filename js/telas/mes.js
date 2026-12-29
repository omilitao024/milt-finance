// O mês: para onde foi cada real, alertas e contas a pagar.
import { aindaAPagar, alertas, cadaReal, compromissos, resumoMes } from '../calculos.js';
import { app } from '../app.js';
import { brl, diaMes, mesAtual, nomeMes, somarMeses } from '../formato.js';
import { html } from '../html.js';

/** 100 quadradinhos: cada um é 1 centavo de cada real da renda. */
function quadro(partes, destaque) {
  let n = 0;
  const celulas = partes.flatMap(p => Array.from({ length: p.centavos }, () => html`<i class="${p.grupo}${
    destaque && destaque !== p.nome ? ' apagado' : ''}" style="--n:${n++}"></i>`));
  const texto = partes.map(p => `${p.nome}: ${p.centavos}`).join(', ');
  return html`<div class="quadro ${app.estado.recemAberto ? 'surgindo' : ''}" role="img"
    aria-label="De cada real, em centavos: ${texto}">${celulas}</div>`;
}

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

export default {
  desenhar({ dados, mes, estado }) {
    const r = resumoMes(dados, mes);
    const partes = cadaReal(r);
    const contas = compromissos(dados, mes);
    const emAberto = mes >= mesAtual(); // em mês encerrado não há o que prever
    const falta = emAberto ? aindaAPagar(contas) : 0;
    const vazio = !dados.transacoes.length;

    return html`<section class="painel">
      <div class="meses"><button data-acao="mudarMes" data-n="-1" aria-label="Mês anterior">‹</button>
        <h1>${nomeMes(mes)}</h1><button data-acao="mudarMes" data-n="1" aria-label="Próximo mês">›</button></div>
      <p class="sobra">${r.sobra < 0 ? 'Passou da renda' : emAberto ? 'Sobra até agora' : 'Sobrou'}
        <strong>${brl(Math.abs(r.sobra))}</strong></p>
      ${quadro(partes, estado.aberta)}
      <p class="nota">Cada quadradinho é 1 centavo de cada real ${r.sobra < 0 ? 'que você gastou' : 'da sua renda'}.</p>
      <dl><div><dt><span class="cor fixo"></span>Fixo</dt><dd>${brl(r.fixo)}</dd></div>
        <div><dt><span class="cor variavel"></span>Variável</dt><dd>${brl(r.variavel)}</dd></div>
        <div><dt>Gasto total</dt><dd>${brl(r.total)}</dd></div>
        <div><dt>Renda</dt><dd>${brl(r.renda)}</dd></div></dl>
    </section>

    ${vazio && html`<section class="chamada"><h2>Traga seu primeiro extrato</h2>
      <p>Baixe o extrato no app do Inter e importe aqui. O arquivo não sai do seu celular.</p>
      <button class="principal" data-acao="menu" data-tela="importar">Importar extrato</button></section>`}

    ${alertas(r).map(a => html`<p class="faixa ${a.estourou ? 'ruim' : ''}">${a.estourou
      ? html`<strong>${a.nome}</strong> passou ${brl(a.total - a.limite)} do limite de ${brl(a.limite)}.`
      : html`<strong>${a.nome}</strong> está perto do limite. Restam ${brl(a.limite - a.total)}.`}</p>`)}

    ${r.porCategoria.length > 0 && html`<section><h2>Para onde foi</h2>
      <ul class="lista categorias">${r.porCategoria.map(c => categoria(c, partes, r))}</ul>
      ${r.faturaIgnorada > 0 && html`<p class="nota">O pagamento de fatura de ${brl(r.faturaIgnorada)} não foi somado,
        porque as compras do cartão (${brl(r.comprasCartao)}) já estão nas categorias.</p>`}</section>`}

    <section><h2>Contas do mês</h2>
      ${falta > 0 && html`<p>Faltam <strong>${brl(falta)}</strong>. Pagando tudo,
        ${r.sobra - falta < 0 ? html`faltarão <strong class="ruim">${brl(falta - r.sobra)}</strong>` : html`sobram <strong>${brl(r.sobra - falta)}</strong>`}.</p>`}
      ${contas.length ? html`<ul class="lista">${contas.map(c => html`<li><span><strong>${c.nome}</strong><small>dia ${c.dia}</small></span>
          <span>${brl(c.valor)}<small class="${c.situacao === 'Atrasada' ? 'ruim' : ''}">${c.situacao}</small></span></li>`)}</ul>
          <p class="nota">Uma conta fica paga quando há um gasto na categoria dela no mês.</p>`
        : html`<p>Cadastre aluguel, energia e as outras contas para saber quanto ainda falta pagar.</p>
          <button data-acao="menu" data-tela="contas">Cadastrar contas</button>`}
      <button data-acao="menu" data-tela="simular">Simular outro aluguel</button></section>`;
  },
  acoes: {
    mudarMes({ n }) { app.mes = somarMeses(app.mes, Number(n)); app.estado = {}; app.desenhar(); },
    abrir({ nome }) { app.estado = { aberta: app.estado.aberta === nome ? null : nome }; app.desenhar(); },
  },
};
