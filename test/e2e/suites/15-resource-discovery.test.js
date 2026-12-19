'use strict';
// Resource discovery: every type the cluster serves can be opened, hand-written views keep winning, and the safety rules hold for discovered types.
// The saved pane is a cluster-scoped type that has no hand-written view, so restoring it also proves the list works before discovery has finished.
module.exports = {
  scope: { panes: [{ ctx: 'payments-east-1', ns: '_all', kind: 'clusterroles.rbac.authorization.k8s.io' }], active: 0, nsByCtx: {} },
  async run(t) {
    const P = 'APP.panes[0]', CTX = 'payments-east-1';
    const modalOpen = () => t.ev(`!document.getElementById('modal').hidden`);
    const del = () => t.fakeLog().filter((l) => l.startsWith('delete'));
    const hint = (q) => t.ev(`(() => { openBar(':'); cmd.value = ':${q}'; hintSel = 0; updHints(); const l = hintList.map((h) => h.label); closeBar(true); return l; })()`);
    const goto = async (kind, ctx = CTX) => { await t.ev(`${ctx === CTX ? '' : `${P}.setContext('${ctx}');`} ${P}.setKind('${kind}')`); await t.waitFor(`${P}.kind === '${kind}' && ${P}.ctx === '${ctx}' && ${P}.items.length > 0 && !${P}.loading`, 15000, `${kind} to load`); };
    const cols = () => t.ev(`[...${P}.el.querySelectorAll('th')].map(h => h.textContent).join()`);
    const ipc = (js) => t.ev(`kube.${js}`);
    await t.loaded();
    await t.waitFor(`APP.api['${CTX}'] && APP.api['${CTX}'].rows`, 15000, 'API discovery');

    await t.test('a saved cluster-scoped type without a hand-written view restores and lists', async () => {
      t.eq(await t.ev(`${P}.items.length`), 2); t.eq(await t.ev(`${P}.k.cluster`), true, 'scope comes from discovery'); t.eq(await t.ev(`${P}.$('.ns').disabled`), true);
      t.eq(await cols(), 'Name,Age');
    });

    await t.test('discovery reads the verbs the way kubectl prints them (comma-separated), so editing and deleting stay possible', async () => {
      const r = await t.ev(`kube.resources('${CTX}')`); t.ok(r.ok, r.error);
      const dep = r.data.find((x) => x.id === 'deployments.apps'), cs = r.data.find((x) => x.id === 'componentstatuses');
      t.ok(dep && ['get', 'list', 'update', 'delete'].every((v) => dep.verbs.includes(v)), `deployments verbs: ${dep && dep.verbs}`); t.eq(cs.verbs, ['get', 'list'], 'read-only types stay read-only');
    });

    await t.test('types without a hand-written view are found in the command bar by name, short name and kind', async () => {
      for (const [q, want] of [['endpoints', 'Endpoints'], ['pdb', 'PodDisruptionBudget'], ['role', 'Role'], ['cert', 'Certificate'], ['sealedsecret', 'SealedSecret'], ['cs', 'ComponentStatus']]) {
        const l = await hint(q); t.ok(l[0] && l[0].includes(want), `:${q} → ${l[0]}`);
      }
      t.ok((await hint('pdb'))[0].includes('policy'), 'the API group is shown next to a discovered type');
    });

    await t.test('hand-written views win: no duplicate generic entry for the same type', async () => {
      const ids = await t.ev(`paletteKinds('${CTX}').map((k) => k.id)`);
      for (const dup of ['deployments.apps', 'ingresses.networking.k8s.io', 'pods', 'secrets']) t.eq(ids.filter((i) => i === dup).length, dup === 'pods' || dup === 'secrets' ? 1 : 0, dup);
      t.ok(ids.includes('deployments') && ids.includes('ingresses'), 'the hand-written ids stay');
      t.ok((await hint('deploy'))[0].includes('Deployments'), ':deploy is still the hand-written view');
      t.ok(ids.includes('events') && ids.includes('events.events.k8s.io'), 'a second group that serves the same plural stays reachable under its full name');
    });

    await t.test('a discovered namespaced type lists with generic columns and opens YAML', async () => {
      await goto('endpoints'); t.eq(await t.ev(`${P}.items.length`), 2); t.eq(await cols(), 'Namespace,Name,Age'); t.eq(await t.ev(`${P}.$('.ns').disabled`), false);
      await t.ev(`${P}.sel = 0; ${P}.render()`); await t.key('Enter'); await t.waitFor(`${P}.drawer`); await t.key('y');
      await t.waitFor(`${P}.$('.dbody').textContent.includes('metadata')`); t.ok((await t.ev(`${P}.$('.dbody').textContent`)).includes('checkout-api'));
      await t.key('ArrowLeft'); await t.ev(`${P}.closeDrawer()`);
    });

    await t.test('custom resources get the CRD\'s own printer columns (unsafe or wide-only ones are dropped)', async () => {
      await goto('certificates.cert-manager.io'); await t.waitFor(`/Ready/.test([...${P}.el.querySelectorAll('th')].map(h => h.textContent).join())`, 10000, 'printer columns');
      t.eq(await cols(), 'Namespace,Name,Ready,Secret,Age');
      t.ok(await t.ev(`[...${P}.el.querySelectorAll('.pill.s-bad')].some(p => p.textContent === 'False')`), 'a certificate that is not ready is flagged');
      t.ok(await t.ev(`[...${P}.el.querySelectorAll('.pill.s-ok')].some(p => p.textContent === 'True')`), 'and a ready one is green');
    });

    await t.test('secret-like types: values stripped from lists, YAML redacted, no describe, kept away from Claude', async () => {
      await goto('sealedsecrets.bitnami.com');
      const items = await t.ev(`JSON.stringify(${P}.items)`); t.ok(!/CIPHERTEXT|last-applied/.test(items), 'nothing secret-like reached the page');
      await t.ev(`${P}.sel = 0; ${P}.render()`); await t.key('Enter'); await t.waitFor(`${P}.drawer && ${P}.drawer.tab === 'yaml'`);
      t.eq(await t.ev(`[...${P}.el.querySelectorAll('.dtabs button')].map(b => b.textContent).join()`), 'yaml,related', 'only the redacted YAML is offered');
      await t.waitFor(`${P}.$('.dbody').textContent.includes('metadata')`); const y = await t.ev(`${P}.$('.dbody').textContent`);
      t.ok(y.includes('<redacted>') && !/CIPHERTEXT|c2VhbGVk/.test(y), 'ciphertext and the last-applied annotation are redacted');
      t.eq(await t.ev(`${P}.$('.dbody').hasAttribute('data-secret')`), true, 'the view is marked as secret');
      await t.ev(`(() => { const b = ${P}.$('.dbody'), rg = document.createRange(); rg.selectNodeContents(b); const s = getSelection(); s.removeAllRanges(); s.addRange(rg); document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true })); })()`); await t.sleep(300);
      t.eq(await t.ev(`markedSelection()`), null, 'nothing to send to Claude'); await t.ev(`getSelection().removeAllRanges()`);
      const d = await ipc(`describe('${CTX}', 'payments', 'sealedsecrets.bitnami.com', 'api-keys')`); t.eq(d.ok, false); t.ok(/redacted/.test(d.error), d.error);
      await t.ev(`${P}.closeDrawer()`);
    });

    await t.test('deleting a discovered type asks first on production; Esc deletes nothing', async () => {
      await goto('poddisruptionbudgets.policy'); await t.key('d', { ctrlKey: true }); await t.waitFor(`!document.getElementById('modal').hidden`);
      t.ok(/PRODUCTION/.test(await t.ev(`document.getElementById('modalCard').textContent`))); t.eq(await t.ev(`document.activeElement.id`), 'mNo', 'Cancel is the default');
      await t.key('Escape'); t.eq(del().length, 0);
      await t.key('d', { ctrlKey: true }); await t.waitFor(`!document.getElementById('modal').hidden`); await t.key('ArrowRight'); await t.key('Enter'); await t.waitFor(`document.getElementById('modal').hidden`); await t.sleep(300);
      t.eq(del().length, 1); t.eq(del()[0], 'delete poddisruptionbudgets.policy checkout-api-pdb -n=checkout');
    });

    await t.test('cluster-critical types need the exact name typed, on any environment', async () => {
      await goto('clusterroles.rbac.authorization.k8s.io'); const name = await t.ev(`${P}.cur().metadata.name`);
      await t.key('d', { ctrlKey: true }); await t.waitFor(`!document.getElementById('modal').hidden`);
      t.eq(await t.ev(`!!document.getElementById('mTyped')`), true, 'a type-the-name box'); t.eq(await t.ev(`document.getElementById('mYes').disabled`), true);
      await t.key('Enter', {}, 'document.getElementById("mTyped")'); t.eq(await modalOpen(), true, 'Enter alone does not confirm');
      const type = (v) => t.ev(`(() => { const i = document.getElementById('mTyped'); i.value = ${JSON.stringify(v)}; i.dispatchEvent(new Event('input')); return document.getElementById('mYes').disabled; })()`);
      t.eq(await type(name.slice(0, -1)), true, 'a partial name is not enough'); t.eq(await type(name), false, 'the exact name enables Delete');
      await t.key('Escape'); t.eq(await modalOpen(), false); t.eq(del().length, 1, 'cancelled: nothing more was deleted');
      await t.key('d', { ctrlKey: true }); await t.waitFor(`!document.getElementById('modal').hidden`); await type(name); await t.ev(`document.getElementById('mYes').click()`);
      await t.waitFor(`document.getElementById('modal').hidden`); await t.sleep(300); t.eq(del().length, 2); t.eq(del()[1], `delete clusterroles.rbac.authorization.k8s.io ${name}`);
    });

    await t.test('hand-written critical kinds (namespaces) ask for the name even on a dev cluster', async () => {
      await goto('namespaces', 'payments-dev-east-1'); await t.key('d', { ctrlKey: true }); await t.waitFor(`!document.getElementById('modal').hidden`);
      t.eq(await t.ev(`!!document.getElementById('mTyped')`), true); await t.key('Escape'); t.eq(del().length, 2, 'nothing deleted');
      await t.ev(`${P}.setContext('${CTX}')`);
    });

    await t.test('types that cannot be deleted say so instead of asking', async () => {
      await goto('componentstatuses'); await t.key('d', { ctrlKey: true }); await t.sleep(200);
      t.eq(await modalOpen(), false); t.ok(/cannot be deleted/.test(await t.ev(`document.getElementById('toast').textContent`)));
    });

    await t.test(':api lists every type; Enter opens it (the hand-written view when there is one)', async () => {
      await t.ev(`${P}.setKind('apiresources')`); await t.waitFor(`${P}.kind === 'apiresources' && ${P}.items.length > 30`, 15000, 'the type list');
      t.eq(await t.ev(`${P}.$('.ns').disabled`), true); t.ok(/Name,Kind,Group,Version,Scope,Short names,Verbs,View/.test(await cols()), await cols());
      const view = (id) => t.ev(`${P}.items.find(o => o.metadata.name === '${id}').spec.view`);
      t.eq(await view('deployments.apps'), 'custom view'); t.eq(await view('endpoints'), 'generic');
      const open = async (id, kind) => { await t.ev(`${P}.setKind('apiresources')`); await t.waitFor(`${P}.items.length > 30`); await t.ev(`${P}.sel = ${P}.rows.findIndex(o => o.metadata.name === '${id}'); ${P}.render()`); await t.key('Enter'); await t.waitFor(`${P}.kind === '${kind}'`, 5000, `${id} to open`); };
      await open('deployments.apps', 'deployments'); await open('endpoints', 'endpoints'); await open('events.events.k8s.io', 'events.events.k8s.io');
      await t.ev(`${P}.setKind('apiresources')`); await t.waitFor(`${P}.items.length > 30`); await t.key('d', { ctrlKey: true }); await t.sleep(200); t.eq(await modalOpen(), false, 'the list itself cannot be deleted from');
    });

    await t.test('main refuses anything the cluster did not report, and keeps rejecting injection', async () => {
      for (const k of ['nosuchthing', 'foos.example.com', 'pods --all-namespaces', '../etc/passwd', 'Pods', '-A', '']) {
        const r = await ipc(`list('${CTX}', '_all', ${JSON.stringify(k)})`); t.eq(r.ok, false, `list ${JSON.stringify(k)}`);
      }
      t.ok(/doesn't have a resource type/.test((await ipc(`list('${CTX}', '_all', 'nosuchthing')`)).error));
      t.eq((await ipc(`yaml('${CTX}', 'checkout', 'endpoints', 'bad name; x')`)).ok, false);
      t.eq((await ipc(`crdcols('${CTX}', 'deployments.apps')`)).ok, false, 'only custom resources have printer columns');
      t.eq((await ipc(`list('${CTX}', 'bad ns', 'endpoints')`)).ok, false);
      t.eq((await ipc(`list('${CTX}', '_all', 'endpoints')`)).ok, true, 'while a discovered type works');
    });

    await t.test('a cluster that does not serve a type reports it', async () => {
      const r = await ipc(`list('orders-east-1', '_all', 'httproutes.gateway.networking.k8s.io')`); t.eq(r.ok, false); t.ok(/doesn't have a resource type/.test(r.error), r.error);
    });

    await t.test('when discovery is not allowed, the old rules apply (hand-written kinds and custom-resource names)', async () => {
      const C = 'legacy-production-main';
      t.eq((await ipc(`resources('${C}')`)).ok, false, 'discovery fails here');
      t.eq((await ipc(`list('${C}', '_all', 'pods')`)).ok, true);
      t.eq((await ipc(`list('${C}', '_all', 'httproutes.gateway.networking.k8s.io')`)).ok, true, 'dotted custom-resource names still pass');
      t.eq((await ipc(`list('${C}', '_all', 'endpoints')`)).ok, false, 'an undiscovered core type does not');
    });
  },
};
