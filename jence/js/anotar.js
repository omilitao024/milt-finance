// A folha de anotar e mudar. O que está sendo digitado fica em f (o rascunho) até salvar.
import { marcar, mudarDaqui, mudarSoEste, ocorrencia, proximoId } from './calculos.js';
import { brl, hoje, inicial, lerValor, mesCurto, paraCampo, somarMeses } from './formato.js';
import { html } from './html.js';

const CATEGORIAS = { saida: ['Casa', 'Mercado', 'Saúde', 'Transporte', 'Cartão', 'Roupas', 'Lazer', 'Outros'],
  entrada: ['Salário', 'Extra', 'Outros'] };

export const novo = (dados, mais = {}) => ({ tipo: 'saida', valor: '', nome: '', cat: '', repete: 'nao', vezes: '', pagas: '',
  feito: true, data: hoje(), dizimo: true, aviso: { dia: dados.config.aviso.dia, vespera: dados.config.aviso.vespera }, ...mais });

export function deItem(dados, id, mes) {
  const i = dados.itens.find(x => x.id === id), o = ocorrencia(i, mes);
  return { id, mes, tipo: i.tipo, valor: paraCampo(o.valor), nome: i.nome, cat: i.cat ?? '', repete: i.repete,
    vezes: String(i.vezes ?? ''), pagas: String(i.pagas || ''), feito: Boolean(o.feito), data: o.data, dizimo: i.dizimo,
    aviso: { ...(i.aviso ?? { dia: dados.config.aviso.dia, vespera: dados.config.aviso.vespera }) }, original: o.data };
}

const grupo = (campo, atual, ops, rotulo) => html`<div class="escolha" role="group" aria-label="${rotulo}">${ops.map(([v, t]) =>
  html`<button type="button" id="f-${campo}-${v}" data-a="f" data-c="${campo}" data-v="${v}" aria-pressed="${String(atual) === v}">${t}</button>`)}</div>`;

/** Frase que resume as parcelas; muda enquanto ela digita. */
export function contaParcelas(f) {
  const v = lerValor(f.valor), n = Number(f.vezes), k = Number(f.pagas || 0);
  if (!v || !Number.isInteger(n) || n < 2 || !(k >= 0 && k < n)) return '';
  return `${n} vezes de ${brl(v)}, total de ${brl(v * n)}. Última em ${mesCurto(somarMeses(f.data.slice(0, 7), n - k - 1))}.`;
}

export function folha(f) {
  const sai = f.tipo === 'saida', igreja = ['dizimo', 'oferta'].includes(f.tipo), muda = Boolean(f.id);
  const parcelas = f.repete === 'parcelas', fixo = muda && f.repete !== 'nao', mes = f.mes && mesCurto(f.mes);
  const titulo = f.tipo === 'dizimo' ? 'Dízimo entregue' : f.tipo === 'oferta' ? 'Oferta' : muda ? f.nome : 'Anotar';
  return html`<form id="anotar" novalidate><header><h2>${titulo}</h2><button type="button" class="redondo" data-a="fechar" aria-label="Fechar">×</button></header>
    ${!muda && !igreja && grupo('tipo', f.tipo, [['saida', 'Conta ou gasto'], ['entrada', 'Dinheiro que entra']], 'Tipo')}
    <label class="valor">${parcelas ? 'Valor de cada parcela' : 'Valor'}<span>R$<input id="f-valor" data-f="valor" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${f.valor}"></span></label>
    ${!igreja && html`<label class="campo">O que é?<input id="f-nome" data-f="nome" autocomplete="off" maxlength="40" placeholder="${sai ? 'Luz, mercado, farmácia' : 'Salário, venda, presente'}" value="${f.nome}"></label>
    <div class="chips" role="group" aria-label="Categoria">${CATEGORIAS[f.tipo].map(c => html`<button type="button" id="f-cat-${c}" data-a="f" data-c="cat" data-v="${c}" aria-pressed="${f.cat === c}">${c}</button>`)}</div>
    ${!fixo && grupo('repete', f.repete, [['nao', 'Uma vez'], ['mes', 'Todo mês'], ...(sai ? [['parcelas', 'Parcelado']] : [])], 'Repete')}
    ${parcelas && html`<div class="lado"><label class="campo">Em quantas vezes?<input id="f-vezes" data-f="vezes" inputmode="numeric" autocomplete="off" placeholder="10" value="${f.vezes}"></label>
      <label class="campo">Quantas já pagou?<input id="f-pagas" data-f="pagas" inputmode="numeric" autocomplete="off" placeholder="0" value="${f.pagas}"></label></div>
      <p class="nota" id="conta-parcelas" aria-live="polite">${contaParcelas(f)}</p>`}
    ${(!parcelas || muda) && grupo('feito', f.feito, sai ? [['true', 'Já paguei'], ['false', 'Ainda vou pagar']] : [['true', 'Já recebi'], ['false', 'Ainda vou receber']], 'Situação')}`}
    <label class="campo">${igreja ? 'Dia' : parcelas && !muda ? 'Próxima parcela vence em' : f.repete !== 'nao' || !f.feito ? (sai ? 'Vence em' : 'Cai em') : sai ? 'Paguei em' : 'Recebi em'}
      <input id="f-data" type="date" data-f="data" value="${f.data}"></label>
    ${sai && (!f.feito || f.repete !== 'nao') && html`<p class="rotulo">Me avisar</p><div class="chips" role="group" aria-label="Me avisar">
      ${[['vespera', 'Um dia antes'], ['dia', 'No dia']].map(([k, t]) => html`<button type="button" id="f-aviso-${k}" data-a="fAviso" data-v="${k}" aria-pressed="${f.aviso[k]}">${t}</button>`)}</div>`}
    ${f.tipo === 'entrada' && html`<button type="button" id="f-dizimo" class="ajuste" role="switch" aria-checked="${f.dizimo}" data-a="fDizimo"><span>Separar dízimo deste valor</span><i class="chave"></i></button>`}
    <p class="erro" id="erro" role="alert"></p>
    ${fixo ? html`<button class="principal" type="submit" value="daqui">${parcelas ? 'Salvar em todas as parcelas' : `Salvar de ${mes} em diante`}</button>
      <button class="segundo" type="submit" value="este">Salvar só em ${mes}</button>` : html`<button class="principal" type="submit">Salvar</button>`}
    ${muda && html`<details><summary>Apagar</summary>${f.repete === 'mes' ? html`
        <button type="button" class="segundo" data-a="apagar" data-v="este">Apagar só ${mes}</button>
        <button type="button" class="segundo" data-a="apagar" data-v="daqui">Parar de ${mes} em diante</button>
        <button type="button" class="perigo" data-a="apagar" data-v="tudo">Apagar todos os meses</button>`
      : html`<button type="button" class="perigo" data-a="apagar" data-v="tudo">${parcelas ? 'Apagar a compra toda' : `Apagar ${f.nome || 'este item'}`}</button>`}</details>`}
  </form>`;
}

/** Confere e grava nos dados. Devolve a frase de confirmação ou lança {message, campo}. */
export function salvar(dados, f, modo) {
  const erro = (message, campo) => { throw Object.assign(new Error(message), { campo }); };
  const valor = lerValor(f.valor), igreja = ['dizimo', 'oferta'].includes(f.tipo), parcelas = f.repete === 'parcelas';
  if (!valor || valor < 0) erro('Digite o valor, como 80 ou 99,90.', 'valor');
  const nome = f.nome.trim() || (igreja ? (f.tipo === 'dizimo' ? 'Dízimo' : 'Oferta') : f.cat);
  if (!nome) erro('Escreva o que é ou escolha uma categoria.', 'nome');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.data)) erro('Escolha a data.', 'data');
  const vezes = parcelas ? Number(f.vezes) : null, pagas = parcelas ? Number(f.pagas || 0) : 0;
  if (parcelas && !(Number.isInteger(vezes) && vezes >= 2 && vezes <= 420)) erro('Diga em quantas vezes, de 2 para cima.', 'vezes');
  if (parcelas && !(Number.isInteger(pagas) && pagas >= 0 && pagas < vezes)) erro('As já pagas precisam ser menos que o total de parcelas.', 'pagas');

  const p = dados.config.aviso, igual = f.aviso.dia === p.dia && f.aviso.vespera === p.vespera;
  const geral = { nome, cat: igreja ? null : f.cat || 'Outros', dizimo: f.tipo === 'entrada' && f.dizimo, aviso: igual ? null : { ...f.aviso } };
  const mes = f.data.slice(0, 7), feito = igreja || f.feito;

  if (!f.id) {
    const ja = feito && !parcelas;
    dados.itens.push({ id: proximoId(dados), tipo: f.tipo, ...geral, valor, data: f.data, repete: f.repete, vezes, pagas,
      feitos: ja ? { [mes]: f.data } : {}, ajustes: {}, fim: null });
    return `${nome} anotado.`;
  }
  const item = dados.itens.find(i => i.id === f.id);
  if (!item) erro('Este item já foi apagado.');
  if (item.repete === 'nao') {
    Object.assign(item, geral, { valor, data: f.data, repete: f.repete, vezes, pagas, feitos: feito ? { [mes]: f.data } : {}, ajustes: {} });
    return `${nome} salvo.`;
  }
  const pagoEm = feito ? item.feitos?.[f.mes] ?? hoje() : null;
  Object.assign(item, geral);
  let alvo = item;
  if (modo === 'este') mudarSoEste(dados, f.id, f.mes, { valor, data: f.data });
  else {
    // Se ela não mexeu na data, vale o dia original (um vencimento no dia 31 aparece como 28 em fevereiro).
    const dia = f.data === f.original ? item.data.slice(8) : f.data.slice(8);
    if (parcelas) Object.assign(item, { valor, vezes, pagas, data: `${item.data.slice(0, 7)}-${dia}`, ajustes: {} });
    else alvo = mudarDaqui(dados, f.id, f.mes, { valor, data: `${f.mes}-${dia}` });
    delete alvo.ajustes?.[f.mes];
  }
  marcar(dados, alvo.id, f.mes, pagoEm);
  return `${inicial(nome)} salvo.`;
}
