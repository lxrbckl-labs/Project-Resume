# Maiora

A self-hosted resume builder for one person, built to be operated by AI agents as much as by hand.
It keeps a knowledge base of your career, builds resumes from it, tailors them to job postings, and
shows where every agent-written line came from.

The app contains no AI. Claude Code, Codex or any MCP client operates it through `/mcp` on its own
subscription, with a token you make in Settings.

## Run it locally

```
pnpm install
pnpm dev
```

- Web app: http://localhost:5400 (sign in with `admin` / `maiora`, the development account)
- Server: http://localhost:3400 (API, MCP at `/mcp`, agent guide at `/agents.txt`)
- Data: `./data` (SQLite database and uploaded pictures)

PDF export needs a Chromium or Chrome on the machine; set `CHROMIUM_PATH` if it is not found.

`pnpm gate` runs lint, typecheck, tests and the build.

## Layout

```
apps/server      Hono on Node: the API, the MCP endpoint, share pages, PDF export (SQLite, Drizzle)
apps/web         React + Vite + Tailwind 4, shadcn/ui, React Bits
packages/schema  Zod definitions shared by all of it, the edit operations, and the HTML templates
deploy/          Dockerfile (one image) and the compose file
docs/            api.md, mcp.md, tech-stack.md, deploy.md
```

## Credits

- The resume data model, the builder's arrangement and the Onyx, Azurill and Pikachu templates
  follow [Reactive Resume](https://github.com/reactive-resume/reactive-resume) by Amruth Pillai (MIT).
  The licence is in `docs/LICENSE-reactive-resume.txt`. The templates here are rebuilt as plain
  HTML and CSS.
- Animated components are copied from [React Bits](https://reactbits.dev) (MIT + Commons Clause);
  its licence sits with them in `apps/web/src/components/bits/LICENSE.md`. They may be used in this
  app but not redistributed on their own.
- Base components are [shadcn/ui](https://ui.shadcn.com).
