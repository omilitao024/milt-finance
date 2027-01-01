// Aparência, renda, limites, regras, cópia de segurança e importações.
import { app } from '../app.js';
import { reaplicar, salvarRegra } from '../categorizador.js';
import * as cofre from '../cofre.js';
import { brl, dataCompleta, hoje, lerValor, paraCampo } from '../formato.js';
import { html, opcoes } from '../html.js';
import { desfazerLote, lotesDeArquivo } from '../importador.js';
import { atualizarDados, ESSENCIAIS, OUTROS } from '../modelo.js';
import { campoValor, valorDigitado } from './contas.js';
import { lerCopia, restaurarCopia } from './entrada.js';

const TEMAS = [['auto', 'Automático'], ['claro', 'Claro'], ['escuro', 'Escuro']];
const despesas = () => app.dados.categorias.filter(c => c.tipo === 'despesa');
const nomes = () => app.dados.categorias.map(c => c.nome);

function abrirRegras() {
  const grupos = nomes().map(n => [n, app.dados.regras.filter(r => r.categoria === n)]).filter(([, r]) => r.length);
  app.abrirFolha('Regras', html`<p>Quando a descrição tem o texto, a transação entra na categoria. Termine com * para aceitar qualquer final, como supermerc*. Se várias servirem, vale a mais longa.</p>
    <form data-form="regra"><div class="lado"><label>Texto<input name="texto" autocomplete="off" required></label>
      <label>Categoria<select name="categoria">${opcoes(nomes())}</select></label></div>
      <button class="principal" type="submit">Adicionar regra</button></form>
    ${grupos.map(([nome, regras]) => html`<h3>${nome}</h3><p class="etiquetas">${regras.map(r => html`
      <button data-acao="apagarRegra" data-texto="${r.texto}" aria-label="Apagar regra ${r.texto}">${r.texto} ×</button>`)}</p>`)}`);
}

export default {
  desenhar: ({ dados }) => html`<h1>Ajustes</h1>
    <section><h2>Aparência</h2><fieldset class="escolha"><legend class="oculto">Tema</legend>
      ${TEMAS.map(([valor, nome]) => html`<label><input type="radio" name="tema" value="${valor}" data-muda="tema"
        ${window.tema.ler() === valor ? html`checked` : ''}>${nome}</label>`)}</fieldset></section>

    <section><h2>Bancos</h2><p>${dados.conexao ? 'Conectados pelo Open Finance.' : 'Receba as transações do Inter e do Nubank sem importar arquivos.'}</p>
      <button data-acao="menu" data-tela="bancos">${dados.conexao ? 'Ver bancos conectados' : 'Conectar bancos'}</button></section>

    <section><h2>Renda e cartão</h2><form data-form="geral"><div class="lado">${campoValor('renda', 'Renda mensal', dados.config.renda)}
      <label>Dia em que a fatura vence<input name="vencimento" type="number" inputmode="numeric" min="1" max="31" value="${dados.config.vencimento}" required></label></div>
      <button type="submit">Salvar</button></form></section>

    <section><h2>Categorias e limites</h2><p>Toque para definir o limite do mês. O alerta aparece a partir de 80%.</p>
      <ul class="lista">${despesas().map(c => html`<li><button data-acao="categoria" data-nome="${c.nome}">
        <span><strong>${c.nome}</strong><small>${c.fixa ? 'gasto fixo' : 'gasto variável'}</small></span>
        <span class="${c.limite ? '' : 'link'}">${c.limite ? brl(c.limite) : 'Definir limite'}</span></button></li>`)}</ul>
      <button data-acao="categoria">Nova categoria</button><button data-acao="regras">Regras automáticas</button></section>

    <section><h2>Cópia de segurança</h2>
      <p>Seus dados existem só neste celular. Guarde uma cópia fora dele, para não perder tudo se trocar ou perder o aparelho. Ela é criptografada e abre com a sua senha.</p>
      <p class="nota">${dados.config.ultimaCopia ? `Última cópia em ${dataCompleta(dados.config.ultimaCopia)}.` : 'Você ainda não salvou nenhuma cópia.'}</p>
      <button class="principal" data-acao="copiar">Salvar cópia</button>
      <label class="arquivo botao">Restaurar uma cópia<input type="file" data-muda="copia"></label></section>

    ${lotesDeArquivo(dados).length > 0 && html`<section><h2>Importações</h2><ul class="lista">${lotesDeArquivo(dados).reverse().map(l => html`
      <li><button data-acao="desfazer" data-id="${l.id}"><span><strong>${l.origem}</strong><small>${dataCompleta(l.data)},
        ${dados.transacoes.filter(t => t.lote === l.id).length} transações</small></span><span class="link">Desfazer</span></button></li>`)}</ul></section>`}

    <section><button data-acao="bloquear">Bloquear agora</button></section>`,

  acoes: {
    regras: abrirRegras,
    bloquear: () => location.reload(), // a senha e os dados só existem na memória
    categoria({ nome }) {
      const c = app.dados.categorias.find(c => c.nome === nome);
      app.estado.categoria = nome;
      app.abrirFolha(nome ?? 'Nova categoria', html`<form data-form="categoria">
        ${!c && html`<label>Nome<input name="nome" autocomplete="off" maxlength="30" required></label>`}
        <label>Limite por mês (vazio para não ter)<input name="limite" inputmode="decimal" placeholder="sem limite" value="${paraCampo(c?.limite)}"></label>
        <label class="marcar"><input type="checkbox" name="fixa" ${c?.fixa ? html`checked` : ''}>É um gasto fixo</label>
        <button class="principal" type="submit">Salvar</button>
        ${c && !ESSENCIAIS.includes(nome) && html`<button type="button" class="perigo" data-acao="apagarCategoria">Apagar categoria</button>`}</form>`);
    },
    apagarCategoria() {
      const nome = app.estado.categoria, { dados } = app;
      if (dados.contas.some(c => c.categoria === nome)) throw new Error('Há uma conta fixa nesta categoria. Mude-a primeiro.');
      app.confirmar(`Apagar ${nome}?`, 'As transações dela vão para Outros, e as regras dela são apagadas.', 'Apagar', () => {
        dados.categorias = dados.categorias.filter(c => c.nome !== nome);
        dados.regras = dados.regras.filter(r => r.categoria !== nome);
        for (const t of dados.transacoes) if (t.categoria === nome) t.categoria = OUTROS;
        return app.salvar('Categoria apagada.');
      });
    },
    async apagarRegra({ texto }) {
      app.dados.regras = app.dados.regras.filter(r => r.texto !== texto);
      reaplicar(app.dados);
      await app.salvar('Regra apagada.');
      abrirRegras();
    },
    desfazer({ id }) {
      app.confirmar('Desfazer importação?', 'Todas as transações deste arquivo serão apagadas do app.', 'Desfazer', () => {
        desfazerLote(app.dados, Number(id));
        return app.salvar('Importação desfeita.');
      });
    },
    async copiar() {
      const texto = JSON.stringify(await cofre.lerRegistro());
      // .txt porque é o tipo que todo celular aceita compartilhar; o conteúdo é cifrado.
      const arquivo = new File([texto], `milt-finance-${hoje()}.txt`, { type: 'text/plain' });
      if (navigator.canShare?.({ files: [arquivo] })) {
        try { await navigator.share({ files: [arquivo] }); }
        catch (erro) { if (erro.name === 'AbortError') return; throw erro; } // você desistiu
      } else {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(arquivo);
        link.download = arquivo.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
      }
      app.dados.config.ultimaCopia = hoje();
      await app.salvar('Cópia pronta. Guarde fora do celular.');
    },
  },
  formularios: {
    async geral({ renda, vencimento }) {
      Object.assign(app.dados.config, { renda: valorDigitado(renda), vencimento: Number(vencimento) });
      await app.salvar('Salvo.');
    },
    async categoria({ nome, limite, fixa }) {
      const valor = limite.trim() ? lerValor(limite) : null;
      if (limite.trim() && !(valor > 0)) throw new Error('Digite um limite como 300 ou deixe vazio.');
      let c = app.dados.categorias.find(c => c.nome === app.estado.categoria);
      if (!c) {
        nome = nome.trim();
        if (!nome || nomes().some(n => n.toLowerCase() === nome.toLowerCase())) throw new Error('Use um nome que ainda não exista.');
        c = { nome, tipo: 'despesa' };
        app.dados.categorias.push(c);
      }
      Object.assign(c, { limite: valor, fixa: Boolean(fixa) });
      await app.salvar('Categoria salva.');
    },
    async regra({ texto, categoria }) {
      if (!salvarRegra(app.dados, texto, categoria)) throw new Error('Escreva o texto da regra.');
      const mudaram = reaplicar(app.dados);
      await app.salvar(`Regra criada. ${mudaram} transações mudaram.`);
      abrirRegras();
    },
    async restaurar({ senha }) {
      app.dados = atualizarDados(await restaurarCopia(app.estado.registro, senha)
        .catch(erro => { throw erro instanceof cofre.SenhaIncorreta ? new Error('Senha incorreta.') : erro; }));
      app.fecharFolha();
      app.ir('mes');
      app.avisar('Cópia restaurada.');
    },
  },
  mudancas: {
    tema: campo => window.tema.aplicar(campo.value),
    async copia(campo) {
      if (!campo.files[0]) return;
      app.estado.registro = await lerCopia(campo.files[0]);
      campo.value = '';
      app.abrirFolha('Restaurar cópia', html`<p>Tudo o que está no app agora será trocado pelo conteúdo da cópia.</p>
        <form data-form="restaurar"><label>Senha da cópia<input type="password" name="senha" autocomplete="current-password" required></label>
        <button class="perigo" type="submit">Trocar pelos dados da cópia</button></form>`);
    },
  },
};
