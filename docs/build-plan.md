# Build plan

The first public release was December 28, 2026, and the owner announces the site on January 6, 2027. The plan was January 1; the owner moved it on December 28. Build one step at a time. A step is finished when every "done when" is true and tested.

**Where it stands, December 31, 2026:** the site is live at whereyatpothole.org. The unticked boxes in steps 6b to 8 are left. A Claude scheduled task starts the daily job each morning, because GitHub's own schedule never has.

The days below were the first plan, kept as a record. They were the latest dates, not a schedule to wait for. The owner wants the build done as fast as the checks allow. Only two things take real days: the site updating itself twice, and five people trying it.

| Day | Work |
| --- | --- |
| December 26 | Accounts, then steps 1 and 2 |
| December 27 | Step 3: find my pothole |
| December 28 | Step 4: find my report |
| December 29 | Steps 5 and 6: the score and the new design, then live at an address nobody has been told about |
| December 30 | Step 7: five real people in the morning, fixes in the afternoon, go or no-go that evening |
| December 31 | Nothing changes. The site runs by itself for a day |
| January 1 | Owner looks up one pothole, then shares the link. No new code goes out |

If time runs short, cut "Near me" and nothing else. If that isn't enough, move the launch date. The street map is not optional. If step 2 is not solid by December 30, launch later: a wrong number on day one costs more than a late start.

## Steps

### 1. Project setup

- [x] **First, before anything else:** a GitHub Action can reach the city's data site and OpenFreeMap. Proven December 25, 2026. Fetch one row or file from each and print only whether it worked. If the city blocks GitHub, stop and tell the owner, because the plan depends on it.
- [x] Every command listed in CLAUDE.md works, except `npm run data`, which is step 2.
- [x] A pull request runs types, the banned-code search, unit tests and browser tests.
- [x] The must-pass cases in [qa-plan.md](qa-plan.md) exist as tests marked to do, so the test run still passes. Each one is switched on in the step that needs it.
- [x] Every "Checks while we build" item in [security.md](security.md) that works on a private repository runs on each change. Prove each one fails on a deliberate mistake.
- [x] `.claude/hooks/check.sh` lets Claude stop when it was already sent back once (`stop_hook_active`).
- [x] Workflows are read-only by default and every action is pinned to a commit hash.

### 2. City data, cleaned

Do this early. The city overwrites its records, so lost history can't be recovered.

- [x] `npm run data` writes `reports.json` and `summary.json` in the documented shape.
- [x] Every case in `tests/fixtures/addresses.json` gives the listed answer.
- [x] Block pins sit on the right street. A test checks each is within 300 meters of its reports, and QA compared ten with the Census geocoder.
- [x] Every status in data.md maps as written. A new label becomes `closed_other`.
- [x] Totals are close to the numbers in data.md, and any difference is explained.
- [x] Moving the date from December 31 to January 1 does not trigger a hold.
- [x] A broken, empty or 2% smaller feed is held, and the owner can release it with a reason.
- [x] The job saves to the `data` branch and opens an issue on failure, proven on GitHub by hand. It does not deploy until step 6b.
- [x] No raw row appears in the repository or in any log.

### 3. Find my pothole (Marcus)

- [x] Search is the first thing on the screen at 390px wide.
- [x] "Napoleon", "napoleon ave" and "NAPOLEON AVENUE" find the same spots.
- [x] A misspelled street offers close matches.
- [x] A spot shows days open first, then every report there with its own status.
- [x] A street with no reports says so and offers the report button.
- [x] "Near me" works. If refused, it asks for a street.
- [x] Every street page has a real street map, centered on that spot. Search results and "Near me" have one too.
- [x] Pins are colored dots, and each one matches a spot in the data. Reports at one spot share a pin.
- [x] Tapping a pin shows the place, how long it has been open and its status.
- [x] At 390px the order is status card, map, report lists. At 1280px the card and lists are on the left and the map is on the right.
- [x] A report with no location is in the list, marked "not on the map".
- [x] The front page never loads the map. (Changed in step 6: the new home page has one.)
- [x] Ten pins, two per district, look right by eye on the finished map.
- [ ] The daily job has run by itself overnight at least once.
- [x] With the map blocked, the page says so and everything except the map still works.
- [x] If our own data file is slow or fails to load, the page says so and offers "Try again". Never a blank screen or a zero.

### 4. Find my report (Denise)

- [x] `2026-1342799`, `1342799` and `#2026-1342799` all find the same report.
- [x] Each status gives one plain answer and a next step.
- [x] A combined report says whether that spot still has an open report.
- [x] A missing number lists the likely reasons and links to 311.
- [x] An area page maps every open spot it counts, and none from another district. At 390px the order is numbers, map, list. At 1280px the numbers and list are on the left and the map is on the right.
- [x] An area page shows how it is doing. (Changed in step 6: four numbers against the time before, not a share.)

### 5. The score (Renee, Tony, the mayor)

Built, then replaced in part by step 6. What carries over: the city's count is never shown as newer than it is, the words for good and bad weeks. (The share button went in 6a.)

### 6. The new design

The owner approved it on December 25, 2026. Looks and rules are in [spec.md](spec.md). Since then the status words changed to the city's own, and totals start with reports made in 2023.

- [x] The name is "Where Y'at Pothole?" with no comma, everywhere.
- [x] Every page has the top bar with "Report a pothole", and the bottom line with the data's date.
- [x] Every link to another site opens a new tab and says so.
- [x] Home: search works before the data arrives. The color buttons filter the map and the list, and both show the same places.
- [x] The number of locations waiting equals the list, on Home and on each area page.
- [x] Every number in data.md under "By location" matches a run on the same day's data, and any difference is explained.
- [x] Street page: the wait, the story with 311 numbers, the map. Fixed and sent-elsewhere places look right too.
- [x] A 311 number ends in one plain answer, for every status.
- [x] Scoreboard shows the numbers in spec.md, each with a date and source. The chart's numbers are printed on it and read out by a screen reader.
- [x] A test sets the date to December 31, January 1 and January 5, and every number still makes sense. January 1 says "No 2027 count yet".
- [x] A weekly count under 15 days old replaces the average. One over 1,500 turns the score gold. An older one never says behind, met or beat.
- [x] Each photo shows its credit and license.
- [x] No request goes anywhere but our site and OpenFreeMap, except Instagram's player for the mayor's video, after a tap. Fonts and photos are on our site.
- [x] Every page at 390px and 1280px, by keyboard, with the map blocked, and with text at 200%.
- [x] No test opens or submits the city's form.

### 6a. The new Scoreboard

The owner approved [the mock-up](https://claude.ai/artifact/Wf9oE9fKTgTvUdENaCP3yv) on December 25, 2026. It counts reports and adds quarters, city status and districts.

- [x] The numbers match the mock-up on the same data.
- [x] The chart shows before scrolling at 813 by 597.
- [x] The new machines are on Why?.

### 6b. Go live quietly

- [ ] Each page has its own title. The share image, icon and description show up when the link is texted, the same for every page. A test checks the tags; the owner texts the link once.
- [x] The whole history, `data` branch included, is checked for names and keys, then the repository goes public.
- [x] `main` needs a pull request and passing tests. Secret scanning, push protection, dependency review and CodeQL are on, with no high or critical findings.
- [x] Each merge to `main` shows up on dev by itself. Prod waits for the owner's release approval, and the daily job ships only approved code there.
- [ ] Dev has the headers in [security.md](security.md).
- [ ] An email reaches the owner when a run is missed.

### 7. Five real people

- [ ] Five people each look for a pothole near them, on their own phone, without help.
- [ ] Anything that stopped two or more of them is fixed.

### 8. Launch

- [ ] Every item under "Ready to launch when" in spec.md is true.
- [ ] The launch check in qa-plan.md is complete.
- [x] whereyatpothole.org works with and without www, over a secure connection. The .com, with and without www, forwards to it.
- [x] An email to hello@whereyatpothole.org arrives.
- [x] The daily job has updated the live site on December 30, and again on December 31, with nobody stepping in.
- [ ] A dry run before January 5: open the link on a phone, find a pothole, look up a report, open the Scoreboard.
- [ ] Go or no-go on the evening of January 5. **Go** only if the launch check in qa-plan.md passes. If not, pick a new date and say nothing publicly. The owner approves the last release that evening.

### 9. January, after launch

- [ ] Set up the weekly task in [weekly-task.md](weekly-task.md) and watch its first three runs.
- [ ] The "Next version" list in [spec.md](spec.md), in order.
- [ ] Check whether the city keeps, changes or drops the 1,500 goal for 2027.
