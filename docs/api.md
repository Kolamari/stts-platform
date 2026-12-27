# STTS API v1

Base path: `/api/v1`. Authenticate with the HTTP-only `stts_session` cookie returned by registration/login. JSON errors use stable codes and safe messages.

## Authentication

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/auth/register` | Public, rate limited | Passenger account and session |
| POST | `/auth/login` | Public, rate limited | Role account session |
| POST | `/auth/logout` | Session optional | Revoke current session |
| POST | `/auth/password-reset` | Public, rate limited | `mode: request` or `confirm` |
| GET/PATCH | `/auth/profile` | Any active role | Read/update own profile |

## Search and booking

- `GET /network`: public transport types, active stations and routes with ordered stops.
- `GET /trips/search?category=BUS&origin=<uuid>&destination=<uuid>&date=YYYY-MM-DD`: live bookable journey DTOs.
- `POST /fares/calculate`: server fare review for trip, origin, destination and quantity.
- `POST /bookings`: passenger only; body contains `tripId`, `originId`, `destinationId`, `travellers[{fullName}]`.
- `GET /bookings`: own records for passenger; wider read for admin/management.
- `GET /bookings/:id`: own booking detail, travellers, safe payments and safe tickets.
- `POST /bookings/:id/cancel`: owner pending cancellation; admin paid-cancellation review creates pending refunds.

## Payments and tickets

- `POST /payments/initialize`: passenger owns pending booking; returns Paystack `authorizationUrl` only after gateway success.
- `POST /payments/:id/verify`: owner/admin; `:id` may be payment UUID or Paystack reference.
- `POST /payments/webhook`: signature-only public gateway endpoint; raw HMAC verified and duplicate events suppressed.
- `GET /payments`: own payment history or authorised staff history.
- `GET /tickets`, `GET /tickets/:id`: ownership or authorised read.
- `GET /tickets/:id/qr`: active owner/admin SVG; `?format=json` supplies the owner scan payload for a compatible hardware scanner.

## Inspection

- `POST /validation/scan`: inspector/admin. Body: `{ "token": "STTS1...", "location": "Central Interchange" }`.
- `GET /validation/history`: inspector sees own history; admin/management sees authorised history.
- `GET /validation/statistics`: totals by verdict; inspectors are scoped to themselves.

## Reports and administration

- `GET /reports/dashboard?from=YYYY-MM-DD&to=YYYY-MM-DD&category=BUS`: admin/management aggregate DTO. Other report aliases use the same verified source.
- `GET /reports/export?format=pdf|xls|csv&from=...&to=...`: permitted report download.
- `GET/POST /admin/:resource`: admin list/create. List supports `page`, `pageSize`, `search`, `status`, `sort`, `direction`.
- `PATCH/DELETE /admin/:resource/:id`: allowlisted edit or deactivation. DELETE means deactivate, not erase financial history.

Read-only resources reject creation. Mutable resources validate role, capacity, route-stop order, effective dates, vehicle/category compatibility and schedule/trip overlaps as appropriate.
