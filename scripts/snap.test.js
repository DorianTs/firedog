'use strict';
// Driven by scripts/snap.js (through test/e2e/launch.js): load one screen from the fake cluster, press keys, take a screenshot.
const cfg = JSON.parse(process.env.FIREDOG_SNAP || '{}');
module.exports = {
  width: Number(cfg.width) || 1500, height: Number(cfg.height) || 900,
  scope: { panes: [{ ctx: cfg.ctx || 'payments-east-1', ns: cfg.ns || 'checkout', kind: cfg.kind || 'pods' }], active: 0, nsByCtx: {} },
  async run(t) {
    await t.loaded();
    if (cfg.jump) await t.ev(`(() => { openBar(':'); cmd.value = ':${String(cfg.jump).replace(/[^a-z0-9.-]/gi, '')}'; hintSel = 0; updHints(); if (hintList[0]) hintList[0].run(); closeBar(false); })()`);
    await t.sleep(600);
    for (const k of String(cfg.keys || '').split(',').filter(Boolean)) {
      if (k.startsWith('menu:')) { t.menu(k.slice(5)); await t.sleep(700); continue; }
      const parts = k.split('+'), key = parts.pop(), mods = {};
      for (const m of parts) mods[{ ctrl: 'ctrlKey', shift: 'shiftKey', meta: 'metaKey', alt: 'altKey' }[m] || 'x'] = true;
      await t.key(key, mods); await t.sleep(500);
    }
    await t.sleep(700); await t.screenshot('snap');
  },
};
