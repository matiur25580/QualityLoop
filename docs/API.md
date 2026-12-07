# QualityLoop API

Base URL: http://localhost:4100/api

All organization-scoped endpoints require an Authorization: Bearer access-token header. Refresh tokens are sent only in the HttpOnly sitesure_refresh cookie.

## Authentication
- POST /auth/register — { fullName, email, password, organizationName }; password minimum 12 characters.
- POST /auth/login — { email, password }.
- POST /auth/refresh — rotates the refresh session cookie and returns a new access token.
- POST /auth/logout — revokes the authenticated session.
- GET /auth/me — returns the user and active organization memberships.

## Organization
- GET /organizations/:organizationId — current organization and caller role.
- GET /organizations/:organizationId/members — active members.
- POST /organizations/:organizationId/members — add an existing user by email and role.
- PATCH /organizations/:organizationId/members/:membershipId/role — change a non-owner member role. Only an owner can grant admin.
- GET /organizations/:organizationId/audit-events — recent append-only audit records.

## Quality catalogs
All records are scoped to the authenticated membership's organization.
- GET/POST /organizations/:organizationId/facilities
- GET/POST /organizations/:organizationId/suppliers
- GET/POST /organizations/:organizationId/products

List endpoints support page and limit query parameters; limit is capped at 100.

## Inspection plans and runs
- GET/POST /organizations/:organizationId/inspection-plans
- POST /organizations/:organizationId/inspection-plans/:planId/activate
- GET/POST /organizations/:organizationId/inspections
- POST /organizations/:organizationId/inspections/:inspectionId/submit

An inspection plan includes code, title, inspectionType (incoming, in_process, final), and checkpoints. Each checkpoint has a unique key, label, valueType (number, text, boolean), required flag, and optional acceptance criteria. Numeric checkpoints support min/max; boolean checkpoints support expected; text checkpoints support allowedValues.

Inspection creation requires an active plan, facility, product, and optional supplier from the same organization. The API stores an immutable-in-practice plan snapshot on the inspection so later plan versions do not change historical evaluation.

Submit body:
```json
{
  "results": [
    { "checkpointKey": "outer-diameter", "value": 10.02, "notes": "Measured at station 2" },
    { "checkpointKey": "label-check", "value": "approved" }
  ]
}
```

The API evaluates required checkpoints and acceptance criteria. A failed inspection automatically opens a non-conformance record.

## Non-conformance and CAPA
- GET/POST /organizations/:organizationId/non-conformances
- PATCH /organizations/:organizationId/non-conformances/:nonConformanceId/status
- GET/POST /organizations/:organizationId/capas
- PATCH /organizations/:organizationId/capas/:capaId/actions/:actionId
- PATCH /organizations/:organizationId/capas/:capaId/status

Non-conformance transitions:
`open -> containment -> investigation -> capa -> verification -> closed`
Verification requires its linked CAPA to be closed. Closed non-conformances cannot be reopened through this milestone API.

CAPA transitions:
`open -> in_progress -> effectiveness_review -> closed`
Effectiveness review can return to in_progress with an ineffective result. Closing requires an effective result and all corrective/preventive action items completed. Action items move from open to in_progress to completed.

## Roles and permissions
- owner / admin: organization and quality administration.
- quality_manager: quality workflows, members, audit, and catalogs.
- quality_engineer: inspection plans, inspections, non-conformances, CAPA.
- inspector: read catalogs/plans, submit inspections, report non-conformances.
- production_supervisor: read operational records and report non-conformances.

Authorization is enforced by the API. Frontend visibility is not a security boundary.

## Error responses
Errors use a stable shape: { error: { code, message, issues? } }. Duplicate organization-scoped identifiers return 409; validation and cast failures return 400; unauthenticated requests return 401; unauthorized role actions return 403; cross-tenant resources are returned as not found.


## Supplier quality scorecards — Milestone 3

- GET /organizations/:organizationId/supplier-scorecards?page=1&limit=25&supplierId=:id&rating=good
- POST /organizations/:organizationId/supplier-scorecards — { supplierId, periodStart, periodEnd } using ISO-8601 timestamps.
- GET /organizations/:organizationId/supplier-scorecards/:scorecardId

Scorecard generation is restricted to members with `suppliers:manage`; reads require `suppliers:read`. The supplier and all source quality records are organization-scoped. One immutable snapshot is allowed for each supplier and exact reporting period. Periods may not exceed 366 days and require at least one submitted inspection.

Methodology `supplier-quality-v1`: 70% weighted first-pass inspection rate + 30% normalized non-conformance burden. Non-conformance weights are critical=5, major=3, minor=1; burden is normalized against three weighted points per submitted inspection. Ratings: excellent ≥90, good ≥75, watch ≥55, critical <55. Scorecard snapshots store the inputs, score, rating and methodology version and emit an audit event. Delivery, cost and external certification performance are not scored because those data are not integrated.


## Supplier corrective actions — Milestone 4

- GET/POST `/organizations/:organizationId/supplier-corrective-actions` — list or create a supplier corrective action request.
- GET `/organizations/:organizationId/supplier-corrective-actions/:actionId` — retrieve a tenant-scoped request and its response/review/verification history.
- PATCH `/organizations/:organizationId/supplier-corrective-actions/:actionId/status` — perform a validated lifecycle transition. A response requires root cause, containment, corrective action and preventive action. Review decisions and verification notes are recorded; closure requires effective verification.
- Creation accepts `supplierId`, optional `nonConformanceId`, `reference`, `title`, `problemStatement`, `requestedResponse`, `priority`, `dueDate` and up to 20 evidence metadata references (`label`, `reference`, optional `mediaType`). The linked supplier non-conformance must belong to the same supplier and organization.
- Reads require `suppliers:read`; create and lifecycle management require `suppliers:manage`. Evidence references are metadata only; no file storage or external supplier portal is provided.


## Supplier audits and qualification — Milestone 5

- GET/POST `/organizations/:organizationId/supplier-audits` — list or create an organization-scoped supplier audit.
- GET `/organizations/:organizationId/supplier-audits/:auditId` — retrieve the audit, checklist results, findings and review.
- PATCH `/organizations/:organizationId/supplier-audits/:auditId/status` — schedule, start, submit, review or close an audit.

Creation requires a same-organization non-suspended supplier, unique reference, audit type, scheduled date, scope and 1–40 unique checklist criteria. Submission requires exactly one result per criterion; every failed criterion requires explanatory notes and a severity. Failed criteria become findings. A quality reviewer must record an acceptance decision and rationale; a rework decision returns the audit to in-progress. Critical and major findings block closure and must be addressed through the supplier corrective-action workflow. Minor findings remain visible in the immutable submitted snapshot.

Reads require `supplier-audits:read`; creation and lifecycle management require `supplier-audits:manage`. Owner/admin/quality manager and quality engineer can manage audits; inspectors and production supervisors may read them. Every action is tenant-scoped and audit logged. Evidence is stored as references only; no file upload, remote audit execution, certification decision or supplier portal is implemented.


## Audit finding remediation traceability — Milestone 6

- POST `/organizations/:organizationId/supplier-audits/:auditId/findings/:findingKey/corrective-action` — create a linked SCAR from a failed finding. Body: `{ reference, dueDate, priority }`.
- The source SCAR stores `sourceAuditId` and `sourceFindingKey`; the audit finding stores `correctiveActionId`. A unique partial index prevents a second linked SCAR for the same finding in an organization.
- The source audit must belong to the current organization and the finding must be failed. The SCAR inherits the supplier from that audit; clients cannot choose a different supplier.
- Audit closure now checks every critical/major finding and returns `409 AUDIT_FINDINGS_NOT_REMEDIATED` until each has a linked SCAR that is closed with `verification.result=effective`. Minor findings remain visible but do not block closure.
- Continue the SCAR lifecycle through the existing supplier corrective-action endpoints. Reads and writes remain tenant-scoped and permission checked; evidence references remain metadata only.
