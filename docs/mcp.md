# MCP layer

The agents' front door. The app contains no AI: Claude Code, Codex or any MCP client operates it
through this endpoint on its own subscription. Code: `apps/server/src/mcp/`. The setup guide for
agents is served at `GET /agents.txt`.

## Endpoint

| | |
|---|---|
| URL | `POST /mcp` on the main server |
| Transport | Streamable HTTP, stateless (a fresh server per request, no session ID), JSON responses |
| `GET /mcp`, `DELETE /mcp` | `405` with `Allow: POST` |
| Auth | `Authorization: Bearer <agent token>` only. Browser sessions are refused. |
| Tokens | Made in Settings, Agent tokens; shown once; stored hashed; scope read or write; revocable |
| Agent name | `X-Agent-Label`, else the User-Agent (Claude Code, Codex, Cursor), else the token's name |
| Rate limit | 120 calls at once per token, refilled at 2 per second |

## Tools

| Tool | Purpose |
|---|---|
| `start_here` | Orientation: what is here, the job in order, the rules, the build instructions for all resumes, what exists. Topics: `resume_format`, `editing`, `design` |
| `resumes` | list (search, filter, tag; newest edit first, pinned ahead), get (outline or full, with the instructions that apply), create (empty, sample, or a copy), update (title, tags, pinned), trash, restore |
| `edit_resume` | Named ops applied together: set_basics, set_summary, upsert_item, remove_item, move_item, set_section, remove_custom_section, set_template, set_layout, set_design, replace_data |
| `resume_history` | list, get, restore a version, undo |
| `knowledge` | tree, search, get (up to 20 entries), create, update, delete; folders: create, update, delete |
| `instructions` | list (all, or those that apply to a resume), create, update, delete |
| `job_posting` | get, set (a url the app fetches, or pasted text), clear |
| `share_links` | list, create, revoke, views (one link), activity (every link's views by day and by who, as on the Resumes page) |
| `export_pdf` | A download link valid for 15 minutes, needing no sign-in |
| `activity` | The audit log |

Tools that share a subject are one tool with an `action`. Inputs are flat objects (clients reject
a union at the top of a tool schema); each field says which actions use it. The whole listing is
about 11,000 characters of JSON (a test keeps it under 20,000).

## Rules the layer enforces

- **Read-only tokens** see every tool and get `read_only_token` on a write.
- **One audit trail.** Agent and user changes are recorded by the services, the same way for MCP
  and the web API, with the agent's name.
- **History.** Every `edit_resume` call is one version; the user can undo it.

## Parity with the app

Agents can do everything the user can do, through the same services. Exceptions:

| Capability | Why agents do not get it |
|---|---|
| Sign in, sign out, the password | Credentials |
| Make or revoke agent tokens | An agent must not mint its own access |
| Delete a resume for good | Agents trash. The user empties the trash, and the app clears trashed resumes after the number of days set in Settings (`trash` and `start_here` tell the agent that number) |
| Settings: how long the trash is kept | The person's own safety margin; an agent must not shorten it |
| Dashboard and notification choices, the guide and the tour | Presentational, per browser |
| Upload a picture, upload files or folders | Binary uploads; an agent adds knowledge base entries as text |
| Theme, zoom, panel state | Presentational, per browser |
| Add a custom section | Removed from the app as well: resumes use the built-in sections. A custom section that already exists can still be edited, hidden or removed (`remove_custom_section`) |

A new user feature needs a row here: the tool that covers it, or why agents do not get it.

## Results and errors

A success is `structuredContent: { message, ...data }` with the full readable text in `message`,
and a text block holding its first line (Claude Code shows structured content and drops the text
block when both are present; Codex shows both; measured in Project-NotesHannah). An error is text
only: `Error <code>: <message>`, then `Hint:` and `Example:` lines that say how to fix the call.
