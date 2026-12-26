import test from 'node:test';
import assert from 'node:assert/strict';
import { classificar } from '../tools/testar-chave.mjs';

test('chave: separa recusa, aceite e outros erros', () => {
  assert.equal(classificar({ status: 403, texto: '{"reason":"API_KEY_HTTP_REFERRER_BLOCKED"}' }), 'recusado');
  assert.equal(classificar({ status: 403, texto: '{"reason": "ACCESS_DENIED"}' }), 'recusado');
  assert.equal(classificar({ status: 200, texto: '{}' }), 'aceito');
  assert.equal(classificar({ status: 403, texto: '' }), 'erro: HTTP 403');
  assert.equal(classificar({ status: 400, texto: '"message": "INVALID_REFRESH_TOKEN"' }), 'aceito');
  assert.equal(classificar({ status: 403, texto: 'API_KEY_SERVICE_BLOCKED' }), 'erro: API_KEY_SERVICE_BLOCKED');
  assert.equal(classificar({ status: 500, texto: '' }), 'erro: HTTP 500');
});
