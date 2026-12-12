'use strict';
module.exports = {
  scope: { panes: [{ ctx: 'payments-east-1', ns: 'checkout', kind: 'pods' }], active: 0, nsByCtx: {} },
  height: 1000, width: 1700,
  async run(t) {
    const geo = () => t.ev(`JSON.stringify(APP.panes.map((p, i) => { const r = p.el.getBoundingClientRect(); return { n: i + 1, kind: p.kind, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), act: i === APP.active }; }))`).then(JSON.parse);
    const tree = () => t.ev(`JSON.stringify(serializeLayout())`).then(JSON.parse);
    const allLoaded = () => t.waitFor(`APP.panes.every(p => p.items.length > 0)`, 30000, 'all panes to load');
    await t.loaded();

    await t.test('⌘D opens a pane beside, ⇧⌘D one below, numbered in reading order', async () => {
      t.menu('pane-new'); await t.waitFor(`APP.panes.length === 2`); t.menu('pane-new-below'); await t.waitFor(`APP.panes.length === 3`);
      await t.ev(`focusPane(0)`); t.menu('pane-new-below'); await t.waitFor(`APP.panes.length === 4`); await allLoaded();
      const g = await geo(), q = (n) => g[n - 1];
      t.ok(q(1).x < q(3).x && q(1).y === q(3).y, '1 is top-left, 3 is top-right');
      t.ok(q(2).x === q(1).x && q(2).y > q(1).y, '2 is below 1'); t.ok(q(4).x === q(3).x && q(4).y > q(3).y, '4 is below 3');
      t.ok(Math.abs(q(1).h - q(2).h) < 3 && Math.abs(q(1).w - q(3).w) < 3, 'panes share the space evenly (no overflow)');
      t.ok(q(2).act, 'the new pane is focused');
    });

    await t.test('dragging a divider resizes panes', async () => {
      const before = (await geo())[0].w;
      await t.ev(`(() => { const g = document.querySelector('.gutter.row'), r = g.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
        g.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: x, clientY: y, button: 0 }));
        window.dispatchEvent(new PointerEvent('pointermove', { clientX: x + 140, clientY: y })); window.dispatchEvent(new PointerEvent('pointerup', { clientX: x + 140, clientY: y })); })()`);
      await t.sleep(300); const after = (await geo())[0].w; t.ok(after > before + 100, `left pane grew from ${before} to ${after}`);
    });

    const drag = (from, to, fx, fy) => t.ev(`(async () => { const A = APP.panes[${from}], B = APP.panes[${to}], h = A.$('.pctx').getBoundingClientRect(), r = B.el.getBoundingClientRect();
      const sx = h.left + 10, sy = h.top + 5, tx = r.left + r.width * ${fx}, ty = r.top + r.height * ${fy};
      A.$('.pctx').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: sx, clientY: sy, button: 0 }));
      window.dispatchEvent(new PointerEvent('pointermove', { clientX: sx + 20, clientY: sy + 20 })); window.dispatchEvent(new PointerEvent('pointermove', { clientX: tx, clientY: ty }));
      const z = document.getElementById('dropZone'), info = { shown: !z.hidden, zone: z.dataset.zone, ghost: !!document.getElementById('dragGhost') };
      window.dispatchEvent(new PointerEvent('pointerup', { clientX: tx, clientY: ty })); await new Promise(r => setTimeout(r, 300)); return JSON.stringify(info); })()`).then(JSON.parse);

    await t.test('dragging a pane header onto the middle of another swaps them', async () => {
      await t.ev(`['pods', 'deployments', 'services', 'configmaps'].forEach((k, i) => APP.panes[i].setKind(k))`); await allLoaded();
      const info = await drag(2, 0, 0.5, 0.5); t.eq(info.zone, 'center'); t.ok(info.shown && info.ghost, 'a drop zone and drag ghost are shown');
      t.eq((await geo()).map((p) => p.kind), ['services', 'deployments', 'pods', 'configmaps'], 'panes 1 and 3 swapped places');
    });
    await t.test('dropping on an edge splits there', async () => {
      const info = await drag(3, 0, 0.1, 0.5); t.eq(info.zone, 'left');
      const g = await geo(); const byKind = (k) => g.find((p) => p.kind === k);
      t.ok(byKind('configmaps').x < byKind('services').x && byKind('configmaps').y === byKind('services').y, 'configmaps now sits left of services');
    });
    await t.test('Esc cancels a drag', async () => {
      const t0 = JSON.stringify(await tree());
      await t.ev(`(() => { const A = APP.panes[1], B = APP.panes[0], h = A.$('.pctx').getBoundingClientRect(), r = B.el.getBoundingClientRect();
        A.$('.pctx').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: h.left + 5, clientY: h.top + 5, button: 0 }));
        window.dispatchEvent(new PointerEvent('pointermove', { clientX: h.left + 40, clientY: h.top + 40 })); window.dispatchEvent(new PointerEvent('pointermove', { clientX: r.left + r.width * .9, clientY: r.top + r.height * .5 }));
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); window.dispatchEvent(new PointerEvent('pointerup', { clientX: r.left + r.width * .9, clientY: r.top + r.height * .5 })); })()`);
      await t.sleep(300); t.eq(JSON.stringify(await tree()), t0, 'layout unchanged'); t.ok(await t.ev(`!document.getElementById('dragGhost') && document.getElementById('dropZone').hidden`));
    });
    await t.test('closing panes collapses the layout', async () => {
      t.menu('pane-close'); await t.sleep(300); t.menu('pane-close'); await t.sleep(300); t.eq(await t.ev(`APP.panes.length`), 2);
      t.menu('pane-close'); await t.sleep(300); t.menu('pane-close'); await t.sleep(300);
      t.eq(await t.ev(`APP.panes.length`), 1, 'the last pane cannot be closed'); t.eq(await tree(), 0, 'a single pane is a plain leaf');
    });
    await t.test('⌘[ and ⌘] move focus left and right', async () => {
      t.menu('pane-new'); await t.waitFor(`APP.panes.length === 2`);
      t.menu('pane-prev'); t.eq(await t.ev(`APP.active`), 0); t.menu('pane-prev'); t.eq(await t.ev(`APP.active`), 0, 'no wrap-around at the left edge');
      t.menu('pane-next'); t.eq(await t.ev(`APP.active`), 1);
    });
  },
};
