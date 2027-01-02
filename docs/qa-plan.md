# QA plan

Written before the build, so "done" is decided before anyone is tempted to call it done. The builder writes these as tests first. QA then checks them by hand, as a visitor would.

## What gets tested, and by whom

| Level | Who | When | What |
| --- | --- | --- | --- |
| Unit tests | Builder | Every change | Address cleaning, statuses, dates, counts |
| Data checks | Daily job | Every day | Real data, before it can go live |
| Browser tests | Builder writes, GitHub runs | Every change | The four journeys, failure cases, accessibility |
| Exploratory | QA agent | Every step or approved issue that can change the site or its data | Doing the job as each persona, then trying to break it |
| Code and security | Reviewer agent | Every step or approved issue | [security.md](security.md) and data rules |
| Security of sensitive files | Security officer agent | Every change with the "Owner merges" warning or to a workflow | Ways in, and what really enforces each protection |
| Real people | Five neighbors | December 30 | Whether they can find a pothole without help |
| Launch check | Owner, with the builder | Evening of December 30 | The list at the end |

## Test data

- `tests/fixtures/addresses.json`: made-up addresses with the right answer for each. Never use real ones for this.
- `reports.json`, `history.json` and `summary.json` in `tests/fixtures/`: a small made-up set covering every status, a missing district, a missing location, and dates around New Year. `npm run dev` and the browser tests use it.
- Tests never call the city's site. A saved, made-up reply stands in for it.

## Must-pass cases

| # | Case | Expected |
| --- | --- | --- |
| **Data** | | |
| D1 | Every row in `addresses.json` | The listed answer, exactly |
| D2 | `A & B` and `B & A` | One spot, not two |
| D9 | A report from 2023 or later closed as resolved in 2026 | Counts in 2026 |
| D11 | A report made on December 31, 2022, and one made on January 1, 2023 | Only the second is in the map, areas and Scoreboard. Search and the place's page show both |
| D10 | The date moves from December 31 to January 1 | No hold |
| D3 | Pending request marked "Inspected" | Open |
| D4 | Closed with no label, or a label never seen before | Closed, never fixed |
| D5 | City returns rows that aren't potholes | Stop. Nothing is published |
| D6 | Empty, cut-off or 2% smaller data | Held. Yesterday's files stay |
| D12 | The live site's numbers can't be read | Stop. Nothing is saved or published, unless the owner accepts the run |
| D7 | Owner accepts a held update | It waits for the owner's approval in GitHub, then publishes, with the reason logged |
| D8 | Report created 11:30 pm December 31, New Orleans time | Counts in 2026 |
| **Find my pothole** | | |
| P1 | "Napoleon", "napoleon ave", "NAPOLEON AVENUE" | The same spots |
| P2 | "Napolean", on the front page and in an area | Suggests Napoleon Ave |
| P3 | A street with no reports | Says so, and offers to report |
| P4 | Location refused, or outside the city | Asks for a street |
| P7 | Any street page | A street map centered on that spot, with dots that match the data and use the list's colors |
| P8 | Any area page | A street map with every place the page counts, and none from another district |
| P9 | Tap a pin | The place, how long it has been open, and its status |
| P10 | Street and area pages at 390px and 1280px | Street page on a phone: tracker, folds, map. Area page on a phone: numbers, map, list. Wide: map on the right, filling the window. The map shows before any scrolling, even at 813 by 597 |
| P11 | A report with no location | In the list, marked "not on the map" |
| P12 | Home, before any data arrives | Search is there and works. The map loads last |
| P5 | Map blocked | The page says so, and the list still does the job |
| P6 | A spot with one open and one fixed report | Leads with the oldest open one, and lists both when unfolded |
| P13 | Each situation in the next-step table of [place-page.md](place-page.md) | Who has it, three stops and that one step |
| P14 | Public Works' list is down | The update goes on. Pages say "another agency" |
| **Find my report** | | |
| R1 | `2026-1342799`, `1342799`, `#2026-1342799` | The same report. Six-digit numbers work too |
| R2 | One request for each status | Its status and one next step, on its street page |
| R3 | A number that doesn't exist | Likely reasons, and a link to 311 |
| **Score** | | |
| S1 | Places resolved, more, fewer or the same as the 90 days before | "Up from", "Down from" or "Same as", with the data's date |
| S4 | December 31, January 1 and January 5 | Every number still makes sense |
| S5 | Scoreboard in an 813 by 597 window | The backlog and quarterly charts both show before scrolling |
| S6 | Any count of locations | Equals the number of places in its list |
| S7 | Open reports on Scoreboard | The waits add up to it, and so do the city statuses. Districts fall short only by reports with no district |
| S8 | A backlog that shrinks, holds steady or grows | The heading says shrinking, steady or growing. None gives a year for reaching 0 or draws a line to it |
| S9 | The ring of closings | The same total as the chart's eight quarters, in the city's words and the chart's colors |
| **Everywhere** | | |
| E1 | 390px and 1280px wide, and text at 200% | No sideways scroll, nothing cut off. With 200% text on a phone, the district table may scroll inside its own box, with the district names staying in view |
| E2 | Keyboard only, and axe | The main task can be finished. No serious issues |
| E3 | City data 6 days old | A dated notice on every page |
| E4 | `<img src=x onerror=alert(1)>` as a street or in city data | Shown as plain text |
| E5 | Every page | No security header errors in the console |
| E7 | Our data file is blocked | A clear message and "Try again". No blank page, no zeros |
| E8 | The link pasted into a text message | Name, description and share image appear |
| E9 | Any link to another site | Opens a new tab and says so |
| E6 | Slow phone connection | Search is usable within 3 seconds |
| E10 | As many reports as the real city data, all made up | Search, the full list and the map still work. Each search answers within 3 seconds, or 5 if the front page is still drawing its map |
| E11 | A phone from 2015 | Every page and its map work without the newest browser features |

## Devices

Playwright runs Chromium and WebKit at phone size, and Chromium, Firefox and WebKit at laptop size. The oldest phones we support run iOS 15.4 (iPhone 6s and 7, from 2015 and 2016) or Chrome 106. E11 takes the newer features away, because Playwright has only new browsers. On December 27, 2026 every page also worked in real browsers that old, but the map was only drawn in Chrome's: our old Safari engine had no WebGL 2, so it showed "The map didn't load" and the list. Before launch, try it by hand on one real iPhone and one real Android phone.

## Bugs

| Level | Meaning | Rule |
| --- | --- | --- |
| Blocker | Someone can't finish, a number is wrong or undated, or something private shows | Nothing merges or launches |
| Major | Someone can finish, but it's confusing or slow | Fix before launch |
| Minor | Looks off | Goes on the issue list |

Every fixed bug gets a test that would have caught it.

## The five-person test

Give them the link and one sentence: "Find a pothole near your house and tell me what's going on with it." Then stay quiet. Write down where they stop, what they tap first, and what they say out loud. Ask one question after: "Would you believe these numbers?"

## Launch check

- [ ] Every must-pass case passes on the live address, not just on a computer.
- [ ] No open blockers or majors.
- [ ] Ten random reports match the city's own data.
- [ ] Area totals match the city's data for the same day.
- [ ] Search the published files for house numbers and names. None found.
- [ ] No open high or critical security findings, and the code is under its size cap.
- [ ] Rolling back in Cloudflare has been tried once.
- [ ] The missed-update email arrives when the numbers aren't from today. At launch, `NUMBERS` on the timer in Cloudflare is changed to the live site's `summary.json`, and the email is tested again.
