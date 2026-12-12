# Changelog

All notable changes to Firedog are documented here. This file is maintained by
[release-please](https://github.com/googleapis/release-please) from Conventional Commit messages;
see [docs/RELEASING.md](docs/RELEASING.md).

## [0.1.1](https://github.com/DorianTs/firedog/compare/v0.1.0...v0.1.1) (2026-12-12)


### Bug Fixes

* paint the finished Ask Claude answer immediately ([12dac20](https://github.com/DorianTs/firedog/commit/12dac204e47025d30cf77d6f673e019d13bb96ae))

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
