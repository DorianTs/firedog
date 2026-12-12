# Security policy

## Reporting a vulnerability

Please **do not** open a public issue for security problems. Use GitHub's private reporting instead:
**[Report a vulnerability](https://github.com/DorianTs/firedog/security/advisories/new)** (Security tab → *Report a vulnerability*).

Include what you found, how to reproduce it, and the impact you expect. I'll acknowledge it as soon as I can and keep you updated until it is fixed. Credit is given in the release notes unless you prefer otherwise.

## What matters most here

Firedog runs `kubectl` with *your* credentials and can open shells, delete resources and display decoded secrets. The areas where a bug would be serious:

* leaking secret values (decoded secrets, tokens in logs, anything sent to the optional "Ask Claude" feature)
* running commands the user did not ask for (argument injection into `kubectl`, shell, or the `claude` CLI)
* bypassing the confirmations shown for production-looking clusters
* the renderer gaining access it should not have (the app uses a sandboxed renderer with a narrow preload API)

## Supported versions

Only the latest release receives fixes.

## Using Firedog safely

* Treat anything you paste into issues as public: redact cluster names, hostnames and secrets.
* "Ask Claude" sends only the text you marked, through your local `claude` CLI and login. Decoded secrets are never offered to it.
