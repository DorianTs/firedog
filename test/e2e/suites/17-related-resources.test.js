'use strict';
// "Related resources" (X): what is the selected object connected to? Resolved in main.js from the fake cluster's ownerReferences, selectors and volumes.
module.exports = {
  scope: { panes: [{ ctx: 'payments-east-1', ns: 'checkout', kind: 'deployments' }], active: 0, nsByCtx: {} },
  width: 1700,
  async run(t) {
    const P = `APP.panes[0]`;
    const titles = () => t.ev(`JSON.stringify(${P}.rel.data.groups.map(g => g.title))`).then(JSON.parse);
    const names = (title) => t.ev(`JSON.stringify((${P}.rel.data.groups.find(g => g.title === ${JSON.stringify(title)}) || { items: [] }).items.map(e => e.name))`).then(JSON.parse);
    const ready = () => t.waitFor(`${P}.drawer && ${P}.drawer.tab === 'related' && ${P}.rel && ${P}.rel.data`, 15000, 'related data');
    const select = (name) => t.ev(`(() => { ${P}.filter = ''; ${P}.render(); ${P}.sel = ${P}.rows.findIndex(o => o.metadata.name === ${JSON.stringify(name)}); ${P}.render(); return ${P}.sel; })()`);
    const kindIs = async (kind, name) => { await t.waitFor(`${P}.kind === ${JSON.stringify(kind)} && !${P}.loading && ${P}.cur() && ${P}.cur().metadata.name === ${JSON.stringify(name)}`, 15000, `${kind} ${name} selected`); };
    await t.loaded();

    await t.test('the X shortcut opens the related tab of the selected deployment, grouped', async () => {
      await select('checkout-api'); await t.key('X'); await ready();
      t.eq(await t.ev(`[...${P}.el.querySelectorAll('.dtabs button')].map(b => b.textContent).join()`), 'describe,yaml,logs,related');
      t.eq(await t.ev(`${P}.drawerFocus`), true, 'the list inside the side pane has the keyboard');
      const g = await titles();
      for (const want of ['ReplicaSets', 'Pods', 'ConfigMaps', 'Secrets', 'PersistentVolumeClaims', 'ServiceAccount', 'Services', 'Autoscaled by']) t.ok(g.includes(want), `group ${want} in ${g}`);
      t.eq(await names('ReplicaSets'), ['checkout-api-7d9f8b6c4']); t.eq(await names('Pods'), ['checkout-api-7d9f8b6c4-q8w1n', 'checkout-api-7d9f8b6c4-x2k9p'], 'pods reached through the ReplicaSet');
      t.eq(await names('Services'), ['checkout-api'], 'the service whose selector matches the pod template');
      t.eq(await names('Autoscaled by'), ['checkout-api']); t.eq(await names('ConfigMaps'), ['app-config']);
      t.eq(await t.ev(`${P}.$('.drel .rtitle').textContent.trim().startsWith('ReplicaSets')`), true, 'rendered with group headings');
      t.ok(await t.ev(`!!${P}.$('.drel .rrow .pill.s-ok')`), 'status pills (pods, ready counts) are shown');
      await t.screenshot('deployment-related');
    });
    await t.test('there is no Related button on the main page; the related tab opens the same view', async () => {
      await t.key('Escape'); await t.waitFor(`!${P}.drawer`);
      t.eq(await t.ev(`!!${P}.$('.relbtn') || [...document.querySelectorAll('button')].some((b) => /Related/.test(b.textContent))`), false, 'no header button');
      await t.ev(`${P}.openDrawer('describe')`);
      await t.ev(`${P}.$('.dtabs button[data-t="related"]').click()`); await ready(); await t.ev(`${P}.setDrawerFocus(true)`);
    });
    await t.test('arrows pick an entry and Enter jumps to that object', async () => {
      await t.key('ArrowDown'); // ReplicaSet -> first pod
      t.eq(await t.ev(`${P}.rel.flat[${P}.rel.sel].kind`), 'pods');
      await t.key('Enter'); await kindIs('pods', 'checkout-api-7d9f8b6c4-q8w1n');
      t.eq(await t.ev(`${P}.drawer`), null, 'the main page shows the resource: the side pane is closed'); t.eq(await t.ev(`${P}.filter`), '', 'and the list is not filtered down to it');
      t.ok(await t.ev(`${P}.rows.length > 1`), 'the whole list is there around the selected row');
      await t.key('X'); await ready();
    });
    await t.test('a pod shows its owner chain, services, config, volume, account and node', async () => {
      const g = await titles();
      for (const want of ['Owned by', 'ConfigMaps', 'Secrets', 'PersistentVolumeClaims', 'ServiceAccount', 'Node', 'Services']) t.ok(g.includes(want), `group ${want} in ${g}`);
      t.eq(await names('Owned by'), ['checkout-api', 'checkout-api-7d9f8b6c4'], 'Deployment and ReplicaSet, nearest first after sorting by name');
      t.eq(await names('Secrets'), ['db-credentials']); t.eq(await names('Node'), ['ip-10-0-1-10.ec2.internal']); t.eq(await names('Services'), ['checkout-api']);
      await t.screenshot('pod-related');
    });
    await t.test('Backspace goes back to where you came from', async () => {
      await t.key('Backspace'); await kindIs('deployments', 'checkout-api');
      t.eq(await t.ev(`${P}.drawer`), null, 'back on the main page, side pane closed');
    });
    await t.test('services list their pods, endpoints, ingresses and routes', async () => {
      await t.ev(`${P}.setKind('services')`); await t.waitFor(`${P}.kind === 'services' && ${P}.items.length`);
      await select('checkout-api'); await t.key('X'); await ready();
      t.eq((await names('Pods (selector)')).length, 2); t.eq(await names('Workloads'), ['checkout-api']); t.eq(await names('Ingresses'), ['shop']); t.eq(await names('Routes'), ['checkout-api-route']);
      t.eq(await t.ev(`${P}.rel.data.groups.find(g => g.title === 'Endpoints').items[0].badge[0]`), '2 ready');
    });
    await t.test('an ingress resolves its backend services (missing ones flagged), pods behind them and TLS secret', async () => {
      await t.ev(`${P}.setKind('ingresses')`); await t.waitFor(`${P}.kind === 'ingresses' && ${P}.items.length`);
      await select('shop'); await t.key('X'); await ready();
      t.eq(await names('Services'), ['checkout-api', 'legacy-gone']); t.eq(await t.ev(`${P}.rel.flat.find(e => e.name === 'legacy-gone').badge[0]`), 'missing');
      t.eq((await names('Pods behind them')).length, 2); t.eq(await names('Secrets'), ['shop-tls-secret']);
    });
    await t.test('an HTTPRoute resolves its backend service, pods and gateway', async () => {
      await t.ev(`${P}.setKind('httproutes.gateway.networking.k8s.io')`); await t.waitFor(`${P}.kind.startsWith('httproutes') && ${P}.items.length`);
      await select('checkout-api-route'); await t.key('X'); await ready();
      t.eq(await names('Services'), ['checkout-api']); t.eq((await names('Pods behind them')).length, 2); t.eq(await names('Attached to'), ['main-gateway']);
    });
    await t.test('a statefulset, a cronjob and an HPA follow ownerReferences and scale targets', async () => {
      await t.ev(`${P}.setKind('statefulsets')`); await t.waitFor(`${P}.kind === 'statefulsets' && ${P}.items.length`); await select('redis-ha-server'); await t.key('X'); await ready();
      t.eq((await names('Pods')).length, 3);
      await t.ev(`${P}.ns = 'payments'; ${P}.setKind('cronjobs')`); await t.waitFor(`${P}.kind === 'cronjobs' && ${P}.items.length`); await select('nightly-backup'); await t.key('X'); await ready();
      t.eq(await names('Jobs'), ['nightly-backup-28391']); t.eq(await names('Pods'), ['nightly-backup-28391'], 'cronjob -> job -> pod');
      await t.ev(`${P}.ns = 'checkout'; ${P}.setKind('horizontalpodautoscalers')`); await t.waitFor(`${P}.kind === 'horizontalpodautoscalers' && ${P}.items.length`); await select('checkout-api'); await t.key('X'); await ready();
      t.eq(await names('Scales'), ['checkout-api']);
    });
    await t.test('config objects and volumes show who uses them, PVC and PV point at each other', async () => {
      await t.ev(`${P}.setKind('configmaps')`); await t.waitFor(`${P}.kind === 'configmaps' && ${P}.items.length`); await select('app-config'); await t.key('X'); await ready();
      t.eq((await names('Pods using it')).length, 2); t.eq(await names('Workloads using it'), ['checkout-api']);
      await t.ev(`${P}.setKind('persistentvolumeclaims')`); await t.waitFor(`${P}.kind === 'persistentvolumeclaims' && ${P}.items.length`); await select('checkout-cache'); await t.key('X'); await ready();
      t.eq(await names('Volume'), ['pv-checkout-cache']); t.eq((await names('Pods using it')).length, 2);
      await t.key('Enter'); await kindIs('persistentvolumes', 'pv-checkout-cache'); t.eq(await t.ev(`${P}.drawer`), null); await t.key('X'); await ready();
      t.eq(await names('Claim'), ['checkout-cache'], 'the PV points back at its claim');
    });
    await t.test('a node lists its pods; jumping to one in another namespace switches the namespace', async () => {
      await t.ev(`${P}.setKind('nodes')`); await t.waitFor(`${P}.kind === 'nodes' && ${P}.items.length`); await select('ip-10-0-1-10.ec2.internal'); await t.key('X'); await ready();
      const pods = await names('Pods'); t.ok(pods.includes('payments-ledger-0') && pods.includes('checkout-api-7d9f8b6c4-x2k9p'), `pods on the node: ${pods}`);
      t.eq(await t.ev(`${P}.ns`), 'checkout');
      await t.ev(`${P}.rel.sel = ${P}.rel.flat.findIndex(e => e.name === 'payments-ledger-0'); ${P}.renderRelated(true)`); await t.key('Enter'); await kindIs('pods', 'payments-ledger-0');
      t.eq(await t.ev(`${P}.ns`), 'payments', 'followed the pod into its namespace');
    });
    await t.test('secrets show who uses them and never expose data', async () => {
      await t.ev(`${P}.ns = 'checkout'; ${P}.setKind('secrets')`); await t.waitFor(`${P}.kind === 'secrets' && ${P}.items.length`); await select('db-credentials'); await t.key('X'); await ready();
      t.ok((await names('Pods using it')).length >= 2, 'pods that reference the secret');
      const raw = await t.ev(`kube.related('payments-east-1', 'checkout', 'secrets', 'db-credentials').then(r => JSON.stringify(r))`);
      t.ok(!/hunter2|aHVudGVy|password|FAKE/i.test(raw), 'no secret value, key name or annotation in the payload');
      t.ok(!/hunter2|aHVudGVy|FAKE/.test(await t.ev(`${P}.$('.drel').textContent`)), 'nor on screen');
    });
    await t.test('an object with no relations says so; bad input is rejected', async () => {
      await t.ev(`${P}.ns = 'checkout'; ${P}.setKind('configmaps')`); await t.waitFor(`${P}.kind === 'configmaps' && ${P}.items.length`); await select('unused-config'); await t.key('X'); await ready();
      t.eq(await t.ev(`${P}.rel.data.groups.length`), 0); t.ok(/No related resources found/.test(await t.ev(`${P}.$('.drel').textContent`)));
      t.eq(await t.ev(`kube.related('payments-east-1', 'checkout', 'pods; rm -rf', 'x').then(r => r.ok)`), false);
      t.eq(await t.ev(`kube.related('payments-east-1', '_all', 'deployments', 'checkout-api').then(r => r.ok)`), false, 'a namespaced object needs a namespace');
    });
  },
};
