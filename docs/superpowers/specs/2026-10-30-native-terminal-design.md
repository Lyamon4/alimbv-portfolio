# Native terminal portfolio

The user approved a real terminal business card, not a browser imitation or a game. Keep the existing website and add an interactive SSH experience with the same home, about, projects, skills and links, yellow lemon with green leaf, and keyboard navigation.

## Approach

SSH is the chosen transport: visitors need only an SSH client. A downloadable/npx client would require a runtime on every visitor's device. Plain curl output cannot supply the requested interactive TUI. Use the project's existing Node.js runtime, ssh2 and a small ANSI renderer instead of installing a new Go toolchain.

## Scope and constraints

- Read portfolio content from the primary HTML templates; do not maintain a second biography or project list.
- Reuse the approved lemon renderer without changing its browser output.
- Support local TTY and SSH, resizing, narrow terminals, scrollable content and a plain-text non-TTY fallback.
- Keyboard: 1–5 or left/right to select sections; up/down and page keys to scroll; / for commands; q or Ctrl+C to leave. Show a real cursor only when entering a command.
- No user login, passwords, system shells, process execution, file transfer, agent/X11 forwarding or TCP forwarding.
- Bind the development server to 127.0.0.1:2222 by default. Persist a generated Ed25519 host key outside version control (file or sealed HOST_KEY_BASE64 variable). Limit connection counts, absolute handshake time, idle time in every authenticated state and session lifetime. Bound output against the underlying TCP transport, not just the SSH window.
- Public deployment needs a separate host with inbound TCP and an A record for ssh.alimbv.com. No server account, purchase, DNS change or public deployment is authorized or available yet. Build and verify locally; report that remaining dependency honestly.
- Node.js 22 or newer on the server; no runtime required on SSH visitors' computers. Document a non-root Docker deployment with persistent host key storage.

## Success

A real SSH client can connect to the local server, navigate all sections and exit cleanly. Attempts to execute OS commands, transfer files or forward network traffic fail. The website still builds and all existing tests pass.
