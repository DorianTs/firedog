'use strict';
module.exports = {
  scope: { panes: [{ ctx: 'payments-east-1', ns: 'checkout', kind: 'pods' }], active: 0, nsByCtx: {} },
  async run(t) {
    await t.loaded();
    const focused = () => t.ev(`document.activeElement && document.activeElement.id`);
    const modalOpen = () => t.ev(`!document.getElementById('modal').hidden`);
    const ctrlD = () => t.key('d', { ctrlKey: true });

    await t.test('delete confirmation: arrows, Tab and wrap-around move between the buttons', async () => {
      await ctrlD(); await t.waitFor(`!document.getElementById('modal').hidden`);
      t.ok(/PRODUCTION/.test(await t.ev(`document.getElementById('modalCard').textContent`)), 'production clusters are flagged in the dialog');
      t.eq(await focused(), 'mNo', 'Cancel is the safe default');
      await t.key('ArrowRight'); t.eq(await focused(), 'mYes'); await t.key('ArrowLeft'); t.eq(await focused(), 'mNo');
      await t.key('ArrowRight'); await t.key('ArrowRight'); t.eq(await focused(), 'mNo', 'wraps around'); await t.key('ArrowUp'); t.eq(await focused(), 'mYes', 'up/down work too');
      await t.key('Tab'); t.eq(await focused(), 'mNo'); await t.key('Tab', { shiftKey: true }); t.eq(await focused(), 'mYes', 'Tab stays inside the dialog');
    });
    await t.test('Esc cancels without deleting', async () => {
      await t.key('Escape'); t.eq(await modalOpen(), false); t.eq(t.fakeLog().filter((l) => l.startsWith('delete')).length, 0);
    });
    await t.test('Enter on the default button cancels', async () => {
      await ctrlD(); await t.waitFor(`!document.getElementById('modal').hidden`); await t.key('Enter'); await t.sleep(200);
      t.eq(await modalOpen(), false); t.eq(t.fakeLog().filter((l) => l.startsWith('delete')).length, 0, 'Enter alone never deletes');
    });
    await t.test('→ then Enter confirms', async () => {
      await ctrlD(); await t.waitFor(`!document.getElementById('modal').hidden`); await t.key('ArrowRight'); await t.key('Enter');
      await t.waitFor(`document.getElementById('modal').hidden`); await t.sleep(300);
      const del = t.fakeLog().filter((l) => l.startsWith('delete')); t.eq(del.length, 1, 'exactly one delete reached kubectl'); t.ok(/^delete pods \S+ -n=checkout$/.test(del[0]), del[0]);
    });
    await t.test('restart and scale dialogs have keyboard focus too', async () => {
      await t.ev(`APP.panes[0].setKind('deployments')`); await t.waitFor(`APP.panes[0].kind === 'deployments' && APP.panes[0].items.length === 2`);
      await t.key('r'); await t.waitFor(`!document.getElementById('modal').hidden`); t.eq(await focused(), 'mNo'); await t.key('ArrowRight'); t.eq(await focused(), 'mYes'); await t.key('Escape');
      await t.key('s'); await t.waitFor(`!document.getElementById('modal').hidden`); t.eq(await t.ev(`document.activeElement.id`), 'scN', 'scale starts in the number box');
      await t.key('Tab'); t.eq(await focused(), 'mNo'); await t.key('Tab'); t.eq(await focused(), 'mYes'); await t.key('Escape'); t.eq(await modalOpen(), false);
      t.eq(t.fakeLog().filter((l) => /^(rollout|scale)/.test(l)).length, 0, 'cancelled dialogs ran nothing');
    });
    await t.test('Esc really resolves the action (nothing is left hanging)', async () => {
      await ctrlD(); await t.waitFor(`!document.getElementById('modal').hidden`); await t.key('Escape');
      t.eq(await t.ev(`typeof modalCancel`), 'object'); t.eq(await t.ev(`modalCancel`), null, 'the cancel hook was consumed');
    });
  },
};
