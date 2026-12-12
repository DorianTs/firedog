'use strict';
module.exports = {
  scope: { panes: [{ ctx: 'payments-east-1', ns: 'checkout', kind: 'deployments' }], active: 0, nsByCtx: {} },
  async run(t) {
    const P = `APP.panes[0]`;
    await t.loaded();
    await t.key('Enter'); await t.waitFor(`${P}.$('.dbody').textContent.length > 50 && !/^Loading/.test(${P}.$('.dbody').textContent)`, 15000);
    const mark = () => t.ev(`(() => { const b = ${P}.$('.dbody'), rg = document.createRange(); rg.selectNodeContents(b.firstChild); rg.setEnd(b.firstChild, Math.min(120, b.firstChild.length)); const s = getSelection(); s.removeAllRanges(); s.addRange(rg); document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true })); })()`);

    await t.test('marking text shows an "Ask Claude" button', async () => {
      await mark(); await t.waitFor(`!document.getElementById('askBtn').hidden`, 3000, 'the Ask Claude button');
    });
    await t.test('the panel shows the marked text and where it came from', async () => {
      await t.ev(`document.getElementById('askBtn').click()`); await t.waitFor(`!document.getElementById('ask').hidden`);
      t.ok(/Name:/.test(await t.ev(`document.getElementById('askSel').textContent`)), 'the marked text is quoted');
      const ctx = await t.ev(`document.getElementById('askCtx').textContent`); t.ok(/payments-east-1/.test(ctx) && /checkout/.test(ctx) && /describe/.test(ctx), `context line: ${ctx}`);
    });
    await t.test('a quick prompt streams an answer rendered with code blocks', async () => {
      await t.ev(`document.querySelector('.ask-quick button').click()`); await t.waitFor(`!ASK.running && document.getElementById('askOut').innerHTML.includes('<pre class="code">')`, 15000, 'the finished answer to be shown');
      const html = await t.ev(`document.getElementById('askOut').innerHTML`); t.ok(/ran out of memory/.test(html), 'streamed text'); t.ok(/<pre class="code">kubectl describe pod x/.test(html), 'fenced code is rendered as a code block');
      t.eq(await t.ev(`document.getElementById('askCopy').hidden`), false, 'a Copy button appears');
    });
    await t.test('Claude runs sandboxed and receives the marked text with its context', async () => {
      const call = t.claudeLog()[0]; t.ok(call, 'the claude CLI was invoked');
      const a = call.args; for (const f of ['-p', '--tools', '--strict-mcp-config', '--no-session-persistence', '--disable-slash-commands']) t.ok(a.includes(f), `flag ${f}`);
      t.eq(a[a.indexOf('--tools') + 1], '', 'no tools are enabled');
      t.ok(/Cluster context: payments-east-1 \(production\)/.test(call.prompt), 'the prompt names the cluster and marks it production'); t.ok(/<marked_text>\s*Name:/.test(call.prompt), 'the marked text is delimited');
      t.ok(/Request: Explain this/.test(call.prompt), 'the question is included');
    });
    await t.test('Esc closes the panel', async () => {
      await t.ev(`document.getElementById('askQ').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))`);
      t.eq(await t.ev(`document.getElementById('ask').hidden`), true);
    });
    await t.test('pressing a with nothing marked offers the whole view but sends nothing until you ask', async () => {
      await t.ev(`getSelection().removeAllRanges()`); const before = t.claudeLog().length; await t.key('a'); await t.waitFor(`!document.getElementById('ask').hidden`);
      t.eq(t.claudeLog().length, before, 'opening the panel sent nothing'); await t.ev(`document.getElementById('askClose').click()`);
    });
  },
};
