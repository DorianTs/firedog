'use strict';
module.exports = {
  scope: { panes: [{ ctx: 'payments-east-1', ns: '_all', kind: 'pods' }], active: 0, nsByCtx: {} },
  async run(t) {
    const P = `APP.panes[0]`;
    const snap = (extra = '') => t.ev(`JSON.stringify((() => { const p = ${P}; return { rows: p.rows.length, sel: p.sel, drawer: p.drawer && p.drawer.tab, filter: p.filter, inputFocused: document.activeElement === cmd, ${extra} }; })())`).then(JSON.parse);
    await t.loaded();

    await t.test('summary tiles count healthy / pending / failing / restarts', async () => {
      const tiles = JSON.parse(await t.ev(`JSON.stringify([...${P}.el.querySelectorAll('.stat')].map(s => [s.dataset.tile, s.querySelector('b').textContent]))`));
      t.eq(Object.fromEntries(tiles), { all: '171', ok: '166', warn: '2', bad: '2', restarts: '15' });
    });

    await t.test('tiles filter the list and can be combined', async () => {
      const click = (id) => t.ev(`${P}.el.querySelector('.stat[data-tile="${id}"]').click()`);
      await click('bad'); t.eq((await snap()).rows, 2, 'failing only');
      t.ok(await t.ev(`${P}.el.querySelector('.stat[data-tile="bad"]').classList.contains('on')`), 'selected tile is highlighted');
      await click('warn'); t.eq((await snap()).rows, 4, 'failing + pending');
      await click('restarts'); t.eq((await snap()).rows, 5, 'plus pods that restarted');
      t.ok(/failing \+ pending\/starting \+ restarts/.test(await t.ev(`${P}.$('.pfilters').textContent`)), 'the active filters are shown in the header');
      await click('bad'); t.eq((await snap()).rows, 4, 'deselecting one tile widens/narrows accordingly');
      await t.ev(`${P}.$('.pfilters .fchip').click()`); t.eq((await snap()).rows, 171, 'clicking the chip clears all filters');
    });

    await t.test('Enter in the "/" search leaves the search instead of opening the match', async () => {
      await t.ev(`openBar('/'); cmd.value = '/redis'; cmd.dispatchEvent(new Event('input'))`);
      t.eq((await snap()).rows, 6, 'six redis pods match');
      await t.ev(`cmd.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))`); await t.sleep(300);
      const s = await snap();
      t.eq(s.drawer, null, 'nothing was opened'); t.eq(s.inputFocused, false, 'focus left the search box'); t.eq(s.filter, 'redis', 'the filter stays on');
      await t.key('j'); t.eq((await snap()).sel, 1, 'j moves within the matches'); await t.key('k'); t.eq((await snap()).sel, 0);
      await t.key('Enter'); t.eq((await snap()).drawer, 'containers', 'a second Enter opens the highlighted pod');
      await t.key('Escape'); await t.key('Escape'); t.eq((await snap()).filter, '', 'Esc clears the filter');
    });

    await t.test('"!" inverts the filter', async () => {
      await t.ev(`openBar('/'); cmd.value = '/!redis'; cmd.dispatchEvent(new Event('input'))`);
      t.eq((await snap()).rows, 165); await t.ev(`closeBar(true)`);
    });

    await t.test('gg goes to the first row, G to the last, and the list really scrolls', async () => {
      const geo = () => t.ev(`JSON.stringify((() => { const wr = ${P}.$('.twrap'), tr = ${P}.$('tbody tr.sel'), a = wr.getBoundingClientRect(), b = tr.getBoundingClientRect(); return { sel: ${P}.sel, rows: ${P}.rows.length, atBottom: wr.scrollTop + wr.clientHeight >= wr.scrollHeight - 2, top: wr.scrollTop, visible: b.top >= a.top - 1 && b.bottom <= a.bottom + 1 }; })())`).then(JSON.parse);
      await t.key('G'); await t.sleep(200); let g = await geo();
      t.eq(g.sel, g.rows - 1, 'G selects the last row'); t.ok(g.atBottom && g.visible, 'and scrolls it into view');
      await t.key('g'); await t.sleep(100); g = await geo(); t.eq(g.sel, g.rows - 1, 'a single g does nothing');
      await t.key('g'); await t.sleep(200); g = await geo(); t.eq(g.sel, 0, 'gg selects the first row'); t.eq(g.top, 0, 'and scrolls to the top');
      await t.key('G'); await t.key('g'); await t.key('j'); await t.key('g'); t.ok((await geo()).sel !== 0, 'g, j, g is not a gg');
      await t.key('End'); await t.sleep(100); t.ok((await geo()).atBottom, 'End goes to the bottom'); await t.key('Home'); await t.sleep(100); t.eq((await geo()).top, 0, 'Home goes to the top');
    });

    await t.test('namespace selector and cluster-wide kinds', async () => {
      await t.ev(`${P}.setNs('payments')`); await t.waitFor(`${P}.items.length === 5`, 10000, 'namespace-scoped pods');
      await t.ev(`${P}.setKind('nodes')`); await t.waitFor(`${P}.items.length === 1`, 10000, 'nodes');
      t.eq(await t.ev(`${P}.$('.ns').disabled`), true, 'the namespace picker is disabled for cluster-scoped kinds');
    });
  },
};
