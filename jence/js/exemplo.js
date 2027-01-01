// Dados vazios e dados de exemplo (com datas em volta de hoje, para a tela sempre ter o que mostrar).
import { somarDias } from './formato.js';

export const vazio = () => ({ v: 1, exemplo: false, itens: [],
  config: { nome: '', dizimo: 10, tema: 'auto', aviso: { dia: true, vespera: true, hora: '09:00' } } });

export function exemplo(hoje) {
  const mes = hoje.slice(0, 7), dia1 = `${mes}-01`;
  const item = (tipo, nome, cat, reais, data, mais = {}) => ({ tipo, nome, cat, valor: reais * 100, data,
    repete: 'nao', vezes: null, pagas: 0, dizimo: tipo === 'entrada', aviso: null, feitos: {}, ajustes: {}, fim: null, ...mais });
  const pago = { repete: 'mes', feitos: { [mes]: dia1 } };
  const itens = [
    item('entrada', 'Salário', 'Salário', 2000, dia1, pago),
    item('entrada', 'Trabalho extra', 'Extra', 1500, somarDias(hoje, 9)),
    item('saida', 'Aluguel', 'Casa', 650, dia1, pago),
    item('saida', 'Água', 'Casa', 90, dia1, pago),
    item('saida', 'Celular', 'Casa', 60, dia1, pago),
    item('saida', 'Gás', 'Casa', 100, dia1, pago),
    item('saida', 'Luz', 'Casa', 180, hoje, { repete: 'mes' }),
    item('saida', 'Internet', 'Casa', 100, somarDias(hoje, 3), { repete: 'mes' }),
    item('saida', 'Mercado', 'Mercado', 400, somarDias(hoje, 5)),
    item('saida', 'Geladeira', 'Casa', 210, somarDias(hoje, 8), { repete: 'parcelas', vezes: 10, pagas: 4 }),
    item('saida', 'Óculos', 'Saúde', 120, somarDias(hoje, 12), { repete: 'parcelas', vezes: 6, pagas: 2 }),
    item('dizimo', 'Dízimo', null, 200, hoje, { feitos: { [mes]: hoje } }),
  ].map((i, k) => ({ id: k + 1, ...i }));
  const d = vazio();
  return { ...d, exemplo: true, itens, config: d.config };
}
