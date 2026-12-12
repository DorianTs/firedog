'use strict';
// Part 1 of 2: build an uneven 2x2 layout. Part 2 (next file, same workKey) relaunches the app and checks it comes back.
module.exports = {
  workKey: 'layout-persist',
  scope: { panes: [{ ctx: 'payments-east-1', ns: 'checkout', kind: 'pods' }, { ctx: 'payments-staging-east-1', ns: '_all', kind: 'services' }, { ctx: 'payments-west-2', ns: 'payments', kind: 'deployments' }, { ctx: 'payments-dev-east-1', ns: '_all', kind: 'nodes' }], active: 2, nsByCtx: {},
    layout: { d: 'row', c: [{ d: 'col', c: [0, 1], s: [2, 1] }, { d: 'col', c: [2, 3], s: [1, 2] }], s: [1, 2] } },
  height: 1000, width: 1700,
  async run(t) {
    await t.test('a saved layout is restored with sizes, order and active pane', async () => {
      await t.waitFor(`APP.panes.length === 4 && APP.panes.every(p => p.items.length > 0)`, 30000);
      const g = JSON.parse(await t.ev(`JSON.stringify(APP.panes.map(p => { const r = p.el.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; }))`));
      t.ok(Math.abs(g[2][2] / g[0][2] - 2) < 0.1, `right column is twice as wide (${g[0][2]} vs ${g[2][2]})`);
      t.ok(Math.abs(g[0][3] / g[1][3] - 2) < 0.15, 'left column heights are 2:1'); t.ok(Math.abs(g[3][3] / g[2][3] - 2) < 0.15, 'right column heights are 1:2');
      t.eq(await t.ev(`APP.active`), 2);
    });
    await t.test('resizing is saved', async () => {
      await t.ev(`(() => { const g = document.querySelector('.gutter.row'), r = g.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + 40;
        g.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: x, clientY: y, button: 0 })); window.dispatchEvent(new PointerEvent('pointermove', { clientX: x + 200, clientY: y })); window.dispatchEvent(new PointerEvent('pointerup', { clientX: x + 200, clientY: y })); })()`);
      await t.sleep(400); const sc = t.scopeFile(); t.eq(sc.layout.d, 'row'); t.ok(sc.layout.s[0] > 1 / 3 * (sc.layout.s[0] + sc.layout.s[1]), 'the new column ratio is on disk');
    });
  },
};
