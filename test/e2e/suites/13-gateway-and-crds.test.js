'use strict';
module.exports = {
  scope: { panes: [{ ctx: 'payments-east-1', ns: '_all', kind: 'httproutes.gateway.networking.k8s.io' }], active: 0, nsByCtx: {} },
  async run(t) {
    const P = `APP.panes[0]`;
    await t.loaded();
    await t.test('HTTPRoutes show hostnames, parents, backends and their status', async () => {
      t.eq(await t.ev(`${P}.items.length`), 3); const cols = await t.ev(`[...${P}.el.querySelectorAll('th')].map(h => h.textContent).join()`);
      t.ok(/Namespace,Name,Accepted/.test(cols), `Accepted is right after the name: ${cols}`);
      const row = await t.ev(`${P}.el.querySelector('tbody tr').textContent`); t.ok(/Accepted/.test(row));
      t.ok(await t.ev(`[...${P}.el.querySelectorAll('.pill.s-bad')].some(p => p.textContent === 'Rejected')`), 'a rejected route is flagged red');
    });
    await t.test('Gateway and Envoy resource types are first-class (no sidebar needed)', async () => {
      for (const [q, label] of [['gw', 'Gateways'], ['gwc', 'GatewayClasses'], ['hr', 'HTTPRoutes'], ['btp', 'BackendTrafficPolicies'], ['sp', 'SecurityPolicies'], ['grpcroute', 'GRPCRoutes']]) {
        const first = await t.ev(`(() => { openBar(':'); cmd.value = ':${q}'; hintSel = 0; updHints(); const l = hintList[0] && hintList[0].label; closeBar(true); return l; })()`); t.ok(first && first.includes(label), `:${q} → ${first}`);
      }
    });
    await t.test('the CRD browser lists custom resources, Enter drills into one', async () => {
      await t.ev(`${P}.setKind('customresourcedefinitions')`); await t.waitFor(`${P}.items.length === 7`, 10000, 'the CRD list');
      await t.ev(`${P}.sel = ${P}.rows.findIndex(o => o.metadata.name === 'certificates.cert-manager.io'); ${P}.render()`); await t.key('Enter');
      await t.waitFor(`${P}.kind === 'certificates.cert-manager.io'`, 5000, 'drill-in'); t.eq(await t.ev(`${P}.k.label`), 'Certificate'); await t.sleep(500);
    });
    await t.test('a cluster without those CRDs reports it instead of showing an empty list', async () => {
      await t.ev(`${P}.setContext('orders-east-1'); ${P}.setKind('httproutes.gateway.networking.k8s.io')`); await t.waitFor(`${P}.error`, 10000, 'an error');
      t.ok(/doesn't have a resource type/.test(await t.ev(`${P}.$('.empty').textContent`)));
    });
  },
};
