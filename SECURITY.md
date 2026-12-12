# Security Policy

Mukleinifi may interact with routers, customer sessions, payments and business data. Please report vulnerabilities responsibly.

## Reporting
**Do not post exploitable vulnerabilities in public issues, discussions or pull requests.** Use GitHub's private vulnerability reporting feature if enabled. Otherwise contact Muklein Digital Labs through a verified private contact channel listed on its official organisation profile.

Include a concise description, affected component/version, safe reproduction steps, potential impact and suggested mitigation if known. Do not include customer data, passwords, access tokens, private keys or unredacted router exports.

## Safe testing
- Test only systems you own or are explicitly authorised to assess.
- Do not access, modify, disrupt or extract another operator's data.
- Avoid denial-of-service and destructive testing against production.
- Give maintainers a reasonable opportunity to investigate and prepare a fix.

If a credential is exposed, revoke or rotate it immediately. Removing it from the latest commit does not make it safe; it may remain in Git history, forks, logs or caches.

During early development, security fixes are generally made against the latest maintained branch. Check release notes for any formal support policy.
