import test from 'node:test';
import assert from 'node:assert/strict';
import { installIdleRefresh } from '../idle-refresh.js';

function setup() {
  const target = new EventTarget(), page = new EventTarget();
  let time = 0, reloads = 0, tick, busy = false, cancelled = false;
  page.visibilityState = 'visible';
  page.querySelector = () => busy;
  const dispose = installIdleRefresh({ target, page, now: () => time,
    reload: () => reloads++, schedule: fn => { tick = fn; return 1; }, cancel: () => { cancelled = true; } });
  return { target, page, dispose, advance(ms) { time += ms; tick(); },
    busy(value) { busy = value; }, get reloads() { return reloads; }, get cancelled() { return cancelled; } };
}
test('refreshes once after an hour, restarting the clock on interaction', () => {
  const s = setup(); s.advance(3599999); assert.equal(s.reloads, 0);
  s.target.dispatchEvent(new Event('pointerdown'));
  s.advance(3599999); assert.equal(s.reloads, 0);
  s.advance(1); assert.equal(s.reloads, 1);
  s.advance(3600000); assert.equal(s.reloads, 1);
});
test('waits for return from a suspended mobile page', () => {
  const s = setup(); s.page.visibilityState = 'hidden'; s.advance(7200000);
  assert.equal(s.reloads, 0); s.page.visibilityState = 'visible';
  s.page.dispatchEvent(new Event('visibilitychange')); assert.equal(s.reloads, 1);
});
for (const name of ['input', 'change', 'submit', 'drop']) test(`preserves work after ${name}`, () => {
  const s = setup(); s.target.dispatchEvent(new Event(name)); s.advance(7200000);
  assert.equal(s.reloads, 0);
});
test('background work and module veto prevent refresh', () => {
  const s = setup(); s.busy(true); s.advance(3600000); assert.equal(s.reloads, 0);
  s.busy(false); const veto = event => event.preventDefault();
  s.target.addEventListener('audita:before-idle-refresh', veto);
  s.advance(15000); assert.equal(s.reloads, 0);
  s.target.removeEventListener('audita:before-idle-refresh', veto);
  s.advance(15000); assert.equal(s.reloads, 1);
  s.dispose(); assert.equal(s.cancelled, true);
});
