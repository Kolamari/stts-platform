# STTS database

The PostgreSQL schema is declared in `src/db/schema.ts` and applied with Drizzle Kit.

## Entities

- Identity: `users`, `passenger_profiles`, `staff_profiles`, `sessions`, `password_resets`.
- Network: `transport_types`, `vehicles`, `stations`, `routes`, `route_stops`.
- Planning: `schedules`, `trips`, `fare_rules`.
- Sales: `bookings`, `booking_passengers`, `tickets`, `payments`, `refunds`.
- Assurance: `ticket_validations`, `audit_logs`, `webhook_events`, `system_settings`.

UUID primary keys, foreign keys, unique references, token/session hashes, role/date/ticket indexes, decimal monetary columns and timezone-aware timestamps are used. Route stops have unique `(route_id, sequence)` and `(route_id, station_id)` constraints. Trips have unique `(schedule_id, travel_date)`. A booking passenger has at most one ticket.

## Historical integrity

`bookings.total_amount` and `tickets.fare` are snapshots. Future fare-rule edits do not rewrite issued ticket fares. Historical bookings, payments and validations are deactivated or state-transitioned rather than casually deleted. Ticket QR hashes are unique and raw tokens are not stored.

## Concurrency

- Pending booking creation uses `SELECT … FOR UPDATE` on the trip before changing reserved seats.
- Expiry uses a booking row lock and a greatest-at-zero release.
- Payment settlement locks payment, booking and trip, then checks whether tickets already exist.
- QR inspection locks the ticket and conditionally updates only an unused active row.

For a high-volume production rollout, add a partial unique index for successful validations and database-level nonnegative check constraints in a reviewed migration. The current transaction and conditional update prevent duplicate acceptance; the index would provide defence in depth.

## Backup and migration

Use versioned generated SQL for controlled production changes, back up before destructive migrations, and test restoration. Render database retention and backup capability depend on the selected plan; do not assume free-tier durability.
