# The place page

What a page about one block or corner shows, and why. The owner approved the design on December 26, 2026. It replaces "The story so far". [spec.md](spec.md) has the short version.

## Who it's for

Someone who reported a pothole, or keeps dodging one. They want to know where it stands and what to do. So the page works like tracking a package:

1. **A tracker.** How many days, who has it, and three stops: reported, where it is now, what comes next.
2. **One next step,** chosen by who has it and how long it has been.
3. **Every status here, in the city's words,** on one line: "Open: 1 Inspected. Closed: 2 Duplicate Request, 1 Resolved." It opens to each report.
4. **Everything else is folded:** the street project, and other ways to push.

## Their questions

| Question | On the page | What we can't know |
| --- | --- | --- |
| What's the status, and who has it? | "236 days with Public Works", and the tracker with the city's own status word | 311 doesn't name the agency for referred reports. Public Works' list names the water board for some |
| I reported it today. Where is it? | Search says it may be too new, and links to 311's lookup | The city's data can run days behind |
| How long does it usually take? | Under the last stop: "usually over a year" | Time after inspection. The city publishes no inspection date |
| Why was it closed? | The city's own reason and the month: "Not Enough Information- Resubmittal Required, closed Jun 2026" | More than the city's label. When it has none, the page says "no reason shown". That is 1,677 closed reports, all made before 2022 |
| Mine was a duplicate. Which one is open? | "#1330189: Duplicate Request, closed Oct 2026. This one is still open." | Which report the city joined it to. We show the oldest open one at the same place |
| All closed. Do I report it again? | "Still a hole? Report it again" | Whether the hole is still there |
| How many others reported it? | "All 3 reports here" | How many people. One person can report twice |
| Has everyone forgotten me? | Under the current stop: "updated Mar 2025" | What changed. Some dates come from the city editing many reports at once |
| What can I do besides wait? | The one next step | |
| Is a project coming? Is it late? | The last stop: "Street project, due Mar 2027", or "was due" | Why it's late, or whether it covers this hole |
| How do I show it's getting worse? | "Send a photo", folded. 311's form takes one | |
| What if they say it's the water board? | Its number, folded, or as the main button if the city sent it there | Its progress. 311's site says the water board [isn't connected to NOLA 311](https://nola311.org/faq/) |

## Which report leads

- The oldest open report. With none open, the newest closing.
- Someone who looks up a 311 number sees that report, if it is open or was sent to another agency. Otherwise one line says what happened to theirs and whether anything here is still open, and the tracker follows the place.
- If an open report leads and another was sent on, one line says so, and the other way around.
- If a report from before 2023 leads, one line says our totals start in 2023, because its wait can be longer than the one on the map.

## The next step

| Situation | Places on December 26, 2026 | Next step |
| --- | --- | --- |
| Open, under 90 days | 267 | "No news by March? Call 311." |
| Open, 90 days to a year | 442 | Call 311 |
| Open, over a year | 1,053 | Call the district's councilmember, by name |
| Sent to the water board | In the row below | Call the water board |
| Sent to another agency, not named | 456 | Call 311 to ask who |
| Sent to the property owner | In the row above | Call 311 |
| Nothing open | 1,062 resolved, 296 closed another way | Still a hole? Report it again |

- A street project never replaces the step. Above it, an open report on a project's street says "This street is part of a Public Works project, due Mar 2027", "a planned Public Works project", or "that was due Jun 2026". The month is when the city says the whole project ends. The link is the project's own city page, listed in `data/project-pages.json`, or the city's project map.
- After a year, an open report with no council district calls 311.
- The 311 number sits beside the step, as "Ask when #1142597 is scheduled." for an open report and "about #1142597" for one sent elsewhere or already marked "Scheduled". Under 90 days there is no button, and the number stands alone.
- "Send to a neighbor" sits under the card while a report at the place is open, if the browser has a share menu. It hands that menu the place, the oldest open report's wait and the place's own address, never the report someone searched for. Nothing is sent by us.
- The "Report a pothole" button at the top is hidden here, because the next step covers it. The address says so before the data arrives, so the bar never moves. A place or number we can't find hides it too, and its own buttons lead to 311.

## The usual wait

"Usually" means the day by which half of a council district's reports were resolved. It is worked out every day from reports made in the past two years. Duplicates, and closed reports with no closing date, are left out. A report that is still open, or was closed another way, counts only for the days we could watch it. This is the standard Kaplan-Meier method, and it keeps new reports from making the wait look shorter.

It shows as "usually 9 months", or "usually over a year" past 365 days or when half were never resolved. On December 26, 2026:

| District | Days | Shown as |
| --- | --- | --- |
| A | 581 | over a year |
| B | 288 | 9 months |
| C | 682 | over a year |
| D | 562 | over a year |
| E | 523 | over a year |

## What it never says

- That anything is "fixed", or "being fixed". A project's phase is for the whole project. Of 100 street pieces checked beside waiting potholes, 6 had road work in progress.
- When a report was inspected. "Updated" is the last day the city changed it.
- That the water board, or anyone, caused a pothole.
- An agency the city didn't name. 311 still lists Public Works on nearly every report it sent on, so we don't repeat that.

## When things go wrong

| Situation | What happens |
| --- | --- |
| Project table is down | The last stop says "Resolved" and the usual wait |
| Public Works' list is down | "days with another agency", and the button to ask 311 who |
| No council district | No usual wait, and after a year the button calls 311 |
| An open report the city gives to no agency, or another one | "days waiting" |
| Reports dated 2019 | "Since 2019 or earlier, with Public Works", and no number of days. One that was sent on later counts from that day |
| Map doesn't load | Everything else still works |

## Names and phone numbers

Checked December 26, 2026. Check them again before each release.

- Water board: 504-529-2837, from [its site](https://swbno.org/About/ContactUs) and [311's questions page](https://nola311.org/faq/)
- [City Council](https://council.nola.gov/councilmembers/): Aimee McCarron (A) 504-658-1010, Lesli Harris (B) 1020, Freddie King III (C) 1030, Eugene J. Green (D) 1040, Jason Hughes (E) 1050. The names are in `src/strings/en.json`

## Not included

- Map layers for street projects or the water board's work orders. Of 2,538 open orders on December 26, 2026, about half were leaks and 29 were for a hole or dip in the street. They carry no 311 number, so an order could only be matched by distance.
- Public Works' notes themselves. They hold staff names and what residents wrote.
