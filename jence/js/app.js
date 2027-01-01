// Liga tudo: estado, toques, gravação e a folha de anotar.
import * as calc from './calculos.js';
import * as anotar from './anotar.js';
import * as telas from './telas.js';
import { gravar, ler } from './armazem.js';
import { abrirEFechar, fechar } from './bolsa.js';
import { exemplo, vazio } from './exemplo.js';
import { hoje, mesAtual, paraCampo, somarMeses } from './formato.js';
import { html } from './html.js';

const $ = s => document.querySelector(s);
const estado = { tela: 'inicio', mes: mesAtual(), contas: 'pagar', tudo: false, baixar: false };
let dados, f = null, downloads = null, relogio;

// --- Tema ------------------------------------------------------------------------------

const noite = matchMedia('(prefers-color-scheme: dark)');
function tema() {
  const t = dados?.config.tema ?? 'auto', pagina = document.documentElement.dataset.theme;
  const escuro = t === 'auto' ? (pagina ? pagina === 'dark' : noite.matches) : t === 'escuro';
  document.documentElement.dataset.modo = escuro ? 'escuro' : 'claro';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', escuro ? '#2a1836' : '#ffffff');
}
noite.addEventListener('change', tema);
new MutationObserver(tema).observe(document.documentElement, { attributeFilter: ['data-theme'] });

// --- Desenhar e gravar -----------------------------------------------------------------

function desenhar() {
  const ativo = document.activeElement?.closest('#tela [data-a]')?.dataset;
  $('#tela').innerHTML = telas[estado.tela]({ dados, estado, hoje: hoje() });
  const aba = { planilha: 'inicio', ajustes: 'inicio' }[estado.tela] ?? estado.tela;
  document.querySelectorAll('#abas button').forEach(b => b.setAttribute('aria-current', b.dataset.v === aba ? 'page' : 'false'));
  $('#pe .principal').hidden = estado.tela === 'ajustes';
  const svg = $('.bolsa');
  if (svg) fechar(svg);
  // Devolve o foco ao botão tocado, para quem usa teclado ou leitor de tela.
  if (ativo) [...document.querySelectorAll(`#tela [data-a="${ativo.a}"]`)]
    .find(b => b.dataset.id === ativo.id && b.dataset.v === ativo.v && b.dataset.n === ativo.n && b.dataset.mes === ativo.mes)?.focus({ preventScroll: true });
}
function ir(tela) {
  if (['contas', 'dizimo'].includes(tela) && estado.tela === 'inicio') estado.mes = mesAtual();
  estado.tela = tela;
  estado.certeza = false;
  desenhar();
  scrollTo(0, 0);
}
function avisar(texto, volta) {
  clearTimeout(relogio);
  $('#toast').innerHTML = html`<span>${texto}</span>${volta && html`<button data-a="desfazer">Desfazer</button>`}`;
  $('#toast').hidden = false;
  avisar.volta = volta;
  relogio = setTimeout(() => { $('#toast').hidden = true; }, volta ? 7000 : 3500);
}
/** Faz uma mudança nos dados, grava e oferece desfazer. */
async function mudar(acao, texto) {
  const antes = JSON.stringify(dados), dito = acao();
  desenhar();
  if (texto || dito) avisar(texto || dito, antes);
  if (!await gravar(dados)) avisar('Este aparelho não deixou guardar. Ao fechar, a mudança se perde.');
}

// --- Folha -----------------------------------------------------------------------------

function abrir(rascunho) {
  f = rascunho;
  desenharFolha();
  if (!$('#folha').open) $('#folha').showModal();
  $('#folha').scrollTop = 0;
  if (!f.id && !f.valor) $('#f-valor').focus();
}
function desenharFolha() {
  const foco = document.activeElement?.id, y = $('#folha').scrollTop;
  $('#folha').innerHTML = anotar.folha(f);
  $('#folha').scrollTop = y;
  if (foco) document.getElementById(foco)?.focus({ preventScroll: true });
}
const fecharFolha = () => $('#folha').close();
$('#folha').addEventListener('close', () => { f = null; });
$('#folha').addEventListener('click', e => { if (e.target === e.currentTarget) fecharFolha(); });
$('#folha').addEventListener('input', e => {
  const c = e.target.dataset.f;
  if (!c || !f) return;
  f[c] = e.target.value;
  e.target.removeAttribute('aria-invalid');
  const p = $('#conta-parcelas');
  if (p) p.textContent = anotar.contaParcelas(f);
});
$('#folha').addEventListener('submit', e => {
  e.preventDefault();
  const antes = JSON.stringify(dados);
  try {
    const pagou = !f.id && f.feito && f.tipo !== 'entrada';
    const frase = anotar.salvar(dados, f, e.submitter?.value);
    fecharFolha();
    desenhar();
    avisar(frase, antes);
    if (pagou) abrirEFechar($('.bolsa'));
    gravar(dados).then(ok => ok || avisar('Este aparelho não deixou guardar. Ao fechar, a mudança se perde.'));
  } catch (erro) {
    dados = JSON.parse(antes);
    $('#erro').textContent = erro.message;
    const campo = erro.campo && document.getElementById(`f-${erro.campo}`);
    if (campo) { campo.setAttribute('aria-invalid', 'true'); campo.focus(); }
  }
});

// --- Toques ----------------------------------------------------------------------------

const acoes = {
  ver: ({ v }) => ir(v),
  contas: ({ v }) => { estado.contas = v; estado.tela === 'contas' ? desenhar() : ir('contas'); },
  mes: ({ n }) => { estado.mes = somarMeses(estado.mes, Number(n)); desenhar(); },
  tudo: () => { estado.tudo = !estado.tudo; desenhar(); },
  anotar: () => abrir(anotar.novo(dados, estado.tela === 'contas' && estado.contas === 'receber' ? { tipo: 'entrada' }
    : estado.tela === 'contas' && estado.contas === 'parcelas' ? { repete: 'parcelas', feito: false } : {})),
  editar: ({ id, mes }) => abrir(anotar.deItem(dados, Number(id), mes)),
  entregar({ v }) {
    const d = calc.dizimoDoMes(dados, estado.mes);
    const data = estado.mes === mesAtual() ? hoje() : calc.dataNoMes(estado.mes, 31);
    abrir(anotar.novo(dados, { tipo: v, data, valor: v === 'dizimo' ? paraCampo(d.faltaAgora || d.falta) : '' }));
  },
  async marcar({ id, mes }) {
    const o = calc.ocorrencia(dados.itens.find(i => i.id === Number(id)), mes), feito = !o.feito;
    await mudar(() => calc.marcar(dados, o.id, mes, feito ? hoje() : null),
      !feito ? `${o.nome} voltou para em aberto.` : o.tipo === 'entrada' ? `${o.nome} recebido.` : `${o.nome} pago.`);
    if (feito) abrirEFechar($('.bolsa'));
  },
  contaDizimo: ({ id }) => mudar(() => { const i = dados.itens.find(x => x.id === Number(id)); i.dizimo = !i.dizimo; }),
  porcento: ({ n }) => mudar(() => { dados.config.dizimo = Math.max(1, Math.min(100, dados.config.dizimo + Number(n))); }),
  avisoPadrao: ({ v }) => mudar(() => { dados.config.aviso[v] = !dados.config.aviso[v]; }),
  tema: ({ v }) => { mudar(() => { dados.config.tema = v; }); tema(); },
  apagar({ v }) {
    const { id, mes, nome } = f;
    fecharFolha();
    mudar(() => calc.apagar(dados, id, mes, v), `${nome} apagado.`);
  },
  certeza() { if (estado.certeza) { estado.certeza = false; acoes.zerar(); } else { estado.certeza = true; desenhar(); } },
  zerar: () => mudar(() => {
    const novo = vazio();
    dados = { ...novo, config: { ...novo.config, nome: dados.exemplo ? '' : dados.config.nome, tema: dados.config.tema } };
    estado.tela = 'inicio';
    scrollTo(0, 0);
  }, 'Tudo limpo. Agora é só anotar.'),
  desfazer() {
    dados = JSON.parse(avisar.volta);
    $('#toast').hidden = true;
    tema(); desenhar(); gravar(dados);
  },
  async baixar() {
    const nome = `jence-${estado.mes}.csv`, texto = calc.planilha(calc.resumo(dados, estado.mes));
    try {
      if (downloads) await downloads.save({ filename: nome, data: texto });
      else {
        const a = Object.assign(document.createElement('a'), { download: nome, href: URL.createObjectURL(new Blob([texto], { type: 'text/csv' })) });
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      }
    } catch { avisar('A planilha não foi baixada.'); }
  },
  fechar: fecharFolha,
  f({ c, v }) {
    f[c] = v === 'true' ? true : v === 'false' ? false : c === 'cat' && f.cat === v ? '' : v;
    if (c === 'tipo') { f.cat = ''; if (v === 'entrada' && f.repete === 'parcelas') f.repete = 'nao'; }
    if (c === 'repete' && v === 'parcelas') f.feito = false;
    desenharFolha();
  },
  fAviso: ({ v }) => { f.aviso[v] = !f.aviso[v]; desenharFolha(); },
  fDizimo: () => { f.dizimo = !f.dizimo; desenharFolha(); },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (b) acoes[b.dataset.a]?.(b.dataset);
});
document.addEventListener('change', e => {
  const c = e.target.dataset.c;
  if (c === 'nome') mudar(() => { dados.config.nome = e.target.value.trim(); });
  if (c === 'hora' && e.target.value) mudar(() => { dados.config.aviso.hora = e.target.value; });
});
// Se o app ficou aberto de um dia para o outro, atualiza o "vence hoje".
let dia = hoje();
document.addEventListener('visibilitychange', () => { if (!document.hidden && hoje() !== dia) { dia = hoje(); desenhar(); } });

// --- Começo ----------------------------------------------------------------------------

async function comecar(guardado) {
  guardado ??= {};
  dados = await ler() ?? exemplo(hoje());
  Object.assign(estado, guardado.estado, { baixar: !window.claude });
  tema();
  desenhar();
  if (guardado.f) abrir(guardado.f); else setTimeout(() => abrirEFechar($('.bolsa')), 350);
  downloads = await window.claude?.use?.('downloads') ?? null;
  if (downloads) { estado.baixar = true; if (estado.tela === 'planilha') desenhar(); }
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ estado, f }));
hot?.ready ? hot.ready(comecar) : comecar(hot?.data ?? {});
if (!window.claude && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
