---
id: meditrack
title: MediTrack
crumb: Projects
lede: Maintenance planner for the machines of small hospitals. Personal project, December 2026. A prototype, designed and built with AI-assisted tools.
video: video/MediTrack_story_wide_1920x1080.mp4
video_poster: img/projects/meditrack/01_project_card_1200x630.png
video_caption: From a fault report to the next deadline, in 57 seconds. No sound, captions in the picture. The real app with invented data.
tour: video/MediTrack_computer_tour_1920x1080.mp4
tour_poster: img/projects/meditrack/07_computer_alerts.png
tour_caption: The app on a computer, in 34 seconds. No sound. Invented data.
live: https://meditrack-hospital-lovat.vercel.app
live_note: The live app is a student prototype on free services, so it can be slow or paused. Please enter invented data only, never real patient or hospital data.
note: Student prototype with sample data. It manages machines and does not diagnose, treat or monitor patients. Not used in a hospital yet. Always follow the manual of the maker and the rules of the hospital.
---

## In numbers
- 5 | roles, each with its own view
- 6 | urgency levels
- 49 | parts in the library, each with its source
- 215 of 215 | automatic checks passed on 26 December 2026

## The problem
group: idea

A ventilator needs a new oxygen cell, an incubator a new filter, an X-ray unit its quality test. Each part has its own date. If a date is missed, the machine can fail when it is needed.

## What it does
group: idea

MediTrack keeps one list for the whole hospital. It works out the next date by time, by hours of use or by the printed expiry, and the earliest one counts. The engineer sees what is overdue, the store sees what to order, and the manager sees the whole hospital.

## Patient first
group: idea

When a nurse reports a fault, the first question is whether a patient is connected. If yes, the app asks for a backup machine and the duty doctor before the report goes on. The machine shows "Do not use" until an engineer has tested it.

## Honest numbers
group: idea

The library has 49 entries, each with its source: 31 from makers, 10 from an Indian guideline (NHSRC), 1 from the AERB and 7 marked "confirm first". If a source gives no interval, the app says so and does not guess.

## How a deadline is worked out
key: mt-deadline
nav: Deadline rule
images: img/projects/meditrack/11_deadline_rule.png = Drawing: how the earliest of three dates becomes the deadline

The deadline is the earliest of three dates: by time, by use and by the expiry printed on the part. A machine that runs a lot is flagged sooner. The limits below are proposals, and each hospital can change them.

| Level | Normal machine | Critical machine | Who is told | Repeated |
|---|---|---|---|---|
| Overdue | the date has passed | the date has passed | manager, supervisor, engineer | every day |
| Urgent | 7 days or less | 14 days or less | supervisor, engineer | every day |
| Order now | no spare, and delivery time + 7 days is reached | same | store, engineer | every 3 days |
| Soon | 30 days or less | 45 days or less | engineer | every week |
| No date | interval or last date is missing | same | engineer | every week |
| OK | more time left | more time left | nobody | never |

If nobody accepts an alert on a critical machine within 4 hours, the manager and the supervisor are told.

## Who may do what
key: mt-roles
nav: Five roles

Each person sees only what the job needs. The database checks every action, so a screen alone can never give more rights.

| Action | Manager | Supervisor | Engineer | Store | Nurse |
|---|---|---|---|---|---|
| Invite people, change roles and limits | Yes | – | – | – | – |
| Add or change machines and parts | Yes | – | Yes | – | – |
| Record work, accept and close faults | Yes | – | Yes | – | – |
| Accept an alert | Yes | Yes | Yes | – | – |
| Mark a spare as ordered or arrived | Yes | – | Yes | Yes | – |
| Report a fault | Yes | Yes | Yes | Yes | Yes |
| Read machines and history of the own hospital | Yes | Yes | Yes | Yes | Yes |
| See the overview, download the table | Yes | Yes | – | – | – |

## Under the hood
key: mt-hood
nav: Under the hood
images: img/projects/meditrack/10_system_overview.png = Drawing of the system: phone or computer, hosting, database, sign-in and e-mail; img/projects/meditrack/13_database_diagram.png = Drawing of the database: the 10 tables and how they belong together

Behind the screens is a PostgreSQL database with 10 tables and 26 functions. It works out every deadline and checks every action by role, so one hospital can never see the data of another. Two timed jobs look for due parts each morning and for unanswered alerts every 15 minutes. The app itself is a web page that works on a phone, a tablet and a computer, in light and dark.

## How it came about
key: mt-story
nav: Step by step

1. I compared five healthcare problems and chose equipment maintenance.
2. First plan: evidence, similar products, safety rules and how to run a pilot.
3. Functions, clinical documentation and a parts library with sources.
4. A clickable demo without a login.
5. The real app with login, database, roles and alerts. Online on 26 December 2026.
6. The same day: privacy page, account deletion, a "No internet" page, app icons and the e-mail service.
7. Tests on the live app: an Android phone, a new password, a second account by invitation and deleting an account.
8. Texts and pictures for the Google Play Store are prepared. Nothing is submitted.

## Tested so far
key: mt-tests
nav: Tests

| Check | Result on 26 December 2026 |
|---|---|
| Database: rules, roles, deadlines and alerts | 76 of 76 passed |
| Database: deleting an account | 36 of 36 passed |
| Screens: five people use the app | 51 of 51 passed |
| Screens: public pages, account deletion, installing, no internet | 52 of 52 passed |
| Tried by hand on the live app | Sign-up, invitation, new password and account deletion worked |
| Android phone | Installed and opened |
| iPhone | Not tested |
| Use in a hospital | Not yet. There are no figures about a benefit |

The automatic checks show that the program does what was planned. They do not replace a test with real users.

## Problems found and solved
key: mt-problems
nav: Problems solved

| Problem | Solution |
|---|---|
| Links in the e-mails led to a dead address | A made-up link showed it. The address was corrected before the first other person signed up |
| A test seemed to work but had not | From then on, a test counted only when the log or the database confirmed it |
| Android counts a missing connection as a crash | The "No internet" page now answers like a normal page |
| A team can change while someone reads the delete page | The database asks which hospitals the person agreed to delete. If the team changed, nothing is deleted |

## Why it can matter
key: mt-why
nav: Why it matters

A study of e-Upkaran, the equipment system of the state of Rajasthan, looked at 10 public facilities before and after.

| Machine | Ready for use, before | With that system |
|---|---|---|
| ECG | 75.06% | 85.75% |
| X-ray | 66.85% | 87.95% |

This is a small study of **another** system. It shows that such tools can help, and it proves nothing about MediTrack. Source: [Cureus 2022](https://doi.org/10.7759/cureus.30579).

## Safety and privacy
group: limits

- Machine data only. No patient names or records.
- It does not diagnose, treat or monitor patients, and it connects to no machine.
- Finished work records cannot be changed or deleted by users.
- People can delete their own account. The work stays in the history without the name.

## Known limits
group: limits

- Alerts appear only inside the app. No push messages or alert e-mails yet.
- The alert limits are proposals. No hospital has agreed to them.
- That small hospitals keep these dates on paper or in spreadsheets is an assumption. The interviews are still to come.
- Planned, not built: photos, labels on machines, number of spares in stock, Tamil, use without internet and medical gas checks.

## My part
group: mine

I chose the problem, decided what the app should do and how it goes online, set up the services and tested it on my phone and with test accounts. The program was written with AI assistance.

## What I learned
group: mine

In a hospital tool, a wrong value is worse than a missing one. And permissions belong in the database, not only in the screens.

## What is next
group: mine

A test with at least 12 people, then a pilot in one ward with written permission.

## Screens on a computer
photos: img/projects/meditrack/07_computer_alerts.png = Alerts on a computer, with the open part beside the list; img/projects/meditrack/08_computer_overview.png = Overview for the manager: machines working, work of the next 13 weeks, wards; img/projects/meditrack/09_computer_library_with_sources.png = Parts library, each entry with its source; img/projects/meditrack/more/16_computer_team_and_limits.png = Team, roles and alert limits

## Screens on a phone
photos: img/projects/meditrack/02_phone_alerts.png = Alert list of the engineer, sorted by urgency; img/projects/meditrack/03_phone_deadline.png = One part with its deadline and the reason for the date; img/projects/meditrack/04_phone_report_a_fault.png = Fault report. A patient is connected, so the app asks for a backup machine first; img/projects/meditrack/05_phone_record_work.png = Work record with date, serial number and test result; img/projects/meditrack/06_phone_dark_mode.png = The same alert list in dark mode; img/projects/meditrack/more/01_sign_in.png = Sign-in; img/projects/meditrack/more/02_create_account.png = New account; img/projects/meditrack/more/03_start_or_join_a_hospital.png = Start or join a hospital; img/projects/meditrack/more/04_empty_hospital.png = A new, empty hospital; img/projects/meditrack/more/05_store_parts_to_order.png = View of the store: parts to order; img/projects/meditrack/more/06_supervisor_alerts.png = View of the supervisor; img/projects/meditrack/more/07_nurse_open_faults.png = View of the nurse after a report; img/projects/meditrack/more/08_engineer_fault.png = The engineer opens a fault; img/projects/meditrack/more/09_close_a_fault_after_test.png = A fault is closed only after a test; img/projects/meditrack/more/10_notifications.png = Notices under the bell; img/projects/meditrack/more/11_history_of_a_part.png = Part data and history; img/projects/meditrack/more/12_machines.png = Machine list; img/projects/meditrack/more/13_add_a_machine_part.png = Form for a new machine part; img/projects/meditrack/more/14_library.png = Parts library on a phone; img/projects/meditrack/more/15_own_library_entry.png = Own library entry; img/projects/meditrack/more/17_delete_account_page.png = Public page for deleting an account

## Documents
- docs/MediTrack_Case_Study.pdf | Case study | 3 pages: problem, solution, tests and limits
- docs/MediTrack_Functions_and_Clinical_Documentation.pdf | Functions and clinical documentation | 5 pages: intended use, users, risks and controls. It describes the full plan, also parts not built yet
- docs/MediTrack_Test_Report.pdf | Test report | 3 pages: the names of all 215 checks
