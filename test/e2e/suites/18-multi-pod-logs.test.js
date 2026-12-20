'use strict';
// Merged multi-pod logs: `l` on a workload tails all of its pods in one colour-coded, time-ordered stream.
// The followed view re-reads the selector quickly in this suite (test hook) so a new pod shows up without a 10 s wait.
process.env.FIREDOG_MLOGS_RESOLVE_MS = '600';
const fs = require('fs');

module.exports = {
  scope: { panes: [{ ctx: 'payments-east-1', ns: '_all', kind: 'deployments' }], active: 0, nsByCtx: {} },
  width: 1700,
  async run(t) {
    const P = 'APP.panes[0]';
    const mlogs = () => { const f = process.env.FIREDOG_FAKE_LOG + '.mlogs'; return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => { const [pid, pod, c] = l.split(' '); return { pid: +pid, pod, c }; }) : []; };
    const mark = (n) => fs.writeFileSync(process.env.FIREDOG_FAKE_LOG + '.' + n, '');
    const select = (kind, name) => t.ev(`(async () => { const p = ${P}; if (p.kind !== '${kind}') p.setKind('${kind}'); for (let i = 0; i < 100 && !p.items.some((o) => o.metadata.name === '${name}'); i++) await new Promise((r) => setTimeout(r, 100)); p.sel = p.rows.findIndex((o) => o.metadata.name === '${name}'); p.render(); return p.sel; })()`);
    const lines = () => t.ev(`JSON.stringify(${P}.ml ? ${P}.ml.lines.filter((l) => !l.sys).map((l) => [l.i, l.c, l.k, l.text]) : [])`).then(JSON.parse);
    const dom = () => t.ev(`JSON.stringify([...${P}.$('.dbody').querySelectorAll('.l-pod')].map((s) => [s.dataset.i, s.textContent.trim(), s.style.color]))`).then(JSON.parse);
    const closeLogs = () => t.ev(`${P}.closeDrawer()`);
    await t.loaded();

    await t.test('l on a Deployment opens one merged view of all its pods and containers', async () => {
      await select('deployments', 'checkout-api'); await t.key('l');
      await t.waitFor(`${P}.drawer && ${P}.drawer.tab === 'logs' && ${P}.ml && ${P}.ml.lines.length >= 24`, 15000, 'lines of 2 pods x 2 containers');
      t.eq(await t.ev(`[...${P}.el.querySelectorAll('.dtabs button')].map(b => b.textContent).join()`), 'describe,yaml,logs,related');
      const started = mlogs().filter((s, i, a) => a.findIndex((x) => x.pod === s.pod && x.c === s.c) === i).map((s) => `${s.pod}/${s.c}`).sort();
      t.eq(started, ['checkout-api-7d9f8b6c4-q8w1n/app', 'checkout-api-7d9f8b6c4-q8w1n/sidecar', 'checkout-api-7d9f8b6c4-x2k9p/app', 'checkout-api-7d9f8b6c4-x2k9p/sidecar'], 'one stream per container, resolved by main from the selector');
    });
    await t.test('lines of the pods are merged in timestamp order', async () => {
      const ls = await lines(); t.ok(ls.length >= 24);
      t.ok(ls.every((l, i) => i === 0 || ls[i - 1][2] <= l[2]), 'non-decreasing timestamps across pods');
      t.eq(new Set(ls.map((l) => l[0])).size, 2, 'both pods contribute');
      const pods = new Set(ls.slice(0, 24).map((l) => l[0] + l[1])); t.ok(pods.size > 1, 'the first lines are interleaved, not one pod after another');
    });
    await t.test('every line carries a short pod prefix (with the container when a pod has several) in a stable colour per pod', async () => {
      // wait until every stream has delivered (a slow CI runner paints the first pod before the others arrive)
      await t.waitUntil(async () => { const x = await dom(); return new Set(x.map((y) => y[1])).size >= 4; }, 20000, 'lines from all four pod/container streams');
      const d = await dom(); t.ok(d.length >= 24);
      t.eq([...new Set(d.map((x) => x[1]))].sort(), ['q8w1n/app', 'q8w1n/sidecar', 'x2k9p/app', 'x2k9p/sidecar']);
      const byPod = {}; d.forEach(([i, , col]) => { (byPod[i] = byPod[i] || new Set()).add(col); });
      t.ok(Object.values(byPod).every((s) => s.size === 1), 'one colour per pod'); t.eq(new Set(Object.values(byPod).map((s) => [...s][0])).size, 2, 'different pods, different colours');
      t.eq(await t.ev(`${P}.$('.dtools').querySelectorAll('.lgChip').length`), 2, 'a legend chip per pod');
    });
    await t.test('the prefix can be switched off and on', async () => {
      await t.ev(`${P}.$('.lgX').click()`); t.eq((await dom()).length, 0, 'no pod names'); t.ok((await t.ev(`${P}.$('.dbody').textContent`)).includes('line 3'));
      await t.ev(`${P}.$('.lgX').click()`); t.ok((await dom()).length > 0);
    });
    await t.test('the pod picker filters the view to a single pod, chips switch pods on and off', async () => {
      await t.ev(`(() => { const s = ${P}.$('.lgPod'); s.value = ${P}.ml.pods.values().next().value.i; s.dispatchEvent(new Event('change')); })()`);
      t.eq(new Set((await dom()).map((x) => x[0])).size, 1, 'only one pod is shown');
      await t.ev(`(() => { const s = ${P}.$('.lgPod'); s.value = ''; s.dispatchEvent(new Event('change')); })()`); t.eq(new Set((await dom()).map((x) => x[0])).size, 2, 'all pods again');
      await t.ev(`${P}.$('.lgChip').click()`); t.eq(new Set((await dom()).map((x) => x[0])).size, 1, 'a pod switched off disappears');
      await t.ev(`${P}.$('.lgChip').click()`); t.eq(new Set((await dom()).map((x) => x[0])).size, 2);
    });
    await t.test('find (/) searches the merged text', async () => {
      await t.ev(`${P}.logFollow = false`); await t.ev(`${P}.setDrawerFocus(true)`); await t.key('/');
      await t.ev(`(() => { const q = ${P}.$('.fq'); q.value = 'ERROR'; q.dispatchEvent(new Event('input')); })()`);
      await t.waitFor(`${P}.find.total === 4`, 5000, 'one ERROR line per stream');
      await t.ev(`${P}.closeFind()`);
    });
    await t.test('the filter box filters the merged lines', async () => {
      await t.ev(`(() => { const q = ${P}.$('.lgQ'); q.value = 'line 5'; q.dispatchEvent(new Event('input')); })()`);
      const n = await t.ev(`${P}.$('.dbody').querySelectorAll('.l-pod').length`); t.eq(n, 4, 'one "line 5" per stream');
      await t.ev(`(() => { const q = ${P}.$('.lgQ'); q.value = ''; q.dispatchEvent(new Event('input')); })()`);
    });
    await t.test('closing the view kills every spawned kubectl', async () => {
      const pids = [...new Set(mlogs().map((s) => s.pid))]; t.eq(pids.length, 4); t.ok(pids.every((p) => t.alive(p)), 'streams run while the view is open');
      await closeLogs(); let dead = false; for (let i = 0; i < 40 && !dead; i++) { await t.sleep(100); dead = pids.every((p) => !t.alive(p)); } t.ok(dead, 'no orphan kubectl processes');
      t.eq(await t.ev(`${P}.ml`), null);
    });

    await t.test('following picks up a pod that appears and marks one that disappears', async () => {
      await select('deployments', 'metrics-agent'); await t.ev(`${P}.logFollow = true`); await t.key('l');
      await t.waitFor(`${P}.ml && ${P}.ml.pods.size === 3 && ${P}.ml.lines.length >= 18`, 15000, 'three pods');
      t.eq(await t.ev(`[...${P}.ml.pods.values()].map((p) => p.short).sort().join()`), '0,1,2');
      mark('newpod'); await t.waitFor(`${P}.ml.pods.size === 4`, 10000, 'the new pod to be found');
      await t.waitFor(`${P}.ml.lines.some((l) => !l.sys && ${P}.ml.pods.get(l.i).short === '3')`, 10000, 'lines of the new pod');
      await t.waitFor(`${P}.$('.dbody').textContent.includes('pod 3 joined')`, 5000, 'a joined marker');
      mark('droppod'); await t.waitFor(`[...${P}.ml.pods.values()].some((p) => p.short === '1' && p.state === 'gone')`, 10000, 'the vanished pod to be marked');
      await t.waitFor(`${P}.$('.dbody').textContent.includes('pod 1 is gone')`, 5000, 'a gone marker in the stream');
      t.ok(await t.ev(`!![...${P}.$('.dtools').querySelectorAll('.lgChip.gone')].length`), 'and on its chip');
    });
    await t.test('stopping the followed view leaves no process behind', async () => {
      const pids = [...new Set(mlogs().filter((s) => /metrics-agent/.test(s.pod)).map((s) => s.pid))]; t.ok(pids.length >= 4);
      await t.ev(`${P}.closeDrawer()`); let dead = false; for (let i = 0; i < 40 && !dead; i++) { await t.sleep(100); dead = pids.every((p) => !t.alive(p)); } t.ok(dead, 'all followed streams are gone');
    });

    await t.test('a workload with 150 pods is capped, and the view says so', async () => {
      await select('daemonsets', 'batch-worker'); await t.key('l');
      await t.waitFor(`${P}.ml && ${P}.ml.total === 150 && ${P}.ml.lines.length >= 120`, 20000, 'the capped fan-out');
      t.eq(await t.ev(`${P}.ml.pods.size`), 20, 'at most 20 pods'); t.ok(/Showing the newest 20 of 150 pods/.test(await t.ev(`${P}.$('.dbody').textContent`)), 'a visible cap message');
      t.ok(/20 of 150 pods/.test(await t.ev(`${P}.$('.lgCap').textContent`)) && !(await t.ev(`${P}.$('.lgCap').hidden`)), 'and a badge in the toolbar');
      await t.ev(`${P}.closeDrawer()`);
    });
    await t.test('a Service resolves its selector, a CronJob resolves its jobs\' pods, a Job its own', async () => {
      await select('services', 'checkout-api'); await t.key('l');
      await t.waitFor(`${P}.ml && ${P}.ml.pods.size === 2`, 10000, 'service pods'); await t.ev(`${P}.closeDrawer()`);
      await select('cronjobs', 'nightly-backup'); await t.key('l');
      await t.waitFor(`${P}.ml && ${P}.ml.pods.size === 1 && ${P}.ml.lines.length >= 6`, 10000, 'cronjob pods'); t.eq(await t.ev(`[...${P}.ml.pods.values()][0].short`), '28391'); await t.ev(`${P}.closeDrawer()`);
      await t.ev(`${P}.logFollow = false`); await select('jobs', 'nightly-backup-28391'); await t.key('l'); // not following: the view ends by itself
      await t.waitFor(`${P}.ml && ${P}.ml.pods.size === 1 && ${P}.ml.ended && ${P}.$('.dbody').textContent.includes('all streams ended')`, 10000, 'job pods, finished'); await t.ev(`${P}.closeDrawer()`);
    });
    await t.test('main refuses what the page must not ask for', async () => {
      const call = (args) => t.ev(`kube.mlogsStart(...${JSON.stringify(args)}).then((r) => r.ok ? 'ok' : r.error)`);
      t.ok(/bad kind/.test(await call(['payments-east-1', 'checkout', 'secrets', 'db-credentials', {}, 9001])), 'not a workload kind');
      t.ok(/bad kind/.test(await call(['payments-east-1', 'checkout', 'pods', 'checkout-worker-0', {}, 9002])), 'pods keep their own single-pod path');
      t.ok(/bad name/.test(await call(['payments-east-1', 'checkout', 'deployments', 'x; rm -rf /', {}, 9003])), 'name validated');
      t.ok(/bad namespace/.test(await call(['payments-east-1', '_all', 'deployments', 'checkout-api', {}, 9004])), 'one namespace is required');
      t.ok(/unsupported label selector/.test(await call(['payments-east-1', 'checkout', 'replicasets', 'evil-rs', {}, 9005])), 'a selector value that is not a valid label is refused');
      t.eq(mlogs().filter((s) => /evil|rm/.test(s.pod)).length, 0, 'nothing was spawned');
    });
    await t.test('single-pod logs are untouched', async () => {
      await t.ev(`${P}.setKind('pods')`); await select('pods', 'checkout-worker-0'); await t.key('l');
      await t.waitFor(`${P}.drawer && ${P}.drawer.tab === 'logs' && ${P}.logBuf.length > 50`, 10000); t.eq(await t.ev(`${P}.ml || null`), null, 'not the merged view');
      t.ok(await t.ev(`!!${P}.$('.lgP')`), 'the previous button is still there'); await t.waitFor(`${P}.$('.dbody').textContent.includes('handled request')`, 5000, 'the single-pod lines');
      await t.ev(`${P}.closeDrawer()`);
    });
  },
};
