<p align="center">
  <img src="assets/firedog_logo.jpeg" alt="Firedog logo: a corgi at a Kubernetes helm, surrounded by flames" width="220">
</p>

<h1 align="center">Firedog</h1>

<p align="center">
  A fiery, modern, <b>keyboard-first desktop UI for Kubernetes</b>, inspired by <a href="https://k9scli.io">k9s</a>.<br>
  Many clusters at once, real shells in containers, and guard rails for production.
</p>

<p align="center">
  <a href="https://github.com/DorianTs/firedog/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/DorianTs/firedog/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/DorianTs/firedog/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/DorianTs/firedog"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-orange"></a>
  <img alt="macOS, Apple Silicon" src="https://img.shields.io/badge/macOS-Apple%20Silicon-black">
</p>

<p align="center"><img src="docs/screenshots/overview.png" alt="Four panes: production pods filtered to failing ones, staging deployments, HTTPRoutes and dev services" width="900"></p>

## Why Firedog

If you live in k9s but wish you could see several clusters side by side, drag things around, and have clear "you are in **PROD**" signals, this is for you. It keeps k9s's muscle memory (`:po`, `/`, `gg`, `s`, `x`, `Ctrl+D`) and adds a GUI around it.

* **Panes** &ndash; split beside (`⌘D`) or below (`⇧⌘D`), drag headers to rearrange, drag dividers to resize. Every pane shows its cluster, environment, namespace and resource in large type.
* **Linked panes** &ndash; `⇧⌘A` links all panes so one `:deploy` switches every cluster to deployments.
* **Production-aware** &ndash; clusters named like `payments-east-1` / `…-production` are red and **PROD**-tagged; shells, secret reveals, deletes, restarts and scales ask first (Cancel is the default).
* **Real terminal** &ndash; `kubectl exec` in a full terminal: colours, vim, completion, resizing. `Ctrl+D` returns to the pod.
* **Every resource type** &ndash; Firedog asks the cluster what it serves, so any type opens with `:` (`:ep`, `:pdb`, `:role`, `:cert` …) and `:api` browses them all, like k9s. Custom resources show their own printer columns. Secret-like types (SealedSecret, ExternalSecret …) are redacted and kept away from Claude, and deleting cluster-critical types (namespaces, nodes, CRDs, webhooks …) asks you to type the name.
* **Gateway API & Envoy Gateway** &ndash; HTTPRoutes, Gateways, SecurityPolicies … with their accepted/programmed status, plus a `:crd` browser for any custom resource.
* **Secrets handled carefully** &ndash; values are never displayed until you press `x`; decoded values can be masked for screen sharing and are never offered to the AI helper.
* **Open in ArgoCD** &ndash; `o` (or the *ArgoCD* button in the side pane) opens the resource's application, taken from its `argocd.argoproj.io/tracking-id` annotation. Firedog doesn't know your ArgoCD address: `:argocd` asks for one per environment (https only, stored on your Mac in `argocd.json`).
* **Related resources** &ndash; `X` (or the *related* tab in the side pane) shows what the selected object is connected to, k9s xray style: owners and children (Deployment → ReplicaSets → Pods, CronJobs, StatefulSets …), Services, Ingresses and Gateway API routes with the pods behind them, the ConfigMaps / Secrets / PVCs / ServiceAccount it uses, its node, HPAs, PVC ↔ PV, and who uses a ConfigMap or Secret (names only, never values). `↵` jumps to any entry, `⌫` goes back.
* **Ask Claude** &ndash; mark any text (a stack trace, a pod's describe output) and ask about it through your own local [Claude Code](https://claude.com/claude-code) CLI. Optional.
* **Ask Lily** &ndash; select a resource and press `⇧A` (or click **✦ Lily**): Firedog gathers its YAML, describe output, events, owner chain, container states and recent logs (secrets and secret-like env values excluded), shows what it collected, and lets you ask anything about it. The logs tab also has a **✦ Summarize** button.

<table>
  <tr>
    <td><img src="docs/screenshots/containers.png" alt="A pod's containers, picked with the keyboard"></td>
    <td><img src="docs/screenshots/shell.png" alt="A shell inside the selected container"></td>
  </tr>
  <tr><td align="center">Pick a container with <code>↑ ↓</code></td><td align="center">…then <code>Enter</code> for a shell</td></tr>
</table>

## Install

> **Firedog currently supports macOS on Apple Silicon only** (M1 or newer, macOS 12 Monterey or later). Intel Macs, Linux and Windows are not supported yet. Contributions are welcome.

**You need:** [`kubectl`](https://kubernetes.io/docs/tasks/tools/) installed and a working kubeconfig (`kubectl config get-contexts` should list your clusters). Firedog uses your existing `kubectl` and credentials. Nothing else is configured. *(Optional: the [`claude`](https://claude.com/claude-code) CLI, for the "Ask Claude" feature.)*

1. **Download** `Firedog-<version>-arm64.dmg` from the [latest release](https://github.com/DorianTs/firedog/releases/latest).
2. **Open** the `.dmg` and **drag Firedog to Applications**.
3. **First launch:** the app is not yet notarized by Apple, so macOS will refuse to open it the first time. Do **one** of:
   * **macOS 15 (Sequoia) or later:** try to open Firedog, then go to *System Settings → Privacy & Security*, scroll down and click **Open Anyway**.
   * **macOS 12–14:** in Applications, right-click (or Ctrl-click) Firedog → **Open** → **Open**.
   * **Any version, from Terminal:** `xattr -dr com.apple.quarantine /Applications/Firedog.app`

That's it. Firedog finds your clusters in `~/.kube/config` automatically.

<details>
<summary>Verify your download (optional)</summary>

Each release ships `SHA256SUMS.txt` and a build attestation:

```sh
shasum -a 256 -c SHA256SUMS.txt --ignore-missing
gh attestation verify Firedog-<version>-arm64.dmg --owner DorianTs
```
</details>

## Using it

Open it, pick a cluster in the sidebar, and press `:` to jump to any resource. Press `?` in the app for the full list; the essentials:

| Key | Does |
|---|---|
| `:` then `po`, `deploy`, `svc`, `httproute`, `crd` … | jump to a resource (Tab / ↑ ↓ to pick, Enter to go) |
| `:ctx` or `:context` | switch cluster for this pane |
| `/` | filter the list (`!text` inverts) · inside a document: find |
| `↑ ↓` / `j k`, `gg`, `G` | move · top · bottom |
| `Enter` / `→` | open the side pane and step inside it (↑ ↓ then scroll the document) |
| `←` | close the side pane, back to the list |
| `d` `y` `l` `c` | describe · YAML · logs · containers |
| `l` on a deployment, statefulset, daemonset, replicaset, job, cronjob or service | **merged logs** of its pods: one time-ordered, colour-coded stream (newest 20 pods, last 200 lines each, new pods picked up while following); click a pod chip to hide it, `pod` picks a single pod, `prefix` toggles the pod name |
| `s` | shell into a container (pods) · scale (deployments) |
| `x` | decode a secret (Secrets view) |
| `r` · `Ctrl+D` | rolling restart · delete (both ask first) |
| `X` | related resources of the selected object (↑ ↓ pick, `↵` jump, `⌫` back) |
| `e` | edit the resource (also the **Edit** button): review a server-side dry run and diff, then confirm; never for secrets |
| `a` | ask Claude about the marked text |
| `⇧A` | ask Lily about the selected resource (collects YAML, describe, events, owners, logs; see Privacy) |
| `o` · `:argocd` | open the resource's ArgoCD application in the browser · set your ArgoCD address per environment |
| `⌘D` · `⇧⌘D` · `⌘W` | new pane beside · below · close |
| `⌘[` `⌘]` | focus the pane to the left / right |
| `⇧⌘A` | link / unlink all panes |
| `Esc` | close find / side pane / clear filters |

**Cluster colours** come from the cluster name: a name ending in a region (`payments-east-1`) or containing `prod` is **production** (red); containing `staging` is **staging** (amber); `dev` or `minikube` is **dev**.

Settings (open panes, layout, which clusters you use most) live in `~/Library/Application Support/Firedog/scope.json`.

## Privacy & safety

* Firedog runs *your* `kubectl` with *your* credentials, locally. It has no server and sends no telemetry.
* Secret values are stripped from lists and YAML. They are only decoded on `x`, held in memory, and dropped when you leave the view.
* **Edit** (`e`) is guarded: the manifest is dry-run on the server and shown as a diff before anything is written; the write is a `replace` pinned to the `resourceVersion` you opened (a change by someone else is refused), it can never change apiVersion, kind, name or namespace, and production clusters and cluster-critical types ask you to type the object's name. Secrets and secret-like types are not editable.
* "Ask Claude" sends **only the text you marked** (plus the cluster/namespace/resource name) to your local `claude` CLI, started with no tools and no cluster access. It is never used on decoded secrets.
* "Ask Lily" (`⇧A`, or the **✦ Lily** button) collects read-only facts about the *selected resource* (manifest, describe, events, owner chain, container states, a log tail) and lists what it gathered, with sizes, before you send anything. Env var values whose name looks secret, the last-applied annotation and everything in Secrets / secret-like types are never collected. It goes to the same sandboxed local `claude` CLI.

## Build from source

Requires macOS on Apple Silicon, Node.js 20+ and `kubectl`.

```sh
git clone https://github.com/DorianTs/firedog.git
cd firedog
npm install
npm run dev           # run from source (isolated settings, uses your real kubeconfig)
npm run try           # build the .app and run it from dist/ without installing
npm test              # end-to-end tests against a fake cluster (no real cluster needed)
npm run snap          # render a screen to a PNG from fake data, no window (see CONTRIBUTING.md)
npm run dist          # builds dist/release/Firedog-<version>-arm64.dmg
./build.sh --yes      # builds and INSTALLS over /Applications/Firedog.app
```

## Contributing

Issues and pull requests are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) first. In short: PR titles follow [Conventional Commits](https://www.conventionalcommits.org), `npm run lint && npm test` must pass, and never put real cluster names or secrets in a PR. Security problems: see [SECURITY.md](SECURITY.md). How releases are produced: [docs/RELEASING.md](docs/RELEASING.md).

AI coding agents: see [CLAUDE.md](CLAUDE.md).

## License

[MIT](LICENSE). Firedog is an independent project and is not affiliated with or endorsed by k9s or the Kubernetes project.
