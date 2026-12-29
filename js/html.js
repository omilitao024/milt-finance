// Monta HTML com segurança: html`<b>${texto}</b>` escapa tudo que é inserido, então a descrição
// de uma transação nunca vira código. Só o que já saiu de html`` entra sem escapar.
class Pronto {
  constructor(texto) { this.texto = texto; }
  toString() { return this.texto; }
}
const TROCAS = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function inserir(v) {
  if (v instanceof Pronto) return v.texto;
  if (Array.isArray(v)) return v.map(inserir).join('');
  if (v === null || v === undefined || v === false) return '';
  return String(v).replace(/[&<>"']/g, c => TROCAS[c]);
}

export const html = (partes, ...valores) =>
  new Pronto(partes.reduce((saida, parte, i) => saida + inserir(valores[i - 1]) + parte));

/** Ícones da identidade visual da milt (pasta marca/). */
export const icone = nome => html`<i class="icone" style="--forma:url(marca/${nome}.svg)" aria-hidden="true"></i>`;

export const opcoes = (lista, escolhida) =>
  lista.map(o => html`<option ${o === escolhida ? html`selected` : ''}>${o}</option>`);
