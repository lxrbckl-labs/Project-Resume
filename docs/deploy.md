# Deploy

Resume runs on the Mac mini as one Docker image behind Caddy, at <https://resume.lxrbckl.com>. The
image is built by GitHub Actions and pushed to Docker Hub; Watchtower on the mini pulls it. The work
that has to happen on the mini is written out step by step in [mini-handoff.md](mini-handoff.md).

## Image

`deploy/Dockerfile` builds one image: the server, the built web app, Chromium for PDF export, and
the operations tools in `/app/tools`. Build from the repository root:

```sh
docker build -f deploy/Dockerfile -t resume .
```

| Variable | | |
|---|---|---|
| `RESUME_USERNAME`, `RESUME_PASSWORD` | required | The one account. The server refuses to start without them, with a password under 12 characters, or with the development password. |
| `APP_ORIGIN` | required by the compose file | The public address, used in share links and the agent guide. |
| `DATA_DIR` | `/data` | The SQLite database (`resume.db`) and `uploads/` (pictures). The one thing to back up. |
| `PORT` | `3000` | |
| `CHROMIUM_PATH` | `/usr/bin/chromium` | |

## The stack

`deploy/docker-compose.yml` has two services, both from the same image:

| Service | What it is |
|---|---|
| `app` | The server. Published on `127.0.0.1:${HOST_PORT}` only; Caddy (a container on the mini) reaches it as `host.docker.internal:${HOST_PORT}`. Its data is in the named volume `resume-data`. |
| `backup` | The backup sidecar (below). No network, read-only root, starts once `app` is healthy. |

Settings come from `deploy/.env` (copy `deploy/.env.example`, mode 600, never committed).

```sh
docker compose --env-file deploy/.env -f deploy/docker-compose.yml up -d
docker compose --env-file deploy/.env -f deploy/docker-compose.yml ps
```

The database is in a named volume on purpose: SQLite's locking and WAL files are unreliable on
Docker Desktop bind mounts to the external drives. A named volume lives inside Docker's VM, where a
Docker reset or a `docker volume prune` erases it. That is what the sidecar covers.

## Rolling out a change

`.github/workflows/dockerhub-build-push.yml` calls the shared `lxrbckl-labs/.github` workflow. It
builds and pushes **only when the head commit message starts with `publish`**; every other push is
skipped. The image is tagged `lxrbckl/resume:main` (and by commit SHA). Watchtower on the mini
replaces both containers when `:main` changes (they carry its label).

Publishing is Alex's call, each time: a commit named `publish`, or the workflow's "Run workflow"
button. `pnpm gate` is the gate before it.

## Caddy

A site block for `resume.lxrbckl.com` that proxies to the app, with the house rate limit on the
sign-in endpoint (`POST /api/auth/login`): eight attempts a minute per client address. The app also
slows guessing itself (eight wrong sign-ins in ten minutes lock sign-in until the window passes).
The exact block and the procedure are in [mini-handoff.md](mini-handoff.md), Task 1.

## Backups

The `backup` service runs `deploy/tools/backup-loop.mjs`. Every `BACKUP_INTERVAL_SECONDS`
(default 86400, once a day) it:

1. takes a snapshot of the live database with SQLite's online backup API (`db-snapshot.mjs`: never
   a file copy), runs `integrity_check` and `foreign_key_check` on it, and writes it with a manifest
   (sha256, applied migrations, row counts) to `${BACKUP_DIR}/db` on the first drive;
2. re-hashes the file that reached the drive;
3. copies it to `${BACKUP_COPY_DIR}/db` on the second drive and verifies the checksum there;
4. copies new pictures from `uploads/` to `uploads/` on both drives (a picture is written once and
   never changed; nothing is ever removed from the copies);
5. applies the retention ladder to both `db/` directories;
6. writes `${BACKUP_DIR}/status/last-snapshot.json` and `sidecar.json`, the heartbeat its
   healthcheck reads. The container shows `unhealthy` when a snapshot is more than two intervals
   late or the last run failed.

Why a container: on macOS a launchd job cannot read or write the external drives without a privacy
grant. A container reaches them through Docker's own file sharing and needs none.

| Setting | Default | |
|---|---|---|
| `BACKUP_DIR` | `/Volumes/NVME1/resume-backups` | First drive. |
| `BACKUP_COPY_DIR` | `/Volumes/NVME2/resume-backups` | Second drive. |
| `BACKUP_INTERVAL_SECONDS` | `86400` | |
| `RETAIN_ALL_HOURS` | `2` | Every snapshot younger than this. |
| `RETAIN_HOURLY_HOURS` | `48` | One per hour. |
| `RETAIN_DAILY_DAYS` | `30` | One per day. |
| `RETAIN_WEEKLY_WEEKS` | `26` | One per week. |
| `RETAIN_MONTHLY_MONTHS` | `24` | One per month. |

The newest three snapshots are never removed. A snapshot is about the size of the database (well
under a megabyte for one person's resumes), so the whole ladder is small.

**The marker.** Each backup directory must hold an empty file named `.resume-backup-target`. It
tells a mounted drive from an empty mount point: without it the sidecar reports a failure and
writes nothing there. Both mounts use `create_host_path: false`, so a missing directory stops the
sidecar from being created instead of quietly filling the internal disk.

**What is not covered.** Both drives and the mini are in one room; one event can take all three.
There is no off-site copy.

### Check a backup

```sh
docker compose --env-file deploy/.env -f deploy/docker-compose.yml ps backup      # healthy?
docker compose --env-file deploy/.env -f deploy/docker-compose.yml logs --tail 5 backup
cat /Volumes/NVME1/resume-backups/status/last-snapshot.json
```

### Restore

Stop the app, restore, start the app. The tool refuses while the app is running (the server keeps
a heartbeat file beside the database), checks the snapshot against its manifest and with
`integrity_check`, and **moves the current database aside** (`resume.db.before-restore-<time>` in
the volume) instead of deleting it.

```sh
C="docker compose --env-file deploy/.env -f deploy/docker-compose.yml"
ls /Volumes/NVME1/resume-backups/db            # pick a snapshot
$C stop app
$C run --rm --no-deps --entrypoint node backup /app/tools/restore-db.mjs --from /backup/db/resume-<time>.db
$C start app
```

(In zsh, type the full `docker compose …` instead of `$C`: zsh does not split a variable into words.)

To restore from the second drive, use `/copy/db/…` as the path. Pictures are restored by copying
`uploads/` from a backup directory back into the volume's `uploads/`.

After a Docker reset (the volume is gone): bring the stack up once so the volume and an empty
database exist, then restore as above.

### A forgotten password

The owner can change the password in Settings; from then on `RESUME_PASSWORD` no longer signs in.
If they forget the one they chose, forget it for them, and `RESUME_PASSWORD` works again (no
restart; every browser is signed out, agent tokens keep working):

```sh
docker compose -p <project> --env-file deploy/.env.<name> -f deploy/docker-compose.yml exec app node /app/tools/reset-password.mjs
```

Verified locally on 2026-12-04 with the image built on the MacBook and two stand-in folders for the
drives: snapshot on both, a missing marker reported as a failure, restore refused while the app was
running, and a trashed resume back after a restore with the app stopped.
