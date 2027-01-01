// O que aparece em cada tela. Recebe os dados e o estado, devolve HTML; quem muda algo é o app.js.
import { atrasados, avisos, dizimoDoMes, parcelados, porCategoria, proximos, quando, resumo } from './calculos.js';
import { bolsa } from './bolsa.js';
import { brl, diaPorExtenso, inicial, mesCurto, somarMeses } from './formato.js';
import { html } from './html.js';

const real = c => brl(c).replace(/,00$/, '');
const numero = c => brl(Math.abs(c)).replace('R$\u00a0', '');
const entrada = o => o.tipo === 'entrada';

/** Uma linha com o botão que marca como feito. Tocar no nome abre para mudar. */
function linha(o, hoje) {
  const verbo = entrada(o) ? ['Recebi', 'Recebido'] : ['Paguei', 'Pago'];
  const tarde = !o.feito && o.data < hoje;
  const texto = o.feito ? `${entrada(o) ? 'recebido' : ['dizimo', 'oferta'].includes(o.tipo) ? 'entregue' : 'pago'} ${quando(o.feito, hoje)}`
    : entrada(o) ? (tarde ? `era para cair ${quando(o.data, hoje)}` : `cai ${quando(o.data, hoje)}`)
      : tarde ? `venceu ${quando(o.data, hoje)}` : `vence ${quando(o.data, hoje)}`;
  return html`<li class="linha"><button class="abre" data-a="editar" data-id="${o.id}" data-mes="${o.mes}">
      <strong>${o.nome}${o.parcela && html` <small>${o.parcela} de ${o.vezes}</small>`}</strong>
      <span><b>${real(o.valor)}</b> <span class="${tarde ? 'tarde' : ''}">${texto}</span></span></button>
    ${['dizimo', 'oferta'].includes(o.tipo) ? '' : html`<button class="ok" data-a="marcar" data-id="${o.id}" data-mes="${o.mes}"
      aria-pressed="${Boolean(o.feito)}" aria-label="${verbo[o.feito ? 1 : 0]}: ${o.nome}">${verbo[o.feito ? 1 : 0]}</button>`}</li>`;
}
const lista = (itens, hoje) => html`<ul class="lista">${itens.map(o => linha(o, hoje))}</ul>`;

const trocaMes = (titulo, mes) => html`<div class="meses"><button data-a="mes" data-n="-1" aria-label="Mês anterior">‹</button>
  <h1>${titulo}<span>${inicial(mesCurto(mes))}</span></h1><button data-a="mes" data-n="1" aria-label="Próximo mês">›</button></div>`;
const escolha = (nome, atual, ops) => html`<div class="escolha" role="group">${ops.map(([v, t]) =>
  html`<button data-a="${nome}" data-v="${v}" aria-pressed="${v === atual}">${t}</button>`)}</div>`;

// --- Início ----------------------------------------------------------------------------

export function inicio({ dados, hoje, estado }) {
  const mes = hoje.slice(0, 7), r = resumo(dados, mes), todos = proximos(dados, hoje);
  const antigos = atrasados(dados, hoje).filter(o => o.mes < mes && !entrada(o));
  const d = r.dizimo;
  return html`<header class="oi"><h1>Olá${dados.config.nome && `, ${dados.config.nome}`}</h1>
      <button class="redondo" data-a="ver" data-v="ajustes" aria-label="Ajustes">${ICONES.ajustes}</button></header>
    ${dados.exemplo && html`<p class="exemplo">Valores de exemplo<button data-a="zerar">Começar do zero</button></p>`}
    <section class="hero">${bolsa()}<p>${r.sobra < 0 ? 'Vai faltar' : 'Vai sobrar'} em ${mesCurto(mes)}<b>${real(Math.abs(r.sobra))}</b></p></section>
    <div class="bolsos">
      <button data-a="contas" data-v="receber">Vai receber<b>${real(r.receber)}</b>já caiu ${real(r.recebeu)}</button>
      <button data-a="contas" data-v="pagar">Vai pagar<b>${real(r.pagar)}</b>já pagou ${real(r.pagou)}</button></div>
    ${antigos.length > 0 && html`<p class="nota">Ficaram ${real(antigos.reduce((s, o) => s + o.valor, 0))} em aberto de meses anteriores. Esse valor não entra na conta acima.</p>`}
    <section><h2>O que vem por aí</h2>
      ${todos.length ? lista(todos.slice(0, estado.tudo ? 99 : 4), hoje)
        : html`<p class="nota">${dados.itens.length ? 'Nada em aberto nos próximos 31 dias.' : 'Toque em Anotar e comece pela próxima conta que vai vencer.'}</p>`}
      ${todos.length > 4 && html`<button class="link" data-a="tudo">${estado.tudo ? 'Mostrar menos' : `Ver mais ${todos.length - 4}`}</button>`}</section>
    <button class="atalho" data-a="ver" data-v="dizimo"><span>Dízimo de ${mesCurto(mes)}<b>${d.total ? `${real(d.entregue)} de ${real(Math.max(d.total, d.entregue))}` : 'Nada a separar ainda'}</b></span><i>›</i></button>
    <button class="atalho" data-a="ver" data-v="planilha"><span>Planilha<b>Tudo de ${mesCurto(mes)} em uma tabela</b></span><i>›</i></button>`;
}

// --- Contas ----------------------------------------------------------------------------

function telaParcelas(dados) {
  const todas = parcelados(dados);
  if (!todas.length) return html`<p class="nota">Nenhuma compra parcelada. Ao anotar, escolha Parcelado e diga em quantas vezes.</p>`;
  const falta = todas.reduce((s, p) => s + p.falta, 0);
  return html`<p class="soma">Falta pagar <b>${real(falta)}</b> em parcelas</p><ul class="lista">${todas.map(p => html`
    <li><button class="abre parcela" data-a="editar" data-id="${p.id}" data-mes="${p.proxima?.mes ?? p.ultimo}">
      <strong>${p.nome}</strong><span><b>${real(p.valor)}</b> por mês, ${p.pagas} de ${p.vezes} pagas</span>
      <span class="trilho"><i style="width:${100 * p.pagas / p.vezes}%"></i></span>
      <span>${p.falta ? `Faltam ${real(p.falta)}, a última é em ${mesCurto(p.ultimo)}` : 'Quitada'}</span></button></li>`)}</ul>`;
}

export function contas({ dados, hoje, estado }) {
  const r = resumo(dados, estado.mes), receber = estado.contas === 'receber';
  const itens = r.lista.filter(o => entrada(o) === receber);
  const abertas = itens.filter(o => !o.feito), feitas = itens.filter(o => o.feito);
  const [falta, total] = receber ? [r.receber - r.recebeu, r.receber] : [r.pagar - r.pagou, r.pagar];
  return html`${estado.contas === 'parcelas' ? html`<div class="meses so"><h1>Contas</h1></div>` : trocaMes('Contas', estado.mes)}
    ${escolha('contas', estado.contas, [['pagar', 'A pagar'], ['receber', 'A receber'], ['parcelas', 'Parcelas']])}
    ${estado.contas === 'parcelas' ? telaParcelas(dados) : html`
      <p class="soma">${falta > 0 ? html`${receber ? 'Falta cair' : 'Falta pagar'} <b>${real(falta)}</b> de ${real(total)}`
        : total ? html`<b>${receber ? 'Tudo recebido' : 'Tudo pago'}</b> em ${mesCurto(estado.mes)}` : `Nada anotado em ${mesCurto(estado.mes)}.`}</p>
      ${abertas.length > 0 && lista(abertas, hoje)}
      ${!receber && r.dizimo.falta > 0 && html`<button class="atalho" data-a="ver" data-v="dizimo"><span>Dízimo que falta<b>${real(r.dizimo.falta)}</b></span><i>›</i></button>`}
      ${feitas.length > 0 && html`<h2>${receber ? 'Já recebeu' : 'Já pagou'}</h2>${lista(feitas, hoje)}`}`}`;
}

// --- Dízimo ----------------------------------------------------------------------------

export function dizimo({ dados, hoje, estado }) {
  const mes = estado.mes, r = resumo(dados, mes), d = r.dizimo;
  const antes = dizimoDoMes(dados, somarMeses(mes, -1));
  const entradas = r.lista.filter(entrada), entregas = r.lista.filter(o => ['dizimo', 'oferta'].includes(o.tipo));
  const pronto = d.total > 0 && !d.falta;
  return html`${trocaMes('Dízimo', mes)}
    <section class="envelope"><svg viewBox="0 0 320 90" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0H320L172 82Q160 90 148 82Z"/></svg>
      <p>${pronto ? 'Dízimo entregue' : d.total ? 'Falta entregar' : 'Nada a separar'}<b>${real(pronto ? d.entregue : d.falta)}</b>
      ${d.total > 0 && html`<span class="trilho"><i style="width:${Math.min(100, 100 * d.entregue / d.total)}%"></i></span>
        <span>${real(d.entregue)} de ${real(d.total)}</span>`}</p></section>
    ${!pronto && d.total > 0 && html`<p class="nota">${d.faltaAgora ? `Do que já caiu, falta entregar ${real(d.faltaAgora)}.` : 'Do que já caiu, está tudo entregue. O resto é do que ainda vai cair.'}</p>`}
    ${antes.faltaAgora > 0 && html`<p class="nota">De ${mesCurto(somarMeses(mes, -1))} ficaram faltando ${real(antes.faltaAgora)}. Toque em ‹ para ver.</p>`}
    <div class="dupla"><button class="principal" data-a="entregar" data-v="dizimo">Entreguei o dízimo</button>
      <button class="segundo" data-a="entregar" data-v="oferta">Dei uma oferta</button></div>
    ${entregas.length > 0 && html`<h2>Entregue em ${mesCurto(mes)}</h2>${lista(entregas, hoje)}
      ${r.ofertas > 0 && html`<p class="nota">Ofertas somam ${real(r.ofertas)}, fora do dízimo.</p>`}`}
    <h2>De onde vem a conta</h2>
    <div class="ajuste"><span>Porcentagem</span><span class="passo"><button data-a="porcento" data-n="-1" aria-label="Diminuir">−</button><b>${dados.config.dizimo}%</b><button data-a="porcento" data-n="1" aria-label="Aumentar">+</button></span></div>
    ${entradas.length ? entradas.map(o => html`<button class="ajuste" role="switch" aria-checked="${o.dizimo}" data-a="contaDizimo" data-id="${o.id}">
      <span>${o.nome}<small>${real(o.valor)}${!o.feito && ', ainda vai cair'}</small></span><i class="chave"></i></button>`)
      : html`<p class="nota">Quando anotar um dinheiro que entra em ${mesCurto(mes)}, ele aparece aqui.</p>`}`;
}

// --- Planilha --------------------------------------------------------------------------

export function planilha({ dados, estado }) {
  const r = resumo(dados, estado.mes), cats = porCategoria(r.lista), maior = cats[0]?.valor;
  return html`<button class="volta" data-a="ver" data-v="inicio">‹ Início</button>${trocaMes('Planilha', estado.mes)}
    <table><thead><tr><th>Dia</th><th>O que é</th><th class="v">Entra</th><th class="v">Sai</th></tr></thead>
      <tbody>${r.lista.map(o => html`<tr data-a="editar" data-id="${o.id}" data-mes="${o.mes}"><td>${Number(o.data.slice(8))}</td>
        <td><button>${o.nome}${o.parcela && ` ${o.parcela}/${o.vezes}`}</button><small>${o.feito ? (entrada(o) ? 'recebido' : 'pago') : 'em aberto'}</small></td>
        <td class="v">${entrada(o) && numero(o.valor)}</td><td class="v">${!entrada(o) && numero(o.valor)}</td></tr>`)}
        ${r.dizimo.falta > 0 && html`<tr><td></td><td>Dízimo que falta<small>em aberto</small></td><td></td><td class="v">${numero(r.dizimo.falta)}</td></tr>`}</tbody>
      <tfoot><tr><td></td><th>Total</th><td class="v">${numero(r.receber)}</td><td class="v">${numero(r.pagar)}</td></tr></tfoot></table>
    <p class="fecha">${r.sobra < 0 ? 'Vai faltar' : 'Vai sobrar'}<b>${brl(Math.abs(r.sobra))}</b></p>
    ${estado.baixar && r.lista.length > 0 && html`<button class="segundo" data-a="baixar">Baixar planilha</button>`}
    ${cats.length > 0 && html`<h2>Para onde foi</h2><ul class="cats">${cats.map(c => html`<li><span>${c.nome}</span><b>${real(c.valor)}</b>
      <span class="trilho"><i style="width:${100 * c.valor / maior}%"></i></span></li>`)}</ul>`}`;
}

// --- Ajustes ---------------------------------------------------------------------------

export function ajustes({ dados, hoje, estado }) {
  const c = dados.config, fila = avisos(dados, hoje).slice(0, 5);
  return html`<button class="volta" data-a="ver" data-v="inicio">‹ Início</button><h1>Ajustes</h1>
    <label class="campo">Seu nome<input id="aj-nome" data-c="nome" value="${c.nome}" autocomplete="given-name" maxlength="30"></label>
    <h2>Aviso de vencimento</h2>
    <p class="nota">Vale para todas as contas. Em cada conta dá para escolher diferente.</p>
    ${[['dia', 'No dia que vence'], ['vespera', 'Um dia antes']].map(([k, t]) => html`<button class="ajuste" role="switch" aria-checked="${c.aviso[k]}" data-a="avisoPadrao" data-v="${k}"><span>${t}</span><i class="chave"></i></button>`)}
    <label class="ajuste"><span>Horário</span><input id="aj-hora" type="time" data-c="hora" value="${c.aviso.hora}"></label>
    ${fila.length > 0 && html`<h3>Próximos avisos</h3><ul class="fila">${fila.map(a => html`<li><span>${inicial(a.quando === hoje ? 'hoje' : diaPorExtenso(a.quando))}, ${a.hora}</span><b>${a.texto}, ${real(a.valor)}</b></li>`)}</ul>`}
    <p class="exemplo">Nesta versão de teste os avisos aparecem aqui, mas ainda não chegam no celular.</p>
    <h2>Aparência</h2>${escolha('tema', c.tema, [['auto', 'Automático'], ['claro', 'Claro'], ['escuro', 'Escuro']])}
    <h2>Dados</h2><p class="nota">Nesta versão de teste, o que você anota fica só neste aparelho.</p>
    <button class="${estado.certeza ? 'perigo' : 'segundo'}" data-a="certeza">${estado.certeza ? 'Toque de novo para apagar tudo' : 'Apagar tudo e começar do zero'}</button>`;
}

const svg = d => html`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICONES = {
  ajustes: svg(html`<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>`),
};
