# Alim's real terminal portfolio

This is a native terminal application and an application-only SSH endpoint. It reads the same HTML templates as the website: one biography, one project list, one set of links. The approved ASCII lemon is shared with the browser renderer.

## Try it locally

Use Node.js 22 or newer. From the repository root:

```sh
npm ci
npm run terminal
```

No browser is involved. `1`–`5` or left/right switch sections; up/down and page keys scroll; `/` starts an internal command; `q` or Ctrl+C exits. Commands include `home`, `about`, `projects`, `skills`, `links`, `fastfetch`, `help`, `resume`, `whoami`, and `exit`. These commands never execute an OS process. URLs are printed as text so the visitor can open them using their own terminal.

Smaller windows use a single-column layout. Very small windows ask to resize. Redirecting local output, using `TERM=dumb`, or connecting without a PTY produces plain text instead of cursor controls.

## Try real SSH on the same computer

Start the service:

```sh
npm run terminal:ssh
```

In another terminal:

```sh
ssh -p 2222 visitor@127.0.0.1
```

The first connection asks to trust the host identity. Compare its fingerprint with the fingerprint printed by the server before accepting. No user account, password or visitor key is needed: the only accessible application is the public portfolio.

The server binds **only to 127.0.0.1 by default**. It generates an Ed25519 identity in `.terminal-data/ssh_host_ed25519`. That directory is excluded from Git and Docker's build context. Keep this identity across restarts; never commit it or bake it into an image. A corrupt key produces an error instead of silently changing the identity.

## Deploy to a separate host

Public SSH is **not deployed yet**. The existing Vercel website cannot act as this raw TCP endpoint. Supply a host with inbound TCP access before using a public command.

With Docker Compose installed on that host, run from the repository root:

```sh
docker compose -f terminal/compose.yaml up -d --build
```

This runs as a non-root user, drops capabilities, uses a read-only root filesystem, and saves the SSH identity in a named volume. Do **not** delete that volume during updates.

1. Add a DNS-only `A` record named `ssh` under `alimbv.com`, pointing to that host's public IPv4 address. Leave the website's existing apex and www records unchanged.
2. Allow inbound TCP port 2222 on the host/provider firewall.
3. Connect with `ssh -p 2222 visitor@ssh.alimbv.com`.

For the shorter `ssh ssh.alimbv.com`, the application must be reachable on public port 22. Only map `22:2222` if that public address/port is unused. **Do not replace, move or disable the host's administrative SSH service just to shorten the command.** Use a separate address or keep the explicit port if necessary.

Without Docker, set `HOST`, `PORT` and optionally `HOST_KEY_PATH` for `npm run terminal:ssh`, and run it under the host's service manager. Do not use a public bind on your personal laptop as a substitute for hosting.

## Simpler managed hosting: Railway

Railway can build this service from GitHub and expose it through a TCP proxy, without administering a Linux VM. Its public TCP proxy assigns its own port: the final command will be `ssh -p PORT visitor@ssh.alimbv.com`, not portless SSH. Substitute the actual generated port; do not use an example port as a real address.

1. Create a Railway service from this repository, using the branch that contains `terminal/`. Keep its root directory at `/`.
2. Set service variables `RAILWAY_DOCKERFILE_PATH=terminal/Dockerfile`, `HOST=0.0.0.0`, and `PORT=2222`.
3. Preserve the SSH host identity using a **sealed** `HOST_KEY_BASE64` service variable. Its value is the base64 encoding of the app's generated private host key from `.terminal-data/ssh_host_ed25519`. Generate and transfer it locally using the service's secret-variable tooling; never paste it into chat, Git, logs or a Docker build. Keep the same sealed value for future deployments. A new identity is not generated while this variable is present.
4. Do not attach a volume for this mode. This avoids Railway's root-owned volume permissions while keeping the application non-root.
5. In Settings → Networking, enable **TCP Proxy** with target port `2222`. Do not use an HTTP domain or HTTP healthcheck for the SSH service.
6. Add a DNS-only CNAME `ssh` pointing to the proxy hostname Railway supplies (without its port). Keep existing website DNS records unchanged, and use Railway's assigned port in the SSH command.

No Railway account or paid resources have been created by this project. Confirm pricing and authorize the host before deploying. Current pricing and trial/verification restrictions are controlled by Railway, not this repository.

## Boundaries

- Shell requests launch only the portfolio renderer, not `/bin/sh`, PowerShell or another OS shell.
- Remote exec, SFTP, arbitrary subsystems, network forwarding, agent forwarding and X11 are rejected.
- Defaults: 32 connections total, 4 per address, 10 seconds to handshake, 5 minutes idle, 30 minutes maximum connection lifetime.
- No visitor usernames, passwords, IP addresses or command histories are saved.
- A slow client pauses rendering instead of growing an unlimited output queue.
- Only the SSH host key is persisted. Updates should preserve its volume.
- macOS/Linux and Windows with OpenSSH can connect. Phones need an SSH client; SSH-blocking networks may still prevent access.

## Verify

```sh
npm test
npm run build
npm audit --omit=dev
```

The SSH tests use real encrypted client/server connections, pinned test host keys, and temporary loopback ports. They cover navigation, resize, plain output, prohibited requests, idle cleanup and persistent host identity.

Docker packaging is supplied, but needs an actual Docker host for a container smoke test and public deployment.

References: [ssh2 server API](https://github.com/mscdex/ssh2#server), [parse5](https://parse5.js.org/), [Vercel Functions](https://vercel.com/docs/functions).

Hosting references: [Railway TCP proxy](https://docs.railway.com/networking/tcp-proxy), [Dockerfile selection](https://docs.railway.com/builds/dockerfiles), [volume permissions](https://docs.railway.com/volumes), [pricing](https://railway.com/pricing).
