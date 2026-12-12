# Savora Restaurant — Full-Stack Web Project

A restaurant website where guests can browse the menu, find branches, book a table and order food online with live tracking. Staff manage everything from an admin dashboard.

**Front-End:** HTML5, CSS3 (Bootstrap 5.3 under a custom dark theme), vanilla JavaScript  
**Back-End:** Node.js + Express (REST API)  
**Database:** SQLite (`database/savora.db`), using Node's built-in `node:sqlite` module

---

## How to run

1. Install **Node.js 22.13 or newer** (https://nodejs.org). Check with `node -v`.
2. Open a terminal in this folder and install the one dependency (Express):
   ```
   npm install
   ```
3. Start the server:
   ```
   npm start
   ```
4. Open **http://localhost:3000** in your browser.

The database file `database/savora.db` is included and already holds sample data.
To rebuild it from scratch (fresh sample data), stop the server and run:
```
npm run reset-db
```

## Test accounts

| Role     | Email              | Password   |
|----------|--------------------|------------|
| Admin    | admin@savora.com   | admin123   |
| Customer | sarah@test.com     | sarah123   |
| Customer | ahmed@test.com     | ahmed123   |

The login page also has **Demo accounts** buttons that fill these in. They only appear when the site runs on `localhost`, never on a public site.

## Confirmation emails (optional)

When someone books a table, the site emails them a confirmation (code, branch, date, deposit).
Without settings, the email is only printed in the terminal and the site works normally.

To send real emails (free with Brevo, 300 emails a day):
1. Create a free account at https://www.brevo.com.
2. In Brevo open **Settings > SMTP & API > SMTP**, note the **Login** and click **Generate SMTP key**.
3. Copy `.env.example` to `.env` and fill in the login, the key, and `MAIL_FROM` with the email you signed up with.
4. Check it with `npm run test-email` (sends a sample booking email to the `MAIL_FROM` address).
5. Restart the server. The terminal will say `Emails: ON`.

Gmail works too: use `smtp.gmail.com`, port `465`, the Gmail address, and a Gmail **App password**.

`.env` holds a secret key, so it is excluded from git. Don't put it in the submitted ZIP.

## Putting it online

The app is a normal Node.js web service: build command `npm install`, start command `npm start`, Node 22.13 or newer.
The host gives it a `PORT`; the app reads it automatically.

**Keep the data:** most hosts wipe the app's files when it restarts. Give the service a persistent disk / volume
mounted at `/data` and set the environment variable `DB_PATH=/data/savora.db`. The first start creates the
database there with the sample data; after that, orders and bookings survive restarts and new deploys.

To send emails online, add the same `SMTP_...` / `MAIL_FROM` values from `.env.example` as environment variables on the host.

## Project documents (`docs/`)

- `Savora_Phase2_Report.pdf` / `.docx`: Phase 2 report (SRS, UML diagrams, database, test cases, Jira plan)
- `Savora_Poster_A1.pdf` / `.png`: project poster (A1)
- `Savora_Test_Execution_Video.mp4`: test execution video
- `diagrams/`: all UML diagrams as PNG
- `Requirements_Checklist.md` / `.docx`: course requirements and their status
## Features

**Customers**
- Home: hero, chef's picks, live stats counters, reviews and a contact form (all from the database)
- Menu: 58 dishes loaded from the database, search, category filters, flip cards
- Branches: branch cards with opening hours, directions and a "Book here" shortcut
- Reservations: live deposit summary (500 EGP / person), seat availability per time slot, Visa or Fawry payment, confirmation code
- Order Online: cart that is saved across pages, quantity controls, delivery fee per area, Cash / Visa (card form) / Apple Pay, checkout, and **live order tracking** (status comes from the database)
- Account: register / login, order history with tracking, reservation history with cancel
- Leave a star rating and review (logged-in users)

**Admin dashboard** (`admin.html`)
- Overview: orders today, active orders, revenue, upcoming bookings, customers, best sellers
- Orders: filter by status and move orders along (Received → Preparing → On the way → Delivered); the customer's tracking page updates by itself
- Reservations: confirm / complete / cancel
- Menu: add, edit, delete dishes; mark as Chef's pick or Sold out
- Transactions: orders and reservation deposits between two dates, with the total
- Users: every registered account with phone, registration date and number of orders and bookings; search by name or email
- Messages from the contact form and review moderation

**Demo tip:** open the site as a customer in one window and the admin dashboard in another (or a private window). Place an order, then change its status from the dashboard and watch the tracking update.

## Project structure

```
Web_Project/
├── server.js            Express server + REST API
├── db.js                Opens the database, creates tables, inserts sample data
├── mailer.js            Sends booking confirmation emails
├── events.js            Event bus (Observer pattern): email + activity log react to events
├── payments.js          Payment methods (Strategy pattern)
├── .env.example         Email settings template (copy to .env)
├── test-email.js        Sends a sample email to check the .env settings
├── database/
│   ├── savora.db        SQLite database file (with sample data)
│   ├── schema.sql       Table definitions (users, menu_items, orders, ...)
│   └── seed-menu.json   The menu used for the sample data
├── public/              Front-end (served as static files)
│   ├── index.html  menu.html  branches.html  reservations.html  order.html
│   ├── login.html  account.html  admin.html
│   ├── style.css
│   ├── luxe.css         Dark luxury theme (loaded after style.css)
│   ├── script.js        Site logic (shared by all pages)
│   └── admin.js         Admin dashboard logic
└── package.json
```

## Design patterns

| Pattern | Where | What it does |
|---|---|---|
| Strategy | `payments.js` | Each payment method (cash, Visa, Apple Pay, Fawry) is an object with the same `reference()` method; orders and bookings ask the chosen strategy instead of using if/else. |
| Observer | `events.js` | Routes publish `order:created`, `order:status`, `reservation:created`, `reservation:status`; the confirmation email and the activity log are listeners. |
| Singleton | `db.js` / `server.js` | One database connection is opened at start-up and shared by every request. |
| Decorator | `h()` in `server.js` | Wraps every route handler to turn thrown errors into JSON error responses. |

## Database tables

`users`, `sessions`, `categories`, `menu_items`, `branches`, `delivery_areas`, `orders`, `order_items`, `reservations`, `reviews`, `messages` — see `database/schema.sql` for columns and relationships.

## Security notes

- Passwords are hashed with scrypt; logins use an HttpOnly session cookie.
- 5 wrong passwords for the same account lock it for 15 minutes (stops password guessing).
- Registering always creates a customer account; admin accounts can't be created from the website.
- Order prices are always recalculated on the server from the database.
- Card details are only checked in the browser and are **never sent to or stored on the server**.
- All admin endpoints check the user's role on the server.
