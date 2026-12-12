# Contributing to Mukleinifi

Thank you for helping improve Mukleinifi, an open-source hotspot billing and management platform by Muklein Digital Labs. Contributions are welcome in development, MikroTik/RouterOS integration, networking, UI/UX, testing, documentation and accessibility.

## Before starting
- Read the README and Code of Conduct.
- Search issues and pull requests to avoid duplicate work.
- Discuss major features or architecture changes in an issue first.
- Do not take over an issue already assigned to someone else without coordinating.

## Direct repository access
Maintainers grant direct access to trusted collaborators. Contributors with **Write** permission may push branches and open pull requests. Use your own GitHub account; never share passwords or personal access tokens. Do not push directly to `main`. If you do not have access, contact a maintainer.

## Workflow
1. Update your local copy of the repository.
2. Create a focused branch from the latest `main`.
3. Make a logically grouped change.
4. Add/update tests and documentation where appropriate.
5. Run relevant checks and record the results.
6. Push your branch and open a pull request against `main`.
7. Respond constructively to review feedback.

Suggested branch names: `feature/voucher-generation`, `fix/routeros-timeout`, `docs/local-setup`, `test/package-validation`.

Suggested commit prefixes: `feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`.

## Pull request checklist
- [ ] The change has a clear purpose and scope.
- [ ] Relevant tests pass, or limitations are explained.
- [ ] Documentation/examples are updated where needed.
- [ ] No secrets, credentials, customer data or sensitive router details are included.
- [ ] Database changes include appropriate migrations and notes.
- [ ] Tenant isolation and server-side authorization are preserved.
- [ ] Error handling does not expose passwords, tokens or sensitive network details.
- [ ] Breaking changes are explained.

## Engineering and security expectations
Follow existing conventions. Validate input at system boundaries. Enforce authorization on the server, not only in the UI. Keep tenant-scoped data isolated. Avoid logging passwords, tokens or sensitive customer information. Use lab devices, synthetic data and payment sandbox credentials when testing integrations. Never commit router exports, production credentials or customer records.

## Review and recognition
Maintainers review contributions for correctness, security, maintainability and fit with project direction. Only maintainers should merge into protected `main`. Contributors may be acknowledged in release notes or project documentation.

Participation is voluntary and unpaid unless a separate written agreement says otherwise. Contribution does not by itself create employment, partnership, project ownership or entitlement to payment.

## Licence and rights
By submitting a contribution, you confirm you have the right to submit it and understand it will be distributed under this repository's MIT Licence. The MIT Licence does not require contributors to transfer copyright ownership to Muklein Digital Labs. Any separate assignment or contributor agreement would need to be presented separately and expressly agreed to.
