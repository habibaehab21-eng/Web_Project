# Phase II Requirements Checklist

Updated on 12 December 2026. The project was checked against four sources:

- the Phase II evaluation sheet;
- the project idea;
- the new report `Savora_Phase2_Report.docx`;
- the website code on GitHub (https://github.com/habibaehab21-eng/Web_Project), branch `main`, after pull request #4 was merged.

**Status meanings:**

- **Done:** finished and checked.
- **Partly:** exists but has a gap.
- **Not done:** still missing.

## 1. Evaluation Sheet — Main Items

| # | Requirement | Status | Where / what is left |
|---|---|---|---|
| 1 | SRS (IEEE template) fully written and matches the end system | Done | Part A gives the audit (18 findings) and Part B gives SRS v2.0. Both now describe Savora: HTML/CSS/JavaScript, Express and SQLite, with reservations, branches, reviews and the contact inbox. |
| 2 | Jira | Done | 7 epics, 26 stories and 5 tasks (KAN-8 to KAN-45), all moved to Done. Titles (SAV-1..38), descriptions, labels and epic links match B.8. |
| 3 | Functional requirements | Done | B.5 has 53 FRs in 8 groups (accounts, menu, cart, orders, tracking, reservations, admin, feedback). |
| 4 | Non-functional requirements | Done | B.6 has 18 NFRs and B.7 has 12 business rules. They match the code: scrypt passwords, an HttpOnly session cookie, 500 EGP deposit per guest, and so on. |
| 5 | Use case diagram + detailed descriptions | Done | Figure C.1 (redrawn) and 18 use case specifications, from Register Account to Manage Messages & Reviews. |
| 6 | Activity diagrams | Done | 13 activity diagrams cover all 18 use cases. There are also 2 state machines, one for orders and one for bookings (D.1–D.15). |
| 7 | Database specification (updated ERD, tables) | Done | Part E: the ERD and the data dictionary for the 11 real SQLite tables, with normalisation. No SQL listings. |
| 8 | Class diagram (updated) | Done | Figure F.1 (domain classes) and F.2 (enumerations), matching the database. |
| 9 | Sequence diagrams (with SSDs) | Done | 6 SSDs with operation contracts, 14 detailed sequence diagrams, and the coverage table G.3. |
| 10 | System architecture with applied pattern | Done | Part H: the layered MVC diagram, the deployment diagram and the folder structure, all using the real file names. |
| 11 | Implementation class diagram with MVC | Done | Figure I.1 shows the real pages, scripts, routes and tables. The MVC table maps each one. |
| 12 | Front end design for all functions (HTML, Bootstrap) | Done | Part K: website link, 8 pages and 12 screenshots, with no code. Every function has a page and the site is responsive. Bootstrap 5.3 is loaded on all 8 pages in a CSS cascade layer under the Savora theme; the admin tables use its `table`, `table-hover` and `table-responsive` classes (R.2). |
| 13 | Implementation: named modules, at least 5 worked and tested | Done | Part L: 7 modules, 31 API endpoints, the main flows and an admin guide. |
| 14 | Test cases table with template | Done | M.2 gives the template. M.3 has 73 test cases for the Savora pages and API, each with its actual result. |
| 15 | Execute test cases + video | Done | All 73 test cases were run on 12 Dec 2026, and all passed. The 51 API cases were run by a script; the 22 browser cases are in `Savora_Test_Execution_Video.mp4`, which has English narration. M.4 and M.5 cover the run and the video. |
| 16 | Discussion | Done | Part R was rewritten for Savora. The team prepares the oral part. |

## 2. Evaluation Sheet — Bonus Items

| # | Bonus | Status | Where |
|---|---|---|---|
| B1 | Two or more design patterns | Done | Four patterns are in the code on `main`: Strategy (`payments.js`), Observer (`events.js`), Singleton (`db.js`) and Decorator (`h()` in `server.js`). Part J. |
| B2 | Extra documentation and UML (object, communication diagrams) | Done | Part N: object diagram N.1 and communication diagram N.2, both redrawn for Savora. The README covers structure, patterns and security. |
| B3 | GitHub usage | Done | Public repo with one branch per change and 4 merged pull requests (PR #4 merged on 12 Dec 2026). Part O. |
| B4 | Responsive design | Done | Part P, plus tests TC-UI-01..03 in the video (375, 768 and 1440 px). |
| B5 | Professional poster | Done | `Savora_Poster_A1.pdf`: A1 portrait, print-ready, with a QR code to GitHub. Its numbers are updated (18 use cases, 73 test cases). Part Q. |

## 3. Project Idea Functions on the Website

| Function | Status | On the site |
|---|---|---|
| Register, log in, log out | Done | login.html (Login / Create Account), lockout after 5 wrong tries |
| Browse the menu by category and search | Done | menu.html, category filter and search |
| See dish details | Done | Each dish card flips to show description and sides |
| View cart, change quantity, remove items | Done | order.html cart (+ / − / remove), totals with delivery fee by area |
| Order and pay online | Done | Checkout with Visa, Apple Pay or cash (demo payment: card details are checked in the browser only) |
| View my orders and their status | Done | account.html order history; live status tracking on order.html |
| Admin: add, edit, enable/disable, delete dishes | Done | Admin → Menu |
| Admin: view orders and update their status | Done | Admin → Orders (auto-refresh every 10 s) |
| Admin: view transactions between two dates with the total | Done | Admin → Transactions |
| Admin: view registered users | Done | Admin → Users |

## 4. Report and Website Match

The use cases now describe exactly what the site does. The earlier gaps are closed:

- **Removed from the report:** cancelling an order, managing categories and saved addresses. These are not on the site.
- **Added to the report:** reservations, branches, reviews and the contact inbox. These are on the site.

## 5. What Is Left

1. Print the poster at 100% on A1 paper.
