# Security Policy

## Supported Versions

Security fixes are applied to the current main branch.

Older snapshots and releases may contain known vulnerabilities
and should be upgraded before deployment.

## Reporting a Vulnerability

Please report suspected vulnerabilities privately to the
repository maintainers rather than posting exploit details
in a public issue.

Include:
- The affected route or component
- The potential impact
- Reproducible steps

Do not include real user data, API keys, session tokens,
or database credentials.

## Security Practices

- Keep .env.local and all secrets out of version control.
- Run npm audit after dependency changes.
- Review breaking-change notices before applying fixes.
- Never expose demo seed, test-email, or administrative
  mutation endpoints without authentication and authorization.
- Enforce user and account ownership inside server actions
  and route handlers.
- Client-side hiding is not authorization.
