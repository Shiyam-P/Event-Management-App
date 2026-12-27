# EventHub — Event Management Marketplace

EventHub connects customers planning events with verified vendors (catering, decoration, photography, venues, sound & lighting, transport). A platform coordinator runs each event: invites vendors, reviews their quotations and shares the best ones with the customer, who accepts, pays and tracks delivery.

| Layer    | Stack                                                                     |
| -------- | ------------------------------------------------------------------------- |
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS               |
| Backend  | Node.js, Express 5, TypeScript, Zod validation                            |
| Database | PostgreSQL with Prisma ORM                                                |
| Auth     | JWT access token + rotating refresh token, both in httpOnly cookies       |

## Getting started

Prerequisites: Node.js 20+ and PostgreSQL 14+ running locally.

1. **Install dependencies**

   ```bash
   npm run setup
   ```

2. **Configure the API** — copy the example env file and fill in your database password:

   ```bash
   cp backend/.env.example backend/.env
   ```

   - `DATABASE_URL` — replace `YOUR_POSTGRES_PASSWORD` with your PostgreSQL password. Create the database first (`createdb eventhub`, or `CREATE DATABASE eventhub;` in psql).
   - `JWT_ACCESS_SECRET` — any random string of 32+ characters, e.g. `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.

3. **Create the schema and demo data**

   ```bash
   npm run db:migrate
   npm run db:seed
   ```

4. **Run both apps** (two terminals):

   ```bash
   npm run dev:api   # http://localhost:4000
   npm run dev:web   # http://localhost:3000
   ```

   Open http://localhost:3000. The frontend proxies `/api/*` and `/uploads/*` to the API, so the browser only ever talks to one origin. If the API runs elsewhere, set `BACKEND_URL` for the frontend.

### Demo accounts

All seeded accounts use the password **`Password@123`**. The login page has one-click buttons for the first four.

| Role        | Email                        | Notes                                    |
| ----------- | ---------------------------- | ---------------------------------------- |
| Customer    | `customer@eventhub.dev`      | Aisha Kapoor, has sample events          |
| Vendor      | `saffron@eventhub.dev`       | Saffron & Hearth Catering (approved)     |
| Coordinator | `coordinator@eventhub.dev`   | Priya Sharma                             |
| Admin       | `admin@eventhub.dev`         |                                          |

Also seeded: `customer2@`, `coordinator2@`, more approved vendors (`marigold@`, `aurelia@`, `lantern@`, `resonance@`, `swiftmove@`) and `pending@eventhub.dev`, a vendor awaiting verification.

## How the marketplace works

1. **Customer** creates an event and adds the services they need (one service request per category, with budget and requirements, optionally naming a preferred vendor).
2. On submit, the event is **automatically assigned** to the coordinator with the lightest active workload. Admins can reassign it at any time.
3. **Coordinator** sees matching vendors — filtered by category, city, capacity and date availability — and invites up to 10 per request.
4. **Vendor** reviews the brief and submits an itemized quotation (optionally starting from one of their packages), or declines. Quotations can be saved as drafts, revised (versioned) or withdrawn.
5. **Coordinator** shares selected quotations with the customer.
6. **Customer** compares the shared quotations (price breakdown, scope, inclusions, terms) and accepts one. This creates a booking and closes the competing quotes.
7. **Customer pays** the advance (or full amount). The booking is confirmed only when the payment succeeds. Contact details stay masked until then.
8. **Vendor** posts delivery updates and moves the booking to *In progress* and then *Completed*. The coordinator can add notes too.
9. **Customer** pays any balance and reviews the vendor. The vendor's rating updates automatically.

Customers can cancel bookings before the service date (refunds go to the admin for approval). Any participant can report an issue, and admins work through the reports queue.

### Payments

Payments go through a provider interface (`backend/src/modules/payments/payment.provider.ts`). The built-in **sandbox** provider simulates a hosted checkout: on the checkout page you can pay successfully or simulate a decline, bank timeout, network failure, gateway error or pending confirmation. Payments are idempotent, so retrying never double-charges, and a pending payment can be re-verified instead of paid again. To go live, implement the same interface for Razorpay, Stripe, etc. and add it to `PAYMENT_PROVIDER`.

### Password reset

No email provider is configured. The reset link is printed in the API log, and in development the forgot-password page also shows it directly.

## Project structure

```
backend/
  prisma/            schema.prisma, migrations, seed.ts
  scripts/e2e.ts     end-to-end API test across all four roles
  src/
    config/          environment validation (Zod)
    middleware/      auth (JWT cookie + role guards), errors, rate limits
    modules/         auth, users, catalog, events, coordinator, vendor,
                     quotations, bookings, payments, engagement
                     (messages, notifications, wishlist, reports), admin
    services/        notifications, conversations, event-status derivation,
                     access checks, audit log, platform settings
frontend/
  src/app/
    (public)/        landing page, vendor directory and profiles, legal
    (auth)/          login, register, password reset
    (app)/           customer, vendor, coordinator and admin workspaces,
                     plus shared messages, notifications and profile
  src/components/
    ui/              design-system primitives (buttons, fields, modals, tables…)
    layout/          app shell, navigation
    domain/          feature components (quotation form, booking timeline…)
  src/lib/           API client, auth context, hooks, formatting
```

## Security notes

- Passwords hashed with bcrypt. Sessions use short-lived access tokens plus refresh tokens that rotate on every use and can be revoked per device from the profile page.
- Role-based authorization on every route, and ownership checks on every resource (a vendor only sees their own invitations, quotations and bookings).
- Zod validates every request body and query. Rate limits apply to auth, payments, messages and reports.
- Personal contact details are masked until a booking is confirmed. Vendors never see the customer's failed payment attempts. When an admin reveals contact details, the action is written to the audit log.
- Uploads are restricted by type and size. Security headers are set on both apps.

## Scripts

Run from the repository root:

| Command              | What it does                                          |
| -------------------- | ----------------------------------------------------- |
| `npm run setup`      | Install backend and frontend dependencies             |
| `npm run db:migrate` | Apply Prisma migrations                               |
| `npm run db:seed`    | Load categories, demo users, vendors and sample data  |
| `npm run dev:api`    | Start the API with live reload                        |
| `npm run dev:web`    | Start the Next.js dev server                          |
| `npm run build`      | Production build of both apps                         |
| `npm run start:api` / `start:web` | Run the production builds                |
| `npm run typecheck`  | TypeScript check of both apps                         |
| `npm run lint`       | ESLint for the frontend                               |
| `npm run test:e2e`   | Full lifecycle API test (needs the API running on a seeded database) |

For schema changes during development, use `npm --prefix backend run db:migrate` (`prisma migrate dev`).
Staging branch test
