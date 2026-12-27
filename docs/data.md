# City data

Every count at launch comes from one public dataset, plus city totals entered by hand. The city's street projects add words and dates, never a count. Checked by hand on December 25, 2026. The same day, the query, cleaning rules and street file below were tried against the live data in memory, printing counts only. The finished job then matched every total under "Numbers to test against".

## 311 dataset

- Address: `https://data.nola.gov/resource/2jgv-pqrq.json`
- License: public domain (CC0). No key needed.
- It covers all 311 requests. Potholes are `request_reason='Pothole'`.

| Field | Use | Publish? |
| --- | --- | --- |
| `service_request` | Request number, like `2026-1342799` | Yes |
| `request_status` | `Pending` or `Closed`. **Decides whether a report is open** | As `status` |
| `status` | Detail label. Often missing on older rows | As `status` and `detail` |
| `date_created`, `case_close_date` | Dates | Day only |
| `date_modified` | Last day the city changed the report. Includes bulk edits: 166 open reports share March 10, 2025 | Day only, as `updated`, on open reports |
| `responsible_agency` | Who has it. Public Works on 3,005 of 3,007 open reports. Still says so on 1,374 of 1,375 it referred, so only trust it on open ones | "Public Works" on open reports, as `agency` |
| `address_councildis` | District A to E. Sometimes missing | Yes |
| `final_address` | Free text. **Can contain a person's name** | Only after cleaning |
| `latitude`, `longitude` | Location. Never blank: a missing one is `0` (49 of 17,211 rows) | Corners only |
| Anything else | Not needed | Never fetched for the site. The owner's page shows every column, on the owner's computer only |

Always use `$select` with only these fields, plus `request_reason` to check the filter. Request potholes that are still open, **or** created on or after January 1, 2020, **or** closed on or after that day. Expect about 19,600 rows. The totals and the checks use the 17,200 that are open, or were created or closed since January 1, 2022. The "closed" part matters: without it, 157 older reports fixed in 2026 go missing and the year shows 1,256 instead of 1,413. What goes in `reports.json` and `history.json` is in [architecture.md](architecture.md).

**The filter can fail silently.** During manual checks, some queries came back with counts for every 311 request, over a million, with no error. Confirm that every row says `Pothole`. If one does not, or the result reaches `$limit`, stop.

Earlier manual checks had trouble with long web addresses. Keep queries short, or use POST if the service supports it.

## Status mapping

Check top to bottom and use the first match.

| City says | We store | We show |
| --- | --- | --- |
| `request_status` is Pending, or `status` is Reopen | `open` | The city's Status, word for word |
| `status` is Resolved | `city_fixed` | Resolved |
| Referred to External Agency, Referred to Property Owner, Referred to Risk Management, Wrong Agency | `sent_elsewhere` | The city's Status, word for word |
| Duplicate Request, Duplicate Case | `duplicate` | The city's Status, word for word |
| Any other closed label, or none | `closed_other` | The city's Status, word for word. With none, Closed |

A label not on this page goes to `closed_other` and shows the city's Request Status, Pending or Closed. So does a blank label. `detail` in our file holds these words. The job prints how many, never the text, because rule 1 covers every city field. Never treat it as fixed.

Labels seen on all pothole rows since 2012: Resolved 6,638. Duplicate Request 5,590. Referred to External Agency 1,455. Pending 1,387. Inspected 1,177. Not Enough Information 457. Duplicate Case 432. Captured by Project 228. Reviewed 175. Invalid Case 93. Reopen 56. Under 40 each: Unfounded, Question Answered, Referred to Property Owner, Referred to Risk Management, Scheduled, Need Further Information from Resident, Wrong Agency. The full text of one label is "Not Enough Information- Resubmittal Required". **20,748 rows have no label.**

## Cleaning addresses

The real field holds forms like these:

| City text | We publish |
| --- | --- |
| `6012 BULLARD AVE` | 6000 block of Bullard Ave |
| `NAPOLEON AVE & S SARATOGA ST` | Napoleon Ave at S Saratoga St |
| `100 block N Hennessey St` | 100 block of N Hennessey St |
| `6000 BLK BULLARD AVE` (about 3,000 rows) | 6000 block of Bullard Ave |
| Misspelled, spelled out, three streets, a highway, a unit number, a name | The block or corner at the city's map point (see below) |

- First try the exact patterns above, **and** only streets in the city's own street file (below). A pattern alone would let "6012 Pat Example Bullard Ave" through. Never try to spot and remove names.
- A block's pin is the middle of the street piece that starts in it. If the file has no such block, or it is over 300 meters from the city's point, use the closest 200-meter stretch of that street. Never the city's own point, which can be someone's house.
- A street missing from the city's file is listed by hand in `data/streets.json`. It has no pin, because we don't know where it runs.
- Take the spelling from the street file, with "Saint" written "St". When comparing, ignore case, periods and apostrophes.
- **Tidy the text first.** Drop "New Orleans, LA" and what follows. Read "I-10" as "Interstate 10". Use the new names of renamed streets, listed in `data/streets.json`: Robert E Lee is Allen Toussaint, Hayne is Lincoln Beach, and so on. West Robert E Lee is a different street, now [Zephyr Ct](https://nola.gov/getattachment/NEXT/City-Planning/Meetings/Current-Year/2026/February/City-Planning-Commission/2-24-2026-1-30-00-PM/SNC-001-26-PH-Notice.pdf/).
- **When the text still isn't exact, use the city's map point.** Look at the streets within 60 meters, or 150 for one the text names and that has numbered blocks. The order is: a street named in full, then a freeway, then a name with one letter wrong or two swapped, then the closest.
  - No house number: the first street and the next one it meets. Any street the text doesn't name must be within 25 meters. The pin is the crossing, never the city's own point, which can be someone's house.
  - Otherwise the block of the first street. If the text names no street nearby, the closest one must be more than twice as close as the next.
  - If the text names a real street in full and it isn't near the point, one of them is wrong, so we don't guess a block or corner. If the whole text is just that street, we show it the same way, with no pin.
  - With only a street to go on, show the street, with no pin. But a lone street that starts with "&", like "& SCIENCE ST", shows "Location not listed". Most of these sit within 400 meters of the stand-in points below, and one we read was about Paris Ave, not the street in its address. If the city's own page names the street, it goes in `data/places.json`.
  - Only names from the street file come out, never the text, so a person's name can't get through.
- **311 has two stand-in points** for reports with no location, 44 meters apart: 30.03371, -90.04691 (58 potholes) and 30.03331, -90.04688 (25 potholes, all but 2 from 2021 or earlier). None of the 83 is open. 55 of them say "& BALDWIN ST"; the other 28 have other text. 311 then fills in the district (always D) and often the closest street ("& BALDWIN ST") from that point. We ignore all three. An address someone typed still counts.
- **How sure we are:** on December 25, 2026 we spoiled the text of about 900 reports with exact addresses and placed them again. Misspelled, it named the same place 99.8% of the time for blocks and 98.1% for corners. With no street name at all, 88% and 96%, or 98% and 99% where the city's point agrees with its own address. Most misses are the next block over.
- That day exact text named 93% of rows, and all of this brought it to 99.6%. Twenty-three more were looked up by hand (`data/places.json`). The rest show "Location not listed": 117 of the 19,648 reports back to 2020 on December 26, and 2 of those are open. We read the city's own page for all 68 with no place that were made from 2023 on. Twelve named the place in the description, and one was a spelled-out "Road". The other 55 name no place we can be sure of. The city's pages don't open for older ones.
- **Watch `& FOREST ISLE DR`** (19 potholes with no place, 88 requests of every kind). It may be another stand-in: one of these described a corner across the river. Its points vary, so we have not treated it as one.
- Put corners in alphabetical order, so "Freret at Napoleon" and "Napoleon at Freret" are one spot.
- A house number under 100 becomes "First block of".
- Corners keep the city's coordinates. Blocks use the middle of the block: see "Block locations" in [architecture.md](architecture.md).
- `tests/fixtures/addresses.json` lists the right answer for each format.
- Drop coordinates outside the city limits and count them in the job's output.

## Street file

`https://data.nola.gov/resource/fdkj-rjrv.json`, public domain (CC0), about 28,500 street pieces. Fetch only `centerlineid`, `fullnameabv`, `fromleft`, `toleft`, `fromright`, `toright` and `the_geom`. It is the list of allowed street names and gives the middle of each block. It holds no personal data. If it is empty or has under 25,000 rows, hold the update.

## Street projects

`https://data.nola.gov/resource/u5mk-y9z4.json`, "RoadWork DPW Projects", updated daily. One row for each street piece in a project. The city states no license for it. On December 26, 2026 the owner chose to show projects that have dates.

- Fetch only `segmentid`, `project_name`, `current_phase`, `startqtr` and `endqtr`, for the phases Planned and Construction. Never fetch the contact, contractor or comment fields: they hold staff names.
- `segmentid` is the street file's `centerlineid` (14,226 of 14,315 match). So a project is matched to a block by the city's own numbers, not by distance. A corner gets the projects on street pieces that end within 30 meters of it.
- Dates are a day (`06/05/2025`), a quarter (`Jan-Mar 2027`), `TBD` or missing. Both must be real dates, or the project is left out.
- **The phase and dates are for the whole project, not the block.** Of 100 street pieces beside waiting potholes, all in recovery projects listed as in construction, the city's weekly block list had road work in progress on 6, not started on 58 and done on 16. The other 20 were not listed or had none due.
- About 3,400 pieces are planned with no date. The city's own map leaves them out, and so do we. We also leave out plans whose end has passed. Construction that has passed its end date still shows, with the city's dates.
- A project's name is the city's text. One that holds anything like an email or a house number is left out.
- On December 26, 2026, 215 of the 1,761 waiting places were on a dated project.
- If this table fails, the update goes on without it and prints a warning. Pages then show only the link.

## Reports sent to the water board

`https://maps.nola.gov/server/rest/services/OpenGov/OpenGov_Requests/MapServer/0`, Public Works' own request list. The city states no license for it. On December 26, 2026 the owner chose to use it for one thing: naming the water board on reports 311 only calls "Referred to External Agency".

- Ask only for `RequestID_311`, for rows whose `ResponseNotes` contain "Referred to SWB". **Never fetch the notes or any other field:** they hold staff names and what residents wrote.
- `RequestID_311` is usually the last seven digits, without the year. Match on those.
- The list starts in December 2025, so older referrals mostly have no agency. It named the water board for 302 of 1,375.
- It returned 1,067 water board rows and gives 2,000 at most. The job warns if it is cut off.
- Its own status sometimes disagrees with 311's. We always show 311's.
- If it fails, the update goes on without it and prints a warning.

## Known traps

- **Request numbers come in three shapes:** 2026-1342799 (most), a year plus six digits (about 5,500), and twelve digits with no dash (7 rows). Search must find all of them.
- **About 2,300 rows were "closed" earlier the same day they were created.** Compare whole days, and count anything below zero as 0 days.

- **Closed is not fixed.** Of 982 reports created and closed in 2026, only 400 were marked resolved.
- **A duplicate does not say which report it was joined to.** Same place is our best guess, so say "at this spot", not "your original report".
- **One block can hold several potholes.** Say "4 reports here", never "4 times".
- **Rows change in place.** A closed report can reopen. The `data` branch history is the only record.
- **311 seems to run days behind Public Works.** In small hand-pulled samples, 12 of 20 fresh closures and 14 of 15 month-old ones also showed as closed in 311.
- **Labels can be wrong.** Request 2024-1135441 is marked referred, but links to a completed city job.
- **About 50 reports keep an old district.** 40 of the 49 where the city's label and today's district map disagree are from 2019 to early 2022, mostly D where the map now says C. 9 are open. We show the city's label.
- **One block can fill up with one complaint.** The 1300 block of Milan St has 317 reports from July 2023 to August 2024, 275 of them closed as duplicates.
- **District totals are reports, not potholes.** They also reflect who reports. Do not rank areas.

## Numbers to test against

From December 25, 2026, with data through December 23. Later pulls will differ, because rows change in place. These were confirmed against the live data the same day.

| Reports created in 2026 | A | B | C | D | E |
| --- | --- | --- | --- | --- | --- |
| Open | 297 | 222 | 248 | 214 | 92 |
| Resolved | 126 | 103 | 72 | 60 | 39 |

One more open report has no district, so 1,074 were open in all.

Closed as resolved in 2026, by month: 21, 5, 13, 82, 151, 47, 85, 198, 183, 333, 155, 140. Total 1,413.

`reports.json`, `history.json` and `summary.json` in `tests/fixtures/` are a small made-up set for the site and its tests. Tests for the cleaner need made-up addresses, never real ones.

Reports by year created, for the look back:

| Year | Made | Marked fixed | Still open |
| --- | --- | --- | --- |
| 2022 | 2,352 | 911 | 321 |
| 2023 | 4,264 | 1,292 | 384 |
| 2024 | 4,587 | 1,908 | 427 |
| 2025 | 1,939 | 610 | 361 |
| 2026 | 2,056 | 400 | 1,074 |

Location pages go back to January 1, 2020, and totals never go past 2023. Do not go back further. The data shows 19,474 pothole reports as created in 2019, nearly all with no status, which looks like older records given one date. 194 of those are still marked open, so never use them for "oldest open report".

By location, counted the same day over reports made from 2023 on. Before December 26 the site counted older ones too, and showed 2,315 waiting:

| | City | A | B | C | D | E |
| --- | --- | --- | --- | --- | --- | --- |
| Waiting now | 1,761 | 508 | 320 | 374 | 378 | 179 |
| Waiting on March 30 | 1,862 | 523 | 306 | 397 | 387 | 248 |

- A place belongs to the district of the report its street page leads with. A few have none, so the areas don't add up to the city exactly.
- Waiting now by age: 113 up to 30 days, 596 up to a year, 1,052 longer. The 2,246 open reports include one with no place, on none of these.
- Marked fixed since March 30: 878 locations in 38.4 weeks, 23 a week.
- 761 open reports from before 2023 are in none of these. One of them can't be placed.

By report, for Scoreboard, made from 2023 on, with data through December 23, 2026 fetched two days later:

- 2,246 open, and 2,207 on March 30. By age: 171 up to 30 days, 907 up to a year, 1,168 longer. Typical wait 406 days.
- By status: 1,224 pending, 940 inspected, 82 other.
- December so far: 156 made, 184 closed, 107 of them marked fixed.
- Made 90 to 179 days earlier, without duplicates: 518. Marked fixed within 90 days: 99.

| Quarter | Made | Marked fixed | Closed another way |
| --- | --- | --- | --- |
| Jan to Mar 2025 | 664 | 245 | 439 |
| Apr to Jun 2025 | 556 | 80 | 351 |
| Jul to Sep 2025 | 445 | 174 | 291 |
| Oct to Dec 2025 | 274 | 39 | 194 |
| Jan to Mar 2026 | 430 | 39 | 121 |
| Apr to Jun 2026 | 518 | 195 | 137 |
| Jul to Sep 2026 | 582 | 369 | 244 |
| Oct 2026 on | 526 | 444 | 219 |

Of the 444, 373 were for reports over a year old.

The 3,581 closed in those eight quarters: 1,585 Resolved, 1,075 Duplicate Request, 852 Referred to External Agency, 69 anything else.

The backlog counts reports of any age: 2,701 open on December 31, 2022, a peak of 3,619 on July 31, 2024, and 3,007 on December 23, 2026 (2,246 and the 761 older ones). In the last 90 days 561 were made and 891 closed, so 0 comes in March 2029. Since March 30, 1,661 were made and 2,017 closed, so 0 comes in March 2033. About 1,600 closed reports, nearly all from 2020 and 2021, have no closing date. They are never counted as open, so the early months could run a little low.

## City totals

`data/city-counts.json` is edited by hand. Each entry has `from`, `through`, `filled`, `published` and `source`. An entry of seven days or less is a week. The year total is the newest entry that starts January 1. Never add entries together.

- **19,092 filled in 2026,** from the [city's Public Works slides of September 10, 2026](https://content.govdelivery.com/attachments/LANOLA/2026/09/10/file_attachments/3776672/2026.09.10%20Public%20Works%20Comittee.pdf). The slides give no cutoff day, so we use their date.
- About 5,000 came before the goal was set on March 30 ([Fox 8, July 15](https://www.fox8live.com/2026/07/15/public-works-department-falling-short-mayor-morenos-goal-1500-pothole-repairs-per-week/)). That leaves about 14,100 in 23.6 weeks, or about 600 a week. If the count really stopped a week or two sooner, it would be 630 to 660, so the label "as of September 10" matters.
- The older count, 15,115 by July 13, stays in the file.
- There is no year goal. The city set a weekly one.
- 2027 starts empty. Show "No 2027 count yet" until the city publishes one.
- The city has not been seen confirming the 1,500 goal for 2027.
- No published count of blocks repaved has been found.

## Later: more of the city's data

The city's Power BI "DPW Maintenance Dashboard" and "311 Dashboard" run on the same 311 requests we use. No public list of every pothole filled was found.

### Public Works feeds

They link to 311 by request number (35 of 35 checked), but state no license. Only 36% of completed pothole jobs link to a request, and 48% have no completion date. They also carry staff usernames and crew notes. The one part we use is under "Reports sent to the water board". Do not use the rest without a decision in [decisions.md](decisions.md).
