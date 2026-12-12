# Mukleinifi repository administrator setup

## Repository identity
Repository: `mukleinifi`  
Description: `Uganda-first, open-source MikroTik hotspot billing and management platform.`  
Suggested topics: `mikrotik`, `hotspot`, `billing`, `routeros`, `freeradius`, `saas`.

## Visibility and licence
This repository is already public. Ensure the MIT `LICENSE` file is in the repository root.

Before publishing any previously private repository, inspect all branches, tags, releases, Git history, issues and uploaded files for secrets or confidential information. Rotate any credential that was ever committed or exposed.

## Direct contributor access
1. Open **Settings → Collaborators and teams**.
2. Choose **Add people** and search for the exact GitHub username.
3. Grant **Write** only to trusted contributors who need to push branches and open pull requests.
4. Keep **Admin** limited to the owner and a very small number of trusted maintainers.
5. Remove access when it is no longer needed.

Public visibility already lets anyone view and fork the code. Direct Write access is for trusted collaborators, not every community member.

## Protect `main`
In **Settings → Rules → Rulesets** (or branch protection rules):
- Require pull requests before merging.
- Require at least one approval where team size permits.
- Require conversation resolution.
- Require status checks once CI exists.
- Block force pushes and branch deletion.
- Restrict direct pushes to `main`; allow only an intentional emergency-maintainer bypass.

Do not require checks that have not yet been configured.

## Enable collaboration
Enable Issues and Discussions if maintainers will actively use them. Add labels such as `bug`, `enhancement`, `documentation`, `good first issue`, `help wanted` and `security`.

## Pre-publication checklist
- [ ] Scan current files and complete Git history for secrets.
- [ ] Remove customer data, router exports and production database dumps.
- [ ] Rotate credentials ever committed or exposed.
- [ ] Check third-party assets and dependencies for licence compatibility.
- [ ] Ensure README distinguishes implemented features from planned features.
- [ ] Confirm MIT is intended for all code being published.
- [ ] Add a verified private contact route for security reports.
- [ ] Review existing `.env.example`; it must contain placeholders only.
