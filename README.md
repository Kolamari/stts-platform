# Smart Transport Ticketing System (STTS)

A production-oriented, database-driven metropolitan bus and train ticketing platform for passengers, ticket inspectors, operators, administrators and management. STTS connects journey search, effective-dated fares, temporary capacity reservations, Paystack payment verification, individual digital QR tickets, online-only inspection, operations, administration, audit records and executive reporting.

> **Runtime note:** this repository is implemented as an integrated **Next.js App Router + React + TypeScript + Tailwind CSS** application with **Drizzle ORM and PostgreSQL**. Server route handlers expose the requested `/api/v1` REST API. It does not contain a separate Vite/Express/Prisma application; the documentation below describes only functionality that actually exists in this source tree.

## Key features

### Passenger
- Validated registration, login/logout, HTTP-only sessions and password reset.
- Profile and optional password management.
- Bus/train search by origin, destination and travel date.
- Ordered route-stop matching, per-stop departure/arrival times and live capacity.
- Server-selected active fare rules; NGN totals calculated without trusting browser amounts.
- One to ten named travellers per booking, with an individual ticket per traveller.
- Fifteen-minute default temporary reservations (admin-configurable), expiry and capacity release.
- Server-owned Paystack initialization, return verification and signed webhook processing.
- Upcoming, active and previous tickets; printable ticket presentation and owner-only QR access.
- Booking and payment history with pending reservation cancellation/payment recovery.

### Inspector
- Role-restricted dashboard, inspection totals and chronological history.
- `html5-qrcode` camera scanner plus manual/USB keyboard-scanner input.
- Online backend verdicts: `VALID`, `INVALID`, `ALREADY_USED`, `EXPIRED`, `UNPAID`, `CANCELLED` and `REFUNDED`.
- Passenger and journey details associated with an authentic ticket.
- Row-locked, single-use updates: two simultaneous scans cannot both succeed.
- Network/server failure is **VERIFICATION UNAVAILABLE — do not accept**, never offline acceptance.

### Operator
- Only vehicles explicitly assigned to the signed-in operator.
- Future dated trips using those vehicles, route/vehicle details, sold/reserved/available seats and statuses.
- No administrative or unauthorised passenger record access.

### Administrator
- Live dashboard and reports.
- Searchable, filterable, sortable and paginated modules for passengers, staff, inspectors, operators, management accounts, transport types, vehicles, stations, routes, route stops, schedules, trips, fares, bookings, tickets, payments, refunds, validations, audit logs and settings.
- Staff creation, role assignment and account suspension/deactivation.
- Ordered route builder, recurring operating days, dated trip generation and effective-dated segment fares.
- Vehicle/category checks, recurring schedule and dated-trip overlap checks.
- Cancellation/deactivation workflows with historical record preservation and audit events.
- Sensitive reads exclude password hashes, raw QR tokens, QR hashes/nonces and Paystack access codes.

### Management
- Read-only executive dashboard with date and transport filters.
- Successful-payment revenue, ticket sales, bus-versus-train comparison, route performance, passenger statistics, payment outcomes (including failures) and QR verdicts.
- Recharts visualisations and NGN formatting; no hardcoded dashboard figures.
- PDF, Excel SpreadsheetML and CSV route-performance exports with generation time, range and filters.

## Technology stack

| Layer | Actual technology |
|---|---|
| UI | React 19, TypeScript, Next.js 16 App Router, Tailwind CSS 4 |
| Forms and validation | React Hook Form, Zod, Hook Form resolvers |
| API | Next.js Node route handlers under `/api/v1` |
| Database | PostgreSQL, Drizzle ORM, `pg` connection pool |
| Authentication | Opaque random sessions in PostgreSQL, secure HTTP-only cookies |
| Password hashing | bcrypt via `bcryptjs`, cost factor 12 |
| Payment | Official Paystack HTTPS transaction initialize/verify APIs and HMAC-SHA512 webhooks |
| QR | `qrcode`, Node crypto random nonces, HMAC signatures and SHA-256 token hashes |
| Scanning | `html5-qrcode` |
| Charts | Recharts |
| Tests | Vitest (23 executable domain/QR/export tests) |
| Deployment | Netlify Next.js runtime or Render Node service; Render PostgreSQL |

## System architecture

```mermaid
flowchart LR
  P[Passenger browser] --> R[React / Next.js UI]
  I[Inspector camera] --> R
  S[Staff browser] --> R
  R -->|HTTP-only session + /api/v1| A[Next.js server route handlers]
  A --> AUTH[Authentication, RBAC, validation and audit]
  A --> DOMAIN[Fare, capacity, booking, ticket and validation services]
  A --> D[Drizzle ORM]
  D --> DB[(PostgreSQL)]
  A -->|initialize / verify HTTPS| PS[Paystack]
  PS -->|HMAC-signed webhook| A
  A -->|verified NGN amount| ISSUE[Idempotent ticket issue]
  ISSUE --> DB
  I -->|raw scanned token| A
  A -->|hash lookup + row lock| DB
  A --> M[Aggregated reports / PDF / Excel]
```

The browser selects a journey, but PostgreSQL and server services own fare, capacity and payment decisions. Paystack never receives an amount from browser payment-confirmation code. Ticket issue occurs only in the verified settlement transaction.

## Project structure

```text
src/
  app/                    Public pages and role-based portals
    api/v1/               REST route handlers
    app/                  Passenger portal
    inspector/            Inspector console
    operator/             Operator console
    admin/                Administrator modules
    management/           Read-only executive reporting
  components/             Design system, shells and workflow components
  db/
    schema.ts             Normalized Drizzle/PostgreSQL tables and indexes
    seed.ts               Idempotent demonstration seed
  lib/                    Auth, fares, bookings, payments, QR, reports and rules
  types/                  Shared API/UI contracts
tests/                    Executable Vitest suites
drizzle/                  Generated SQL migrations (when generated)
docs/                     Architecture, database, API and deployment detail
public/images/            STTS editorial transport media
netlify.toml              Netlify Next.js configuration
render.yaml               Render service blueprint
```

## Prerequisites

- Node.js 22 LTS recommended (Node 20.9+ is the minimum supported by the installed Next.js major).
- npm 10+.
- PostgreSQL 14+ (local or Render PostgreSQL).
- Git.
- A Paystack developer account and test keys for real payment initialization/verification. The application does not simulate payment success when keys are absent.

## Installation

```bash
git clone <your-repository-url> stts
cd stts
npm install
cp .env.example .env
```

This is a single npm project, not a workspace with separate frontend/backend installs.

## Environment configuration

Create `.env` in the project root. Never commit it.

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `AUTH_SECRET` | Production | Secret reserved for authentication-related signing |
| `QR_SIGNING_SECRET` | Production | HMAC secret used to reconstruct owner-only QR payloads |
| `PAYSTACK_SECRET_KEY` | For payments | Server-only Paystack secret; never exposed to the browser |
| `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` | Optional | Public key for a future inline checkout variant; redirect checkout does not require it |
| `NODE_ENV` | Runtime | `development`, `test` or `production` |

No secret is hardcoded. QR development uses an explicitly documented local fallback; production startup of QR operations requires `QR_SIGNING_SECRET` or `AUTH_SECRET`.

## Database setup

Create a local database, then set its URL:

```bash
createdb stts
# Example only; use your own credentials in .env
# DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/stts

npx drizzle-kit push --config drizzle.config.json
NODE_OPTIONS="--conditions=react-server" npx tsx src/db/seed.ts
```

`drizzle-kit push` applies the current schema directly. For versioned SQL migration files, use `npx drizzle-kit generate --config drizzle.config.json`, review the SQL, and apply them with your deployment migration process. The seed is idempotent: it exits without duplication when user records already exist.

### Demonstration credentials

All seeded sample accounts use **`SttsDemo!2026`**. These are demonstration identities, not real people or payment accounts.

| Role | Email |
|---|---|
| Passenger | `passenger@stts.demo` |
| Inspector | `inspector1@stts.demo` |
| Operator | `operator1@stts.demo` |
| Administrator | `admin@stts.demo` |
| Management | `management@stts.demo` |

Additional seeded accounts include a second administrator, second management user, five inspectors, five operators and thirty passengers. The seed creates 10 stations, 8 routes, 8 vehicles (5 buses and 3 trains), 12 schedules, dated future trips, full segment fare coverage, illustrative bookings/payments/tickets and inspection records. `SEED_SAMPLE` payments are clearly identified and are not described as Paystack transactions.

## Running locally

```bash
npm run dev
```

Open `http://localhost:3000`. The API health check is `GET /api/health`. Production verification:

```bash
npx next typegen
npm exec tsc -- --noEmit
npm run build
npm run start
```

## User roles and permissions

| Capability | Passenger | Inspector | Operator | Admin | Management |
|---|:---:|:---:|:---:|:---:|:---:|
| Own bookings/tickets/payments | Yes | No | No | Yes | Read reports |
| Online QR scan | No | Yes | No | Yes | Statistics only |
| Assigned fleet/trips | No | No | Assigned only | All | Aggregates |
| Network/staff administration | No | No | No | Yes | No |
| Financial/operational reports | Own history | Own inspections | Assigned operations | Yes | Read only |

Frontend route guards provide navigation UX. Every API repeats authentication, role and ownership checks.

## Paystack integration

1. Add a **test** `PAYSTACK_SECRET_KEY` to `.env`.
2. Create a pending booking through the passenger planner.
3. `POST /api/v1/payments/initialize` reads the booking total, converts NGN to kobo and calls `https://api.paystack.co/transaction/initialize` server-side.
4. The browser is sent to Paystack's returned `authorization_url`.
5. Paystack returns to `/payment/callback?reference=...`; the page calls the backend verify endpoint. Callback parameters alone are never trusted.
6. Configure a Paystack dashboard webhook to `https://YOUR_HOST/api/v1/payments/webhook`.
7. The webhook raw body is verified using HMAC-SHA512 and `x-paystack-signature`. Event keys are idempotency records.
8. Successful verification checks reference, exact kobo amount and `NGN` currency, locks the payment/booking/trip, confirms capacity and issues missing tickets once.

Without a secret key, initialization/verification returns `PAYMENT_NOT_CONFIGURED`; bookings remain unpaid and no tickets are issued. Use Paystack test cards only from Paystack's official documentation. Switch to live credentials and HTTPS only after testing and authority approval.

## QR generation and online verification

- Ticket issue generates a random 24-byte nonce and an HMAC-signed `STTS1.<ticket UUID>.<nonce>.<signature>` payload.
- PostgreSQL stores the SHA-256 token hash and nonce, not the raw token. The server HMAC secret is required to reconstruct the owner QR.
- QR payloads contain no passenger name, email, telephone or payment data.
- Inspectors submit the scanned token online. The backend hashes it and locks the matching ticket row.
- Payment, status, booking state, expiry, two-hour inspection window and previous successful validation are checked.
- The conditional `ACTIVE → USED` update and validation insert occur in one transaction. A concurrent loser receives `ALREADY_USED`.
- Unknown, unpaid, cancelled, refunded, expired and previously used tickets are rejected. No offline acceptance path exists.

## API documentation

The prefix is `/api/v1`. Successful JSON responses have `{ "success": true, "data": ... }`; failures have `{ "success": false, "error": { "code", "message" } }`.

Main groups:

- `/auth/register`, `/auth/login`, `/auth/logout`, `/auth/password-reset`, `/auth/profile`
- `/network`, `/trips/search`, `/fares/calculate`
- `/bookings`, `/bookings/:id`, `/bookings/:id/cancel`
- `/payments`, `/payments/initialize`, `/payments/:id/verify`, `/payments/webhook`
- `/tickets`, `/tickets/:id`, `/tickets/:id/qr`
- `/validation/scan`, `/validation/history`, `/validation/statistics`
- `/operator`
- `/reports/dashboard|revenue|tickets|routes|transport|validation|export`
- `/admin/:resource` and `/admin/:resource/:id`

Example journey search:

```http
GET /api/v1/trips/search?category=BUS&origin=<station-uuid>&destination=<station-uuid>&date=2026-08-20
Cookie: stts_session=<opaque-session>
```

Example booking request:

```json
{
  "tripId": "trip-uuid",
  "originId": "station-uuid",
  "destinationId": "station-uuid",
  "travellers": [{ "fullName": "Sample Passenger" }]
}
```

See [`docs/api.md`](docs/api.md) for roles and workflow examples.

## Testing

Run all implemented tests:

```bash
npx vitest run
```

At the time of writing, **3 test files and 23 tests pass locally**. They exercise NGN/kobo arithmetic, invalid amounts and quantities, capacity calculations, recurring overlap rules, ticket state transitions, duplicate/expired/unpaid/cancelled/refunded decisions, QR uniqueness/reconstruction/SVG output, and PDF/Excel file generation. These are domain and file-format tests; a live Paystack transaction and camera permission require external configuration and a physical/browser environment and are not claimed as automated integration successes.

## Deployment

### Render (recommended integrated deployment)

1. Create Render PostgreSQL and copy its external/internal connection string into `DATABASE_URL` as appropriate.
2. Create a Node web service from this repository. `render.yaml` supplies build/start defaults.
3. Build: `npm ci && npm run build`; start: `npm run start`; health check: `/api/health`.
4. Set `DATABASE_URL`, `QR_SIGNING_SECRET`, `AUTH_SECRET`, `PAYSTACK_SECRET_KEY`, and `NODE_ENV=production` in Render's secret environment settings.
5. Apply the Drizzle schema in a controlled release step before starting the new version.
6. Update the Paystack webhook URL to the Render domain.

### Netlify + Render PostgreSQL

Netlify can run the integrated Next.js application and its server route handlers using `@netlify/plugin-nextjs`. Use build `npm run build`, Node 22, and the same server environment variables in Netlify. Keep the PostgreSQL connection restricted and use SSL where required by Render. This is not a static Vite deployment; SPA `_redirects` must not be used to replace Next.js server rendering.

Render free services may sleep and hosting plans have plan-specific resource limits. Verify the selected plan's availability, database retention, backup and connection policies before production use. See [`docs/deployment.md`](docs/deployment.md).

## Troubleshooting

- **Database connection failure:** confirm `DATABASE_URL`, PostgreSQL status, database name, network allowlist and SSL requirements. Test `/api/health`.
- **Drizzle relation does not exist:** run `npx drizzle-kit push --config drizzle.config.json`; do not seed before schema creation.
- **Seed cannot resolve `server-only` or environment:** use the exact `NODE_OPTIONS="--conditions=react-server" npx tsx src/db/seed.ts` command; `.env` is loaded explicitly.
- **Login problems:** verify the demo password, account status and cookie settings. Production requires HTTPS for secure cookies. Repeated attempts are rate limited.
- **CORS/CSRF rejection:** use the same deployed origin for UI and `/api/v1`; cross-origin mutations are intentionally rejected.
- **Paystack initialization fails:** verify the secret key, test/live mode, email and network. The booking remains pending; no success is simulated.
- **Callback succeeds but no ticket:** inspect backend verification and amount/currency/reference matching. A callback alone is not proof.
- **Webhook signature errors:** use the Paystack secret key (not public key), preserve the raw request body and configure the exact webhook URL.
- **Camera permission issues:** use HTTPS or localhost, allow browser permission, select a supported camera, or use the manual/USB scanner field.
- **QR says verification unavailable:** restore network/API service and rescan. Do not accept the ticket.
- **Admin save overlap errors:** choose a non-overlapping vehicle schedule or a date on which the recurring schedule operates.
- **Deployment build errors:** run `npx next typegen`, `npm exec tsc -- --noEmit` and `npm run build` locally with the same Node major.

## Security notes

Environment secrets stay server-side; password hashes and sensitive QR/payment columns are excluded from administrative responses. Sessions are opaque, hashed in PostgreSQL, expire after seven days and use HTTP-only/SameSite cookies (Secure in production). Mutations use same-origin checks, Zod validation, RBAC and ownership rules. Authentication/reset endpoints use per-instance rate limiting; a multi-instance deployment should add a shared rate-limit store. Paystack webhooks are signature checked and idempotent. Audit records identify actors and actions without storing raw QR tokens.

Password reset tokens expire after one hour and are single use. Local development displays a token because no mail provider is configured. Production responses remain generic; configure a trusted mail-delivery adapter before relying on remote self-service reset.

## Academic project information

**Project title:** Smart Transport Ticketing System (STTS).

This project is intended for academic demonstration of secure full-stack transport administration, electronic payment verification, relational database design, digital ticketing, concurrency control and role-based web application development. No student, institution, supervisor, department or academic session is asserted.

## License

MIT License; see [`LICENSE`](LICENSE). Demonstration identities and transactions are fictional sample data.
