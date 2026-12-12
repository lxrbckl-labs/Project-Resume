# Resume

**Your career in one place. A tailored resume for every job, in minutes.**

Job hunting means rewriting the same resume over and over: a new posting, a new angle, another
evening gone. Resume ends that. You tell it your story once, and from then on every application
gets a resume shaped for that job, built from your real experience, ready to send as a polished PDF.

It's yours, too. Resume runs on your own domain, holds one person's data, and answers to no one
else.

## What it does for you

- **Remembers everything.** A knowledge base for your whole career: jobs, projects, wins, numbers,
  coursework, the side project you forgot to mention last time. Write it once, draw on it forever.
- **Tailors to the job.** Paste a job posting or its link, and build a version of your resume aimed
  squarely at it. Keep a strong base resume and as many tailored copies as you need.
- **Works with your AI agent.** Connect Claude Code or Codex and let it do the heavy lifting: read
  the posting, pull the right experience from your knowledge base, and write the tailored resume
  for you. The app has no AI of its own, so your agent works on your own subscription.
- **Keeps you in control.** Every change is recorded with who made it, you or your agent, and any
  edit can be undone. Your own rules ("always lead with impact", "one page only") guide every
  resume an agent writes.
- **Looks sharp.** Three clean, professional templates, with layout and design you can adjust.
  Export a print-ready PDF in one click.
- **Shows who's looking.** Share a resume as a private link and see when it's viewed, so you know
  which applications are getting attention.

## How it works

1. **Sign in** at your own address.
2. **Fill your knowledge base**, by hand or by handing your agent your old resumes and notes.
3. **Build a base resume** you're proud of.
4. **For each job**, add the posting and make a tailored copy, or ask your agent to.
5. **Export the PDF** or send a share link, and move on to the next one.

## Connect an agent

Make an agent token in **Settings**, then point Claude Code, Codex or any MCP client at `/mcp` on
your site. The setup guide your agent needs is served at `/agents.txt`. Agents can do everything you
can, except touch your password, make their own tokens, or delete anything for good.

---

## For developers

### Run it locally

```
pnpm install
pnpm dev
```

- Web app: http://localhost:5400 (sign in with `admin` / `resume`, the development account)
- Server: http://localhost:3400 (API, MCP at `/mcp`, agent guide at `/agents.txt`)
- Data: `./data` (SQLite database and uploaded pictures)

PDF export needs a Chromium or Chrome on the machine; set `CHROMIUM_PATH` if it is not found.

`pnpm gate` runs lint, typecheck, tests and the build.

### Layout

```
apps/server      Hono on Node: the API, the MCP endpoint, share pages, PDF export (SQLite, Drizzle)
apps/web         React + Vite + Tailwind 4, shadcn/ui, React Bits
packages/schema  Zod definitions shared by all of it, the edit operations, and the HTML templates
deploy/          Dockerfile (one image) and the compose file
docs/            api.md, mcp.md, tech-stack.md, deploy.md
```

### Credits

- The resume data model, the builder's arrangement and the Onyx, Azurill and Pikachu templates
  follow [Reactive Resume](https://github.com/reactive-resume/reactive-resume) by Amruth Pillai (MIT).
  The licence is in `docs/LICENSE-reactive-resume.txt`. The templates here are rebuilt as plain
  HTML and CSS.
- Animated components are copied from [React Bits](https://reactbits.dev) (MIT + Commons Clause);
  its licence sits with them in `apps/web/src/components/bits/LICENSE.md`. They may be used in this
  app but not redistributed on their own.
- Base components are [shadcn/ui](https://ui.shadcn.com).
