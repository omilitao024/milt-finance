// Escolhe a categoria de cada transação a partir das regras editáveis.
//
// - "uber" casa com a palavra inteira ("UBER *TRIP"), sem ligar para acento ou maiúscula.
// - "supermerc*" casa com qualquer palavra que COMECE assim ("SUPERMERCADOS XYZ").
// - Se várias regras casarem, vence a de texto mais longo ("uber eats" ganha de "uber").
import { normalizar } from './formato.js';
import { OUTROS, RENDA, TRANSFERENCIAS } from './modelo.js';

const ESTORNO = /estorno|devolucao|reembolso/;

/** Normaliza o texto da regra, preservando o * do final. */
export function limparRegra(texto) {
  const base = normalizar(texto);
  return base && texto.trim().endsWith('*') ? `${base}*` : base;
}

const casa = (regra, descricao) => regra.endsWith('*')
  ? ` ${descricao} `.includes(` ${regra.slice(0, -1)}`)
  : ` ${descricao} `.includes(` ${regra} `);

export function categorizar(dados, { descricao, valor, conta }) {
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

/** Cria ou substitui uma regra. Devolve false se o texto for vazio. */
export function salvarRegra(dados, textoDigitado, categoria) {
  const texto = limparRegra(textoDigitado);
  if (!texto) return false;
  dados.regras = dados.regras.filter(r => r.texto !== texto);
  dados.regras.push({ texto, categoria });
  return true;
}
