'use strict';
module.exports = {
  workKey: 'layout-persist',
  height: 1000, width: 1700,
  async run(t) {
    await t.test('relaunching restores the resized layout exactly', async () => {
      await t.waitFor(`APP.panes.length === 4`, 30000);
      const sc = t.scopeFile(); t.eq(sc.layout.c.length, 2, 'two columns'); t.eq(sc.layout.c[0].c, [0, 1]); t.eq(sc.layout.c[1].c, [2, 3]);
      const live = JSON.parse(await t.ev(`JSON.stringify(serializeLayout())`)); t.eq(live.d, sc.layout.d); t.eq(live.s.map((x) => Math.round(x * 100)), sc.layout.s.map((x) => Math.round(x * 100)), 'sizes');
      t.eq(await t.ev(`APP.panes.map(p => p.kind).join()`), 'pods,services,deployments,nodes', 'panes keep their resources and order');
    });
  },
};
