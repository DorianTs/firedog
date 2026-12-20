'use strict';
module.exports = {
  scope: { panes: [{ ctx: 'payments-east-1', ns: 'payments', kind: 'secrets' }], active: 0, nsByCtx: {} },
  async run(t) {
    const P = `APP.panes[0]`;
    const body = () => t.ev(`${P}.$('.dbody').textContent`);
    await t.loaded();

    await t.test('lists and views a secret without ever showing its values', async () => {
      await t.ev(`${P}.sel = 0; ${P}.render()`); await t.key('Enter'); await t.waitFor(`${P}.drawer && ${P}.drawer.tab === 'describe'`);
      t.eq(await t.ev(`[...${P}.el.querySelectorAll('.dtabs button')].map(b => b.textContent).join()`), 'describe,yaml,decoded,related');
      await t.key('y'); await t.waitFor(`${P}.$('.dbody').textContent.includes('metadata')`); const yaml = await body();
      t.ok(!/hunter2|aHVudGVy/.test(yaml), 'the YAML view has no secret data'); t.ok(yaml.includes('<redacted>'), 'values are replaced by a marker');
      t.ok(!JSON.stringify(await t.ev(`JSON.stringify(${P}.items)`)).includes('aHVudGVy'), 'the list data was stripped before it reached the page');
    });
    await t.test('x decodes after a production confirmation', async () => {
      await t.key('x'); await t.waitFor(`!document.getElementById('modal').hidden`);
      t.eq(await t.ev(`document.querySelector('#modalCard h3').textContent`), 'Reveal secret values in PRODUCTION?'); t.eq(await t.ev(`${P}.decoded`), null, 'nothing is decoded before you confirm');
      await t.key('ArrowRight'); await t.key('Enter'); await t.waitFor(`${P}.decoded`, 10000, 'the decoded secret');
      const txt = await body(); t.ok(txt.includes('hunter2-FAKE'), 'plain-text value is shown'); t.ok(txt.includes('password'), 'with its key');
      t.eq(await t.ev(`${P}.$('.dbody').hasAttribute('data-secret')`), true, 'the view is marked as secret');
    });
    await t.test('Hide values masks them (for screen sharing) and Show brings them back', async () => {
      await t.ev(`${P}.$('.scM').click()`); let txt = await body(); t.ok(!txt.includes('hunter2-FAKE') && txt.includes('••••'), 'masked'); t.eq(await t.ev(`${P}.$('.scM').textContent`), 'Show values');
      await t.ev(`${P}.$('.scM').click()`); t.ok((await body()).includes('hunter2-FAKE'), 'shown again');
    });
    await t.test('decoded values are never offered to Claude', async () => {
      await t.ev(`(() => { const b = ${P}.$('.dbody'), rg = document.createRange(); rg.selectNodeContents(b); const s = getSelection(); s.removeAllRanges(); s.addRange(rg); document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true })); })()`); await t.sleep(300);
      t.eq(await t.ev(`markedSelection()`), null, 'marking text in this view yields nothing to send'); t.eq(await t.ev(`document.getElementById('askBtn').hidden`), true, 'no Ask Claude button');
      await t.ev(`getSelection().removeAllRanges()`); await t.key('a'); t.ok(/never sent to Claude/.test(await t.ev(`document.getElementById('toast').textContent`)), 'the a key explains');
      t.eq(await t.ev(`document.getElementById('ask').hidden`), true); t.eq(t.claudeLog().length, 0, 'nothing reached claude');
    });
    await t.test('leaving the view discards the plain-text values', async () => {
      await t.key('ArrowLeft'); t.eq(await t.ev(`${P}.decoded`), null, '← leaves the decoded tab for the previous one'); await t.key('Escape'); await t.waitFor(`!${P}.drawer`); await t.key('ArrowDown'); await t.key('Enter'); await t.waitFor(`${P}.drawer`);
      t.ok(!(await body()).includes('hunter2'), 'values are gone from the page');
    });
    await t.test('moving to another secret while decoded falls back to the redacted YAML', async () => {
      await t.key('x'); await t.waitFor(`!document.getElementById('modal').hidden`); await t.key('ArrowRight'); await t.key('Enter'); // each secret asks once on production
      await t.waitFor(`${P}.decoded`, 10000); await t.ev(`${P}.setDrawerFocus(false)`); await t.key('ArrowDown'); await t.waitFor(`${P}.drawer && ${P}.drawer.tab !== 'decoded'`);
      t.eq(await t.ev(`${P}.drawer.tab`), 'yaml'); t.eq(await t.ev(`${P}.decoded`), null);
    });
    await t.test('x outside the Secrets view only explains', async () => {
      await t.ev(`${P}.closeDrawer(); ${P}.setKind('pods')`); await t.loaded(); await t.key('x'); t.ok(/decodes secrets/.test(await t.ev(`document.getElementById('toast').textContent`)));
    });
  },
};
