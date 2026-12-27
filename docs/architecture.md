# STTS architecture

STTS is a modular monolith. Next.js renders the React interfaces and executes server-only route handlers. Drizzle provides typed PostgreSQL access and interactive transactions. There is no browser-direct database connection.

## Domain flow

1. **Network and search:** stations, routes and ordered stops are public operational data. Search selects dated, non-cancelled trips, validates forward stop order, active effective-dated fares and remaining capacity.
2. **Reservation:** the booking route locks the trip row, rechecks vehicle status/capacity, creates a pending booking and traveller records, and increments reserved seats atomically. Expired pending bookings are locked, marked expired and release capacity.
3. **Payment:** only the backend reads the authoritative total and Paystack secret. Verification and webhooks converge on the same idempotent settlement service.
4. **Issue:** settlement locks payment, booking and trip; validates NGN and exact kobo; checks capacity; creates one ticket per traveller only when none exist; moves reserved seats to sold seats; confirms booking/payment.
5. **Inspection:** the scanner sends a raw token over HTTPS. A hash lookup and `FOR UPDATE` row lock precede state checks. A conditional active-to-used update plus validation log commits as one decision.
6. **Reports:** SQL CTEs aggregate successful payments attached to confirmed bookings. Ticket counts are pre-aggregated per booking so multi-ticket bookings do not multiply revenue.

## Security boundaries

- Opaque cookie tokens are SHA-256 hashed in the session table.
- Role and ownership checks run on the server even when a route is hidden in navigation.
- Zod validates external payloads; unique constraints and foreign keys provide a second integrity boundary.
- Raw QR tokens are not logged or stored. Administrative resources use explicit safe column allowlists.
- Same-origin mutation middleware, secure production cookies and security headers reduce browser attack surface.
- Paystack signature verification uses the raw request body and constant-time comparison.

## Runtime separation

`app/api` contains transport adapters; `lib/journey.ts`, `lib/booking.ts`, `lib/rules.ts`, `lib/ticket.ts` and `lib/reports.ts` contain domain logic. Shared React components consume typed API DTOs. This preserves testable fare/capacity/state rules without introducing microservices or another database.
