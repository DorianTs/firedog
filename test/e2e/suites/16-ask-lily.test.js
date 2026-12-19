'use strict';
// Ask Lily: the Ask panel in "Lily" mode. Facts about the selected resource are collected read-only in main, listed for the user,
// and sent (with a free-text question) to the sandboxed fake claude. Nothing secret may be in the prompt.
module.exports = {
  scope: { panes: [{ ctx: 'payments-east-1', ns: 'payments', kind: 'pods' }], active: 0, nsByCtx: {} },
  async run(t) {
    const P = 'APP.panes[0]', CTX = 'payments-east-1', POD = 'payments-gateway-5c7d-abc12';
    const panelOpen = () => t.ev(`!document.getElementById('ask').hidden`);
    const last = () => { const l = t.claudeLog(); return l[l.length - 1]; };
    const select = (name) => t.ev(`(() => { ${P}.sel = ${P}.rows.findIndex((o) => m(o).name === '${name}'); ${P}.render(); return ${P}.sel; })()`);
    const answered = () => t.waitFor(`!ASK.running && document.getElementById('askOut').innerHTML.includes('ran out of memory')`, 15000, 'the answer');
    const SECRETS = ['tok-FAKE-1234', 'hunter2', 'aHVudGVyMi1GQUtF', 'AgBy3i4OJSWK'];
    await t.loaded();

    await t.test('the Ask Lily bar sits at the right of the top bar and its hint rotates through what to ask about the resource you are on', async () => {
      t.ok((await select(POD)) >= 0, 'the failing pod is in the list');
      const r = await t.ev(`(() => { const b = document.getElementById('lilyBar').getBoundingClientRect(), top = document.getElementById('top').getBoundingClientRect(), g = document.getElementById('lilyGo'); return { right: Math.round(top.right - b.right), text: g.textContent, other: document.getElementById('cmd').getBoundingClientRect().right < b.left }; })()`);
      t.ok(r.right <= 24, `flush right (${r.right}px from the edge)`); t.ok(/Ask Lily/.test(r.text), 'the button says Ask Lily'); t.eq(r.other, true, 'it is right of the command bar');
      t.eq(await t.ev(`document.querySelectorAll('.lilybtn, .dlily').length`), 0, 'no per-pane / side-pane Lily buttons any more');
      const hint = (i) => t.ev(`(() => { lilyHint = ${i}; paintLilyHint(); return document.getElementById('lilyIn').placeholder; })()`);
      t.eq(await hint(0), `Ask about ${POD}`, 'names the resource you are on'); t.eq(await hint(1), 'Explain this resource'); t.eq(await hint(2), 'Why is this failing?');
      await t.ev(`lilyHint = 0; lilyRetype()`); // the hint is typed into the box a few characters at a time
      await t.waitFor(`(() => { const v = document.getElementById('lilyIn').placeholder; return v.length > 1 && v.length < 'Ask about ${POD}'.length && 'Ask about ${POD}'.startsWith(v.replace('▍', '')); })()`, 3000, 'a partly typed hint');
      await t.waitFor(`document.getElementById('lilyIn').placeholder === 'Ask about ${POD}'`, 8000, 'the whole hint');
      await t.waitFor(`(() => { const v = document.getElementById('lilyIn').placeholder; return v !== 'Ask about ${POD}' && v.length < 'Ask about ${POD}'.length + 1; })()`, 8000, 'the hint to be erased again, then the next one typed');
    });

    await t.test('⇧A opens the Lily window; asking from the bar opens Lily with the labels, collects now and sends the question', async () => {
      await t.key('A'); await t.waitFor(`!document.getElementById('ask').hidden && ASK.mode === 'lily'`); t.eq(await t.ev(`document.activeElement.id`), 'askQ', '⇧A opens the Lily window with the cursor in its question box, not in the top bar');
      t.eq(t.claudeLog().length, 0, 'opening it asks nothing'); await t.ev(`document.getElementById('askClose').click()`);
      await t.ev(`document.getElementById('lilyIn').value = 'Why does the proxy sidecar keep restarting?'`);
      await t.key('Enter', {}, 'document.getElementById("lilyIn")');
      await t.waitFor(`!document.getElementById('ask').hidden && ASK.mode === 'lily'`);
      t.ok(/Lily/.test(await t.ev(`document.getElementById('askTitle').textContent`)), 'title says Lily');
      t.eq(await t.ev(`document.querySelector('.ask-sel-wrap').hidden`), true, 'the marked-text box is hidden');
      t.eq(await t.ev(`[...document.querySelectorAll('#lilyChips .lchip')].map((c) => c.textContent.replace('×', '').trim()).join('|')`), `cluster ${CTX}|namespace payments|Pod ${POD}`, 'labels: cluster, namespace and resource');
      await answered();
      await t.waitFor(`document.querySelectorAll('#lilyList li').length >= 6 && /in total/.test(document.getElementById('lilyNote').textContent)`, 15000, 'the collected list');
      const items = await t.ev(`[...document.querySelectorAll('#lilyList li')].map((l) => l.textContent)`);
      for (const want of ['Resource manifest', 'describe', 'Events', 'Owner chain', 'Pod and container status', 'Logs: app (current', 'Logs: app (previous']) t.ok(items.some((i) => i.includes(want)), `lists ${want}: ${items.join(' | ')}`);
      t.ok(items.every((i) => /chars/.test(i)), 'every entry shows its size');
      t.ok(/local Claude CLI/.test(await t.ev(`document.getElementById('lilyData').textContent`)), 'the destination is stated');
      const call = last(), a = call.args;
      for (const f of ['-p', '--tools', '--strict-mcp-config', '--no-session-persistence', '--disable-slash-commands']) t.ok(a.includes(f), `flag ${f}`);
      t.eq(a[a.indexOf('--tools') + 1], '', 'no tools');
      const p = call.prompt;
      t.ok(p.includes('Question: Why does the proxy sidecar keep restarting?'), 'the question is included');
      t.ok(/Cluster context: payments-east-1 \(production\)/.test(p) && new RegExp(`Resource: \\S+ ${POD}`).test(p), 'names the cluster (production) and the resource');
      for (const x of ['### Resource manifest', '### kubectl describe', '### Events for this object', '### Owner chain', '### Pod and container status', '### Logs: app (current', '### Logs: app (previous container', '### Logs: proxy (current']) t.ok(p.includes(x), `has ${x}`);
      t.ok(p.includes('Back-off restarting failed container') && !p.includes('unrelated object event'), 'only this object\'s events');
      t.ok(p.includes(`Pod/${POD} -> ReplicaSet/payments-gateway-5c7d -> Deployment/payments-gateway`), 'owner chain Pod -> ReplicaSet -> Deployment');
      t.ok(p.includes('OOMKilled'), 'container last state'); t.ok(p.includes('ERROR payment declined'), 'log lines');
      t.ok(p.length < 80000, `prompt size ${p.length}`);
      t.ok(/<pre class="code">kubectl describe pod x/.test(await t.ev(`document.getElementById('askOut').innerHTML`)), 'answer rendered with the markdown renderer');
    });

    await t.test('no secret values are in the prompt: env values by name, last-applied, secretKeyRef by reference only', async () => {
      const p = last().prompt;
      for (const s of SECRETS) t.ok(!p.includes(s), `prompt must not contain ${s}`);
      t.ok(/API_TOKEN[\s\S]{0,40}<redacted>/.test(p), 'a secret-named env var is shown as redacted');
      t.ok(p.includes('REGION') && p.includes('east-1'), 'other env values stay');
      t.ok(p.includes('db-credentials'), 'secretKeyRef shown by reference');
    });

    await t.test('every section is capped and the total stays well below the 80000 limit, with visible truncation markers', async () => {
      const r = await t.ev(`kube.lilyCollect('${CTX}', 'payments', 'pods', '${POD}')`);
      t.ok(r.ok, r.error); t.ok(r.data.chars <= 60000 && r.data.text.length <= 60000, `total ${r.data.chars}`);
      const log = r.data.sections.find((s) => s.id === 'log:app'); t.ok(log && log.truncated && log.chars <= 8200, 'the log tail is capped');
      t.ok(r.data.text.includes('[truncated:'), 'a visible marker');
    });

    await t.test('nothing is collected when Lily opens, only when the question is sent', async () => {
      await t.ev(`document.getElementById('askClose').click()`); const before = t.claudeLog().length;
      await t.ev(`openLily(${P})`); await t.waitFor(`ASK.mode === 'lily' && !document.getElementById('ask').hidden`);
      t.eq(await t.ev(`ASK.lily.cache`), null, 'no facts were read from the cluster');
      t.ok(/nothing yet/.test(await t.ev(`document.getElementById('lilyList').textContent`)) && /nothing is collected until you ask/.test(await t.ev(`document.getElementById('lilyNote').textContent`)), 'the list says so');
      t.eq(t.claudeLog().length, before, 'and nothing was sent');
      await t.ev(`document.getElementById('askQ').value = 'what is wrong?'; document.getElementById('askGo').click()`); await answered();
      t.ok(await t.ev(`!!ASK.lily.cache && document.querySelectorAll('#lilyList li').length >= 6`), 'asking collected the facts'); t.eq(t.claudeLog().length, before + 1);
    });

    await t.test('the labels can be removed one by one, removing a level removes what depends on it, and "delete all labels" gives a general question', async () => {
      const chips = () => t.ev(`[...document.querySelectorAll('#lilyChips .lchip')].map((c) => c.dataset.k).join()`);
      const x = (k) => t.ev(`document.querySelector('#lilyChips .lchip[data-k="${k}"] .x').click()`);
      const ask = async (q) => { const n = t.claudeLog().length; await t.ev(`document.getElementById('askQ').value = ${JSON.stringify(q)}; document.getElementById('askGo').click()`); await t.waitUntil(() => t.claudeLog().length > n, 10000, 'the question'); await t.waitFor(`!ASK.running`, 15000); return last().prompt; };
      t.eq(await chips(), 'ctx,ns,res');
      await x('res'); t.eq(await chips(), 'ctx,ns');
      let p = await ask('How do pods get scheduled?');
      t.ok(!p.includes('<resource_data>') && !p.includes('Resource:') && p.includes('Namespace: payments') && p.includes('Cluster context: payments-east-1'), 'without the resource label no facts are sent, cluster and namespace remain');
      t.ok(/nothing collected/.test(await t.ev(`document.getElementById('lilyNote').textContent`)), 'the list says nothing was collected');
      await t.ev(`openLily(${P})`); await x('ns'); t.eq(await chips(), 'ctx', 'removing the namespace removes the resource too');
      await x('ctx'); t.eq(await chips(), '', 'removing the cluster removes everything');
      t.ok(/general question/.test(await t.ev(`document.getElementById('lilyChips').textContent`)) && (await t.ev(`!document.querySelector('.lchipall')`)), 'the empty state says it is a general question');
      await t.ev(`openLily(${P})`); t.eq(await chips(), 'ctx,ns,res', 'a new window starts with all the labels');
      await t.ev(`document.querySelector('.lchipall').click()`); t.eq(await chips(), '', 'delete all labels clears them in one click');
      p = await ask('What is a StatefulSet?');
      t.ok(!p.includes('<resource_data>') && !p.includes('Cluster context') && !p.includes('Namespace:') && p.includes('Question: What is a StatefulSet?'), 'a general question carries no cluster context at all');
    });

    await t.test('the bar button with an empty box only opens Lily with the hint as a draft; with text in the box it asks right away', async () => {
      await t.ev(`document.getElementById('askClose').click()`); await t.ev(`${P}.setKind('deployments')`);
      await t.waitFor(`${P}.kind === 'deployments' && ${P}.rows.length > 0 && !${P}.loading`, 15000);
      await select('payments-gateway'); await t.key('Enter'); await t.waitFor(`${P}.drawer`);
      let before = t.claudeLog().length;
      await t.ev(`lilyHint = 2; paintLilyHint(); document.getElementById('lilyIn').value = ''; document.getElementById('lilyGo').click()`);
      await t.waitFor(`!document.getElementById('ask').hidden && ASK.mode === 'lily'`); await t.sleep(600);
      t.eq(await t.ev(`document.getElementById('askQ').value`), 'Why is this failing?', 'the hint is the draft, ready to change');
      t.eq(await t.ev(`ASK.running`), false, 'nothing is running'); t.eq(await t.ev(`ASK.lily.cache`), null, 'nothing was collected'); t.eq(t.claudeLog().length, before, 'nothing was sent');
      await t.ev(`document.getElementById('askGo').click()`); await t.waitUntil(() => t.claudeLog().length > before, 15000, 'the draft to send when asked');
      let p = last().prompt; t.ok(p.includes('Question: Why is this failing?'), 'it asks the draft');
      t.ok(p.includes('### Pods of this workload') && p.includes(POD) && p.includes('CrashLoopBackOff'), 'workload pod states');
      t.ok(!p.includes('### Logs:'), 'workloads do not pull logs');
      t.eq(await t.ev(`document.getElementById('askQ').placeholder.includes('Lily')`), true);
      await t.ev(`document.getElementById('askClose').click()`); before = t.claudeLog().length;
      await t.ev(`document.getElementById('lilyIn').value = 'how many replicas does it want?'; document.getElementById('lilyGo').click()`); await t.waitUntil(() => t.claudeLog().length > before, 15000, 'typed text to be asked at once');
      p = last().prompt; t.ok(p.includes('Question: how many replicas does it want?'), 'typed text is asked as is'); t.eq(await t.ev(`document.getElementById('lilyIn').value`), '', 'the box is cleared');
      await t.ev(`document.getElementById('askClose').click()`);
    });

    await t.test('secrets and secret-like custom types contribute metadata only', async () => {
      const core = await t.ev(`kube.lilyCollect('${CTX}', 'checkout', 'secrets', 'db-credentials')`); t.ok(core.ok, core.error);
      t.ok(core.data.text.includes('db-credentials') && core.data.text.includes('"password"'), 'name and key names are present');
      t.ok(!core.data.sections.some((s) => /describe/.test(s.title)), 'no describe for secrets');
      const like = await t.ev(`kube.lilyCollect('${CTX}', 'payments', 'sealedsecrets.bitnami.com', 'api-keys')`); t.ok(like.ok, like.error);
      for (const r of [core, like]) for (const s of SECRETS) t.ok(!r.data.text.includes(s), `no ${s} in ${r.data.text.slice(0, 40)}`);
      t.ok(!like.data.text.includes('encryptedData') && !like.data.text.includes('last-applied'), 'no ciphertext, no annotations');
    });

    await t.test('arguments are validated like the other handlers', async () => {
      for (const bad of [`'${CTX}', 'payments', 'pods', 'x; id'`, `'${CTX}', 'payments', 'pods; id', 'x'`, `'${CTX}', 'pay ments', 'pods', 'x'`, `'${CTX}', 'payments', 'pods', ''`]) t.eq((await t.ev(`kube.lilyCollect(${bad})`)).ok, false, bad);
    });

    await t.test('the logs tab has a Summarize button that sends the loaded lines to Lily', async () => {
      await t.ev(`document.getElementById('askClose').click()`); await t.ev(`${P}.setKind('pods')`);
      await t.waitFor(`${P}.kind === 'pods' && ${P}.rows.length > 0 && !${P}.loading`, 15000); await select(POD);
      await t.key('l'); await t.waitFor(`${P}.drawer && ${P}.drawer.tab === 'logs' && ${P}.logBuf.length >= 150`, 15000, 'log lines');
      t.eq(await t.ev(`!!${P}.$('.lgS')`), true, 'the button exists in the logs toolbar');
      const before = t.claudeLog().length; await t.ev(`${P}.$('.lgS').click()`);
      await t.waitUntil(() => t.claudeLog().length > before, 10000, 'the summary request'); await answered();
      const p = last().prompt;
      t.ok(p.includes('### Log lines of container') && p.includes('ERROR payment declined') && /Group repeated lines/.test(p) && /error classes with counts/.test(p) && /first and last timestamp/.test(p), 'instruction and log lines');
      t.ok(p.length < 80000, 'size'); t.eq(await t.ev(`ASK.mode`), 'lily');
      await t.ev(`${P}.closeDrawer()`);
    });

    await t.test('Esc closes the panel; Ask Claude still works afterwards and is not in Lily mode', async () => {
      await t.ev(`document.getElementById('askQ').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))`);
      t.eq(await panelOpen(), false);
      await select(POD); await t.key('Enter'); await t.waitFor(`${P}.drawer && ${P}.$('.dbody').textContent.length > 50 && !/^Loading/.test(${P}.$('.dbody').textContent)`, 15000);
      await t.ev(`(() => { const b = ${P}.$('.dbody'), rg = document.createRange(); rg.selectNodeContents(b.firstChild); rg.setEnd(b.firstChild, Math.min(80, b.firstChild.length)); const s = getSelection(); s.removeAllRanges(); s.addRange(rg); })()`);
      const before = t.claudeLog().length; await t.key('a'); await t.waitFor(`!document.getElementById('ask').hidden`);
      t.eq(await t.ev(`ASK.mode`), 'claude'); t.eq(await t.ev(`document.getElementById('askTitle').textContent`), '✦ Ask Claude'); t.eq(await t.ev(`document.getElementById('lilyData').hidden`), true);
      await t.ev(`document.querySelector('.ask-quick button').click()`); await t.waitUntil(() => t.claudeLog().length > before, 10000, 'Ask Claude request');
      t.ok(/<marked_text>/.test(last().prompt) && !/<resource_data>/.test(last().prompt), 'the old prompt shape is unchanged');
      await t.ev(`document.getElementById('askClose').click()`); await t.ev(`${P}.closeDrawer()`);
    });

    await t.test('a decoded-secret view is never offered to Lily', async () => {
      await t.ev(`${P}.setContext('payments-dev-east-1'); ${P}.setKind('secrets')`); // dev: no production confirmation before revealing
      await t.waitFor(`${P}.ctx === 'payments-dev-east-1' && ${P}.kind === 'secrets' && ${P}.rows.length > 0 && !${P}.loading`, 15000);
      await t.key('Enter'); await t.waitFor(`${P}.drawer`); await t.key('x'); await t.waitFor(`${P}.drawer.tab === 'decoded' && ${P}.decoded`, 15000, 'decoded values');
      const before = t.claudeLog().length; await t.ev(`document.getElementById('lilyIn').value = 'what is this?'; document.getElementById('lilyGo').click()`); await t.sleep(300);
      t.eq(await panelOpen(), false, 'the panel stays closed'); t.eq(t.claudeLog().length, before);
    });
  },
};
