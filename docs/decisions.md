# Decision log

When something is unclear, the builder asks the owner first. If the choice is easy to undo and isn't about money, accounts, anything public or how a number is calculated, the builder takes its own recommendation, writes one line here and tells the owner.

| Date | Decision | Why |
| --- | --- | --- |
| 2026-12-25 | Potholes are the main number, with repaving beside it | The city now does both |
| 2026-12-25 | 2027 is the main scoreboard. 2026 is "Last year", with no year goal | The weekly goal began March 30, 2026 |
| 2026-12-25 | Jobs run the site. Agents only build approved changes | Cheaper, and nothing breaks if an agent stops |
| 2026-12-25 | "Near me" shows the 10 closest spots within half a mile, or the 5 closest if there are none | Enough to scan on a phone |
| 2026-12-25 | Search ignores case, punctuation, street type and spelled-out directions, and suggests names within 2 letters | Matches the prototype |
| 2026-12-25 | A location counts as in the city if it has a council district and falls within 29.86 to 30.20 north, 90.15 to 89.60 west | Simple, and good enough to catch bad rows |
| 2026-12-25 | The Outfit font is hosted on our site | Fewer outside requests |
| 2026-12-25 | Year history starts in 2022 | Earlier rows often have no status |
| 2026-12-25 | Ideas come in as GitHub issues, or by email for the owner to add | No form or database to protect |
| 2026-12-25 | The site is Where Y'at Pothole? at whereyatpothole.org | A friendly local greeting. We always use the full name, and we aren't connected to Where Y'at Magazine |
| 2026-12-25 | Fetch reports closed since 2022 too, not only open or created since 2022 | Without it, 2026 shows 1,256 fixed instead of 1,413 |
| 2026-12-25 | Publish a street name only if it is in the city's own street file | An address pattern alone lets a name through when it sits before the street |
| 2026-12-25 | Block middles come from that same file. The Census geocoder is gone | One less outside service, and nothing to save between runs |
| 2026-12-25 | Accept `6000 BLK BULLARD AVE` | About 3,000 rows use it, and the docs didn't list it |
| 2026-12-25 | Hold checks compare everything fetched, never `reports.json` | That file shrinks every January 1, which would freeze the site on launch day |
| 2026-12-25 | The data steps also run from the `live` tag | Unapproved cleaning code could publish a name overnight |
| 2026-12-25 | A release moves the tag, then calls the daily deploy. One deploy path, one copy of the token | Less code, and one less place for a secret |
| 2026-12-25 | City labels we don't know are counted, not printed | They are raw city text, and the logs become public |
| 2026-12-25 | No ESLint or actionlint. A text search bans unsafe code, and zizmor checks workflows | ESLint's TypeScript add-on doesn't support current TypeScript, and fewer libraries is safer |
| 2026-12-25 | Dropped `exact` from the data files | `kind` already says it |
| 2026-12-25 | Browser tests run on `wrangler dev` | Vite ignores the security headers |
| 2026-12-25 | The year comes from the New Orleans date. Before January 1, the quiet site shows 2026 as this year, with no goal bar | Same code, no special case |
| 2026-12-25 | The last release is approved December 30. On January 1 the owner only checks and shares | New code on launch morning would be untested |
| 2026-12-25 | New city counts go live with the next approved release | The owner approves both anyway |
| 2026-12-25 | "Invalid reports" in the 30-day measure means the label Invalid Case only | That is what the spec says |
| 2026-12-25 | Size cap counts everything we write by hand: code, styles, page, words, workflows and settings. Tests, data and the lockfile don't count | So nothing hides from the cap |
| 2026-12-25 | No visit counting at launch | The spec already says so |
| 2026-12-25 | Owner: the code license is MIT | Other cities can reuse it |
| 2026-12-25 | Owner: build as fast as the checks allow, not by the calendar | The dates are the latest, not a schedule |
| 2026-12-25 | The reviewer runs on Opus | agents.md says so for security reviews, but its own file said Sonnet |
| 2026-12-25 | `.npmrc` blocks install scripts and waits 7 days before using a new library version | Makes the security.md rule automatic |
| 2026-12-25 | The map library is added in step 3, when a page first needs it | No code for later |
| 2026-12-25 | Owner: `@types/node` is approved | It lets the type check cover the data job. It never reaches visitors |
| 2026-12-25 | Only count changes can be accepted by hand. Bad rows and possible private details always stop the run | A tired click should not be able to publish a name |
| 2026-12-25 | The daily job installs no libraries | Nothing outside our own code runs next to the key that can change the repository |
| 2026-12-25 | Owner: a street map is required on every street page and area page. The front page has none. Only "Near me" may be cut, then the launch date moves | The one map in the prototype was a limit of the try-out |
| 2026-12-25 | Owner: on phones the order is card, map, lists. On wide screens, card and lists left, map right | Status first, then where it is |
| 2026-12-25 | An area map shows the open reports its card counts, from the last 12 months | The pins and the number must agree. Older open reports are in search and in the backlog count |
| 2026-12-25 | Owner approved the words in content.md | |
| 2026-12-25 | Each page is a normal page load, with no router. What was typed goes after `#`, so it never reaches a server | Least code, and nothing typed is sent anywhere |
| 2026-12-25 | A spot with only combined or other closed reports gets a plain pothole pin and "Closed another way" | The four icons had none, and a cone would look open |
| 2026-12-25 | Until the Report page is built in step 6, "Report a pothole" links straight to the city's form | No page before its step |
| 2026-12-25 | `npm run data` clears the old local files first. The daily job is unchanged | The made-up set from `npm run dev` would otherwise hold the real one |
| 2026-12-25 | The map asks OpenFreeMap for its tile list before drawing | A blocked map service then shows our message, not an empty box |
| 2026-12-25 | Where one report at a spot has no map point and another does, the spot's pin covers both, so neither is marked "Not on the map" | The report is on the map, at that spot |
| 2026-12-25 | Search knows a few everyday spellings: 1st, MLK, Gen DeGaulle, and a pasted full address | QA found "No reports here" for streets that had reports |
| 2026-12-25 | A combined report says a spot is fixed only if a fix closed after it was filed. A spot with newer reports than its last closing shows "Combined" instead | QA found fixes from a year earlier being claimed for new reports |
| 2026-12-25 | Area pages keep each spot's real age and report count, and say these include older reports | Days open counts from the oldest open report |
| 2026-12-25 | Owner approved the new design and the order: docs, fixes, step 5 checks, then the design. The owner's page and visit counts wait until after launch | |
| 2026-12-25 | Owner: the name has no comma, "Where Y'at Pothole?" | |
| 2026-12-25 | Owner: count places, not reports. Reports show in one spot, on Scoreboard | Ten reports about one hole is one pothole |
| 2026-12-25 | Owner: the front page has a map. This replaces "the front page has none" | |
| 2026-12-25 | Owner: "Report a pothole" is a button at the top of every page and goes straight to 311. There is no page in between | One tap fewer. The danger advice moved to the Why page |
| 2026-12-25 | Owner: the city's count is 19,092 as of September 10, from its own slides | Newer than Fox 8's July figure |
| 2026-12-25 | An old city count is shown with its date, not greyed out | The words "behind", "met" and "beat" still need a count under 15 days old |
| 2026-12-25 | No year goal, and no 78,000 | The city set a weekly goal. A yearly one was ours |
| 2026-12-25 | "City says fixed" on the maps means the past 12 months, not the calendar year | In December they are nearly the same. On January 1 a calendar year would empty the map |
| 2026-12-25 | The monthly chart shows the last 12 months | Same reason |
| 2026-12-25 | Looking up a 311 number opens the street page with an answer on top | One page instead of two |
| 2026-12-25 | Reports dated 2019 always say "since 2019 or earlier", though one mock-up showed months | Those dates aren't real |
| 2026-12-25 | Step 5 ships inside the new design, not on its own. Its QA and review found 8 blockers, and all are fixed there | The new design replaces that code |
| 2026-12-25 | A week is judged by the goal in force that week, and a streak carries over New Year | A later goal must not rewrite an earlier week |
| 2026-12-25 | A week leads the score only if it is newer than the latest total and no more than 14 days old | An old week was hiding a newer total |
| 2026-12-25 | A place belongs to the district of the report its street page leads with | A place with reports in two districts must count in one |
| 2026-12-25 | The whole-city map opens on the middle 98% of places. The rest are a drag away | Three far-off places made the city tiny |
| 2026-12-25 | Owner: place reports with the city's map point when the address text isn't exact | It placed 1,069 of the 1,205 reports the text rules refused |
| 2026-12-25 | Every count of locations leaves out reports we can't place, "marked fixed" included. It is 30.5 a week, so it shows as 30 or 31 | One rule for every number. Review found "marked fixed" was the exception |
| 2026-12-25 | Owner: the top bar is the same on every page, the front page included | It sat on the left there and on the right everywhere else |
| 2026-12-25 | Owner: addresses we can't place go on the owner's page to review, and each answer is remembered | |
| 2026-12-25 | A release is started by hand, and approved in GitHub. It starts the daily job instead of calling it | No secrets or extra rights pass between workflows |
| 2026-12-25 | The release stops if its environment has no required reviewer | GitHub would otherwise create it open and release without asking |
| 2026-12-25 | The daily job deploys only after a release, and only when all three secrets are set | Nothing changes until the accounts exist |
| 2026-12-25 | Search engines are told to skip the `workers.dev` address, not the real domain | Quiet until launch, with nothing to undo |
| 2026-12-25 | No custom domain in `wrangler.jsonc` yet | It would put the site on the real address early |
| 2026-12-25 | Share tags have no `og:url` | Some apps would send every shared link to the front page |
| 2026-12-25 | A corner we work out is pinned at the crossing, not at the city's point | Review found the point can be someone's house |
| 2026-12-25 | "After N days" on a fixed place runs from the first report since the last fix | It ran from the latest report, which hid most of the wait |
| 2026-12-25 | Each report from 2023 on links to its own page on the city's 311 site | Owner asked for the city's notes. They aren't in the open data, so we link instead of copying. Of 26 pages tried, nearly all from 2023 on opened and none from before |
| 2026-12-25 | "City says fixed" now adds that the city's notes sometimes say no pothole was found | Seen in the notes for 2023-1014316 and 2024-1068496, both closed as resolved |
| 2026-12-25 | The owner's address answers are kept in `data/places.json` | The first two, ahead of the owner's page |
| 2026-12-25 | Every place we can name gets a pin on its own street, even when the city's street file lacks that block | Owner found 129 places left off the map, though the city's point was on the named street for most of them. The pin is still never a house |
| 2026-12-25 | A report with only a street name shows it as the city writes it, like "& Science St", with no pin. It stays on the "Not on the map" list | Owner asked. We don't make up the rest |
| 2026-12-25 | A few open reports are in the city's open data but not on its 311 site | 2024-1074841 and 2022-898792 are Pending in the data, and their pages say "Record Not Found". We show what the data says |
| 2026-12-25 | We read the city's page by hand for the few open or fixed reports with no address, and save the place in `data/places.json` | Owner asked. By hand only: the daily job never reads those pages |
| 2026-12-25 | "The story so far" lists each report once, with its status now and the date it closed | Owner asked. Before, one report showed as up to two steps, and it was hard to see which were still open |
| 2026-12-25 | "Not on the map" opens a list, in place of the count "Only in the list" | Owner found the count confusing, and wants to help place them |
| 2026-12-25 | Which report a combined one was joined to is not shown | The open data doesn't say. The city's notes sometimes do, and we link to them |
| 2026-12-25 | Owner asked for the data page now, not after launch. It is `scripts/owner/`, run with `npm run owner`. It answers only on the owner's computer, saves nothing, and is not in the built site | To find what is missing before launch |
| 2026-12-25 | Owner: on wide screens the map fills the window beside a panel of details. On phones the map comes before lists and stories. Scoreboard keeps its layout until its own redesign | The map was below the fold on a laptop. The [new mock-up](https://claude.ai/artifact/2gz68vr1jZcunZZ27q9ok3) wins over the first one for every page but Scoreboard |
| 2026-12-25 | The Map/List switch is gone. The front page shows the map and the five longest waits together | Both fit now, and it is less code |
| 2026-12-25 | A color button shows only its color. It used to hide it | Owner wanted to tap a color and see it on the map |
| 2026-12-26 | GitHub runs the five browser setups at the same time, one machine each | Every test still runs in every browser. They ran one after another, which took about 11 minutes |
| 2026-12-26 | Street suggestions count two swapped letters as one mistake, not two | The daily job already did. Now both use the same few lines |
| 2026-12-25 | The map sits beside the details from 800px wide, down from 860. Dots show before the streets finish loading | A zoomed-in laptop got the phone layout. With a slow map service, dots took 20 seconds |
| 2026-12-26 | Owner: Scoreboard gets [its own design](https://claude.ai/artifact/Wf9oE9fKTgTvUdENaCP3yv) and counts reports. The map, front page and area pages still count places | The city works through reports, and five plain numbers, quarters and districts say more than the old cards |
| 2026-12-26 | Off Scoreboard: "Share the score", the 9 in 100 dots and the monthly chart. The new machines moved to Why? | Owner found no use for them there |
| 2026-12-26 | "Marked fixed in 90 days" looks at reports made 90 to 179 days ago | Each has had its full 90 days, and the number stays recent |
| 2026-12-26 | With 200% text on a phone, the district table scrolls inside its own box | Five columns of big text cannot fit, and accessibility rules allow it for tables |
| 2026-12-26 | Districts keep the site's usual order and are never ranked | More reports can just mean more people reporting |
| 2026-12-26 | Browser tests run two at a time on GitHub, down from one | Same tests in the same browsers, in less time |
| 2026-12-26 | "See all" still builds every row at once, over 3,000 of them | It takes one to two seconds on a slow phone, only when asked for. Showing them in batches would add code and another button |
| 2026-12-26 | Owner: the limit for the public site's code is 2,700 lines, up from 2,500. The owner's page is not counted | Simplifying first took out only 12 lines. The owner's page runs on one computer and is not in the built site |
| 2026-12-26 | Status history needs no new code | The daily job already saves each day's clean file to the `data` branch, status label included. Comparing two days shows what changed. It begins December 26, 2026 |
| 2026-12-26 | The daily job is set to start twice, at 11:17 and 19:17 UTC | GitHub never started the first scheduled run, and says it can delay or drop them. The second is the backup |
| 2026-12-26 | The browser tests run on pull requests only, not again after a merge. A branch must be up to date with `main` before it merges | The same code has just passed. This frees about 12 minutes of GitHub time per merge. The quick checks still run on `main` |
| 2026-12-26 | Owner: the map, areas and Scoreboard count reports made from 2023 on. Each place's page and search keep older ones | The city's lookup site opened none of the 16 numbers tried from 2021 and 2022, and all 12 from 2023. The city's data still lists 761 older reports as open, and marked 366 older ones fixed in 2026, so the site says how many it leaves out |
| 2026-12-26 | Owner: reports at 311's two stand-in points have no district, and "& Baldwin St" shows as "Location not listed" | The city's system made both up from the point. "& Science St" stays, because that report has its own point |
| 2026-12-26 | West Robert E Lee is Zephyr Ct, not Allen Toussaint Blvd | We had 20 reports on the wrong street, six of them a third to half a mile too far east. The city's street file has the new name |
| 2026-12-26 | The daily job puts reports in number order before counting | Two reports made the same day on one block, in different districts, put it in C in the totals and D in the list |
| 2026-12-26 | Owner: the data page shows the city's columns and values exactly as they come, never reworded. Only our own columns, marked in yellow, hold anything we worked out | The page is for checking our work against the city's data |
| 2026-12-26 | The data page's "not changed after its first day" check counts only reports open over 30 days | A report made yesterday isn't a problem yet |
| 2026-12-26 | Owner: every place's page links to the city's planned street work map. Claude chose the city's page about the map over the map itself | A link only, with no data taken from it. The city's page explains what the map shows, and nearby work may not cover the same pothole |
| 2026-12-26 | Owner: every report shows the city's status word for word, such as "Resolved" or "Duplicate Request", with no "City says" in front. A blank status shows the city's Request Status, Pending or Closed. This replaces the "City says fixed" rule | The site shows only the city's data. Why? still says once that we don't check the street |
| 2026-12-26 | Owner: each location's page shows its reports as far back as the data allows. We start at 2020, and keep them in their own file | The city's data dates 19,474 older reports in 2019, 15,994 of them January 1 or 2, and nearly all have no status, so they can't tell a story. The map and front page stay as quick as before |
| 2026-12-26 | Owner: "after N days" leaves out reports that closed before the last one was made | With reports back to 2020, a report closed years ago would start the count, and one place would say 2,058 days instead of 44 |
| 2026-12-26 | Owner: a waiting place on a city street project with dates shows the project's name, phase and dates. Others keep the link | The projects table is on the same city data site and matches by block. Projects with no date are left out, because the city's own map leaves them out. The table states no license, unlike 311 |
| 2026-12-26 | If the street projects table fails, the daily update goes on without it | It adds detail to a page but no number, so it shouldn't freeze the counts |
| 2026-12-26 | A street word spelled out, such as "Road", matches the city's "Rd". Twelve more reports were looked up by hand | Owner asked why reports with a clear address showed none. A page that only hints at a place stays "Location not listed" |
| 2026-12-26 | Owner: an address like "& Science St" is not a real address, so it shows "Location not listed". A street someone named shows without the "&" | The city's system writes these from a map point that is often wrong. This replaces the December 25 decision to show them as the city does, and the December 26 one to keep "& Science St". Locations waiting goes from 1,762 to 1,761, because that open report has no place |
| 2026-12-26 | The search speed test allows 3 seconds once the front page is ready, and 5 if its map is still drawing. Before, it was 3 for both | One run took 3.3 seconds in Safari's engine on GitHub's busy machine. In our timings there, a search during map drawing took up to 2.3 seconds, and 1.6 without it |
| 2026-12-26 | Owner: the table of every report is for admins only, so it is not part of the site. It was at `/reports` in the test copy for part of the day, and was never public | It is for checking the data, not for visitors |
| 2026-12-26 | Owner: the public project starts as a clean copy of the code and saved data. The first repository stays private | Its old issues and pull requests can't be deleted, and they were working notes |
| 2026-12-26 | Before going public, two fresh reviews by Claude, one of the design and one of the security, led to four changes. A corner's pin uses the city's point only within 30 meters of both streets, not 300. The site is built away from the Cloudflare key. The `live` tag must be on `main`. A release fetches fresh data, so it waits if the city's data is down | A point farther off can be someone's house (20 of 2,417 corner pins moved, and none was lost). The rest close ways to steal the key or skip review |
| 2026-12-26 | Only collaborators can open pull requests, and approved work comes only from issues the owner opened | Strangers can still suggest things in an issue, but can't put code or changed text in front of an agent |
| 2026-12-26 | Owner: Claude asks before building when something is unclear, instead of picking the simplest option and going on. Small choices that are easy to undo still go ahead, and get a line here | So nothing the owner approved changes without a yes |
| 2026-12-26 | Owner: after launch, Claude may merge changes that touch only tests or wording. The owner merges everything else | Those can't change a number, the data or what the site is allowed to do |
| 2026-12-26 | After launch, "wording" is only the site's own words. The owner merges `CLAUDE.md`, `.claude/` and the other docs, which count as settings | They are only words, but they decide what Claude may do |
| 2026-12-26 | A hook stops Claude from pushing to `main`, moving the `live` tag or starting a release. A push must name a `claude/` branch, and Claude may start only `daily.yml` and `dev.yml` | A plain `git push` could go to `main`. The hook catches slips. Release approval is still the real lock |
| 2026-12-26 | Owner: the daily job runs every hour for a day | GitHub never started it by itself in the first repository. This shows within an hour or two whether it does here |
| 2026-12-26 | Owner: a place's page is a tracker with one next step, in [place-page.md](place-page.md). This replaces "The story so far" and the link to planned work on every page | It answers what someone who reported a pothole asks, in fewer words |
| 2026-12-26 | Owner: the page says how long reports usually take in that council district, from reports made in the past two years | People ask it first. Two rolling years keep it current with no yearly change |
| 2026-12-26 | Owner: Public Works' request list names the water board on reports sent there. Only report numbers are fetched | 311 doesn't say who got them. The list's notes hold staff names |
| 2026-12-26 | Reports sent to the state still say "another agency" | There were 6. Not worth the code |
| 2026-12-26 | The oldest open report leads a place's page, even one from before 2023 | Keeps the rule already in the spec. The page says our totals start in 2023 |
| 2026-12-26 | Status words come from the 311 data table. The city's own page for a report shows only Pending or Closed | Checked on four reports. Dates, open or closed, and agency matched |
| 2026-12-26 | Owner: two copies of the site. Dev shows `main` after every merge, and prod shows only approved releases. The first release is the launch | We see that publishing works before the public does. Dev has its own workflow, because two builds in one run could change each other's files. Branches stay the same |
| 2026-12-26 | Trail of Bits' open-sourcing checklist was run before going public. It added how to run the site, how to suggest something and `SECURITY.md`. Skipped: a code of conduct, `.editorconfig` and version numbers | We take no outside code, and the `live` tag marks what is released |
| 2026-12-26 | Only Safari's engine installs extra system packages in the browser tests | GitHub's machines already have what the others need. Downloading fonts we don't use took up to 8 minutes, and once ran out the clock |
| 2026-12-26 | To make room for the place page: a report's address and a search share one page, the daily job no longer checks whether the keys are set, and repeated map math and label lists are gone. This replaces "only when all three secrets are set" from December 25 | A release without keys should fail and open an issue, not pass quietly. Before a release nothing is deployed anyway |
| 2026-12-26 | The daily job deploys the `live` tag only if GitHub shows an approved release of that commit | Moving the tag by hand could skip the owner's approval. |
| 2026-12-26 | One pass took 22 lines out of the code: helpers used once each, checks for whether the repository is still private, a map setting that did nothing, and style rules that said the same thing | The code was at its limit, so nothing new would fit. Nothing on the site looks different |
| 2026-12-26 | Owner: the reviewer alone checks a change that can't alter the site or its data, such as tests and docs. GitHub's checks all still run | QA tries the site like a visitor. If nothing there changed, it has nothing to try |
| 2026-12-26 | Owner: beta testers send notes from a box in the app, and each becomes a private issue. The public site gets no form | An email link was turned down: testers need something easy that records the page they are on. A form open to everyone would need spam protection |
| 2026-12-26 | Owner: the box, in `beta/`, is not counted in the 2,700 lines | It never reaches the public site, and a test checks that |
| 2026-12-26 | Browser tests run on the build with the Feedback button | It sits on top of every page, so the tests should notice if it covers something. The public build differs only by leaving it out |
| 2026-12-26 | "Near me" lists what is in view on its map, and its map has every place the front page's map has. So places sent to another agency, closed another way, or resolved over a year ago no longer show there | Owner expected zooming out to change the map and the list. It only ever had the 10 closest places. Without this, zooming out would show places the front page leaves out |
| 2026-12-26 | Owner: every status and status reason shows on a place's page, so people know why a report was closed. One line under "All 3 reports here" does it without a tap, and closed reports say "closed" and the month | The reasons were behind a tap, and nothing said that "Captured by Project" means closed. A list left open would push the map off a phone: one block has 317 reports |
| 2026-12-26 | The city's Contractor Action field stays off the site | It is filled in on 5 of 19,648 pothole reports |
| 2026-12-26 | Helpers used once and words listed twice went, to make room for the status line | The code was at its limit. Nothing else on the site changes |
| 2026-12-26 | Owner: after a year, the button names the councilmember, such as "Call Aimee McCarron", with the district, job and number under the name | A name is easier to call than an office. Check the names before each release |
| 2026-12-26 | Owner: a small timer on Cloudflare starts the daily job and dev, not GitHub's schedule or Claude | GitHub never started a scheduled run in either repository. Claude's timed start worked but depends on a Claude plan. To make room, repeated workflow permissions and a few lines in the data job are gone |
| 2026-12-26 | Owner: the front page's goal card shows one number, potholes filled a week. The goal reads the same there and on Scoreboard. Places resolved a week moved to "How we got these numbers" on Scoreboard | Only potholes filled can be measured against the goal. Two numbers side by side read as two answers |
| 2026-12-26 | Owner: Scoreboard shows the backlog from 2023 to now, says if it is growing or shrinking, and gives the year open reports would reach 0 if the last 90 days keep up. It counts reports of any age | It answers "are we making progress?" The year moves a lot with the pace, so the page also gives the one since the goal began |
| 2026-12-26 | Owner: a ring shows how reports were closed, beside the quarterly chart. Time waiting moves beside the districts | More than half were closed another way, and nobody could see how |
| 2026-12-26 | Owner: a line marks December 22, 2026, when the new street machines were announced. It moves to the day they start work once the city gives one | We found no published start date, so we show the date we have a source for |
| 2026-12-26 | Owner: no city-claimed totals on the site, only 311 data. The front page shows places resolved in the last 90 days, and the 1,500 goal bar is gone there and on Scoreboard. This replaces the goal card from earlier the same day | 311 counts reports, not potholes filled, so nothing in it can be measured against the goal. The fold on Scoreboard says so. Area pages say "on March 30" in place of "when the goal began" |
| 2026-12-27 | Owner: every map has a key to its colors that is always in view, and a place's page has the search box on top. "New" is now "Waiting up to 30 days" | People couldn't tell what the colors meant, or how to get back to search |
| 2026-12-27 | Owner: the links to the five areas are now buttons at the bottom of the map, on the front page and each area page. Each says "District A" to "District E" above the names | Easier to find, and people know their district by letter or by neighborhood |
| 2026-12-27 | The district buttons go from A to E. A wide screen with very large text gets the phone's one column. On a phone held sideways, the key and the buttons stay beside the map | Letters out of order are hard to scan. At those sizes they covered the map |
| 2026-12-27 | Owner: "Why?" is now "About", at /about. Their photo and first name and the mayor's video come first, then the photos, how a pothole is made, how the new machines help, questions and an email address | People look for "About" to learn who runs a site and how to reach them. The owner's photo is a placeholder until they pick one |
| 2026-12-27 | Owner: make the About page more compact. The steps are short rows with small drawings, in two columns, and the questions sit beside the email address | The page is about a quarter shorter on a computer |
| 2026-12-27 | Owner: the mayor's video is a drawing that opens Instagram, not Instagram's player | The player made about 40 requests to Instagram on each visit when tested, and we promise not to track anyone |
| 2026-12-27 | The three photo credits, and links inside our own sentences, are now written in the words file as [text](address) | One small function replaced several lists of split-up sentences, which made room for the new page |
| 2026-12-27 | Owner: no link to the code on the About page | It would show an account name beside their first name. The code stays public |
| 2026-12-27 | Owner: Cloudflare emails the owner when the daily update is missed, not Healthchecks.io. The timer's Worker does the check | One less account and service. It reads the same date the site shows |
| 2026-12-27 | Going back from a place's page shows the map as it was left. The browser keeps the view in its own history, never for "Near me" | People had to zoom out again each time. A saved "Near me" view would say where someone is |
| 2026-12-27 | An area with nothing waiting shows a dash and "Nothing is waiting", not "0 days, typical wait" | Missing is never 0. Scoreboard's district table already shows a dash |
| 2026-12-27 | With very large text, Scoreboard's five numbers go in one or three columns, and their tiles grow with the words | The tiles stayed small, or were squeezed. Nothing changes at normal text size |
| 2026-12-27 | To make room, comments that repeated the code below them, or another doc, are gone | The code was at its limit |
| 2026-12-27 | Owner: their photo is in the circle on the About page | They picked it, and know this repository is public |
| 2026-12-27 | The site works on phones back to iOS 15.4 and Chrome 106. `vite.config.ts` says so, and the build rewrites newer code to match | On iPhones older than iOS 17.4, every page with a list said the reports couldn't load. An iPhone 7 stops at iOS 15. Before iOS 16 there is no 15-second limit on loading, so "Try again" waits for the phone itself to give up |
| 2026-12-27 | Owner: the mayor's video plays on the About page, in Instagram's own player, loaded only after a tap. This replaces the drawing that only opened Instagram | They want people to watch it on the page. Nobody's browser contacts Instagram unless they press play, and the page says what that means |
| 2026-12-27 | A tapped dot's pop-up opens above it, and the map slides if needed so all of it shows | Near an edge, the color key or the district buttons it was cut off or hidden |
| 2026-12-27 | Owner: new words for their story on the About page | Shorter. They approved these exact words |
| 2026-12-27 | Owner: the video box shows a still frame from the video, not our drawing | They wanted it to look like the video from the start. The frame is saved on our site, so Instagram still loads only after a tap |
| 2026-12-27 | Owner: Spanish and Vietnamese go on the beta once one agent has reviewed each. A small "EN" button in the top bar opens the three names, and phones show shorter top-bar words | They picked this over footer links. Whether the languages are in the first public release is not decided |
| 2026-12-27 | Owner: "Near me" shows a dot where you are | They asked to see it. It looks like a phone's own dot, with a soft ring, so it is not mistaken for a dark blue "sent" pothole |
| 2026-12-28 | Owner: a tap on a color hides it, a second tap brings it back, on the front page, area pages and "Near me". It used to show only that color | A tester asked to hide resolved ones, and one rule everywhere beats two |
| 2026-12-28 | Owner: "The catch" points to the city's street work map and the water board's number, and "Something dangerous?" sends water leaks to the water board, not 311 | 311's site says the water board isn't connected to NOLA 311 |
| 2026-12-28 | Owner: the "Near me" dot follows you as you walk. The line under the title now says "We use your location to show what's near. We never save it." | They wanted it to find their way around downtown. "Once" was no longer true, and the map service can tell roughly which streets the map shows |
| 2026-12-28 | Owner: the site no longer states the 1,500 goal. "How we got these numbers" gives places resolved a week over the last 90 days, the same count as the front page | 311 can't measure the goal, and the recent average says more than one since March 30 |
| 2026-12-29 | "Near me" with the map blocked keeps the nearest places while you walk, at least five | With no map there is no view to fill the list from |
| 2026-12-29 | Owner: About shows how a pothole happens as four pictures, the machines and the catch in one gold box, and no longer says "We list every correction" | A tester found the section took too much space. The Scoreboard still says corrections are listed there |
| 2026-12-28 | Owner: Easter eggs. A king cake baby in one waiting dot each day from January 6 to Mardi Gras; a "Second line" button by "Near me" for places Resolved in the last 7 days of data, and a band on your own Resolved report; Mardi Gras seen, on places waiting over a year (instead of birthdays); Sinkhole de Mayo on May 5; "You fell in" for a wrong address; "vroom" in search drives a car by. No backpacks | Small jokes about potholes. None of them changes a number or calls a report fixed |
| 2026-12-28 | Owner: the limit for the public site's code is 2,900 lines, up from 2,700, to make room for the Easter eggs | The code was at its limit |
| 2026-12-29 | Owner: count how often the codes on stickers and yard signs are opened, from Cloudflare's own totals. About says nothing new | It's free, sets no cookies and records nothing about who scanned. It can't be added once stickers are printed |
| 2026-12-31 | On dev only, `?day=2027-01-06` on the front page shows that day's eggs | Two eggs show only on certain days and need testing first. The public build drops the switch |
| 2026-12-30 | The site links to our Instagram, @whereyatpothole, in the bottom line of every page, with nothing added to About | The owner asked for the link, and for no extra words on About |
| 2026-12-30 | Owner: turn on Cloudflare's visit counter and let the security rules allow it. No new words on About | The owner wants to know how many people visit and where the link reaches them from. It sets no cookies, and search words stay out of what it sends |
| 2026-12-31 | The page no longer waits for the city data before running what comes after it, so the beta adds its language button right away | Adding the language button once the data arrived moved the links up to 65 pixels, and a tap at that moment did nothing. The public site has no language button |
| 2026-12-31 | The "Report a pothole" button at the top is hidden from the start on a place's page and when a 311 number is looked up, even if we can't find it or the data doesn't load. `package.json` no longer repeats the Node version in the README, to make room | It used to go away once the data arrived, which slid the links beside it under a tap |
| 2027-01-01 | The owner also merges the security headers, short addresses, server settings, timer, testers' note code, line limit, the merge check, and the docs that say what Claude may do. An "Owner merges" warning names the files | These act without a release, or guard the ones that do. The list was in people's heads before |
| 2027-01-01 | A morning run replaces the weekly one, which never built anything. Unlike that one, it may merge what `CLAUDE.md` lets Claude merge. What counts as approved is the owner's own message or an issue they typed, not a label | The owner asks in the chat, and never used the `approved` label |
| 2027-01-01 | One short "Ready" message when a change is on dev, and the pull request form asks who merges and how to undo it | The owner decides from a phone |
| 2027-01-01 | "Numbers changed" warns on a pull request and doesn't fail it. It runs inside `check`, from a file in `tests/` | A number can change for a good reason, so the owner reads the list and decides. A red mark for a planned change teaches people to ignore red |
| 2027-01-01 | Owner: the second line plays a livelier 10 seconds of the same recording, from 1:56 | The opening is slow and sounds sad |
| 2026-12-31 | Owner: Claude merges after checks, QA and review pass. The owner merges changes to the workflows or anything on their attack path diagram, to how a number is calculated, and new libraries or outside services. The docs also keep `CLAUDE.md`, `.claude/` and dependency updates with the owner, as before | The old rule, only tests and wording after launch, kept small fixes waiting |
| 2027-01-01 | A failed daily job opens an issue every time, even if an earlier one is still open | The job failed three times in one night, and only the first opened an issue. At most a few issues on a bad day |
| 2027-01-01 | Counted spots are "locations" everywhere in English, Scoreboard's youngest bar says "Waiting up to 30 days" like the maps, and the old-data notice says "Our newest city data is from" | One word for one thing. The old notice blamed the city when our own job could be the late one |
| 2027-01-01 | Three wording fixes from the check of every claim: area pages say "Half these locations have waited longer"; Scoreboard's district column says "Days waiting, typical report"; "How we got these numbers" says places resolved are not potholes filled | Each makes a true statement clearer. No number or layout changes. Easy to undo |
| 2027-01-01 | The daily job asks GitHub who approved the release, and accepting held numbers waits for the owner's approval in GitHub, and works only in a run of `main`. With no `live` tag, the job stops | GitHub's own list of approvals is the plainest proof. Accepting numbers is as public as a release, so it gets the same tap. The first release is long done, so a missing tag is a mistake. GitHub deletes approvals after 90 days, so from day 80 the release's older record counts instead |
| 2027-01-01 | The daily job compares new numbers with the ones on the live site, and publishes the very files it just checked | What visitors saw last is the fairest yardstick, and it needs no second copy. If the live site can't be read, that day's update stops, unless the owner accepts the run. That way a fix can still go out after the site is taken down |
| 2027-01-01 | Owner: the front page card says "locations had a report marked Resolved", and About gives 311's weekday hours and says to call 911 at other times | The old words could be read as potholes filled, and as 311 answering at night. The 911 advice is ours: no city source found that names road cave-ins |
| 2027-01-01 | Owner: nothing on About about counting visits, as on December 30 | They asked for the line to come out, with nothing in its place |
| 2027-01-01 | Owner: the machines box on About says "The city says they can finish full blocks in a week. No city count of blocks done that we've found." | "About a week a block" read as something measured. It is the city's claim, as Fox 8 paraphrased it |
| 2027-01-01 | A sticker's code opens Near me. A yard sign's still opens the front page (issue 80) | Someone scanning by a pothole wants the ones around them. With location refused, the page asks for a street |
| 2027-01-01 | The page always keeps its scrollbar (`overflow-y: scroll`), not `scrollbar-gutter: stable` (issue 74) | Both stop the top bar jumping when the data arrives. The second leaves a bare strip beside the colored bars on a short page |
