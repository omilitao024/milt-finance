// O porta-moedas: desenho e movimento. h = 1 fechado, h = -0.35 aberto.
import { html } from './html.js';

const arco = h => { const y = 92 - 58.7 * h; return `C40 ${y} 160 ${y} 160 92`; };
export const bolsa = () => html`<svg class="bolsa" viewBox="12 24 176 160" aria-hidden="true">
  <path class="dentro" d="M40 92 ${arco(1)}Z"/><path class="aro" d="M40 92 ${arco(1)}"/><circle class="bola" cx="89" cy="39" r="10.5"/>
  <path class="corpo" d="M37 91C10 126 14 180 62 180H138C186 180 190 126 163 91Z"/><path class="f corpo"/>
  <clipPath id="boca"><path class="k"/></clipPath><g clip-path="url(#boca)"><g class="m"><circle class="moeda" cx="100" cy="0" r="25"/><circle class="risco" cx="100" cy="0" r="17"/></g></g>
  <path class="a aro"/><circle class="p bola" cx="111" r="10.5"/></svg>`;

function pintar(svg, h) {
  const $ = s => svg.querySelector(s), y = 92 - 58.7 * h, t = (1 - h) / 1.35;
  $('.f').setAttribute('d', `M40 92 ${arco(h)}Z`);
  $('.f').setAttribute('class', `f ${h > 0 ? 'corpo' : 'dentro'}`);
  $('.a').setAttribute('d', `M40 92 ${arco(h)}`);
  $('.k').setAttribute('d', `M-20 -60H220V92H160C160 ${y} 40 ${y} 40 92H-20Z`);
  $('.p').setAttribute('cy', 92 - 44 * h - 9 * Math.max(-1, Math.min(1, h * 3)));
  $('.m').setAttribute('transform', `translate(0 ${145 - 72 * Math.max(0, t * 1.6 - .6)})`);
}
export const fechar = svg => pintar(svg, 1);

/** Abre, mostra a moeda e fecha. */
export async function abrirEFechar(svg) {
  if (!svg || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ir = (de, ate, ms) => new Promise(pronto => {
    const t0 = performance.now();
    const passo = t => {
      const x = Math.max(0, Math.min(1, (t - t0) / ms));
      pintar(svg, de + (ate - de) * (1 - (1 - x) ** 3));
      x < 1 && svg.isConnected ? requestAnimationFrame(passo) : pronto();
    };
    requestAnimationFrame(passo);
  });
  await ir(1, -.35, 480);
  await new Promise(r => setTimeout(r, 500));
  await ir(-.35, 1, 220);
}
