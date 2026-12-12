# HTTP API

The web app talks to the server through these routes. Types and input schemas are in
`packages/schema/src/api.ts` and `resume.ts` (`@resume/schema`). MCP (docs/mcp.md) runs the same
services.

## Conventions

- JSON in, JSON out. Errors: HTTP status 4xx/5xx with `{ "error": ApiError }` (`code`, `message`,
  optional `hint`). 401 `unauthenticated` means the session is gone: show the login page.
- Auth: a session cookie (`resume_session`, HttpOnly) set by login. Every `/api` route except
  `POST /api/auth/login` needs it. Send requests with `credentials: "same-origin"`.
- Changing requests (POST, PUT, PATCH, DELETE) must send the header `X-Requested-With: resume`.
- IDs are prefixed strings: `res_`, `kbe_` (entry), `kbf_` (folder), `ins_`, `shr_`, `tok_`.
- Times are ISO 8601 strings.

## Routes

| Method and path | Body | Returns |
|---|---|---|
| `POST /api/auth/login` | `{ username, password }` | `Me` (sets the cookie); 401 on a wrong pair |
| `POST /api/auth/logout` | | `{ ok: true }` |
| `POST /api/auth/password` | `{ current, next }` | `{ ok: true }`; keeps a scrypt hash of `next` (12+ characters), which replaces `RESUME_PASSWORD` from then on, and signs out every other browser. 403 on a wrong `current` |
| `GET /api/me` | | `Me` |
| `GET /api/resumes?q=&filter=&tag=` | `filter`: all (default, not trashed), base, tailored, trashed | `{ resumes: ResumeSummary[], tags: string[] }` (`tags`: every tag in use). Newest edit first, pinned resumes ahead of the rest |
| `POST /api/resumes` | `CreateResumeInput` | `Resume` |
| `GET /api/resumes/:id` | | `Resume` |
| `PATCH /api/resumes/:id` | `UpdateResumeInput` (`title`, `tags`, `pinned`; pinning alone leaves `updatedAt` as it was) | `Resume` |
| `PUT /api/resumes/:id/data` | `SaveResumeDataInput` | `Resume` (new `revision`); 409 `conflict` when `expectedRevision` is stale |
| `POST /api/resumes/:id/trash` | | `Resume` |
| `POST /api/resumes/:id/restore` | | `Resume` |
| `DELETE /api/resumes/:id` | | `{ ok: true }` (only a trashed resume) |
| `GET /api/resumes/:id/versions` | | `{ versions: VersionSummary[] }` newest first |
| `GET /api/resumes/:id/versions/:revision` | | `Version` |
| `POST /api/resumes/:id/versions/:revision/restore` | | `Resume` (a new revision with that content) |
| `POST /api/resumes/:id/undo` | | `Resume` (back to the revision before the current one); 409 when there is none |
| `PUT /api/resumes/:id/job-posting` | `JobPostingInput` | `Resume`; with only a `url` the server fetches the page; 422 `unavailable` when it cannot be read (then ask for pasted text) |
| `DELETE /api/resumes/:id/job-posting` | | `Resume` |
| `GET /api/resumes/:id/pdf` | | `application/pdf` download (selectable text) |
| `GET /api/resumes/:id/shares` | | `{ shares: ShareLink[] }` |
| `POST /api/resumes/:id/shares` | `{ name }` | `ShareLink` |
| `POST /api/shares/:id/revoke` | | `ShareLink` |
| `GET /api/shares/:id/views` | | `{ views: ShareView[] }` newest first, at most 200 |
| `GET /api/share-views?days=` | `days`: 1 to 365, default 30 | `ShareViewStats`: every share link and every view in that stretch, oldest first |
| `GET /api/settings` | | `AppSettings` (`trashDays`) |
| `PUT /api/settings` | `AppSettingsInput` (`trashDays`: 5, 10, 15, 20, 25 or 30) | `AppSettings`. A trashed resume is deleted for good once it has been in the trash that many days: checked at start-up, hourly, and when this changes |
| `GET /api/kb` | | `KbTree` (all folders, all entry summaries) |
| `GET /api/kb/entries?q=` | | `{ entries: KbEntrySummary[] }` (search in title, content, tags) |
| `POST /api/kb/entries` | `KbEntryInput` | `KbEntry` |
| `GET /api/kb/entries/:id` | | `KbEntry` |
| `PATCH /api/kb/entries/:id` | `KbEntryPatch` | `KbEntry` |
| `DELETE /api/kb/entries/:id` | | `{ ok: true }` |
| `POST /api/kb/folders` | `{ name, parentId }` | `KbFolder` |
| `PATCH /api/kb/folders/:id` | `{ name?, parentId? }` | `KbFolder` |
| `DELETE /api/kb/folders/:id` | | `{ ok: true }` (deletes the folders and entries inside it) |
| `POST /api/kb/upload` | `multipart/form-data`: one `files` part per file, each with its relative path as the file name (`webkitRelativePath`, e.g. `Jobs/Acme/notes.md`); optional field `folderId` | `KbUploadResult` |
| `GET /api/instructions?resumeId=` | without `resumeId`: all of them; with it: those for all resumes plus that resume's | `{ instructions: Instruction[] }` |
| `POST /api/instructions` | `InstructionInput` | `Instruction` |
| `PATCH /api/instructions/:id` | `InstructionPatch` | `Instruction` |
| `DELETE /api/instructions/:id` | | `{ ok: true }` |
| `GET /api/tokens` | | `{ tokens: AgentToken[] }` |
| `POST /api/tokens` | `{ name, scope }` | `{ token: AgentToken, secret: string }` (the secret is shown once) |
| `POST /api/tokens/:id/revoke` | | `AgentToken` |
| `GET /api/audit?actor=&limit=&before=` | `actor`: all, agent, user; `before`: an entry ID for the next page | `{ entries: AuditEntry[], next: string \| null }` |
| `POST /api/uploads/picture` | `multipart/form-data`, field `file` (png, jpeg, webp; 5 MB) | `{ url }` (a `/uploads/...` path for `data.picture.url`) |

Not under `/api`:

| | |
|---|---|
| `GET /r/:token` | The public page of a share link (HTML, no sign-in). 404 page when revoked or unknown. |
| `GET /r/:token/pdf` | The PDF of a shared resume. |
| `GET /uploads/:file` | Uploaded pictures. |
| `POST /mcp` | The MCP endpoint (bearer token). |
| `GET /agents.txt` | Setup guide for agents. |
| `GET /healthz` | `{ ok: true }` |

## Notes for the editor

- The editor keeps the whole `ResumeData` in memory, renders the preview locally with
  `renderResumeHtml(data, { mode: "screen" })` from `@resume/schema` in an iframe (`srcdoc`), and
  saves with `PUT /api/resumes/:id/data` (debounced). Every save is a new revision; the server
  folds quick successive saves by the user into one history entry.
- Agents change resumes through MCP while the editor is open: refetch on window focus, and on a
  409 from a save offer "Load the latest version".
