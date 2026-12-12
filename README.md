# Mukleinifi — Hotspot Billing & Management

**An Uganda-first open source, multi-tenant SaaS platform for managing MikroTik Wi-Fi hotspots.**  
Developed by **Muklein Digital Labs** — *Ideas into digital products.*

> **Status:** Active development. The capabilities below describe the intended project scope; they are not a claim that every feature is implemented or production-ready.

## What is Mukleinifi?

Mukleinifi is being built to help hotspot operators manage Wi-Fi businesses from one platform.

### Intended users
- Hotspot and Wi-Fi business operators
- Tenant administrators and cashiers
- Network technicians
- Wi-Fi customers using captive portals

### Planned capabilities
- Multi-tenant operator and staff management
- MikroTik router registration and management
- Internet packages and voucher generation
- RouterOS API integration and optional FreeRADIUS authentication
- Customer sessions and usage visibility
- Mobile-money and manual payment workflows, subject to provider integration
- Revenue reporting, analytics, notifications and audit logs
- Captive portals, access controls and tenant isolation

**First development milestone:** voucher generation and reliable MikroTik integration.

## Proposed technology
The proposed stack is React/Next.js, Node.js/NestJS, PostgreSQL/Prisma, Redis/BullMQ, MikroTik RouterOS API, optional FreeRADIUS and Docker. Consult the actual source code and issues for the implemented stack; these choices may evolve.

## Suggested repository layout
```text
apps/web/       # Operator dashboard
apps/api/       # Backend API
apps/worker/    # Background jobs
apps/portal/    # Customer captive portal
packages/       # Shared code, database and integrations
docs/           # Architecture and user documentation
infra/          # Local and deployment infrastructure
```
Only treat directories present in the repository as implemented.

## Getting started
Follow the setup instructions in each application/package README. If an `.env.example` is provided, copy it to the appropriate local environment file and replace placeholders with local development values. Install dependencies using the package manager and lockfile present in the repository, then follow the documented database migration and run commands.

**Never commit real `.env` files, API tokens, router passwords, database credentials, payment secrets, private keys or customer data.**

## Contributing
Contributions are welcome from developers, designers, testers and documentation writers. Read [CONTRIBUTING.md](CONTRIBUTING.md), check existing issues, work on a feature branch and submit a pull request for review. Direct repository access is granted by maintainers to trusted collaborators.

## Community and security
Read [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) and [SECURITY.md](SECURITY.md). Do not publish vulnerabilities, credentials or private customer/network information in public issues.

## Licence
Mukleinifi is released under the [MIT Licence](LICENSE).

Copyright (c) 2026 Muklein Digital Labs.

The MIT Licence permits reuse, modification, distribution, sublicensing and sale, provided the copyright and licence notice are retained. Contributions are not automatically transferred exclusively to Muklein Digital Labs; they remain subject to the licence and applicable contributor terms.

**Muklein Digital Labs** — *Ideas into digital products.*
