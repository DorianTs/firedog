'use strict';
// A user upgrading from the app's earlier name keeps their panes: settings are copied once from the old folder.
module.exports = {
  oldAppScope: { panes: [{ ctx: 'payments-dev-east-1', ns: 'default', kind: 'services' }], active: 0, nsByCtx: { 'payments-dev-east-1': 'default' }, usage: { 'payments-dev-east-1': 9 } },
  async run(t) {
    await t.test('settings from the old app folder are migrated on first launch', async () => {
      await t.waitFor(`APP.panes.length === 1`, 20000);
      t.eq(await t.ev(`[APP.panes[0].ctx, APP.panes[0].ns, APP.panes[0].kind]`), ['payments-dev-east-1', 'default', 'services']);
      t.eq(await t.ev(`APP.ctxOrder[0]`), 'payments-dev-east-1', 'usage history came across too');
    });
  },
};
