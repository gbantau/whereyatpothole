# Architecture

One job runs each day, turns city data into small clean files, and publishes them with the site. Visitors only ever download files. The public site has no server to break into and no database to leak. No AI runs in the live site: see [agents.md](agents.md).

```mermaid
flowchart LR
  A[City 311 data, street file, street projects and water board referrals] -->|every day| B[Fetch, in memory]
  B --> C[Clean: drop names and house numbers]
  C --> D{Checks pass?}
  D -->|yes| E[Save clean files to data branch]
  D -->|no| I[Hold, keep last good site, email owner]
  E --> F[Build prod from last approved code]
  H[City goal, entered by hand] --> F
  F --> G[Cloudflare]
  N[New code: tests, QA, reviewer] --> O{Owner approves release?}
  O -->|yes, moves the live tag| F
  G --> J[Visitor's browser]
  K[OpenFreeMap tiles] --> J
```

## Parts

| Part | Folder | Job |
| --- | --- | --- |
| Data job | `pipeline/` | Fetch, clean, check and summarize. `clean.ts` is the only door out for city data |
| Site | `src/` | Search, areas, street map, scoreboard, report lookup |
| Clean data | `public/data/` | Files the site reads. Kept on the `data` branch, never on `main`, and never edited by hand. `npm run dev` and tests use `tests/fixtures/` instead |
| City goal | `data/city-counts.json` | The weekly goal, its start date and source. Edited by hand in a pull request |
| Places looked up by hand | `data/places.json` | Blocks the owner found for reports we couldn't place, by request number. A block, never a house number |
| Automation | `.github/workflows/` | `ci.yml` tests pull requests. `daily.yml` updates data and deploys approved code to prod. `dev.yml` deploys `main` to dev. `release.yml` waits for the owner, moves the `live` tag, then starts `daily.yml` |
| Timer | `scripts/timer.js` | Starts `daily.yml` and `dev.yml` twice a day, from Cloudflare. Emails the owner if the numbers aren't from today |
| Visit email | `scripts/owner/visits.js` | Emails the owner yesterday's visits and today's so far, twice a day, from Cloudflare |

## Files the site reads

`public/data/reports.json`

```json
{
  "schema": 1,
  "asOf": "2026-12-23",
  "checkedAt": "2026-12-25",
  "projects": [
    {
      "name": "Citywide ROW Asphalt Improvements",
      "phase": "Construction",
      "start": "2025-06-05", "end": "Jan-Mar 2027",
      "places": ["900 block of Alabo St"]
    }
  ],
  "reports": [
    {
      "id": "2026-1342799",
      "district": "E",
      "place": "6000 block of Bullard Ave",
      "kind": "block",
      "lat": 30.0444, "lon": -89.9588,
      "status": "open",
      "detail": "Pending",
      "created": "2026-12-08",
      "closed": null,
      "updated": "2026-12-09",
      "agency": "Public Works"
    }
  ]
}
```

- `asOf` is the newest report date in the city's data. `checkedAt` is when we last looked. They differ when the city stops updating.
- `kind` is `block` or `intersection`. For a block, the point is its middle. `place` and `kind` are null when the location isn't listed.
- `projects` holds the city's dated street projects and the waiting places on each. Files saved before December 26, 2026 don't have it. See [data.md](data.md).
- `updated` is on open reports only. `agency` is on open reports 311 gives to Public Works, and on those Public Works sent to the water board. Either can be missing.
- Sort by `id`, one report per line, so each day's change in git stays small.
- `status`: `open`, `city_fixed`, `sent_elsewhere`, `duplicate` or `closed_other`. The mapping is in [data.md](data.md).
- `lat` and `lon` can be null. Those reports count in totals and appear in every list, marked "not on the map".
- "Over 30 days" is worked out in the browser from `created` and `asOf`, never from today's date.

`public/data/summary.json` holds every 311 number on Scoreboard and the area pages, plus `asOf`. All count reports made from 2023 on (`isCounted` in `src/data.ts`), and by location except `byReport`, which is Scoreboard's and counts reports. Its `backlog` and `pace` count reports of any age. How each is worked out is in [spec.md](spec.md). `usualWait` is each council district's usual days to Resolved, or null when half never were. See [place-page.md](place-page.md). The site shows these and does not recount them. The daily job groups reports into places with the same code the site uses (`toSpots` in `src/data.ts`), so the totals and the lists agree.

It also holds the counts the next run compares against: rows by status and by district, over reports that are open or were made or closed since January 1, 2022. The older ones are not checked: if the city dropped them, location pages would lose them with no warning.

`reports.json` keeps every report still open, plus any created or closed since January 1 of last year. That keeps all of 2026 searchable through 2027. On January 1 it drops from about 7,200 reports to 5,200, which is expected.

`history.json` has the same shape. It holds every other report made or closed since January 1, 2020. Only search, location pages and 311 number pages load it. No total uses it. On December 26, 2026 it had 12,477 reports, 259 KB compressed.

**Around New Year:** "past year" and "last 90 days" count back from `asOf`, and the chart shows the last eight quarters. "This month" and "so far" are the month and quarter of `asOf`, so nothing drops to zero on January 1. They start over once the city's data reaches the new month.

## How the site behaves

- **Loading:** search shows first and works before any data arrives. Then the numbers and the list, then the map. The home page has the map, so it loads `reports.json` (about 160 KB compressed, keep it under 300) and the map code (about 430 KB). Scoreboard and About load only `summary.json`.
- **Search** runs in the browser over `reports.json` and `history.json`. Nothing typed is sent anywhere, unless a beta tester sends a note about it.
- **Spots:** reports with the same `place` share a page that lists each one. The wait counts from the oldest report still open.
- **Near me** watches the browser's location while the page is open, in memory only. If refused, ask for a street.
- **Map** is one component, `src/map.ts`, used by every page that has a map. It takes a list of spots and, for a street page, the one to center on. It loads after the page's words, so a slow or blocked map never holds up the answer.
  - The look is our own short style on OpenFreeMap's tiles: pale land, gray-blue water, white streets and their names.
  - Dots are drawn by the map itself, because the home page has more than 1,000. The text in a popup is set with `textContent`.
  - The list is how keyboard and screen reader users get the same information, so dots are not tab stops.
- **Addresses** are shareable: `/spot/…`, `/report/2026-1342799`, `/area/e`, `/scoreboard`. Cloudflare sends every unknown path to the app (`not_found_handling: "single-page-application"`), and the app shows a clear "not found" page. This also means a missing data file comes back as a web page, not an error, so treat anything that isn't valid data as "failed to load". Link previews are the same for every address, because previews don't run our code. Their tags are in `index.html` and point at whereyatpothole.org, so the picture shows once that domain is connected. Each page sets its own tab title.
- **Printed codes:** stickers open `/S` and yard signs open `/Y`. `public/_redirects` sends both to the front page, so Cloudflare's own request totals show how often each is opened. No cookies and no code in the visitor's browser. Codes already printed can't be changed, so never remove either address.
- **Old data:** if `asOf` is more than 5 days old, every page shows a dated notice.

## Block locations

Rounding a house's coordinates can put the pin on the wrong street, because Uptown blocks are about 100 meters long. So we never publish or round the house's own point.

- **Corners** keep the city's coordinates when the address is exactly a corner and the point is within 30 meters of both streets. When we work the corner out from the map point (see [data.md](data.md)), the pin is where the two streets cross.
- **Blocks** use the middle of that street piece in the city's own street file (see [data.md](data.md)). Nothing is sent anywhere, and there is nothing to save between runs.
- If the file has no such block near the report, the pin is the middle of the closest stretch of that street, up to 300 meters away. Do not fall back to the house. On December 25, 2026, only 8 published reports with a street had no pin, and 5 of those name just a street.
- A corner more than 30 meters from either street is pinned where the streets cross. If they no longer meet, because part of one was renamed, it goes on the closest stretch of the other.
- When the text gives an exact block and the city's point is far away, the pin goes on the block the text names. On December 25, 2026 that was 21 reports, and many share a point the city seems to use as a default.
- Hold the update if under 90% of rows have a map point.

## Daily job

1. Run at 11:17 UTC, early morning in New Orleans, and again at 19:17 UTC in case the first one failed to start. GitHub's own schedule never started a job in our tests, so a small timer on Cloudflare does it: see [The timer](#the-timer). Both runs do the same checks. If the city's numbers haven't changed, the second saves nothing new.
2. Fetch, clean and check in memory. Print counts only, never rows. Catch errors and print our own message: Node's own "not valid JSON" error quotes the data.
3. Commit clean files to the `data` branch. Git history then becomes the record of what changed.
4. Run everything, the data steps included, with the code at the `live` tag, not `main`. Otherwise an unapproved change to the cleaning rules could publish a name overnight. Until the first release there is no tag, so use `main` and don't deploy. If the tag points at anything not on `main`, or at a commit the owner never approved for release, stop.
   Set prod's secrets from [security.md](security.md) before the first release. A missing one fails the job and opens an issue.
5. Build the site away from the Cloudflare key, deploy it to prod, load the live site and confirm its `checkedAt` is today. A release starts this same job, so new code never goes out with data the old code cleaned.
6. If any step fails, open a GitHub issue, unless the job already has one open, and leave the live site alone. An issue somebody else opens with the same title does not count.

Only one deploy runs at a time, so a daily run and a release cannot overwrite each other. The limit goes on the deploy, not on the wait for approval, or a waiting release would block the daily job. GitHub keeps only one run waiting, so check that no daily run is in progress before releasing.

**Hold the update if:**

- any row is not a pothole, the row limit is reached, or a row lacks its request number, open or closed state, or creation date. Missing districts, labels, addresses and closing dates are normal. A report dated in the future is left out and counted, so one typo can't freeze the site or move every total
- the total drops by 2% or more. Compare every report since 2022, never `reports.json`, which shrinks every January 1 and would freeze the site on launch day
- any status or district count, or the number of map points or closing dates, moves by more than 15% and more than 50 reports since the last saved run
- "Location not listed" rises by more than 5 points
- anything in the output is not a street, or a block or corner on one, from the city's file or `data/streets.json`, or "Location not listed"

**Releasing a hold:** the owner runs the job by hand, ticks "accept these numbers" and types a reason. The very first run has nothing to compare with, so the owner looks at its totals. Without this, one real change at City Hall would freeze the site for good. The owner can accept only changes in the counts. A row that isn't a pothole, a cut-off or empty reply, or anything that might be private always stops the run.

Warn, but still publish, if `asOf` has not moved for 5 days.

### The timer

`scripts/timer.js` is a Cloudflare Worker of its own, named `whereyatpothole-timer`. It has no web address and is no part of the site. It asks GitHub to start `daily.yml` and `dev.yml`, and each morning it checks that the numbers are from today. If they aren't, or can't be read, it emails the owner. It is pasted in by hand in Cloudflare, so after changing the file, paste it again.

- Its Cron Triggers, in UTC, are `17 11,19 * * *` to start the jobs and `0 15 * * *` to check, which is 9 or 10 in the morning in New Orleans. The code knows the check by that exact text.
- `NUMBERS` is the address of the `summary.json` it reads: the `data` branch on GitHub before launch, the live site after. `OWNER` is the owner's email, so it is set in Cloudflare and never written here. `EMAIL` is a Cloudflare email binding. On the free plan it can send only to addresses the owner has verified there. whereyatpothole.org has to be set up for email in Cloudflare, or nothing can be sent from hello@.
- The same Worker starts the jobs and checks them. If it is deleted or pasted wrong, both stop, and nobody gets an email.
- Its one secret, `GITHUB_KEY`, is described in [security.md](security.md).
- If GitHub refuses, or the email can't be sent, the run shows as failed under the Worker's Cron Events.

### The visit email

`scripts/owner/visits.js` is another Cloudflare Worker, named `whereyatpothole-visits`. It has no web address and is no part of the site. It is kept apart from the timer so that neither holds the other's key. It is pasted in by hand, so after changing the file, paste it again.

- Its Cron Trigger, in UTC, is `30 12,20 * * *`: 6:30 AM and 2:30 PM in New Orleans in winter, an hour later in summer. Each email has all of yesterday and today so far. Days start at midnight in New Orleans.
- **Visits** and where they came from are Cloudflare Web Analytics' counts, without the bots it spots. They miss people who block ads or scripts, and visitors in the European Union. The owner's own visits count. With nothing counted, the email says so, never 0. Sources come from a short list in the code, and the rest are "other sites", because a visitor can fake them and an AI reads the email.
- **Scans** are requests for `/S` and `/Y` that say they are from a phone, which a bot can fake. A scan is usually a visit too, so the two are never added.
- On a busy day Cloudflare may estimate from a sample.
- `ACCOUNT` and `ZONE` are Cloudflare's ids. `OWNER` is the owner's email, and `EMAIL` is a Cloudflare email binding, as for the timer. Its one secret, `ANALYTICS_KEY`, is described in [security.md](security.md).
- If Cloudflare refuses, the email says why.

**Dates:** the city's timestamps have no time zone. Treat them as New Orleans time and cut the date from the text. Do not convert them through UTC. "Today" and the current year on the site also mean New Orleans, wherever the visitor is.

## Dev

`dev.yml` publishes `main` to a copy behind a sign-in, after every merge, and twice a day when the timer starts it. It fetches and cleans its own data with `main`'s code and saves nothing. It is a separate workflow, so code nobody has approved never runs beside a release.

The beta alone has a Feedback button, in `beta/`. `box.ts` is the box, and is built in only when `VITE_BETA` holds the commit being published. `worker.ts` files each note as a private issue. How it is kept safe is in [security.md](security.md#testers-feedback).

The beta alone also has Spanish and Vietnamese. It is built with `beta/vite.config.ts`, which starts at `beta/lang.ts` instead of `src/main.ts`. `choose.ts` picks the language from the address (`/es/`, `/vi/`, `/en/`), or else the one the device remembers, and lays its words over the English ones. The public build uses neither.

## Security

See [security.md](security.md) for risks, setup, monitoring and what to do if something goes wrong.

## Decisions

| Decision | Why | Change it if |
| --- | --- | --- |
| Static files, no server | Least to attack, cheapest, survives news traffic | People can sign in or submit something |
| Counts come from 311 data only | Public domain. The Public Works feed states no license, and many of its completed jobs have no date | The city states a license and the job data improves |
| TypeScript everywhere, no framework | One language and few dependencies to keep patched | The screens outgrow it |
| Cloudflare Workers static assets | Requests for static files are free and unlimited | Pricing changes. Any static host works |
| OpenFreeMap | Free, no key. No service guarantee | It is unreliable. Swapping means one style URL |
| City goal entered by hand | The city publishes it in the news, not data | The city publishes a feed |
| The city's street file, not the Census geocoder | One less outside service, no saved lookups, and it doubles as the list of allowed street names. The Census found slightly more blocks | Too many blocks lack a point |
| Block-level locations | A house number next to a complaint can identify someone | Never |
| Repository goes public at step 6b, not at launch | GitHub's free plan gives branch rules, release approval and environment secrets only to public repositories | The owner pays for GitHub Pro |
| Two-step release | Agents act under the owner's name, so merging alone can't be the safety gate | Someone else joins the project |
