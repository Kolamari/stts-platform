# Deployment

## Render integrated service

1. Provision PostgreSQL and a Node web service. Use the same region/private connection where available.
2. Apply `render.yaml` or set build `npm ci && npm run build`, start `npm run start`, health `/api/health`.
3. Set `DATABASE_URL`, independent `AUTH_SECRET` and `QR_SIGNING_SECRET`, `PAYSTACK_SECRET_KEY`, and `NODE_ENV=production`.
4. Run the reviewed Drizzle migration/schema step before serving the corresponding application version.
5. Visit `/api/health`, register a test passenger, and use Paystack test mode for a controlled end-to-end check.
6. Set Paystack webhook to `https://<service>.onrender.com/api/v1/payments/webhook`.

## Netlify with Render PostgreSQL

Deploy the integrated Next.js application using `netlify.toml` and `@netlify/plugin-nextjs`. Set Node 22 and all server variables in Netlify's environment UI. `DATABASE_URL` points to Render PostgreSQL. The Next runtime serves both pages and `/api/v1`; a static SPA redirect is neither required nor appropriate.

Configure Paystack webhook to the Netlify site domain. Ensure its serverless runtime has outbound access to both PostgreSQL and `api.paystack.co`. For long-lived connection pooling and conventional Node operation, Render's integrated web service is recommended.

## Production checklist

- HTTPS only; secure cookies are enabled automatically in production.
- Unique random secrets in secret manager, never Git or public environment names.
- Paystack test verification completed before live keys.
- Database allowlist/SSL and backups verified for the actual plan.
- Schema migration reviewed and backward compatibility considered.
- Rate limiting reviewed if scaling beyond one instance.
- Email delivery added if production self-service password reset links are required.
- Camera scanner tested on target inspector devices over HTTPS.
- Render free-service sleeping and resource limitations understood; do not assume availability or retention.
