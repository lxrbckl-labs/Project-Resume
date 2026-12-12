# Handoff to the Mac mini session

Work that has to happen on the Mac mini (`Alexs-Mac-mini`, `192.168.1.200`). Each task has a status;
update it here when done. Read `docs/deploy.md` first. House rules that apply throughout
(Project-Harah `skill/SERVER.md`): stop, start or restart containers, never remove a container,
image or volume; back up and validate `~/caddyfile` before applying it; no secrets in any message
or commit.

**The go.** Given: the deploy and the cutover ran on 2026-12-05 on Alex's word relayed to and then typed in the mini session. Alex decides each of these separately: the first push, the `publish`
build, and the deploy with the cutover in Task 3. Do nothing below until he has said so in the
session doing the work.

## What is being replaced

`resume.lxrbckl.com` is live today and serves **Reactive Resume** (container
`resume_lxrbckl-app-1`, image `lxrbckl/reactive-resume:main`, from Project-Harah's
`deploy-check/targets.json`, measured 2026-08-17). This app takes over that address. Reactive Resume
is stopped, not removed, and its volumes are left alone, so going back is a Caddy edit and a
`docker start`.

## Task 0: the image exists

**Status:** done 2026-12-05. `lxrbckl/resume:main` pulled on the mini, linux/arm64, built 11:11 CST from 88523b3.

1. The repository is pushed to `lxrbckl-labs/Project-Resume` (`main`).
2. A build has run: a commit whose message starts with `publish`, or the workflow's "Run workflow"
   button. Alex's word, per run.
3. Check it: `docker pull lxrbckl/resume:main` on the mini succeeds and the image is `linux/arm64`.
   If the workflow failed at "Log in to DockerHub", the `DOCKERHUB_USERNAME` / `DOCKERHUB_TOKEN`
   organisation secrets are not shared with this repository: Alex adds the repository to them.

## Task 1: Caddy

**Status:** done 2026-12-05. **Port 8190.** Backup `~/caddyfile.bak-resume-2026-12-05`. Caddy runs natively on the mini since 2026-11-28 (not a container), so the upstream is `reverse_proxy 127.0.0.1:8190` and the apply is `~/.caddy/bin/caddy reload --config ~/caddyfile --adapter caddyfile`; the block is otherwise as written below plus the old block's `encode gzip`. Validated natively, applied with Task 3. Rate limit proved: nine wrong sign-ins inside a minute, the ninth answered 429 (the first eight 403 from the app). Every other hosted site answered afterwards.

1. Reserve a free host port for the app (check `docker ps` and `lsof -iTCP -sTCP:LISTEN`). Record
   it here: **port ____**.
2. `cp ~/caddyfile ~/caddyfile.bak-resume-$(date +%F)`.
3. In the existing `resume.lxrbckl.com` block, keep the house snippets as they are and change only
   what is below. Do not touch any other block. Caddy is a container, so the upstream is
   `host.docker.internal`, not `127.0.0.1`.

   ```caddyfile
   resume.lxrbckl.com {
   	import accesslog
   	import security

   	# Brute-force protection: cap sign-in attempts per client IP.
   	# /api/auth/login is the endpoint the sign-in form POSTs to.
   	@resume_auth path /api/auth/login
   	rate_limit @resume_auth {
   		zone resume_auth {
   			key {remote_host}
   			events 8
   			window 1m
   		}
   	}

   	reverse_proxy host.docker.internal:<port>
   }
   ```

   If the old block carried anything specific to Reactive Resume (extra paths, headers, a body
   limit), leave it out. Uploads to Resume are small (pictures up to 5 MB, knowledge base files).
4. Run `tools/caddy-ensure-logging.py --caddyfile ~/caddyfile --fix`, validate against the custom
   image, then apply (Project-Harah `skill/WORKFLOWS.md`, "Change the Caddy config"). Apply only
   together with Task 3, so the address never points at a port nothing listens on.
5. Prove the limit after Task 2 is up: nine wrong sign-ins from one machine in under a minute; the
   ninth answers 429.
6. Confirm every other site still answers.

## Task 2: the stack

**Status:** done 2026-12-05. Checkout `~/lxrbckl-dev/Project-Resume`. Markers on both drives. `deploy/.env` mode 600, `RESUME_USERNAME=alex`, `HOST_PORT=8190`. `app` healthy, `backup` healthy; `/healthz` 200 on 8190; first snapshot `resume-20261205T171258Z.db` (126976 bytes, integrity ok, second copy ok), same sha256 on NVME1 and NVME2.

1. Checkout: `gh repo clone lxrbckl-labs/Project-Resume ~/lxrbckl-dev/Project-Resume` (not under
   `~/Documents`, `~/Desktop` or `~/Downloads`).
2. Backup targets, one on each drive, each with its marker. Stop and report if a drive is not
   mounted.

   ```sh
   mkdir -p /Volumes/NVME1/resume-backups /Volumes/NVME2/resume-backups
   touch /Volumes/NVME1/resume-backups/.resume-backup-target /Volumes/NVME2/resume-backups/.resume-backup-target
   ```

3. `cp deploy/.env.example deploy/.env && chmod 600 deploy/.env`, then fill in:
   `RESUME_USERNAME` (Alex chooses; `alex` unless he says otherwise), `RESUME_PASSWORD` (generate
   one, 20+ characters, no spaces, quotes or `$`), `HOST_PORT` (Task 1), and leave
   `APP_ORIGIN=https://resume.lxrbckl.com`. Show the password only in the mini session's own
   transcript, where Alex reads it; never in a message to another session, a commit or a log.
4. `docker compose --env-file deploy/.env -f deploy/docker-compose.yml up -d`
5. Checks, in this order:
   - `docker compose … ps`: `app` healthy, then `backup` healthy.
   - `curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:<port>/healthz` answers 200.
   - `docker compose … logs --tail 5 backup` shows `snapshot resume-….db (… integrity ok) second copy: ok`.
   - The same snapshot file exists in `/Volumes/NVME1/resume-backups/db` and
     `/Volumes/NVME2/resume-backups/db`.
6. After Task 1 and Task 3 are applied, from a machine other than the mini (the mini cannot reach
   its own public names reliably): `https://resume.lxrbckl.com` shows the Resume sign-in page, Alex
   can sign in, and a PDF downloads.

Nothing is imported: Resume starts empty. `pnpm seed` and `pnpm seed:views` are for development
only; do not run them against this install.

## Task 3: the cutover

**Status:** done 2026-12-05 11:19 CST on Alex's word in the mini session ("Yes, cut over"). Caddy reloaded (resume.lxrbckl.com -> 127.0.0.1:8190, confirmed through Caddy with TLS before the stop). Stopped, with `docker compose -f ~/rxresume/lxrbckl/compose.yml stop`: `resume_lxrbckl-app-1`, `-postgres-1`, `-browserless-1`, `-seaweed-master-1`, `-seaweed-volume-1`, `-seaweed-filer-1`, `-seaweed-s3-1` (all seven exist only for Reactive Resume; its network has no other member). Nothing removed: volumes `resume_lxrbckl_postgres_data`, `resume_lxrbckl_reactive_resume_data`, `resume_lxrbckl_seaweedfs_data` and image `lxrbckl/reactive-resume:main` stay. Watchtower does not start stopped containers. **Bring it back:** `cp ~/caddyfile.bak-resume-2026-12-05 ~/caddyfile && ~/.caddy/bin/caddy reload --config ~/caddyfile --adapter caddyfile`, then `docker compose -f ~/rxresume/lxrbckl/compose.yml start`.

1. Tell Alex what is about to happen and why, then on his word:
2. Apply the Caddy change from Task 1 (the address now points at Resume).
3. `docker stop resume_lxrbckl-app-1` and any containers that exist only for it (its database or
   storage sidecars; read its compose file first, and leave anything shared with another stack
   running). **Stop only.** Do not remove the containers, the image or the volumes.
4. If Watchtower or a restart policy would bring it back, say so and ask before changing that.
5. Record here what was stopped and how to bring it back.

## Task 4: Harah's records

**Status:** PR opened 2026-12-05 on lxrbckl-labs/Project-Harah (branch `records/project-resume-live`), not merged.

- `skill/deploy-check/targets.json`: add `lxrbckl-labs/Project-Resume` (image `lxrbckl/resume:main`,
  containers `resume-app-1` and `resume-backup-1`, url `https://resume.lxrbckl.com`), with checks
  for `/healthz` (200) and `/` (200, contains `<div id="root">`). Change the `reactive-resume`
  entry: no urls, note that it was stopped on this date and replaced by Resume.
- `skill/caddy/login-limits.sh`: add `resume.lxrbckl.com` with login endpoint `/api/auth/login`.

## Report back to Alex

The port, the exact Caddy block applied, what was stopped, the results of each check with the
output that shows it, and anything that did not go as written. Stop and report rather than
improvise if a drive is not mounted, a port is taken, or another site stops answering.
