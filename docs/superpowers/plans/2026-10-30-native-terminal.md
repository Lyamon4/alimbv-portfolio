# Native Terminal Portfolio Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans for inline implementation. Steps use checkbox syntax for tracking.

**Goal:** Run the portfolio as a native keyboard-driven TUI locally and over SSH.

**Architecture:** Parse primary HTML templates into data, render through one ANSI session shared by local CLI and SSH. The SSH service is an application-only endpoint, never a system shell.

**Tech Stack:** Node.js >=22, parse5 8.0.1, ssh2 1.17.0, node:test.

**Spec:** docs/superpowers/specs/2026-10-30-native-terminal-design.md

## Global Constraints

- Existing website content and appearance must remain intact.
- Default listener: 127.0.0.1:2222; no public deployment without a host.
- Never run remote commands or expose files, forwarding or a system shell.
- Host keys are persistent and ignored by Git.

## Review Focus

- Fragmented escape sequences and pasted commands must not escape the application.
- Very small/large terminal dimensions must not overflow or exhaust resources.
- Dropped connections must release timers, renderer listeners and connection slots.
- A slow reader must not accumulate unbounded output buffers.
- An existing host key must survive restart; it must not enter Docker images or Git.

### Task 1: Source data and shared lemon

**Files:** terminal/content.mjs, tui/ascii-lemon.js, terminal/tests/content.test.mjs

**Interfaces:** parsePortfolio(html) returns home/about/projects/skills/links data; loadPortfolio() reads index.html; createLemonRenderer({width,height}) returns an angle-to-HTML-frame function.

- [x] Write tests for actual portfolio extraction, safe URLs/control characters, and the unchanged approved lemon frame.
- [x] Run tests and observe missing-feature failures.
- [x] Add the HTML data adapter and extract a pure lemon renderer without changing setupAsciiLemon's output.
- [x] Run the new tests and the complete npm test suite.

### Task 2: Native TTY session

**Files:** terminal/app.mjs, terminal/cli.mjs, terminal/tests/app.test.mjs, package.json

**Interfaces:** createTerminalSession({input,output,portfolio,cols,rows,animate,color,onExit,onActivity}) returns {resize,dispose}. plainPortfolio(portfolio) returns human-readable text.

- [x] Write stream-based tests for navigation, commands, input fragmentation, scrolling/resizing, output backpressure and cleanup.
- [x] Observe failures; implement bounded ANSI rendering, safe internal commands and local raw-mode lifecycle.
- [x] Add npm run terminal and verify real PTY output plus plain redirected output.
- [x] Run the complete suite and website build.

### Task 3: Application-only SSH endpoint

**Files:** terminal/server.mjs, terminal/host-key.mjs, terminal/tests/ssh.test.mjs, terminal/Dockerfile, terminal/compose.yaml, terminal/README.md, .dockerignore, .gitignore, package.json

**Interfaces:** createPortfolioServer({hostKey,portfolio,limits}) returns a net.Server with listen/close; loadHostKey(path) returns a persistent private key buffer.

- [x] Write real SSH client tests for shell navigation, non-PTY fallback, rejected exec/SFTP/forwarding, connection limits, cleanup and persistent key reuse.
- [x] Observe failures; implement the restricted service and local-only launcher.
- [x] Document native and Docker startup, public port/DNS setup, host-key verification and remaining external deployment requirements.
- [x] Verify with npm test, npm run build, npm audit --omit=dev and a real OpenSSH PTY session.
- [x] Get a fresh read-only code review; resolve important findings with regression tests.

## Verification record

50/50 tests, website build and runtime-dependency audit passed. A real OpenSSH client navigated the application and exited with restored terminal modes; TERM=dumb plain output was also verified. Review found two important resource issues: absolute/pre-shell deadlines and underlying TCP backpressure. Both were reproduced by failing real-network tests and fixed; the hostile-window test previously queued over 8 MB and now remains bounded below 128 KiB. No other blocking review findings.

The user has no server and asked for the simplest hosting option. Railway TCP proxy is recommended; it needs account setup and confirmation of ongoing costs before deployment. HOST_KEY_BASE64 supports a sealed persistent identity without requiring a root-owned Railway volume. Docker and Windows/mobile smoke tests remain unperformed because those environments are unavailable here. No public host, DNS record or paid resource has been created.

## Publication boundary

Do not invent a public SSH address or claim production availability. The deliverable is verified local service and deployable source until a host is supplied.
