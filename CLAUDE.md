# Where Y'at Pothole?

Public, read-only website tracking New Orleans pothole reports and how many the city marks Resolved. A static site plus one daily data job. No server, database, logins or personal data. Only the beta has a small piece of server code, which files testers' notes, and Spanish and Vietnamese.

## Write the least code that works

This matters more than speed or cleverness. Less code means fewer security holes.

- Before adding anything, ask whether it can be left out, or done with plain HTML, CSS or the browser itself.
- The public site's code stays under 2,900 lines, with no file over 300. `npm run size` enforces it. The owner's page in `scripts/owner/` is not counted, because it runs only on the owner's computer and is not in the built site. Neither is `beta/` (the testers' feedback box and the languages), because the public site is built without it. If you hit the cap, delete or simplify. Never pack lines together to get under it, and never raise it yourself.
- No code for "later". No options nobody asked for. No wrappers around a single use.
- After each step, look for code to delete before you call it done.
- Do not skimp on tests, privacy checks or accessibility to save lines.

## Read before you work

- What to build: `docs/spec.md`
- How it fits together: `docs/architecture.md`
- City data fields and traps: `docs/data.md`. Read it before touching anything in `pipeline/`
- One place's page: `docs/place-page.md`
- What to do next: `docs/build-plan.md`. Work on one step at a time
- Who does what, and who may merge: `docs/agents.md`
- Before touching workflows, headers or dependencies: `docs/security.md`
- What must pass: `docs/qa-plan.md`
- Words for the site: `docs/content.md`
- How it looks: "Design" in `docs/spec.md` and the approved mock-ups for [layout](https://claude.ai/artifact/2gz68vr1jZcunZZ27q9ok3), [Scoreboard](https://claude.ai/artifact/Wf9oE9fKTgTvUdENaCP3yv) and [look](https://claude.ai/artifact/DWEuVmQ4UT3XwQPxNrKTL8), which only the owner can open. Icons, photos, fonts and the share image are in `design/`

If two files disagree, `docs/security.md` wins on privacy and security, and the spec wins on everything else. Say so and fix the other file in the same change.

## Rules that are never broken

1. **Raw city data is never committed, logged or uploaded.** The address field can hold a person's name. Only output from `pipeline/clean.ts` may leave memory.
2. **Never guess a number.** Every number shown has a source and a date. Missing means "no count yet", never 0.
3. **Show the city's status word for word,** such as "Resolved". Never call a report "fixed" ourselves, because we don't check the street.
4. **Never add the three counts together:** potholes filled, 311 locations resolved, blocks repaved.
5. **Never submit anything to the city's 311 form,** including in tests. Link to it.
6. **Old data beats bad data.** If a check fails, keep the last good file and show its date.
7. Text from city data is untrusted. Set it with `textContent`, never `innerHTML`.
8. No tracking, cookies, ads or new third-party requests. Visitors' browsers may contact only our site and OpenFreeMap. The owner allowed two exceptions: Cloudflare's visit counter, which sets no cookies (see `docs/security.md`), and Instagram's player for the mayor's video on the About page, and only after a tap. The daily job may also use the city's data site and Public Works' request list at maps.nola.gov (report numbers only).
9. **This repository is public.** Write every file, commit message and issue as if a neighbor, a reporter and the mayor will read it.

## Stack

TypeScript, Vite, MapLibre GL, OpenFreeMap tiles, Vitest, Playwright with axe. No UI framework. No containers. MapLibre is the only library that ships to visitors. For building and testing: Vite, TypeScript, Vitest, Playwright, axe, Wrangler and `@types/node`. For security checks in GitHub: Gitleaks, zizmor and CodeQL. Anything else needs the owner's OK. Use current stable versions, commit the lockfile, and install with `npm ci --ignore-scripts`.

## Commands

Keep this list true:

- `npm run dev` runs the site with the sample data. Browser tests use the built site in `wrangler dev`, because only that applies the security headers
- `npm test` runs unit tests
- `npm run test:e2e` runs browser tests
- `npm run size` fails if the code is over its cap
- `npm run check` runs types, the banned-code search, unit tests and size. Run it before saying a step is done
- `npm run owner` opens the owner's page, on this computer only. It shows raw city text, so never save or share what it shows
- `npm run data` fetches, cleans and checks city data, and writes `public/data/`

## Ask before building

If something is unclear, ask before you build. Ask everything at once, with a recommendation, and carry on with work that isn't blocked.

If a choice is easy to undo and isn't about money, accounts, anything public or how a number is calculated, don't wait. Take your recommendation, add a line to `docs/decisions.md` and tell the owner.

Never drop or change something the owner approved without asking.

Always stop and ask for:

- money, accounts, secrets or a new outside service
- making anything public
- changing how a public number is calculated, or a goal
- running the daily job with "accept these numbers" ticked. Only the owner does that
- breaking one of the rules above
- city data that does not match `docs/data.md` in a way that changes a number
- the same check failing after three different fixes

Do not stop between build steps when nothing is unclear.

## Working style

- One build step per branch and pull request. Never push to `main`. Fill in every part of `.github/pull_request_template.md`.
- Before a merge, bring the branch up to date with `main`, because the browser tests don't run again afterward. Then tests pass, then the `qa` agent passes, then the `reviewer` agent, then the `security-officer` agent if the pull request shows the "Owner merges" warning or changes anything in `.github/workflows/`. Skip `qa` only when "When QA is skipped" in `docs/agents.md` allows it. Fix blockers and add a test for each bug. Then merge it yourself, unless the "Owner merges" or "Numbers changed" warning on the pull request, or "Who decides" in `docs/agents.md`, gives it to the owner. Never accept held numbers, approve a release or move the `live` tag. The morning run never merges. Never publish from the owner's computer.
- Keep each issue's status true as you work: `Todo` once the owner approves it, `In progress` when you start, `In review` when its pull request is ready. Set it with `gh api -X PATCH repos/gbantau/whereyatpothole/issues/<number> -f status="In review"`. Never set `Done` by hand, because that closes the issue.
- When a change is on dev, send the owner one "Ready" message, in the shape in `docs/agents.md`. Small choices you made go in it. Send nothing else, unless something broke or needs their answer.
- Do not start other agents unless a step needs it. They use up the plan.
- Start a pull request with who the change is for, the "done when" checks, what must not change, and whether it needs a mock-up. Fill them in from the docs. Ask only if two readings would build different things. Write the "done when" checks as tests first.
- All visible words live in `src/strings/en.json`. Spanish and Vietnamese are on the beta, in `beta/es.json` and `beta/vi.json`: change all three together. The beta's short phone words and its sentence about remembering the language are in `beta/short.json`. The testers' box in `beta/` keeps its own words.
- Words on screen: short, plain, a little funny. Joke about potholes, never about people or officials. No em dashes.
- Check every screen at 390px and 1280px wide, by keyboard, and with the map blocked.
- The owner is not a full-time developer. Explain decisions in plain English and lead with a recommendation.
