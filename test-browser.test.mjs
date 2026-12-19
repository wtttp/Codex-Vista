import test from 'node:test';
import assert from 'node:assert/strict';
import { runSuite, EnvironmentError, exitCode } from './test-browser.mjs';

const silent = { info() {}, warn() {} };
function harness(fail = []) {
  const events = [];
  const start = async name => {
    events.push(name);
    if (fail.includes(name)) throw new EnvironmentError('unavailable');
    return { close: async () => events.push('close') };
  };
  return { events, run: fn => runSuite(fn ?? (() => events.push('test')), start, silent) };
}

test('Edge success skips Chrome', async () => {
  const h = harness();
  await h.run();
  assert.deepEqual(h.events, ['Edge','test','close']);
});
test('Edge handshake failure falls back once', async () => {
  const h = harness(['Edge']);
  await h.run();
  assert.deepEqual(h.events, ['Edge','Chrome','test','close']);
});
test('no usable browser reports environment failure', async () => {
  const h = harness(['Edge','Chrome']);
  await assert.rejects(h.run(), e => exitCode(e) === 2);
  assert.deepEqual(h.events, ['Edge','Chrome']);
});
test('assertions fail the suite without retry', async () => {
  const h = harness();
  await assert.rejects(h.run(() => assert.fail('regression')),
    e => e.code === 'ERR_ASSERTION' && exitCode(e) === 1);
  assert.deepEqual(h.events, ['Edge','close']);
});
test('pipe lost during test is an environment failure without retry', async () => {
  const h = harness();
  await assert.rejects(h.run(() => { throw new EnvironmentError('disconnected'); }),
    e => exitCode(e) === 2);
  assert.deepEqual(h.events, ['Edge','close']);
});
