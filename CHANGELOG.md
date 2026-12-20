# Changelog

All notable changes to Firedog are documented here. This file is maintained by
[release-please](https://github.com/googleapis/release-please) from Conventional Commit messages;
see [docs/RELEASING.md](docs/RELEASING.md).

## [0.2.0](https://github.com/DorianTs/firedog/compare/v0.1.0...v0.2.0) (2026-12-20)


### Features

* Ask Lily: ask any question about a resource (or none), with removable labels, and summarize logs ([8f11819](https://github.com/DorianTs/firedog/commit/8f11819c1ac1c68ce00c987944c7e861d6d34834))
* browse every resource type the cluster serves ([#12](https://github.com/DorianTs/firedog/issues/12)) ([ebe8b16](https://github.com/DorianTs/firedog/commit/ebe8b1679f0a9db318def7a2ba23eed3215e33c9))
* guarded edit (e) with server-side dry run, diff, conflict detection and confirmations ([8f11819](https://github.com/DorianTs/firedog/commit/8f11819c1ac1c68ce00c987944c7e861d6d34834))
* merged multi-pod logs for workloads and services ([8f11819](https://github.com/DorianTs/firedog/commit/8f11819c1ac1c68ce00c987944c7e861d6d34834))
* open a resource's ArgoCD application (o, :argocd) ([8f11819](https://github.com/DorianTs/firedog/commit/8f11819c1ac1c68ce00c987944c7e861d6d34834))
* related resources view (X) in the side pane, Enter shows the resource in the list ([8f11819](https://github.com/DorianTs/firedog/commit/8f11819c1ac1c68ce00c987944c7e861d6d34834))
* s stops following logs, left and right switch side pane tabs, tidier side pane header ([8f11819](https://github.com/DorianTs/firedog/commit/8f11819c1ac1c68ce00c987944c7e861d6d34834))


### Bug Fixes

* editing and deleting discovered resource types (kubectl prints verbs comma separated) ([8f11819](https://github.com/DorianTs/firedog/commit/8f11819c1ac1c68ce00c987944c7e861d6d34834))

## 0.1.0 (2026-12-12)

First public release. A fiery, modern, keyboard-first desktop UI for Kubernetes, inspired by k9s. macOS (Apple Silicon) only.

### Features

* **Clusters**: every kubeconfig context in a sidebar, most-used first, with colour-coded dots (production / staging / dev, from the cluster name) and instant switching without touching your global `kubectl` context.
* **Resources**: live-refreshing tables for workloads, services, config, storage, nodes, events and more, plus Gateway API and Envoy Gateway resources (HTTPRoute, Gateway, SecurityPolicy, BackendTrafficPolicy …) and a `:crd` browser for any other custom resource.
* **k9s-style navigation**: `:` jump to a resource (`:po`, `:deploy`, `:httproute`), `:ctx` / `:context` to switch clusters, `/` filter (with `!` to invert), `gg` / `G`, Enter to drill into namespaces and CRDs.
* **Pod health tiles**: click healthy / pending / failing / restarts to filter pods; combine several.
* **Side pane**: Describe, YAML and live Logs. `→` opens it and steps inside, `↑ ↓` scroll the document, `←` closes it. Built-in find (`/`, `⌘F`) with match counter, case and regex toggles.
* **Containers**: pick a container with the keyboard, then Enter to open a shell in it.
* **Real shells**: `kubectl exec` in a full terminal (colours, vim, completion, resize). Ctrl+D returns you to the pod.
* **Secrets**: values are never shown by default. `x` decodes a secret on demand (with a hide toggle for screen sharing) and decoded values are never sent anywhere.
* **Panes**: ⌘D opens a pane beside, ⇧⌘D below; drag headers to rearrange, drag dividers to resize. Each pane shows its cluster, environment, namespace and resource. Layout is saved. ⇧⌘A links all panes so a resource jump applies to every pane.
* **Ask Claude**: mark any text and ask about it, through your own local `claude` CLI (no tools, no cluster access).
* **Safety**: production-looking clusters ask before opening shells, revealing secrets, deleting, restarting or scaling; dialogs are fully keyboard-driven with Cancel as the safe default.
