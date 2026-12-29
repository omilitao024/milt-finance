// Simulação: quanto sobra se o aluguel mudar.
import { app } from '../app.js';
import { baseSimulacao, sobraComAluguel } from '../calculos.js';
import { brl, lerValor, mesAtual, nomeMes, paraCampo } from '../formato.js';
import { html } from '../html.js';

function cenario(nome, base, aluguel) {
  const sobra = sobraComAluguel(base, aluguel);
  const diferenca = base.aluguel ? base.aluguel - aluguel : 0;
  const largura = v => `width:${Math.max(0, Math.min(100, 100 * v / Math.max(base.renda, base.renda - sobra)))}%`;
  return html`<li><span><strong>${nome}</strong>${diferenca !== 0 && html`<small>${brl(Math.abs(diferenca))} ${diferenca > 0 ? 'a mais' : 'a menos'} por mês</small>`}</span>
    <span class="${sobra < 0 ? 'ruim' : ''}">${sobra < 0 ? 'Faltam' : 'Sobram'}<strong>${brl(Math.abs(sobra))}</strong></span>
    <span class="divisao" aria-hidden="true"><i class="fixo" style="${largura(aluguel)}"></i><i class="variavel" style="${largura(base.renda - sobra - aluguel)}"></i></span></li>`;
}

function cenarios() {
  const base = { ...baseSimulacao(app.dados), variaveis: app.estado.variaveis };
  return html`<ul class="lista cenarios">
    ${base.aluguel > 0 && cenario(`Hoje, ${brl(base.aluguel)}`, base, base.aluguel)}
    ${cenario('Aluguel de R$ 700', base, 70000)}${cenario('Aluguel de R$ 900', base, 90000)}
    ${cenario(`Aluguel de ${brl(app.estado.outro)}`, base, app.estado.outro)}</ul>`;
}
const atualizar = () => { document.getElementById('cenarios').innerHTML = cenarios(); };

export default {
  desenhar({ dados, estado }) {
    const base = baseSimulacao(dados);
    estado.variaveis ??= Math.max(0, base.variaveis);
    estado.outro ??= base.aluguel || 80000;
    const soMesAtual = base.meses[0] === mesAtual();
    return html`<h1>Simular aluguel</h1>
      <div id="cenarios">${cenarios()}</div>
      <p class="nota"><span class="cor fixo"></span>Aluguel <span class="cor variavel"></span>Outros gastos <span class="cor sobra"></span>Sobra</p>
      <label>Testar outro valor<input type="range" min="0" max="${Math.max(200000, dados.config.renda)}" step="1000" value="${estado.outro}" data-digita="outro"></label>
      <label>Gastos variáveis por mês<input inputmode="decimal" value="${paraCampo(estado.variaveis)}" placeholder="0,00" data-digita="variaveis"></label>
      ${!base.meses.length ? html`<p class="faixa">Você ainda não importou transações. Digite acima uma estimativa dos gastos variáveis.</p>`
        : soMesAtual ? html`<p class="faixa">Só há transações deste mês, que ainda não acabou. A sobra real tende a ser menor. Importe meses anteriores ou ajuste o valor acima.</p>`
        : html`<p class="nota">Variáveis: média de ${base.meses.map(nomeMes).join(', ')}.</p>`}
      <p class="nota">Outras contas fixas: ${brl(base.outrasFixas)}, pelo valor cadastrado ou, na falta dele, pela média do que foi gasto.</p>`;
  },
  mudancas: {
    outro(campo) { app.estado.outro = Number(campo.value); atualizar(); },
    variaveis(campo) { app.estado.variaveis = lerValor(campo.value) ?? 0; atualizar(); },
  },
};
