// Importação de extratos, com conferência antes de gravar.
import { app } from '../app.js';
import { brl, diaMes, mesAtual, nomeMes, somarMeses } from '../formato.js';
import { html, opcoes } from '../html.js';
import { adivinharBanco, ArquivoInvalido, decodificar, gravar, lerTexto, preparar, sinaisInvertidos } from '../importador.js';
import { lerPdf } from '../leitorPdf.js';

/** Refaz a lista de conferência depois de escolher o arquivo ou mudar uma opção. */
function conferir() {
  const { leitura, banco, conta, mesFatura, inverter } = app.estado;
  const prontas = preparar(app.dados, leitura.transacoes.map(t => ({ ...t, banco, conta,
    competencia: conta === 'cartao' ? mesFatura : '',
    valor: conta === 'cartao' && inverter ? -t.valor : t.valor })));
  for (const t of prontas) t.marcada = t.situacao === 'nova';
  app.estado.prontas = prontas;
  app.desenhar();
}

const escolhidas = () => app.estado.prontas.filter(t => t.marcada);

const rodape = () => {
  const n = escolhidas().length;
  return html`<button class="principal" data-acao="gravar" ${n ? '' : html`disabled`}>Importar ${n} ${n === 1 ? 'transação' : 'transações'}</button>`;
};

const inicio = () => html`<h1>Importar extrato</h1>
  <p>Escolha o extrato da conta ou a fatura do cartão. O arquivo é lido aqui no celular e não é enviado para lugar nenhum.</p>
  <label class="principal arquivo">Escolher arquivo<input type="file" data-muda="arquivo"></label>
  <p class="nota">Aceita OFX e CSV do Inter e do Nubank, e o PDF do Inter. Se puder escolher, prefira OFX.</p>
  <section class="chamada"><h2>Cansou de importar?</h2><p>Conecte o Inter e o Nubank, e as transações chegam sozinhas.</p>
    <button data-acao="menu" data-tela="bancos">${app.dados.conexao ? 'Ver bancos conectados' : 'Conectar bancos'}</button></section>
  <section><h2>Como baixar no Inter</h2>
    <ol><li>No app do Inter, abra o <strong>extrato</strong> da conta.</li>
      <li>Escolha o período. Três meses é um bom começo.</li>
      <li>Procure <strong>exportar</strong> ou <strong>compartilhar</strong> e salve em Arquivos. Se for por e-mail, salve o anexo.</li>
      <li>Para detalhar o cartão, faça o mesmo na <strong>fatura</strong>.</li></ol>
    <h2>Como baixar no Nubank</h2>
    <ol><li>No app do Nubank, abra a <strong>conta</strong> e peça o <strong>extrato</strong> do mês.</li>
      <li>Ele chega por e-mail. Salve o anexo OFX ou CSV em Arquivos.</li>
      <li>Para o cartão, abra a <strong>fatura</strong> fechada e exporte em CSV.</li></ol>
    <p class="nota">Os menus dos bancos mudam de vez em quando. Pode repetir períodos sem medo: o que já entrou não entra de novo.</p></section>`;

function conferencia({ dados, estado }) {
  const { prontas, leitura, banco, conta, mesFatura, inverter, arquivo } = estado;
  const pendentes = prontas.map((t, i) => ({ t, i })).filter(({ t }) => t.situacao !== 'importada');
  const duvidosas = pendentes.filter(({ t }) => t.situacao === 'duvidosa').length;
  const meses = Array.from({ length: 27 }, (_, n) => somarMeses(mesAtual(), 2 - n));
  const compras = -prontas.filter(t => t.valor < 0).reduce((s, t) => s + t.valor, 0);
  const nomes = dados.categorias.map(c => c.nome);
  return html`<h1>Confira antes de importar</h1><p class="nota">${arquivo}</p>
    <fieldset class="escolha"><legend>Banco</legend>
      ${['Inter', 'Nubank'].map(nome => html`
        <label><input type="radio" name="banco" value="${nome}" data-muda="banco" ${banco === nome ? html`checked` : ''}>${nome}</label>`)}</fieldset>
    <fieldset class="escolha"><legend>Este arquivo é</legend>
      ${[['conta', 'Extrato da conta'], ['cartao', 'Fatura do cartão']].map(([valor, nome]) => html`
        <label><input type="radio" name="conta" value="${valor}" data-muda="conta" ${conta === valor ? html`checked` : ''}>${nome}</label>`)}</fieldset>
    ${conta === 'cartao' && html`<label>Mês em que a fatura vence<select data-muda="mesFatura">
        ${meses.map(m => html`<option value="${m}" ${m === mesFatura ? html`selected` : ''}>${nomeMes(m)}</option>`)}</select></label>
      <label class="marcar"><input type="checkbox" data-muda="inverter" ${inverter ? html`checked` : ''}>As compras estão com valor positivo no arquivo</label>
      <p>Soma das compras: <strong>${brl(compras)}</strong>. Confira com o total da fatura.</p>`}
    <p><strong>${pendentes.length - duvidosas}</strong> novas${duvidosas > 0 && html`, <strong>${duvidosas}</strong> possíveis duplicadas`}
      e <strong>${prontas.length - pendentes.length}</strong> já importadas.</p>
    ${duvidosas > 0 && html`<p class="faixa">As possíveis duplicadas têm a mesma data e o mesmo valor de algo já gravado. Marque só as que forem outra compra.</p>`}
    ${leitura.ignoradas.length > 0 && html`<details><summary>${leitura.ignoradas.length} linhas não foram lidas</summary>
      <pre>${leitura.ignoradas.join('\n')}</pre></details>`}
    ${!pendentes.length && html`<p class="faixa">Tudo deste arquivo já está no app. Não há nada novo para importar.</p>`}
    <ul class="lista conferencia">${pendentes.map(({ t, i }) => html`<li>
      <label class="marcar"><input type="checkbox" data-muda="marcar" data-i="${i}" ${t.marcada ? html`checked` : ''}>
        <span><strong>${t.descricao}</strong><small>${diaMes(t.data)}${t.situacao === 'duvidosa' ? ', possível duplicada' : ''}</small></span></label>
      <span class="${t.valor > 0 ? 'entrada-dinheiro' : ''}">${t.valor > 0 ? '+' : ''}${brl(t.valor)}</span>
      <select data-muda="categoria" data-i="${i}" aria-label="Categoria de ${t.descricao}">${opcoes(nomes, t.categoria)}</select></li>`)}</ul>
    <div class="botoes fixos"><span id="rodape">${rodape()}</span><button data-acao="menu" data-tela="importar">Cancelar</button></div>`;
}

export default {
  desenhar: app => app.estado.prontas ? conferencia(app) : inicio(),
  acoes: {
    async gravar() {
      const { prontas, arquivo, conta, mesFatura } = app.estado;
      const novas = prontas.filter(t => t.marcada);
      const total = gravar(app.dados, novas, arquivo);
      app.mes = conta === 'cartao' ? mesFatura : novas.map(t => t.competencia).sort().at(-1);
      app.tela = 'mes';
      app.estado = {};
      await app.salvar(`${total} transações importadas.`);
      scrollTo(0, 0);
    },
  },
  mudancas: {
    async arquivo(campo) {
      const arquivo = campo.files[0];
      if (!arquivo) return;
      if (arquivo.size > 20_000_000) throw new ArquivoInvalido('O arquivo é grande demais para ser um extrato.');
      app.avisar('Lendo o arquivo...');
      const bytes = new Uint8Array(await arquivo.arrayBuffer());
      const pdf = String.fromCharCode(...bytes.slice(0, 5)) === '%PDF-';
      const texto = pdf ? '' : decodificar(bytes);
      const leitura = pdf ? await lerPdf(bytes) : lerTexto(texto);
      app.estado = { leitura, arquivo: arquivo.name, banco: adivinharBanco(arquivo.name, texto), conta: leitura.conta,
        mesFatura: leitura.mesFatura ?? mesAtual(), inverter: sinaisInvertidos(leitura.transacoes) };
      conferir();
      app.avisar(`${leitura.transacoes.length} transações encontradas.`);
    },
    banco(campo) { app.estado.banco = campo.value; conferir(); },
    conta(campo) { app.estado.conta = campo.value; conferir(); },
    mesFatura(campo) { app.estado.mesFatura = campo.value; conferir(); },
    inverter(campo) { app.estado.inverter = campo.checked; conferir(); },
    marcar(campo) {
      app.estado.prontas[campo.dataset.i].marcada = campo.checked;
      document.getElementById('rodape').innerHTML = rodape();
    },
    categoria(campo) {
      // Escolhida à mão: as regras não mexem mais nesta transação.
      Object.assign(app.estado.prontas[campo.dataset.i], { categoria: campo.value, manual: true });
    },
  },
};
