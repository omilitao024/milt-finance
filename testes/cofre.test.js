import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cifrar, decifrar, derivarChave, registroValido, SenhaIncorreta } from '../js/cofre.js';
import { dadosValidos, novosDados } from '../js/modelo.js';

test('cifra, abre com a senha certa e recusa a errada', async () => {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const registro = await cifrar(novosDados(), await derivarChave('açaí com mel', sal), sal);
  assert.ok(registroValido(JSON.parse(JSON.stringify(registro))));
  assert.ok(!JSON.stringify(registro).includes('Aluguel'));
  const { dados } = await decifrar(registro, 'açaí com mel');
  assert.deepEqual(dados, novosDados());
  assert.ok(dadosValidos(dados));
  await assert.rejects(decifrar(registro, 'outra'), SenhaIncorreta);
  const alterado = { ...registro, cifrado: `AAAA${registro.cifrado.slice(4)}` };
  await assert.rejects(decifrar(alterado, 'açaí com mel'), SenhaIncorreta);
});

test('recusa arquivos que não são cópia do app', () => {
  for (const r of [null, {}, 'x', { app: 'milt-finance', formato: 1, repeticoes: 1, sal: 'a', iv: 'a', cifrado: 'a' }]) {
    assert.ok(!registroValido(r));
  }
  assert.ok(!dadosValidos({ versao: 1 }));
});
