'use strict';
// Open a resource's ArgoCD application: tracking-id parsing, button states, the :argocd settings dialog,
// validation, persistence, per-environment base URLs and the exact URL handed to the browser (recorded, never opened).
const fs = require('fs');
const path = require('path');

module.exports = {
  scope: {
    panes: [
      { ctx: 'payments-east-1', ns: '_all', kind: 'deployments' }, // production
      { ctx: 'payments-staging-east-1', ns: '_all', kind: 'services' }, // staging
      { ctx: 'payments-dev-east-1', ns: '_all', kind: 'clusterroles.rbac.authorization.k8s.io' }, // dev, cluster-scoped, a discovered type
    ],
    active: 0, nsByCtx: {},
  },
  width: 1700,
  async run(t) {
    const openLog = () => { const f = process.env.FIREDOG_FAKE_LOG + '.open'; return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean) : []; };
    const settingsFile = path.join(t.userData, 'argocd.json');
    const kubeCall = (fn, ...a) => t.ev(`kube.${fn}(...${JSON.stringify(a)})`);
    const toast = () => t.ev(`document.getElementById('toast').textContent`);
    const modalOpen = () => t.ev(`!document.getElementById('modal').hidden`);
    const pick = async (i, name) => { // select a row in pane i, make that pane active and open its side pane
      await t.ev(`(() => { const p = APP.panes[${i}]; p.sel = p.rows.findIndex((o) => o.metadata.name === ${JSON.stringify(name)}); p.render(); APP.active = ${i}; p.openDrawer('yaml'); })()`);
      await t.waitFor(`APP.panes[${i}].drawer && APP.panes[${i}].drawer.name === ${JSON.stringify(name)}`);
    };
    const btn = (i) => t.ev(`(() => { const b = APP.panes[${i}].$('.argobtn'); return { text: b.textContent, off: b.classList.contains('off'), title: b.title }; })()`);
    await t.loaded(0); await t.loaded(1); await t.loaded(2);

    await t.test('parses tracking-ids: app namespace, core kinds, cluster-scoped, colons in names, garbage', async () => {
      const parse = (s) => t.ev(`argoParse(${JSON.stringify(s)})`);
      t.eq(await parse('checkout:apps/Deployment:checkout/checkout-api'), { appNs: '', app: 'checkout', group: 'apps', kind: 'Deployment', ns: 'checkout', name: 'checkout-api' });
      t.eq(await parse('argocd-apps_payments:apps/Deployment:payments/ledger'), { appNs: 'argocd-apps', app: 'payments', group: 'apps', kind: 'Deployment', ns: 'payments', name: 'ledger' });
      t.eq(await parse('shop:/Service:checkout/web'), { appNs: '', app: 'shop', group: '', kind: 'Service', ns: 'checkout', name: 'web' }, 'empty group = core kind');
      t.eq(await parse('platform:rbac.authorization.k8s.io/ClusterRole:/system:reader'), { appNs: '', app: 'platform', group: 'rbac.authorization.k8s.io', kind: 'ClusterRole', ns: '', name: 'system:reader' }, 'empty namespace, colon in the name');
      for (const bad of ['', 'nope', 'a:b', ':apps/Deployment:x/y', 'a b:apps/Deployment:x/y', 'app:apps/Deploy ment:x/y', 'app:apps/Deployment:x/', '../x:apps/Deployment:x/y', 'app:apps/Deployment:x/y\nz']) t.eq(await parse(bad), null, `rejects ${JSON.stringify(bad)}`);
    });

    await t.test('annotations survive the list for every kind (also secret-like and cluster-scoped), last-applied does not', async () => {
      const r = await kubeCall('list', 'payments-east-1', '_all', 'sealedsecrets.bitnami.com');
      t.ok(r.ok && r.data[0].metadata.annotations['argocd.argoproj.io/tracking-id'].startsWith('payments:'), 'tracking-id kept on a secret-like kind');
      t.ok(!('kubectl.kubernetes.io/last-applied-configuration' in r.data[0].metadata.annotations), 'last-applied is still removed');
      t.eq(await t.ev(`APP.panes[2].items.map((o) => o.metadata.annotations && o.metadata.annotations['argocd.argoproj.io/tracking-id']).filter(Boolean)`), ['platform:rbac.authorization.k8s.io/ClusterRole:/fake-reader']);
    });

    await t.test('the ArgoCD button names the app, or is muted with an explanation when there is no tracking-id', async () => {
      await pick(0, 'checkout-api');
      t.eq(await btn(0), { text: 'ArgoCD · checkout', off: false, title: 'Open this application in ArgoCD (o)' });
      await pick(0, 'payments-ledger');
      t.eq((await btn(0)).text, 'ArgoCD · argocd-apps/payments', 'app namespace shown');
      await pick(0, 'checkout-worker');
      t.eq(await btn(0), { text: 'ArgoCD', off: true, title: 'Not managed by ArgoCD (no tracking-id annotation)' });
      await pick(0, 'payments-gateway');
      t.eq((await btn(0)).off, true, 'a malformed annotation counts as not usable');
      await t.sleep(500); await t.screenshot('argocd-button-muted');
      await pick(0, 'checkout-api'); await t.sleep(500); await t.screenshot('argocd-button'); // a hidden window paints a moment late
    });

    await t.test('o and the button explain when the resource is not managed by ArgoCD', async () => {
      await pick(0, 'checkout-worker'); await t.key('o');
      t.eq(await toast(), 'not managed by ArgoCD (no tracking-id annotation)');
      await t.ev(`APP.panes[0].$('.argobtn').click()`); t.eq(await toast(), 'not managed by ArgoCD (no tracking-id annotation)');
      await pick(0, 'payments-gateway'); await t.key('o'); t.ok(/unexpected format/.test(await toast()), 'malformed id explained');
      t.eq(await modalOpen(), false); t.eq(openLog(), []);
    });

    await t.test('with no address saved, o offers to configure it instead of opening anything', async () => {
      await pick(0, 'checkout-api'); await t.key('o');
      await t.waitFor(`!document.getElementById('modal').hidden`);
      t.eq(await t.ev(`document.querySelector('#modalCard h3').textContent`), 'ArgoCD addresses');
      t.ok(/Production/.test(await t.ev(`document.querySelector('#modalCard p').textContent`)), 'says which environment lacks an address');
      t.eq(await t.ev(`document.activeElement.dataset.k`), 'prod', 'focus starts on this cluster environment');
      t.eq(openLog(), []); await t.screenshot('argocd-settings');
    });

    await t.test('the dialog rejects http://evil, javascript:, credentials and bad characters and keeps what was saved', async () => {
      const tryIt = async (v) => {
        await t.ev(`(() => { const i = document.querySelector('#modalCard input[data-k="prod"]'); i.value = ${JSON.stringify(v)}; document.querySelector('#mYes').click(); })()`);
        await t.waitFor(`document.querySelector('#modalCard .argoerr').textContent !== ''`, 5000, `an error for ${v}`);
        t.eq(await modalOpen(), true, `dialog stays open for ${v}`);
      };
      for (const v of ['http://evil.example.com', 'javascript:alert(1)', 'https://user:pw@argocd.example.com', 'https://argo cd.example.com', 'https://exa_mple.com', 'ftp://argocd.example.com', 'https://argocd.example.com/?x=1', 'https://argocd.example.com/#frag', 'https://argocd.example.com/a b', 'https://argo.example.com@evil.example.com', 'not a url', 'https://argocd.example.com/..%2f']) await tryIt(v);
      t.ok(!fs.existsSync(settingsFile), 'nothing was written');
      await t.key('Escape'); t.eq(await modalOpen(), false);
    });

    await t.test('main validates too: the IPC itself refuses bad addresses and normalises good ones', async () => {
      for (const v of ['http://evil.example.com', 'javascript:alert(1)', 'https://u:p@h.example.com', 'https://h.example.com:99999', "https://h.example.com/'", 'https://-bad.example.com', 'https://a..b.example.com', 'https://h.example.com/a%20b']) {
        const r = await kubeCall('argoSet', { prod: v }); t.eq(r.ok, false, `rejects ${v}`); t.ok(/^prod: /.test(r.error || ''), 'names the field');
      }
      t.ok(!fs.existsSync(settingsFile), 'still nothing written');
      const ok = await kubeCall('argoSet', { prod: ' https://argocd-prod.example.com/ ', stg: 'https://argocd.example.com/argo//', dev: 'http://localhost:8080/', misc: 'http://127.0.0.1:9', default: 'https://Argocd.Example.com:8443', junk: 'https://x.example.com' });
      t.eq(ok, { ok: true, data: { prod: 'https://argocd-prod.example.com', stg: 'https://argocd.example.com/argo', dev: 'http://localhost:8080', misc: 'http://127.0.0.1:9', default: 'https://argocd.example.com:8443' } }, 'trailing slashes, case and unknown keys normalised');
      t.eq(JSON.parse(fs.readFileSync(settingsFile, 'utf8')), { urls: (await kubeCall('argoGet')).data }, 'saved in the settings folder');
      t.eq((await kubeCall('argoSet', { stg: 'https://argocd-stg.example.com', prod: 'https://argocd-prod.example.com' })).data, { stg: 'https://argocd-stg.example.com', prod: 'https://argocd-prod.example.com' }, 'empty fields are removed');
    });

    await t.test('a hand-edited settings file is sanitised on read', async () => {
      fs.writeFileSync(settingsFile, JSON.stringify({ urls: { prod: 'https://argocd-prod.example.com', stg: 'javascript:alert(1)', dev: 'http://evil.example.com', default: 'https://u:p@x.example.com' } }));
      t.eq((await kubeCall('argoGet')).data, { prod: 'https://argocd-prod.example.com' }, 'only the valid entry survives');
      fs.writeFileSync(settingsFile, '{not json'); t.eq((await kubeCall('argoGet')).data, {}, 'garbage is ignored');
    });

    await t.test(':argocd opens the dialog, shows what is saved and saves through it', async () => {
      await kubeCall('argoSet', { prod: 'https://argocd-prod.example.com' });
      await t.ev(`openBar(':'); cmd.value = ':argocd'; updHints()`);
      t.ok((await t.ev(`hintList[0].label`)).startsWith('argocd'), 'the command is offered first');
      await t.key('Enter', {}, 'cmd'); await t.waitFor(`!document.getElementById('modal').hidden`);
      t.eq(await t.ev(`document.querySelector('#modalCard input[data-k="prod"]').value`), 'https://argocd-prod.example.com');
      await t.ev(`(() => { document.querySelector('#modalCard input[data-k="stg"]').value = 'https://argocd-stg.example.com/'; document.querySelector('#modalCard input[data-k="default"]').value = 'https://argocd.example.com'; document.querySelector('#mYes').click(); })()`);
      await t.waitFor(`document.getElementById('modal').hidden`);
      t.eq((await kubeCall('argoGet')).data, { prod: 'https://argocd-prod.example.com', stg: 'https://argocd-stg.example.com', default: 'https://argocd.example.com' });
    });

    await t.test('o opens the exact application URL, with a node deep link, from the base of the pane\'s environment', async () => {
      await pick(0, 'checkout-api'); await t.key('o');
      await t.waitUntil(() => openLog().length === 1, 10000, 'the first URL');
      t.eq(openLog()[0], 'https://argocd-prod.example.com/applications/checkout?node=apps%2FDeployment%2Fcheckout%2Fcheckout-api%2F0', 'production base, default-namespace app');
      await pick(0, 'payments-ledger'); await t.ev(`APP.panes[0].$('.argobtn').click()`);
      await t.waitUntil(() => openLog().length === 2, 10000);
      t.eq(openLog()[1], 'https://argocd-prod.example.com/applications/argocd-apps/payments?node=apps%2FDeployment%2Fpayments%2Fpayments-ledger%2F0', 'app namespace form');
      await pick(1, 'checkout-api'); await t.key('o');
      await t.waitUntil(() => openLog().length === 3, 10000);
      t.eq(openLog()[2], 'https://argocd-stg.example.com/applications/checkout?node=%2FService%2Fcheckout%2Fcheckout-api%2F0', 'staging base, core kind has an empty group');
      await pick(2, 'fake-reader'); await t.key('o');
      await t.waitUntil(() => openLog().length === 4, 10000);
      t.eq(openLog()[3], 'https://argocd.example.com/applications/platform?node=rbac.authorization.k8s.io%2FClusterRole%2F%2Ffake-reader%2F0','dev falls back to the default; cluster-scoped has an empty namespace');
      t.eq(await modalOpen(), false);
    });

    await t.test('works from the list without the side pane too', async () => {
      await t.ev(`(() => { const p = APP.panes[0]; p.closeDrawer(); p.sel = p.rows.findIndex((o) => o.metadata.name === 'checkout-api'); p.render(); APP.active = 0; })()`);
      await t.key('o'); await t.waitUntil(() => openLog().length === 5, 10000);
      t.ok(openLog()[4].includes('/applications/checkout?'), 'opened');
    });

    await t.test('the IPC cannot be used to open arbitrary addresses', async () => {
      const n = openLog().length;
      for (const id of ['javascript:alert(1)', 'https://evil.example.com', 'app:apps/Deployment:x/y\n@evil', 'a/../b:apps/Deployment:x/y', 42, null, { app: 'x' }]) {
        const r = await t.ev(`kube.argoOpen('payments-east-1', ${JSON.stringify(id)})`); t.eq(r.ok, false, `refuses ${JSON.stringify(id)}`);
      }
      t.eq((await t.ev(`kube.argoOpen('--bad ctx', 'a:apps/Deployment:x/y')`)).ok, false, 'bad context refused');
      t.eq(openLog().length, n, 'nothing was opened');
    });

    await t.test('an environment without an address and no default asks to configure it', async () => {
      await kubeCall('argoSet', { prod: 'https://argocd-prod.example.com' });
      const n = openLog().length;
      await pick(1, 'checkout-api'); await t.key('o'); await t.waitFor(`!document.getElementById('modal').hidden`);
      t.ok(/Staging/.test(await t.ev(`document.querySelector('#modalCard p').textContent`)));
      await t.ev(`(() => { document.querySelector('#modalCard input[data-k="stg"]').value = 'https://argocd-stg.example.com'; document.querySelector('#mYes').click(); })()`);
      await t.waitUntil(() => openLog().length === n + 1, 10000, 'it opens right after saving');
      t.ok(openLog()[n].startsWith('https://argocd-stg.example.com/applications/checkout?'));
    });
  },
};
