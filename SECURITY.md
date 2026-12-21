# Security Policy

## Magic Eye ERP – Security Policy

Thank you for helping keep Magic Eye ERP and its users secure.

We take the security of Magic Eye ERP seriously. This document explains how to report security vulnerabilities and which versions and components are within the scope of our security review.

## 1. Supported Versions

Security updates are prioritized for:

- The latest published stable release of Magic Eye ERP (currently `6.0.1`).
- The currently maintained `main` development branch (preparing upcoming releases such as `7.0.0`).
- Dependencies and components actively maintained within the project.

Older releases may not receive security fixes. Users are encouraged to upgrade to the latest stable version whenever possible.

## 2. Reporting a Vulnerability

If you discover a potential security vulnerability, please report it responsibly.

**Please DO NOT:**
- Open a public GitHub issue describing an undisclosed vulnerability.
- Publish exploit code or proof-of-concept attacks before a fix is available.
- Disclose sensitive information about affected users or systems.
- Attempt to access, modify, or expose other users' data.

**How to report:**

1. Use GitHub's Private Vulnerability Reporting feature if it is enabled for this repository.
2. If private reporting is unavailable, contact the repository maintainer through their GitHub profile.
3. Provide sufficient technical details to reproduce and understand the vulnerability.

Please include:

- A clear description of the vulnerability.
- Affected component and version.
- Steps to reproduce the issue.
- Potential security impact.
- Proof of concept, screenshots, or logs when safe to share.

## 3. Security Scope

The following components are considered within the security scope:

### Desktop Application
- Electron application security.
- Secure IPC communication.
- Context isolation and sandbox configuration.
- Renderer process security.
- Application update mechanisms.
- Local file access and permissions.

### Backend
- API authentication and authorization.
- Fine-grained role-based access control (`shared/rolePolicy.json`) and branch-level data isolation.
- Double-entry accounting, financial ledger integrity, and transactional safeguards.
- Session and token management.
- Input validation and sanitization.
- API access control.
- Rate limiting and request handling.
- Protection against injection attacks.

### Database
- SQLite database security.
- SQL injection prevention.
- Database access permissions.
- Sensitive information storage.
- Backup and data integrity protection.

### Dependencies
- Third-party npm packages.
- Known vulnerabilities in dependencies.
- Outdated or vulnerable libraries.
- Build and distribution dependencies.

### Build and Distribution
- Electron packaging security.
- Application integrity.
- Environment variable handling.
- Secrets and credentials management.
- GitHub Actions and CI/CD security.

## 4. Security Best Practices

We aim to follow security best practices, including:

- Never committing passwords, API keys, tokens, or private credentials.
- Keeping dependencies updated.
- Using secure authentication and authorization mechanisms.
- Validating and sanitizing untrusted input.
- Protecting sensitive application data.
- Applying the principle of least privilege.
- Reviewing security-sensitive code changes.
- Running automated security checks where available.

## 5. Vulnerability Handling

Reported vulnerabilities will be reviewed and investigated by the project maintainer.

Depending on severity and impact, remediation may include:

- Security patches.
- Dependency updates.
- Configuration changes.
- Authentication or authorization improvements.
- Additional validation and security testing.

We will make reasonable efforts to acknowledge valid reports, investigate the issue, and coordinate responsible disclosure.

## 6. Security Updates

Security fixes and relevant announcements will be communicated through appropriate GitHub repository channels and release notes.

Users should install updates from trusted official project distribution channels.

## 7. Responsible Disclosure

We appreciate security researchers and contributors who responsibly report vulnerabilities and help improve the security of Magic Eye ERP.

Thank you for helping keep Magic Eye ERP secure.

---

**Project:** Magic Eye ERP  
**Repository:** https://github.com/abdelrhman-elmsawy/Magic-Eye-ERP  
**Maintainer:** Abdelrhman Elmsawy
