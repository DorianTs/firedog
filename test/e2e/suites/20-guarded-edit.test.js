'use strict';
// Guarded edit (key e / Edit button): editor -> server-side dry run + diff -> confirmation -> replace pinned to the resourceVersion.
// The fake kubectl records real replaces as "replace <Kind>/<name> -n=<ns> replicas=<n>" and dry runs as "dryrun ..."; it keeps one
// object version in <fake log>.rv, which the tests bump to simulate somebody else's write.
const fs = require('fs');

module.exports = {
  scope: { panes: [{ ctx: 'payments-dev-east-1', ns: 'checkout', kind: 'deployments' }], active: 0, nsByCtx: {} },
  async run(t) {
    const P = 'APP.panes[0]', DEV = 'payments-dev-east-1', PROD = 'payments-east-1';
    const RV = process.env.FIREDOG_FAKE_LOG + '.rv';
    const bump = () => fs.writeFileSync(RV, String(Number(fs.existsSync(RV) ? fs.readFileSync(RV, 'utf8') : 0) + 5));
    const writes = () => t.fakeLog().filter((l) => l.startsWith('replace '));
    const dry = () => t.fakeLog().filter((l) => l.startsWith('dryrun '));
    const modalOpen = () => t.ev(`!document.getElementById('modal').hidden`);
    const modalTitle = () => t.ev(`document.querySelector('#modalCard h3').textContent`);
    const toastText = () => t.ev(`document.getElementById('toast').textContent`);
    const click = (sel) => t.ev(`${P}.$('${sel}').click()`);
    const text = () => t.ev(`${P}.$('.etext').value`);
    const diffText = () => t.ev(`${P}.$('.ediff').textContent`);
    const edit = (from, to) => t.ev(`(() => { const ta = ${P}.$('.etext'); ta.value = ta.value.replace(${JSON.stringify(from)}, ${JSON.stringify(to)}); ta.dispatchEvent(new Event('input')); })()`);
    const pick = (name) => t.ev(`${P}.sel = ${P}.rows.findIndex((o) => m(o).name === '${name}'); ${P}.render()`);
    const open = async (kind, name, ctx = DEV) => { // switch the pane, select the object, press e
      await t.ev(`${P}.closeDrawer(true); ${ctx === (await t.ev(`${P}.ctx`)) ? '' : `${P}.setContext('${ctx}');`} ${P}.setKind('${kind}')`);
      await t.waitFor(`${P}.kind === '${kind}' && ${P}.ctx === '${ctx}' && ${P}.items.length > 0 && !${P}.loading`, 15000, `${kind} on ${ctx}`);
      await pick(name); await t.key('e');
      await t.waitFor(`${P}.edit && ${P}.edit.orig !== null`, 10000, 'the editor to load');
    };
    const review = async () => { await click('.eRev'); await t.waitFor(`!${P}.$('.ediff').hidden && !${P}.edit.busy`, 10000, 'the review'); };
    const answer = async (yes) => { await t.waitFor(`!document.getElementById('modal').hidden`); await t.ev(`document.querySelector('#modal ${yes ? '#mYes' : '#mNo'}').click()`); };
    const applyNow = async () => { // click Apply, answer the dialog (the caller typed the name if one is needed) and wait for the result toast
      await t.ev(`(() => { const x = document.getElementById('toast'); x.hidden = true; x.textContent = ''; })()`);
      await t.ev(`document.querySelector('#modal #mYes').click()`);
      await t.waitFor(`/updated/.test(document.getElementById('toast').textContent)`, 10000, 'the result toast');
    };
    await t.loaded();
    await t.waitFor(`APP.api['${DEV}'] && APP.api['${DEV}'].rows`, 15000, 'API discovery');

    await t.test('key e opens the editor with the manifest (no status, no managed fields) and focuses it', async () => {
      await open('deployments', 'checkout-api');
      const x = await text();
      t.ok(x.includes('kind: Deployment') && x.includes('replicas: 2') && x.includes('resourceVersion'), 'the object is there');
      t.ok(!/^status:/m.test(x) && !x.includes('managedFields'), 'read-only parts are left out');
      t.eq(await t.ev(`${P}.drawer.tab`), 'edit'); t.eq(await t.ev(`${P}.$('.dedit').classList.contains('on')`), true, 'the Edit button shows the mode');
      t.eq(await t.ev(`document.activeElement === ${P}.$('.etext')`), true, 'the editor has the keyboard');
      t.eq(await t.ev(`${P}.$('.eRev').disabled`), true, 'nothing to review before an edit'); t.eq(await t.ev(`${P}.$('.eApp').disabled`), true);
    });

    await t.test('the Edit button does the same', async () => {
      await t.ev(`${P}.closeDrawer()`); await t.ev(`document.activeElement.blur()`);
      await t.key('y'); await t.waitFor(`${P}.drawer && ${P}.drawer.tab === 'yaml'`);
      await click('.dedit'); await t.waitFor(`${P}.edit && ${P}.edit.orig !== null`);
      t.eq(await t.ev(`${P}.drawer.tab`), 'edit'); t.ok((await text()).includes('name: checkout-api'));
    });

    await t.test('Review shows the server-side dry run as a diff and enables Apply; nothing is written', async () => {
      await edit('replicas: 2', 'replicas: 3'); t.eq(await t.ev(`${P}.$('.eRev').disabled`), false);
      await review();
      t.ok(/^\+\s+"replicas": 3,?$/.test(await t.ev(`${P}.$('.ediff .d-add').textContent`)), 'the new value is an addition'); t.ok(/^-\s+"replicas": 2,?$/.test(await t.ev(`${P}.$('.ediff .d-del').textContent`)), 'the old one a removal');
      t.eq(await t.ev(`${P}.$('.eApp').disabled`), false); t.eq(dry().length, 1, 'one dry run'); t.eq(writes().length, 0, 'no real write yet');
      await t.screenshot('review-diff');
    });

    await t.test('typing after a review invalidates it', async () => {
      await edit('replicas: 3', 'replicas: 4');
      t.eq(await t.ev(`${P}.$('.eApp').disabled`), true); t.eq(await t.ev(`${P}.$('.ediff').hidden`), true);
      await edit('replicas: 4', 'replicas: 3');
    });

    await t.test('a dry-run error is shown and blocks Apply', async () => {
      await edit('replicas: 3', 'replicas: -1'); await review();
      t.ok(/not accepted/.test(await diffText()) && /Invalid value: -1/.test(await diffText()), 'server validation error shown');
      t.eq(await t.ev(`${P}.$('.eApp').disabled`), true); t.eq(await t.ev(`!!${P}.edit.reviewed`), false);
      await t.screenshot('dry-run-error');
      t.eq(writes().length, 0);
      await edit('replicas: -1', 'replicas: 3');
    });

    await t.test('an edit that changes name, kind or namespace is refused (and apply cannot skip the check)', async () => {
      const good = await text();
      const bad = {
        name: good.replace('\n  name: checkout-api\n', '\n  name: other-api\n'),
        kind: good.replace('\nkind: Deployment\n', '\nkind: StatefulSet\n'),
        namespace: good.replace('\n  namespace: checkout\n', '\n  namespace: payments\n'),
      };
      for (const [what, manifest] of Object.entries(bad)) {
        t.ok(manifest !== good, `${what} was changed`);
        await t.ev(`(() => { const ta = ${P}.$('.etext'); ta.value = ${JSON.stringify(manifest)}; ta.dispatchEvent(new Event('input')); })()`); await review();
        t.ok(/not accepted/.test(await diffText()), `${what}: review refuses`); t.eq(await t.ev(`${P}.$('.eApp').disabled`), true, `${what}: no Apply`);
        const r = await t.ev(`kube.editApply('${DEV}', 'checkout', 'deployments', 'checkout-api', ${JSON.stringify(manifest)})`);
        t.eq(r.ok, false, `${what}: a direct apply is refused too`);
        if (what !== 'namespace') t.ok(/different object/.test(r.error), `${what}: ${r.error}`);
      }
      t.eq(writes().length, 0, 'nothing was written');
      await t.ev(`(() => { const ta = ${P}.$('.etext'); ta.value = ${JSON.stringify(good)}; ta.dispatchEvent(new Event('input')); })()`);
    });

    await t.test('a manifest without its resourceVersion, with several documents or over 1 MB is refused', async () => {
      const good = await text(), args = (m2) => `'${DEV}', 'checkout', 'deployments', 'checkout-api', ${JSON.stringify(m2)}`;
      let r = await t.ev(`kube.editReview(${args(good.replace(/\n {2}resourceVersion: .*\n/, '\n'))})`); t.ok(!r.ok && /resourceVersion/.test(r.error), `no resourceVersion: ${r.error}`);
      r = await t.ev(`kube.editReview(${args(good + '\n---\n' + good)})`); t.ok(!r.ok && /one document/.test(r.error), `two documents: ${r.error}`);
      r = await t.ev(`kube.editReview(${args(good + '\n# ' + 'x'.repeat(1100000))})`); t.ok(!r.ok && /larger than 1 MB/.test(r.error), `oversized: ${r.error}`);
      r = await t.ev(`kube.editReview(${args('')})`); t.ok(!r.ok && /empty/.test(r.error), 'empty');
      // and in the editor itself
      await t.ev(`(() => { const ta = ${P}.$('.etext'); ta.value = ${JSON.stringify(good)} + '\\n# ' + 'x'.repeat(1100000); ta.dispatchEvent(new Event('input')); })()`);
      await click('.eRev'); await t.waitFor(`!${P}.$('.ediff').hidden`); t.ok(/larger than 1 MB/.test(await diffText()), 'the editor explains');
      t.eq(await t.ev(`${P}.$('.eApp').disabled`), true); t.eq(writes().length, 0);
      await t.ev(`(() => { const ta = ${P}.$('.etext'); ta.value = ${JSON.stringify(good)}; ta.dispatchEvent(new Event('input')); })()`);
    });

    await t.test('someone else changed the object: refused with a clear message, Reload brings the new version', async () => {
      bump();
      await edit('replicas: 2', 'replicas: 3'); await review();
      t.ok(/changed since you opened it/.test(await diffText()), 'review says it changed'); t.eq(await t.ev(`${P}.$('.eApp').disabled`), true);
      const r = await t.ev(`kube.editApply('${DEV}', 'checkout', 'deployments', 'checkout-api', ${P}.$('.etext').value)`);
      t.ok(!r.ok && /changed since you opened it/.test(r.error), 'a direct apply is refused'); t.eq(writes().length, 0);
      const before = await t.ev(`${P}.edit.orig.match(/resourceVersion: (\\d+)/)[1]`);
      await click('.eRel'); await answer(true); // dirty: asks before throwing the edit away
      await t.waitFor(`${P}.edit && ${P}.edit.orig !== null && !${P}.edit.orig.includes('resourceVersion: ${before}')`, 10000, 'the reloaded manifest');
      t.ok((await text()).includes('replicas: 2'), 'the reloaded text replaces the edit');
    });

    await t.test('a change that lands between review and apply is caught at apply time', async () => {
      await edit('replicas: 2', 'replicas: 3'); await review();
      bump();
      await click('.eApp'); await answer(true);
      await t.waitFor(`/changed since you opened it/.test(${P}.$('.ediff').textContent)`, 10000, 'the conflict message');
      t.ok(/changed since you opened it/.test(await toastText()), 'toast too'); t.eq(writes().length, 0, 'nothing applied');
      await click('.eRel'); await answer(true); await t.waitFor(`${P}.edit && ${P}.edit.orig !== null && !${P}.$('.etext').value.includes('replicas: 3')`);
    });

    await t.test('dev: a confirmation with Cancel as the default, the diff in it; cancel applies nothing, Apply does and refreshes', async () => {
      await edit('replicas: 2', 'replicas: 3'); await review();
      await click('.eApp'); await t.waitFor(`!document.getElementById('modal').hidden`);
      t.eq(await modalTitle(), 'Apply changes to Deployment?'); t.eq(await t.ev(`!!document.getElementById('mTyped')`), false, 'no typing needed on dev');
      t.eq(await t.ev(`document.activeElement.id`), 'mNo', 'Cancel is the default'); const body = await t.ev(`document.querySelector('#modalCard p').textContent`);
      t.ok(body.includes('"replicas": 3') && body.includes('checkout-api') && body.includes(DEV), 'the dialog carries the change');
      await t.screenshot('confirm-dev');
      await answer(false); t.eq(writes().length, 0, 'cancel applies nothing'); t.eq(await t.ev(`${P}.drawer.tab`), 'edit', 'still editing');
      const items = await t.ev(`${P}.items.length`); await t.ev(`window.__itemsBefore = ${P}.items`);
      await click('.eApp'); await applyNow();
      t.eq(writes(), ['replace Deployment/checkout-api -n=checkout replicas=3'], 'exactly one real write'); t.ok(items > 0);
      await t.waitFor(`${P}.drawer && ${P}.drawer.tab === 'yaml' && !${P}.edit`, 5000, 'back to the YAML view');
      await t.waitFor(`${P}.items !== window.__itemsBefore`, 10000, 'the list to refresh');
    });

    await t.test('production: the object name must be typed, Esc applies nothing', async () => {
      const n = writes().length;
      await open('deployments', 'checkout-api', PROD);
      await edit('replicas: 2', 'replicas: 5'); await review();
      await click('.eApp'); await t.waitFor(`!document.getElementById('modal').hidden`);
      t.eq(await t.ev(`!!document.getElementById('mTyped')`), true, 'a box to type in'); t.ok((await t.ev(`document.querySelector('#modalCard').textContent`)).includes('PRODUCTION'));
      t.eq(await t.ev(`document.getElementById('mYes').disabled`), true);
      await t.ev(`(() => { const i = document.getElementById('mTyped'); i.value = 'checkout'; i.dispatchEvent(new Event('input')); })()`); t.eq(await t.ev(`document.getElementById('mYes').disabled`), true, 'a wrong name does not unlock it');
      await t.key('Enter', {}, `document.getElementById('mTyped')`); t.eq(await modalOpen(), true, 'Enter with a wrong name does nothing');
      await t.screenshot('confirm-prod');
      await t.key('Escape'); await t.waitFor(`document.getElementById('modal').hidden`); t.eq(writes().length, n, 'Esc applies nothing');
      await click('.eApp'); await t.waitFor(`!document.getElementById('modal').hidden`);
      await t.ev(`(() => { const i = document.getElementById('mTyped'); i.value = 'checkout-api'; i.dispatchEvent(new Event('input')); })()`);
      t.eq(await t.ev(`document.getElementById('mYes').disabled`), false); await applyNow();
      t.eq(writes().slice(n), ['replace Deployment/checkout-api -n=checkout replicas=5']);
    });

    await t.test('a discovered type works, namespaced: PodDisruptionBudget on dev', async () => {
      const n = writes().length;
      await open('poddisruptionbudgets.policy', 'checkout-api-pdb');
      t.ok((await text()).includes('kind: PodDisruptionBudget'), 'its YAML');
      await edit('\nmetadata:\n', '\nmetadata:\n  labels:\n    team: checkout\n'); await review();
      t.ok((await t.ev(`[...${P}.el.querySelectorAll('.ediff .d-add')].map((x) => x.textContent).join('|')`)).includes('"team": "checkout"'), 'the label shows up as an addition');
      await click('.eApp'); await t.waitFor(`!document.getElementById('modal').hidden`); t.eq(await t.ev(`!!document.getElementById('mTyped')`), false); await applyNow();
      t.eq(writes().slice(n).length, 1); t.ok(writes()[n].startsWith('replace PodDisruptionBudget/checkout-api-pdb -n=checkout'));
    });

    await t.test('a cluster-critical type asks for the name even on dev (cluster-scoped, discovered)', async () => {
      const n = writes().length;
      await open('clusterroles.rbac.authorization.k8s.io', 'fake-reader');
      await edit('\nmetadata:\n', '\nmetadata:\n  labels:\n    team: platform\n'); await review();
      await click('.eApp'); await t.waitFor(`!document.getElementById('modal').hidden`);
      t.eq(await t.ev(`!!document.getElementById('mTyped')`), true, 'typeBox on a dev cluster'); t.ok((await t.ev(`document.querySelector('#modalCard').textContent`)).includes('Cluster-critical'));
      await t.ev(`(() => { const i = document.getElementById('mTyped'); i.value = 'fake-reader'; i.dispatchEvent(new Event('input')); })()`); await applyNow();
      t.ok(writes()[n].startsWith('replace ClusterRole/fake-reader -n= '), writes()[n]);
    });

    await t.test('secrets and secret-like types are not editable: key, button and every IPC refuse', async () => {
      const n = writes().length;
      await t.ev(`${P}.closeDrawer(true); ${P}.ns = '_all'; ${P}.setKind('secrets')`); await t.waitFor(`${P}.kind === 'secrets' && ${P}.items.length > 0 && !${P}.loading`);
      await pick('db-credentials'); await t.key('e');
      t.ok(/not editable/.test(await toastText()), 'the key explains'); t.eq(await t.ev(`!!${P}.edit`), false); t.ok(!(await t.ev(`!!${P}.drawer && ${P}.drawer.tab === 'edit'`)));
      await t.key('y'); await t.waitFor(`${P}.drawer`); await t.ev(`document.getElementById('toast').hidden = true; document.getElementById('toast').textContent = ''`);
      await click('.dedit'); t.ok(/not editable/.test(await toastText()), 'the button explains'); t.eq(await t.ev(`${P}.drawer.tab`), 'yaml');
      for (const [kind, ns, name] of [['secrets', 'checkout', 'db-credentials'], ['sealedsecrets.bitnami.com', 'payments', 'api-keys']]) {
        for (const call of ['editLoad', 'editReview', 'editApply']) {
          const r = await t.ev(`kube.${call}('${DEV}', '${ns}', '${kind}', '${name}', 'apiVersion: v1\\nkind: Secret\\nmetadata:\\n  name: ${name}\\n  resourceVersion: "1000"\\n')`);
          t.ok(!r.ok && /not editable/.test(r.error), `${call} ${kind}: ${r.error}`);
        }
      }
      await t.ev(`${P}.closeDrawer(true); ${P}.setKind('sealedsecrets.bitnami.com')`); await t.waitFor(`${P}.kind === 'sealedsecrets.bitnami.com' && ${P}.items.length > 0 && !${P}.loading`);
      await pick('api-keys'); await t.key('e'); t.ok(/not editable/.test(await toastText()), 'a secret-like discovered type too');
      t.eq(writes().length, n); t.eq(dry().filter((l) => /Secret|api-keys/.test(l)).length, 0, 'not even a dry run');
    });

    await t.test('types the server cannot update are not editable', async () => {
      await t.ev(`${P}.closeDrawer(true); ${P}.setKind('componentstatuses')`); await t.waitFor(`${P}.kind === 'componentstatuses' && ${P}.items.length > 0 && !${P}.loading`);
      await pick('etcd-0'); await t.key('e'); t.ok(/cannot be edited/.test(await toastText()), await toastText());
      const r = await t.ev(`kube.editLoad('${DEV}', '', 'componentstatuses', 'etcd-0')`); t.ok(!r.ok && /cannot be edited/.test(r.error), r.error);
    });

    await t.test('leaving with unsaved edits asks first (Esc, ←, another resource); declining keeps the text', async () => {
      await open('deployments', 'checkout-worker');
      await edit('replicas: 2', 'replicas: 9'); const dirty = await text();
      await t.key('Escape', {}, `${P}.$('.etext')`); // first Esc leaves the box
      t.eq(await t.ev(`document.activeElement === ${P}.$('.etext')`), false); t.eq(await modalOpen(), false);
      await t.key('Escape'); await t.waitFor(`!document.getElementById('modal').hidden`);
      t.eq(await modalTitle(), 'Discard unsaved edits?'); t.eq(await t.ev(`document.activeElement.id`), 'mNo', 'Cancel is the default');
      await answer(false); t.eq(await t.ev(`!!${P}.drawer`), true, 'still open'); t.eq(await text(), dirty, 'text kept');
      t.eq(await t.ev(`document.activeElement === ${P}.$('.etext')`), true, 'focus is back in the editor');
      // moving to another resource
      await t.ev(`document.activeElement.blur(); ${P}.setDrawerFocus(false)`);
      await t.key('ArrowUp'); await t.waitFor(`!document.getElementById('modal').hidden`); t.eq(await modalTitle(), 'Discard unsaved edits?');
      await answer(false); t.eq(await t.ev(`m(${P}.rows[${P}.sel]).name`), 'checkout-worker', 'the selection went back to the edited object'); t.eq(await text(), dirty);
      await t.ev(`document.activeElement.blur(); ${P}.setDrawerFocus(false)`); await t.key('ArrowUp'); await answer(true);
      await t.waitFor(`${P}.edit && ${P}.edit.name === 'checkout-api' && ${P}.edit.orig !== null`, 10000, 'the next object in the editor');
      t.ok(!(await text()).includes('replicas: 9') && (await text()).includes('name: checkout-api'), 'no stale text from the previous object');
      // closing for good
      await edit('replicas: 2', 'replicas: 8'); await t.ev(`document.activeElement.blur()`); await t.key('ArrowLeft');
      await t.waitFor(`!document.getElementById('modal').hidden`); await answer(true);
      t.eq(await t.ev(`!!${P}.drawer`), false, 'closed after Discard');
      t.eq(writes().filter((l) => /checkout-worker|replicas=(8|9)/.test(l)).length, 0, 'none of it was applied');
    });

    await t.test('switching cluster or type drops the editor and says so; a clean editor leaves without a question', async () => {
      await open('deployments', 'checkout-api'); await edit('replicas: 2', 'replicas: 7');
      await t.ev(`${P}.setKind('services')`); t.eq(await modalOpen(), false); t.ok(/Discarded the unsaved edit/.test(await toastText()));
      t.eq(await t.ev(`!!${P}.edit || !!${P}.drawer`), false);
      await open('deployments', 'checkout-api'); await t.ev(`document.activeElement.blur()`); await t.key('ArrowLeft'); t.eq(await modalOpen(), false, 'unchanged text: no question');
    });
  },
};
