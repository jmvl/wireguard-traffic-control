# WireGuard Traffic Control

WireGuard Traffic Control is a Next.js dashboard for reading WireGuard bandwidth logs and turning them into a protected, browser-based traffic analysis view.

It was built for the `wg.accelior.com` WireGuard host, but the app is generic enough to run anywhere that can mount compatible WireGuard bandwidth log files.

## What It Shows

- Total download, upload, and combined traffic for the selected window
- Active client count and top client
- Last 24 hours, single-day, and custom date-range analysis
- Timeline chart modes: area, stacked bars, histogram, and line chart
- Per-client download/upload comparison
- Client detail table with formatted bandwidth totals
- WireGuard peer CRUD through wg-easy
- Hidden-by-default QR codes and explicit config downloads
- Auto-refresh every minute
- Basic Auth protection for the UI and API

## Tech Stack

- Next.js 14 App Router
- React 18 + TypeScript
- Tailwind CSS
- shadcn/ui-style primitives
- Recharts
- Framer Motion
- Lucide icons

## Project Structure

```text
.
├── app/
│   ├── api/bandwidth/route.ts  # Parses WireGuard bandwidth logs
│   ├── api/users/              # Proxies wg-easy peer management
│   ├── globals.css             # Tailwind/global styling
│   ├── layout.tsx              # App metadata/layout
│   └── page.tsx                # Dashboard UI and chart logic
├── components/
│   ├── theme-toggle.tsx
│   └── ui/                     # Small UI primitives
├── lib/utils.ts
├── middleware.ts               # Optional Basic Auth
├── Dockerfile                  # Production image
└── package.json
```

## Data Source

The API reads monthly CSV log files from:

```text
/var/log/wireguard/bandwidth-YYYY-MM.log
```

Expected CSV format:

```csv
unix_timestamp,datetime,public_key,client_name,rx_bytes,tx_bytes,rx_mb,tx_mb,total_mb
```

Example:

```csv
1759954165,2025-10-08 22:09:25,R49dHwwD10sShxVkpPeXPsP2Cu27lCFgoAbxFrj2YBQ=,JM MacBook Pro,23462368,353708940,22.38,337.32,359.70
```

If logs are unavailable, the API falls back to mock data so the UI remains usable in development.

## API

The dashboard fetches traffic data from `GET /api/bandwidth`.

Supported query parameters:

- `period=today` - last 24 hours
- `period=week` - last 7 days
- `period=month` - last 30 days
- `date=YYYY-MM-DD` - a single UTC day
- `from=YYYY-MM-DD&to=YYYY-MM-DD` - inclusive date range

User management routes proxy wg-easy server-side:

- `GET /api/users` - list WireGuard peers
- `POST /api/users` - create a peer from `{ name, expiredDate? }`
- `PATCH /api/users/:id` - update `{ name?, address?, expireDate?, enabled? }`
- `DELETE /api/users/:id` - delete a peer
- `GET /api/users/:id/qrcode.svg` - render a peer QR code
- `GET /api/users/:id/configuration` - download a peer `.conf`

These routes require `WG_EASY_API_URL` and `WG_EASY_API_PASSWORD`. If either is missing, the Users tab shows a disabled configuration state.

## Local Development

```bash
npm install
npm run dev
```

Open [http://localhost:3001](http://localhost:3001).

By default, Basic Auth is disabled unless both `DASHBOARD_USER` and `DASHBOARD_PASSWORD` are set.

## Environment Variables

```bash
DASHBOARD_USER=admin
DASHBOARD_PASSWORD=change-this-password
WG_EASY_API_URL=http://host.docker.internal:51821
WG_EASY_API_PASSWORD=wg-easy-admin-password
```

When both values are present, `middleware.ts` protects the web UI and API with HTTP Basic Auth.

`WG_EASY_API_PASSWORD` is the plaintext password that matches wg-easy's `PASSWORD_HASH`. It is used only by server-side route handlers and is never exposed to the browser.

For local development:

```bash
DASHBOARD_USER=admin \
DASHBOARD_PASSWORD=dev-password \
WG_EASY_API_URL=http://localhost:51821 \
WG_EASY_API_PASSWORD=wg-easy-admin-password \
npm run dev
```

## Production Build

```bash
npm run build
npm start
```

The app listens on port `3001`.

## Docker Deployment

Build:

```bash
docker build -t wireguard-dashboard .
```

Run:

```bash
docker run -d \
  --name wireguard-dashboard \
  -p 3001:3001 \
  --add-host host.docker.internal:host-gateway \
  -v /var/log/wireguard:/var/log/wireguard:ro \
  --env-file /root/wireguard-dashboard.env \
  --restart unless-stopped \
  wireguard-dashboard
```

Example env file:

```bash
DASHBOARD_USER=admin
DASHBOARD_PASSWORD=replace-with-a-long-random-password
WG_EASY_API_URL=http://host.docker.internal:51821
WG_EASY_API_PASSWORD=replace-with-the-wg-easy-admin-password
```

## Current Production Notes

Current deployment target:

```text
http://wg.accelior.com:3001
```

The container on port `3001` serves HTTP. If TLS is required, put the app behind nginx, Caddy, Cloudflare Tunnel, or another HTTPS reverse proxy.

## Validation

Useful checks before deployment:

```bash
npm run build
curl -i http://localhost:3001/
curl -u "$DASHBOARD_USER:$DASHBOARD_PASSWORD" \
  "http://localhost:3001/api/bandwidth?period=today"
curl -u "$DASHBOARD_USER:$DASHBOARD_PASSWORD" \
  "http://localhost:3001/api/users"
```

`npm run lint` is present in `package.json`, but this project currently does not include a committed ESLint config. Running it may open Next.js' interactive ESLint setup prompt.

## Security

- The traffic dashboard only reads bandwidth logs.
- The Users tab can create, update, disable, and delete WireGuard peers through wg-easy.
- Mount `/var/log/wireguard` read-only in production.
- Use a strong `DASHBOARD_PASSWORD`.
- Keep `WG_EASY_API_PASSWORD` server-side and out of client code.
- QR codes and config downloads are sensitive VPN credentials.
- Prefer HTTPS in front of Basic Auth when exposing the dashboard outside a trusted network.

## License

MIT
