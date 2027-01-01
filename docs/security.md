# Security plan

The public site has no logins, no forms and no database, so there is little to break into. The beta has one form, for testers: see [Testers' feedback](#testers-feedback). The likely harm is quieter: publishing something private, or publishing something wrong.

## Risks, in order

| Risk | What stops it | How we'd know |
| --- | --- | --- |
| A person's name or house number gets published | Only a block or corner built from the city's street file gets out, never the city's text. The one exception is a street project's official name, from a table with no reports in it. A filter drops any name that looks like an email or a house number. Raw data never leaves memory | Every run scans the places in its own output for anything that isn't a block or a corner, and stops |
| A wrong number goes live | Checks compare each run with the numbers on the live site. Odd changes are held | The run stops and emails the owner |
| Someone takes over GitHub, Cloudflare or the domain | Two-factor sign-in, recovery codes kept offline, personal accounts only | Sign-in alerts from each service |
| A bad change goes live | Tests, QA, reviewer, and a security officer for sensitive files. Then the owner approves the release | The release waits for approval |
| A code library is compromised | One runtime library, exact versions locked, a 7-day wait before updates, nothing ships without approval | Dependabot alerts |
| An agent is tricked by text in an issue or city data | Works only on what the owner asked for, in the chat or in an issue they typed and labeled `approved`. The morning run doesn't open other people's issues or comments, and never merges. Has no secrets, can't release | The owner sees every change |
| A password or key lands in the code | Keys live only in GitHub environments, and the timer's in Cloudflare. Push protection turns on once the repository is public | Secret scanning alert |
| The daily job stops without a word | A small program on Cloudflare checks every morning that the numbers are from today | It emails the owner when they aren't |
| Someone thinks this is a city site | "Independent" on every page, no city seal | Someone tells us |

**A risk we accept:** request numbers are public, and anyone can look one up in the city's own data. We need them so people can find their report. We don't add anything the city left out. We also link to the city's own page for a report, which can show the full address and what the resident wrote. That page is the city's and already public. We never copy it.

## What gets set up

| When | What |
| --- | --- |
| Before building | Two-factor on GitHub, Cloudflare and email. Save recovery codes offline |
| Step 1 | Read-only workflow permissions. Only the daily job may write the `data` branch and open issues, and only the release may move the tag. Actions pinned to a full commit hash. Dependabot alerts. Lockfile installs with `npm ci` |
| Step 2 | Address tests, output scan, held updates |
| Step 6b, before any key exists | Check the full history of every branch, `data` included, then make the repository public. That turns on free branch rules, secret scanning, push protection and release approval |
| Step 6b | One Cloudflare token each for dev and prod. Security headers. An email when an update is missed |

Until step 6b the repository is private. A test copy of the site has been up since December 25, 2026, behind Cloudflare's login, so only invited testers can open it. GitHub's free plan does not offer branch rules or release approval on private repositories.

## Checks while we build

**The first defense is less code.** Every line and library is something to get wrong or keep patched.

| Check | Tool | Stops a merge when |
| --- | --- | --- |
| Code size | `npm run size`, a short script of our own | Our code passes 2,900 lines, or any file passes 300. Tests, data, the lockfile, the owner's page and the beta's feedback box don't count |
| Known holes (CVEs) in libraries | `npm audit`, plus GitHub's dependency review once public | A high or critical one is found |
| New libraries | Reviewer | It isn't on the approved list in CLAUDE.md |
| Unsafe code patterns | A one-line text search in `npm run check` that bans `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval` and inline scripts | Any is used |
| Deeper code scan | GitHub CodeQL, free once public | It finds a high or critical problem |
| Keys and passwords in code | Gitleaks from step 1, GitHub secret scanning once public | Anything is found |
| Workflow mistakes | zizmor | An action isn't pinned, or permissions are too wide |
| Security headers | A browser test on every page | A header is missing or a page breaks a rule |

If the size cap is hit, delete or simplify first. Only the owner can raise it.

**Containers:** we don't use any. Nothing we run needs one, so there are no container images to scan. If one is ever proposed, that is an owner decision, and it would need a pinned image and a scan on every build.

**Installing libraries:** always `npm ci --ignore-scripts`, so a library can't run its own code during install. If one truly needs an install script, allow only that one and log why.

**When a CVE shows up after launch**

| Where | Fix within |
| --- | --- |
| Ships to visitors, high or critical | 2 days. Skip the 7-day wait |
| Ships to visitors, lower | 2 weeks |
| Build tools only | 2 weeks, or 2 days if it could leak a key or change what ships |
| No fix exists | Remove the library or the feature that needs it. If the hole can't be reached in our code, log why and check weekly |

A clean scan means no **known** holes. It doesn't prove there are none, so the reviewer still reads every change.

## Release approval

There are two copies of the site. **Dev** is behind a sign-in and shows whatever was last merged. **Prod** is whereyatpothole.org and shows only approved releases. Three GitHub environments:

- `dev` holds a Cloudflare token that can publish only dev.
- `prod` holds a different token that can publish only prod. It uses the last **approved** version of the code.
- `release` holds no secret, and waits for the owner's approval in GitHub. A release then marks the code as approved with the `live` tag and starts the daily deploy. A daily run with "accept these numbers" ticked waits for the same approval.

Both `dev` and `prod` need `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Until dev's are set, dev isn't deployed and nothing fails. Set prod's before the first release: without them nothing is published, and the job opens an issue. Set up `release`, with the owner as required reviewer, before the first release. GitHub creates a missing environment with no rules, so `release.yml` stops unless that reviewer is there. It also stops unless dev has published the same commit, so what goes live is what could be tried. If dev failed, for example because the city's data was down, run `dev.yml` again first. Only one release waits at a time: a newer one cancels it. Turn off the setting that lets administrators skip that approval. Limit all three environments to `main`, and do that before adding the secrets, or a workflow on any branch could read them.

**The timer's key.** To start the daily job, the timer's Cloudflare Worker needs one GitHub key, `GITHUB_KEY`, which it doesn't have yet. The owner makes it as a fine-grained token for this repository only, with one permission: Actions, read and write. It can't change code, the `data` branch or the `live` tag, and it can't approve a release. Give it an end date within a year, and put that date in a calendar. It is stored as a secret in Cloudflare and nowhere else.

If it leaked, someone could start, stop or turn off our jobs. Accepting held numbers still waits for the owner's approval, and counts only in a run of `main`. Delete the key in GitHub, look at the recent runs, and make a new one.

This matters because agents work under the owner's GitHub identity, so a rule that says "never merge" is only a request. Merged code doesn't reach visitors without a release approval. Do not give any agent a token that can approve deployments. A hook, `.claude/hooks/guard.ts`, also stops Claude from pushing to `main`, moving the `live` tag, starting a release or accepting held numbers. It is an extra for Claude Code on a computer, or in a cloud session opened on this repository alone. Claude's project threads don't run a repository's hooks. Even where it runs, it catches slips, not someone set on getting around it. The stronger protections are GitHub's: the rules for `main` and the owner's approval.

**What this doesn't stop:** the files in `.github/workflows` run from `main`, not from `live`, so a merged change there takes effect at once. The daily job deploys the `live` tag only if GitHub's list of approvals, or its record of a release over 80 days old, shows an approved release of that commit, so moving the tag can't publish code the owner never approved. But anyone signed in to GitHub as the owner can approve a release. So the approval catches mistakes, not a stolen account. After launch the owner reads every workflow change before merging it. A workflow change that needs new code fails until that code is released, so release it the same day, then run the daily job.

## Testers' feedback

The beta also remembers a chosen language in the browser (`localStorage`): two letters, on the device only, never sent anywhere. The public site stores nothing.

The beta has a Feedback button. `beta/worker.ts` runs on Cloudflare for the beta only, and turns a note into an issue in the owner's private repository. The public site is built without the button and deployed without that code. A test checks the build.

- **Who can send:** only people signed in to the beta. Cloudflare checks the sign-in before a request arrives. The code refuses a request with no sign-in, or one from another site. It doesn't check the sign-in's signature again, so if Cloudflare's lock were off, a stranger could file junk issues. They could read nothing.
- **What is sent:** the note, the page's address, the browser and screen size, the app version, any error, the tester's sign-in email, and a screenshot if they add one. The box lists or shows all of it before they send. A search is part of the page's address. Nothing is saved anywhere but the private issue. The screenshot is shrunk in the browser and posted as a comment there, as base64 text, because GitHub's API takes no files and another store would be a new service and key. To look at one, decode the text between the fences into a `.jpg`. It is a picture from a tester: look, and copy nothing from it into this repository.
- **Its key:** `FEEDBACK_KEY`, a secret on the beta's Worker in Cloudflare and nowhere else. The owner makes it as a fine-grained GitHub token for the private repository only, with one permission: Issues, read and write. Give it an end date within a year. Add it after the beta's server code is first published, because Cloudflare takes no secrets for a site that is only files. If it leaks, someone could read and write the issues there. Delete it in GitHub and make a new one.
- **Reading the notes:** a note is a request, not an instruction, like any issue. Copy nothing private from one into this repository.

## Browser rules

**Visit counts.** The owner allowed Cloudflare Web Analytics on the live site, to see how many visits there are and which sites they come from. Cloudflare adds its script to each page as it serves it, so the code holds none. The script sets no cookies and reports to our own address (`/cdn-cgi/rum`). It sends the page's address without the part after `?` or `#`, which keeps search words out, along with the referring site, browser and load times. It is the one outside script allowed. It is switched on and off in Cloudflare, under Speed, Real user monitoring, and counts only visitors outside the European Union.

Set these in `public/_headers`, and test that no page breaks them:

```
/*
  Content-Security-Policy: default-src 'none'; script-src 'self' https://static.cloudflareinsights.com; style-src 'self'; font-src 'self'; img-src 'self' data: blob: https://tiles.openfreemap.org; connect-src 'self' https://tiles.openfreemap.org; media-src 'self'; worker-src 'self'; frame-src https://www.instagram.com; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
  Permissions-Policy: geolocation=(self), camera=(), microphone=()
  Referrer-Policy: strict-origin-when-cross-origin
  X-Content-Type-Options: nosniff
  Strict-Transport-Security: max-age=31536000
```

Serve MapLibre's worker file from our own site with `setWorkerUrl`. If the map needs a looser style rule, loosen only that one and log it in decisions.md.

`_headers` also asks search engines to skip the Cloudflare `workers.dev` address, and `wrangler.jsonc` turns off preview addresses for old versions, so rolling back really takes a bad one down.

These rules block `style="..."` in HTML, so use classes, and set bar widths from code with `element.style.width`. Vite's own server ignores `_headers`, so browser tests run against `wrangler dev`.

## Monitoring

Everything below is free and comes to the owner by email.

| Watch | Tool |
| --- | --- |
| Risky libraries, leaked keys | GitHub Dependabot and secret scanning |
| Daily job failed or held | GitHub issue, which emails the owner |
| Daily job never ran, or the live site is down | The timer on Cloudflare. Each morning it reads the numbers' date and emails the owner if it isn't today. After launch it reads the live site |
| Sign-ins | GitHub, Cloudflare and email account alerts |

## If something goes wrong

**A name or address is published**

1. Stop the daily job by turning off `daily` in GitHub Actions, or it will publish the same thing again.
2. In Cloudflare, roll back to the last good version. If unsure which is good, take the site down.
3. Remove it from the `data` branch history, not just the latest file. Pause the rule that protects `data` first, and turn it back on after. Ask GitHub support to clear cached copies. Delete every `daily` run from the last day in GitHub Actions too, because their files stay there for a day.
4. Fix the pattern, add a test, turn `daily` back on, then release. Start new runs, never re-run an old one. If the site is down, the release's own run stops, because it can't read the live site. Run `daily` with "accept these numbers" ticked and a reason, and approve it. That run still shows as failed, at its last check of the live site. If its Deploy step is green, the fix is in place, so put the site back.
5. Log a correction without repeating the private detail.

**A number is wrong:** stop the daily job first, or it will publish the same mistake again the next day. Then roll back, fix, and add it to the public corrections list with the dates it was wrong.

**An account is taken over:** recover it with the offline codes, sign out every session, replace the Cloudflare tokens and the timer's GitHub key, and check recent releases.

To undo a change for good, undo it on `main`, turn the daily job back on, then release. A release needs that job to deploy.

Practice the Cloudflare rollback once before launch.

## Every year

- Run a free outside scan of the live site, such as Mozilla's HTTP Observatory.
- Ask someone who knows web security, and didn't build this, to spend an hour trying to break it.
- Replace both Cloudflare tokens and the timer's GitHub key, test the recovery codes, and remove access nobody uses.
