# MikroTik RouterOS + FreeRADIUS 3.x VPS Configuration Guide

## 1. WireGuard Tunnel (Recommended Network Path)

Connect each MikroTik router to the VPS over WireGuard (`10.24.0.0/16`) so RADIUS UDP `1812/1813/3799` and RouterOS REST management (`443` `www-ssl`) never travel unencrypted across the public internet.

## 2. MikroTik RADIUS Client & Incoming CoA (`UDP 3799`)

Run on your MikroTik RouterOS v7 terminal (replace `<VPS_WG_IP>` and `<PER_ROUTER_RADIUS_SECRET>`):

```routeros
/radius add service=hotspot,ppp address=<VPS_WG_IP> secret="<PER_ROUTER_RADIUS_SECRET>" \
  authentication-port=1812 accounting-port=1813 timeout=3000ms

/radius incoming set accept=yes port=3799
```

## 3. Enable RADIUS & Interim Accounting on the HotSpot Profile

```routeros
/ip hotspot profile set [find default=yes] \
  use-radius=yes \
  nas-port-type=wireless-802.11 \
  radius-accounting=yes \
  radius-interim-update=5m
```

Allow walled-garden HTTPS access to your Vercel portal and VPS API (`api.yourdomain.com`) so unauthenticated Wi-Fi customers can purchase vouchers via MarzPay before logging in:

```routeros
/ip hotspot walled-garden add dst-host=your-vercel-app.vercel.app action=allow
/ip hotspot walled-garden add dst-host=api.yourdomain.com action=allow
```

## 4. Register the Router in Mukleinifi

Add the router via **Devices -> MikroTik** (or `POST /api/v1/routers`) with its WireGuard IP (`wgIp`), per-router RADIUS secret, and CoA port `3799`. Mukleinifi encrypts the credentials with AES-256-GCM and populates the FreeRADIUS `nas` table automatically.

## 5. Verify Auth, Accounting & Disconnect (`radtest` / `radclient`)

On the VPS:

```bash
# Test Access-Accept / Access-Reject
radtest <VOUCHER_USERNAME> <VOUCHER_PASSWORD> 127.0.0.1 0 "$RADIUS_SHARED_SECRET"

# Verify live accounting rows in PostgreSQL
sudo -u postgres psql -d mukleinifi -c "SELECT username, acctstarttime, acctstoptime, acctinputoctets, acctoutputoctets FROM radacct ORDER BY radacctid DESC LIMIT 10;"
```
