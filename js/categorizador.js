// Escolhe a categoria de cada transação a partir das regras editáveis.
//
// - "uber" casa com a palavra inteira ("UBER *TRIP"), sem ligar para acento ou maiúscula.
// - "supermerc*" casa com qualquer palavra que COMECE assim ("SUPERMERCADOS XYZ").
// - Se várias regras casarem, vence a de texto mais longo ("uber eats" ganha de "uber").
import { normalizar } from './formato.js';
import { CARTAO, OUTROS, RENDA, TRANSFERENCIAS } from './modelo.js';

const ESTORNO = /estorno|devolucao|reembolso/;

/** Normaliza o texto da regra, preservando o * do final. */
export function limparRegra(texto) {
  const base = normalizar(texto);
  return base && texto.trim().endsWith('*') ? `${base}*` : base;
}

const casa = (regra, descricao) => regra.endsWith('*')
  ? ` ${descricao} `.includes(` ${regra.slice(0, -1)}`)
  : ` ${descricao} `.includes(` ${regra} `);

export function categorizar(dados, { descricao, valor, conta, interna }) {
  if (interna) return interna;
  const desc = normalizar(descricao);
  const entrada = valor > 0;
  const estorno = ESTORNO.test(desc);
  const tipoDe = nome => dados.categorias.find(c => c.nome === nome)?.tipo;

  // Dentro da fatura, "pagamento recebido" é o que você pagou no mês anterior.
  if (conta === 'cartao' && entrada && !estorno && /pagamento|pagto/.test(desc)) return TRANSFERENCIAS;

  const ordenadas = [...dados.regras].sort((a, b) => b.texto.length - a.texto.length);
  for (const { texto, categoria } of ordenadas) {
    if (!casa(texto, desc)) continue;
    const tipo = tipoDe(categoria);
    if (!entrada && tipo === 'renda') continue; // uma saída nunca é renda
    // Pix recebido de "João Mercado" não é gasto de mercado; mas um estorno é.
    if (entrada && tipo === 'despesa' && conta === 'conta' && !estorno) continue;
    return categoria;
  }
  return entrada && conta === 'conta' && !estorno ? RENDA : OUTROS;
}

/** Recategoriza tudo que você não escolheu à mão. Devolve quantas mudaram. */
export function reaplicar(dados) {
  let mudaram = 0;
  for (const t of dados.transacoes) {
    if (t.manual) continue;
    const nova = categorizar(dados, t);
    if (nova !== t.categoria) { t.categoria = nova; mudaram++; }
  }
  return mudaram;
}

const dias = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000;

/**
 * Reconhece dinheiro que só andou entre contas suas, para não virar gasto nem renda:
 * - saída da conta com o mesmo valor de um pagamento recebido no cartão: é pagamento de fatura,
 *   e `paga` guarda de qual banco (o Nubank pode ser pago pelo Inter);
 * - Pix ou transferência que sai de um banco e entra no outro: é transferência.
 */
export function reconhecerProprias(dados) {
  for (const t of dados.transacoes) { // refaz os pares do zero
    if (!t.par) continue;
    delete t.par; delete t.paga; delete t.interna;
    if (!t.manual) t.categoria = categorizar(dados, t);
  }
  const livres = dados.transacoes.filter(t => !t.manual && !t.interna && t.conta === 'conta' && t.banco);
  const pagamentos = dados.transacoes.filter(t => t.conta === 'cartao' && t.valor > 0 && t.categoria === TRANSFERENCIAS);
  const ligar = (t, outra, interna) => Object.assign(t, { par: outra.chave, interna, categoria: interna });

  for (const p of pagamentos) {
    const saida = livres.filter(t => !t.par && t.valor === -p.valor && dias(t.data, p.data) <= 3)
      .sort((a, b) => dias(a.data, p.data) - dias(b.data, p.data))[0];
    if (saida) { ligar(saida, p, CARTAO); saida.paga = p.banco; }
  }
  const transferencia = t => !t.par && /\b(pix|transf|transferencia|ted|doc)\b/.test(normalizar(t.descricao));
  for (const saida of livres.filter(t => t.valor < 0 && transferencia(t))) {
    const entrada = livres.find(t => transferencia(t) && t.valor === -saida.valor && t.banco !== saida.banco
      && dias(t.data, saida.data) <= 1);
    if (entrada) { ligar(saida, entrada, TRANSFERENCIAS); ligar(entrada, saida, TRANSFERENCIAS); }
  }
}

/** Cria ou substitui uma regra. Devolve false se o texto for vazio. */
export function salvarRegra(dados, textoDigitado, categoria) {
  const texto = limparRegra(textoDigitado);
  if (!texto) return false;
  dados.regras = dados.regras.filter(r => r.texto !== texto);
  dados.regras.push({ texto, categoria });
  return true;
}
