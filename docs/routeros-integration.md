# MikroTik RouterOS integration notes

This note records the integration interfaces documented by MikroTik and how they map to Mukleinifi. Source pages were reviewed on 13 December 2026.

## Supported connection paths

| Path | RouterOS service | Transport | Mukleinifi use |
| --- | --- | --- | --- |
| RouterOS REST API | `www-ssl` / `rest-secure` | HTTPS, normally TCP 443 | Preferred for a NestJS HTTP client and JSON endpoints |
| Native RouterOS API | `api-ssl` | TLS, normally TCP 8729 | Alternative when using a RouterOS API client/library |
| Plain REST / API | `www` / `api` | HTTP / TCP 80 or 8728 | Do not use for production credentials |

The manual says REST wraps RouterOS API commands. REST `GET` reads records, `PUT` adds, `PATCH` changes, `DELETE` removes, and `POST` runs commands. A `GET /rest/system/resource` can provide board, CPU, memory and uptime information. REST response values are strings, including numeric and boolean values, so the integration must parse them before storing metrics. REST calls run as the authenticated RouterOS user and inherit that user's permissions.

REST first appeared in RouterOS 7.1. REST over HTTPS uses the router's `www-ssl` service. RouterOS documents that API-SSL needs a configured certificate; without one, modern TLS clients can fail the handshake. The client must validate the router certificate. Do not disable certificate checks to make self-signed certificates work; provision a trusted CA/certificate or use a trusted tunnel.

## Access and security

- Prefer WireGuard for remote reachability and keep router management services off the public internet.
- Enable only the TLS management service needed, limit it with firewall/service source restrictions, and use a dedicated least-privilege account.
- Keep API passwords and RADIUS shared secrets out of browser local storage, logs, seed data and ordinary router metadata.
- Any integration endpoint accepting a router address must be authenticated and tenant-scoped, restrict target addresses to registered routers, and defend against SSRF.
- Use operation-specific permissions: a read-only monitoring identity for status; separate write permissions for provisioning tasks. Avoid giving a routine integration user full administrator rights.
- Return sanitized connection errors to the UI. Never echo credentials or raw authorization headers.

## Subscriber, hotspot and PPPoE model

RouterOS HotSpot can authenticate locally or through RADIUS, enforce time/data/rate limits, and report session accounting. RADIUS replies can include `Session-Timeout` and MikroTik rate limits. Mukleinifi should use RADIUS as the source of truth for subscriber credentials, service plans, session starts/stops, and usage accounting when deploying at scale. Local `/ip/hotspot/user` writes can be a smaller-router fallback, but should be an explicit mode with idempotent create/update/disable behavior.

For PPP/PPPoE, RouterOS can query RADIUS for users not found in its local secret list, apply returned addresses/rate limits/profiles, and send accounting/interim updates. RouterOS's `ppp` RADIUS service covers PPPoE and other PPP services. This maps to Mukleinifi subscribers and plans without keeping PPP passwords in frontend state.

RADIUS deployments need a matching NAS client entry and shared secret for each router (or a deliberately managed group), the MikroTik vendor dictionary for vendor-specific attributes, and firewall access from the router to the RADIUS server. Store shared secrets in server-side secret storage, never in public client configuration.

## Recommended delivery sequence

1. Establish WireGuard/VPN reachability and validate TLS certificates.
2. Implement a backend-only RouterOS REST client with strict host/port allowlisting, timeouts, response-size limits and tenant authorization.
3. Add authenticated, read-only discovery: identity, RouterOS version, board, uptime, CPU/memory, interfaces, HotSpot/PPP services, active users and counters. Normalize REST's string values and show the data source and last-sync time.
4. Add credential lifecycle backed by server-side encryption/secrets storage before enabling recurring jobs or writes. Never persist router credentials in the frontend store.
5. Implement subscriber lifecycle through RADIUS first (create/activate/suspend/plan change, disconnect/CoA where supported), then optionally local HotSpot/PPP fallback operations.
6. Add voucher lifecycle with stable idempotency keys and reconciliation. Mark a voucher synced only after RouterOS/RADIUS confirms the write; surface partial failures and retry safely.
7. Add audit records for every configuration change and require an explicit preview/confirmation for destructive or broad-impact operations.

## Current application status

The MikroTik setup flow now creates a router-specific command that an operator can paste into the RouterOS terminal. It downloads a RouterOS script over verified HTTPS, installs a five-minute outbound heartbeat, and writes the router's link status to its tenant-scoped Firestore record. The bearer token only permits writes to that router's heartbeat record; tenant users can read the record and revoke the token from the router card.

This handshake works for routers behind NAT and does not enable RouterOS management, change firewall rules, or transmit an API password. It confirms an outbound heartbeat. Direct RouterOS reads, subscriber provisioning and voucher writes still require a separately secured management path or RADIUS service. The existing TCP connectivity check still does not authenticate to RouterOS.

RouterOS device mode must allow both Fetch and Scheduler. Some modes disable one of these tools; changing device mode needs physical approval on the router and cannot be bypassed by the installer.

Before using the flow in production, deploy the updated root `firestore.rules` to the Firebase project and deploy the Vercel API function with the frontend. The default-deny rules will reject router heartbeats until the new router-link rules are published.

## Official MikroTik references

- [RouterOS REST API](https://manual.mikrotik.com/docs/developer-guides/rest-api/)
- [RouterOS API protocol](https://manual.mikrotik.com/docs/developer-guides/api/)
- [Securing your router](https://manual.mikrotik.com/docs/getting-started/securing-your-router/)
- [RADIUS](https://manual.mikrotik.com/docs/authentication-authorization-accounting/radius/)
- [HotSpot captive portal](https://manual.mikrotik.com/docs/authentication-authorization-accounting/hotspot-captive-portal/)
- [PPP AAA](https://manual.mikrotik.com/docs/authentication-authorization-accounting/ppp-aaa/)
- [WireGuard](https://manual.mikrotik.com/docs/virtual-private-networks/wireguard/)
- [RouterOS Fetch](https://manual.mikrotik.com/docs/cli-reference/tool/fetch/)
- [RouterOS Scheduler](https://manual.mikrotik.com/docs/system-information-and-utilities/scheduler/)
- [RouterOS Device Mode](https://manual.mikrotik.com/docs/system-information-and-utilities/device-mode/)
- [Firestore REST writes and server timestamps](https://cloud.google.com/firestore/docs/reference/rest/v1/Write)
