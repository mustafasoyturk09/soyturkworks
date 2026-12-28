import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

test('PDF width changes are deferred, coalesced and stopped on cleanup', () => {
  const source = readFileSync('src/arge.js', 'utf8');
  const code = source.slice(source.indexOf('  function observePdfWidth('), source.indexOf('  async function previewPdf('));
  let observer, nextFrame = 0, fits = 0;
  const frames = new Map();
  const context = {
    ResizeObserver: class {
      constructor(callback) { this.callback = callback; observer = this; }
      observe(element) { this.element = element; }
      disconnect() { this.disconnected = true; }
    },
    requestAnimationFrame(callback) { const id = ++nextFrame; frames.set(id, callback); return id; },
    cancelAnimationFrame(id) { frames.delete(id); }
  };
  vm.createContext(context);
  vm.runInContext(code, context);
  const area = { clientWidth: 800, isConnected: true };
  const viewport = { clientWidth: 780 };
  const stop = context.observePdfWidth(area, viewport, () => fits++);
  assert.equal(observer.element, area);
  observer.callback();
  assert.equal(frames.size, 0);
  area.clientWidth = 700; observer.callback();
  area.clientWidth = 600; observer.callback();
  assert.equal(fits, 0);
  assert.equal(frames.size, 1);
  const callback = [...frames.values()][0]; frames.clear(); callback();
  assert.equal(fits, 1);
  area.clientWidth = 500; observer.callback();
  stop();
  assert.equal(observer.disconnected, true);
  assert.equal(frames.size, 0);
});
