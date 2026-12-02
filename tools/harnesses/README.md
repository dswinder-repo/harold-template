# Harness Setups Outside the Hidden Folders

OpenClaw, Hermes and Kimi cannot read Harold's start-up and close-out setup from this repository's hidden folders (`.claude/`, `.cursor/`, `.grok/` and the like), so their setups live here and are installed once by hand. Each lets the tool run `bin/harold boot` at session start and `bin/harold close` at the end of every turn (`--final` at session end). Every command first checks that it is inside a Harold workspace and otherwise does nothing.

| Setup | For | Install |
|---|---|---|
| `openclaw/` | OpenClaw | Install as an OpenClaw plugin (see `openclaw/README.md`) |
| `hermes-config.yaml` | Hermes Agent | Merge the `hooks:` block into `~/.hermes/config.yaml`, then approve each hook once or start Hermes with `--accept-hooks` |
| `kimi-config.toml` | Kimi Code CLI | Copy the three `[[hooks]]` blocks into `~/.kimi-code/config.toml` |
