# QualityLoop

QualityLoop is a manufacturing quality management platform connecting inspections, non-conformances, supplier assessments, and corrective and preventive actions (CAPA) across production sites.

## Technology
- React, TypeScript, Vite
- Node.js, Express, TypeScript
- MongoDB, Mongoose
- Zod 4 environment and request validation
- Bcrypt password hashing, JWT access tokens, rotating opaque refresh sessions
- Helmet, CORS, rate limiting, Pino structured logging
- Vitest, Supertest, Docker Compose, GitHub Actions

## Prerequisites
- Node.js 22+
- npm 10+
- Docker Desktop (optional)

## Local development
1. Copy .env.example to .env and set a unique JWT_ACCESS_SECRET with at least 32 characters.
2. Start MongoDB locally, or run docker compose up -d mongo.
3. Install dependencies with npm install.
4. Start the API and web application with npm run dev.

The web application is available at http://localhost:5174; the API is available at http://localhost:4100.

## Quality commands
- npm run typecheck
- npm test
- npm audit --omit=dev --audit-level=high
- npm run build
- npm run lint
- npm run format:check

## Identity and organization security
- Registration creates a user, an organization, and an owner membership.
- Access tokens are short-lived. Refresh tokens are opaque, stored only as SHA-256 hashes, and rotated on use.
- Refresh tokens are delivered through an HttpOnly cookie. The browser UI does not store refresh tokens in local storage.
- Every organization-scoped route resolves membership from the authenticated user and organization path. The path identifier is not trusted without a matching active membership.
- Roles: owner, admin, quality_manager, quality_engineer, inspector, production_supervisor.
- Quality records are scoped by organization ID, with organization-scoped unique indexes for business identifiers.
- Audit events are append-only.

## Quality workflow
1. Create facilities, suppliers, and products in the organization catalog.
2. Create an inspection plan with typed checkpoints and deterministic acceptance criteria.
3. Activate the plan. Activating a new version retires the previous active version for the same plan code.
4. Create an inspection against active organization-scoped references. The inspection stores a snapshot of the plan version and checkpoints.
5. Submit checkpoint values. The API evaluates the values against the stored snapshot; failed checks automatically create a non-conformance.
6. Move non-conformances through open, containment, investigation, CAPA, verification, and closed states.
7. Create a CAPA from a non-conformance in investigation. Complete corrective/preventive actions, enter effectiveness review, and close only with an effective result.

See [API documentation](docs/API.md) for the milestone overview and examples. For the current route-by-route inventory, permissions and lifecycle details, see [API reference](docs/api-reference.md). Security test evidence and remaining gaps are tracked in the [security and test coverage matrix](docs/security-test-matrix.md).

## Milestone delivery
- Milestone 1: TypeScript monorepo, React shell, Express API, MongoDB connection, security baseline, tests, Docker, and CI.
- Milestone 2: identity, organization isolation, RBAC, quality catalogs, versioned inspection plans, inspection evaluation, non-conformance lifecycle, CAPA workflow, and initial workspace UI.

## Security boundaries
- Production deployments must inject JWT_ACCESS_SECRET from a secret manager.
- Member additions currently require an existing QualityLoop user account; outbound email invitations are not implemented.
- File storage, electronic signatures, supplier portals, external ERP/MES integrations, and production analytics are not claimed as implemented.

- Milestone 3: Supplier quality scorecards with deterministic, versioned scoring snapshots based on submitted inspections and severity-weighted non-conformances.

### Supplier scorecard methodology
Scorecard version `supplier-quality-v1` combines first-pass inspection rate (70%) and normalized non-conformance burden (30%). Critical findings carry weight 5, major 3 and minor 1. A period with no submitted supplier inspections is not scored. Delivery, cost and external certification data are excluded because no connected source currently provides them. Scorecards are immutable period snapshots with audit events.


## Supplier corrective action requests — Milestone 4

- Track tenant-scoped supplier corrective action requests (SCARs) with supplier and optional supplier non-conformance links, priority, due date and unique organization reference.
- Capture supplier root cause, containment, corrective action and preventive action responses; record quality-team review decisions and effectiveness verification.
- Enforce draft → issued → response received → review → accepted → verified → closed transitions, with controlled revision requests and mandatory effective verification before closure.
- Evidence is represented by safe metadata references only; this milestone does not implement file uploads, external supplier portals, email delivery or electronic signatures.
- All actions are organization-scoped, permission-checked and audit logged. Reads require `suppliers:read`; management requires `suppliers:manage`.


## Supplier audit and qualification — Milestone 5

- Plan initial qualification, periodic, process and remote-documentary audits against suppliers using a versioned-at-creation checklist snapshot.
- Record pass/fail/not-applicable outcomes, evidence references and severity-rated findings; every failure requires notes and severity.
- Require documented quality review and rationale; rework returns an audit to execution.
- Prevent closure while critical or major findings remain; link remediation to the existing supplier corrective-action workflow.
- Tenant-scoped permissions, pagination, indexed records, append-only audit events and lifecycle tests.
- Audit evidence references are metadata only. This workflow does not perform remote audits, grant external certification or implement file storage.


## Audit finding remediation traceability — Milestone 6

- Convert a failed audit finding into a supplier corrective action request (SCAR) directly from the audit register.
- Store the source audit and finding key on the SCAR, and the linked SCAR reference on the audit finding. A unique organization-scoped index prevents duplicate SCARs for the same audit finding.
- Preserve supplier and tenant boundaries when creating the link; only failed findings on submitted or accepted audits can generate a SCAR.
- Require every critical or major finding to have a linked SCAR that has completed supplier response, quality review, effective verification and closure before the audit itself can close.
- Minor findings remain recorded and visible but do not require a SCAR for audit closure.
- All linking and lifecycle operations are permission checked and audit logged. The workflow remains an internal quality-control aid, not external certification.


---

## Enterprise project guide

### Product positioning
Manufacturing quality teams connect inspections, non-conformances, supplier assurance, audits and corrective and preventive actions.

### Capability map
- Quality operations command center
- Facility and supplier catalog
- Inspection plan library
- Inspection execution workspace
- Non-conformance register
- CAPA lifecycle management
- Supplier quality scorecards
- Supplier corrective action requests
- Supplier audit planning
- Audit finding review
- Remediation traceability
- Quality performance analytics

### Architecture and engineering approach
The project builds on its existing React, TypeScript, Express and MongoDB/Mongoose foundation. Domain rules belong in the API; validate untrusted input at the boundary, keep authorization server-side, scope organization data from authenticated membership where multi-tenancy is implemented, and preserve auditable lifecycle decisions.

### Security and operational guidance
- Keep production secrets outside source control and inject them through a managed secret store.
- Use HTTPS, least-privilege roles, bounded pagination, validated state transitions and tenant-scoped database queries.
- Treat the frontend as a user-experience layer, never as the authorization boundary.
- Review the scope limitations and security notes documented above before integrating external systems or using the platform operationally.

### Quality gates
Run the repository's documented install, typecheck, test, lint/format and build commands before proposing a release. CI status must be checked against the exact commit under review.

### Industry-aligned roadmap candidates
Potential next-stage investments include SSO/MFA and lifecycle-based provisioning, event-driven integrations with documented retry/idempotency contracts, richer observability and service-level objectives, accessibility verification, data-retention controls, backup/restore exercises and threat-model review. These are roadmap candidates only unless separately listed as delivered milestones above.

## Illustrative dashboard gallery
The following 12 dashboard concepts are presented in a **single-column vertical layout**. All names, counts, charts and records in the illustration are fictional sample data; these are design mockups, not captured product screenshots, live metrics or proof that every pictured workflow is implemented.

![QualityLoop — 12 illustrative dashboard concepts](docs/assets/dashboard-gallery.svg)

1. **Quality operations command center** — A concept view for quality operations command center, showing workflow context, operational signals and review priorities.
2. **Facility and supplier catalog** — A concept view for facility and supplier catalog, showing workflow context, operational signals and review priorities.
3. **Inspection plan library** — A concept view for inspection plan library, showing workflow context, operational signals and review priorities.
4. **Inspection execution workspace** — A concept view for inspection execution workspace, showing workflow context, operational signals and review priorities.
5. **Non-conformance register** — A concept view for non-conformance register, showing workflow context, operational signals and review priorities.
6. **CAPA lifecycle management** — A concept view for capa lifecycle management, showing workflow context, operational signals and review priorities.
7. **Supplier quality scorecards** — A concept view for supplier quality scorecards, showing workflow context, operational signals and review priorities.
8. **Supplier corrective action requests** — A concept view for supplier corrective action requests, showing workflow context, operational signals and review priorities.
9. **Supplier audit planning** — A concept view for supplier audit planning, showing workflow context, operational signals and review priorities.
10. **Audit finding review** — A concept view for audit finding review, showing workflow context, operational signals and review priorities.
11. **Remediation traceability** — A concept view for remediation traceability, showing workflow context, operational signals and review priorities.
12. **Quality performance analytics** — A concept view for quality performance analytics, showing workflow context, operational signals and review priorities.
