import { readFileSync } from 'node:fs';
import { decodificar, gravar, lerTexto, preparar } from '../js/importador.js';
import { novosDados } from '../js/modelo.js';

export const exemplo = nome => lerTexto(decodificar(readFileSync(new URL(`../exemplos/${nome}`, import.meta.url))));

/** Dados novos com uma função lancar() que grava pelo caminho real do app. */
export function preparado() {
  const dados = novosDados();
  const lancar = (data, descricao, valor, conta = 'conta', competencia = '') =>
    gravar(dados, preparar(dados, [{ data, descricao, valor, conta, competencia }]), 'teste');
  return { dados, lancar };
}
