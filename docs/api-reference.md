# QualityLoop API reference

Base path: `/api`. The API uses JSON request/response bodies. This reference reflects routes implemented in the current Express routers; it is not a generated OpenAPI specification.

## Authentication and sessions

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | `/auth/register` | Public; registration rate-limited | Create user, organization, owner membership and session |
| POST | `/auth/login` | Public; login rate-limited | Authenticate credentials and issue access token/session |
| POST | `/auth/refresh` | Refresh cookie; rate-limited | Rotate opaque refresh session and return a new access token |
| POST | `/auth/logout` | Bearer access token | Revoke current session and clear refresh cookie |
| GET | `/auth/me` | Bearer access token | Return current user and active organization memberships |

Send access tokens using `Authorization: Bearer <access-token>`. Refresh tokens are delivered through an HttpOnly cookie and stored server-side only as SHA-256 hashes; the browser does not store refresh tokens in local storage. Reuse of a rotated refresh token is rejected.

## Service and health

| Method | Path | Purpose |
|---|---|---|
| GET | `/` | Service name and API version |
| GET | `/health/live` | Process liveness without requiring database connectivity |
| GET | `/health` | Readiness including MongoDB dependency status |

## Organization and membership

All paths in this section are prefixed with `/api/organizations`.

| Method | Path | Permission | Purpose |
|---|---|---|---|
| GET | `/:organizationId` | `organization:read` | Organization summary and caller role |
| GET | `/:organizationId/members` | `members:read` | List active memberships |
| POST | `/:organizationId/members` | `members:invite` | Add an existing user by email and permitted role |
| PATCH | `/:organizationId/members/:membershipId/role` | `members:role:update` | Change a non-owner member role; only owner can grant admin |
| GET | `/:organizationId/audit-events?limit=25` | `audit:read` | Read latest append-only tenant audit events; limit is bounded 1–100 |

Member additions require an existing QualityLoop account. Outbound email invitations are not implemented.

## Quality catalogs

All paths are prefixed with `/api/organizations`; list endpoints support `page` and `limit` (maximum 100), and `status` filtering.

| Method | Path | Permission |
|---|---|---|
| GET | `/:organizationId/facilities` | `facilities:read` |
| POST | `/:organizationId/facilities` | `facilities:manage` |
| GET | `/:organizationId/suppliers` | `suppliers:read` |
| POST | `/:organizationId/suppliers` | `suppliers:manage` |
| GET | `/:organizationId/products` | `products:read` |
| POST | `/:organizationId/products` | `products:manage` |

## Inspection plans and inspections

All paths are prefixed with `/api/organizations`.

| Method | Path | Permission | Purpose |
|---|---|---|---|
| GET | `/:organizationId/inspection-plans?page=1&limit=25&status=...&type=...` | `inspection-plans:read` | List versioned plans |
| POST | `/:organizationId/inspection-plans` | `inspection-plans:manage` | Create a draft plan with typed checkpoints and acceptance criteria |
| POST | `/:organizationId/inspection-plans/:planId/activate` | `inspection-plans:manage` | Activate a plan version; previous active version for the same code is retired |
| GET | `/:organizationId/inspections?page=1&limit=25&status=...&outcome=...` | `inspections:read` | List inspection runs |
| POST | `/:organizationId/inspections` | `inspections:create` | Create an inspection against active same-organization plan, facility, product and optional supplier |
| POST | `/:organizationId/inspections/:inspectionId/submit` | `inspections:submit` | Submit checkpoint results, evaluate snapshot and open a non-conformance on failure |

Plan checkpoint value types are number, text or boolean. Numeric acceptance supports minimum/maximum, text supports allowed values, and boolean supports an expected value. Inspection creation stores the plan version/checkpoint snapshot so later plan edits do not rewrite historical evaluation.

Example submit body:

```json
{
  "results": [
    { "checkpointKey": "outer-diameter", "value": 10.02, "notes": "Measured at station 2" },
    { "checkpointKey": "label-check", "value": "approved" }
  ]
}
```

## Non-conformance and CAPA

All paths are prefixed with `/api/organizations`.

| Method | Path | Permission | Purpose |
|---|---|---|---|
| GET | `/:organizationId/non-conformances` | `nonconformances:read` | List non-conformances |
| POST | `/:organizationId/non-conformances` | `nonconformances:create` | Create a non-conformance |
| PATCH | `/:organizationId/non-conformances/:nonConformanceId/status` | `nonconformances:manage` | Perform validated lifecycle transition |
| GET | `/:organizationId/capas` | `capas:read` | List CAPA records |
| POST | `/:organizationId/capas` | `capas:manage` | Create CAPA |
| PATCH | `/:organizationId/capas/:capaId/actions/:actionId` | `capas:manage` | Update corrective/preventive action item |
| PATCH | `/:organizationId/capas/:capaId/status` | `capas:manage` | Perform validated CAPA lifecycle transition |

Non-conformance lifecycle: `open → containment → investigation → capa → verification → closed`. CAPA lifecycle: `open → in_progress → effectiveness_review → closed`; closure requires effective review and completed action items.

## Supplier quality scorecards

| Method | Path | Permission | Purpose |
|---|---|---|---|
| GET | `/organizations/:organizationId/supplier-scorecards?page=1&limit=25&supplierId=...&rating=...` | `suppliers:read` | List immutable period snapshots |
| POST | `/organizations/:organizationId/supplier-scorecards` | `suppliers:manage` | Generate snapshot from supplier and periodStart/periodEnd |
| GET | `/organizations/:organizationId/supplier-scorecards/:scorecardId` | `suppliers:read` | Retrieve snapshot |

Methodology `supplier-quality-v1` combines first-pass inspection rate (70%) and normalized non-conformance burden (30%); critical, major and minor findings are weighted 5, 3 and 1. Periods without submitted supplier inspections cannot be scored. Delivery, cost and external certification are excluded because no connected source supplies those data.

## Supplier corrective action requests (SCARs)

| Method | Path | Permission | Purpose |
|---|---|---|---|
| GET | `/organizations/:organizationId/supplier-corrective-actions?page=1&limit=25&status=...&supplierId=...` | `suppliers:read` | List requests |
| POST | `/organizations/:organizationId/supplier-corrective-actions` | `suppliers:manage` | Create request with supplier, optional non-conformance, reference, problem, due date and evidence metadata |
| GET | `/organizations/:organizationId/supplier-corrective-actions/:actionId` | `suppliers:read` | Retrieve request and review/verification history |
| PATCH | `/organizations/:organizationId/supplier-corrective-actions/:actionId/status` | `suppliers:manage` | Submit supplier response, review, verify or close |

Supplier response requires root cause, containment, corrective action and preventive action. Closure requires effective verification. Evidence is metadata references only; no file storage or supplier portal is implemented.

## Supplier audits and finding remediation

| Method | Path | Permission | Purpose |
|---|---|---|---|
| GET | `/organizations/:organizationId/supplier-audits?page=1&limit=25&status=...&supplierId=...` | `supplier-audits:read` | List supplier audits |
| POST | `/organizations/:organizationId/supplier-audits` | `supplier-audits:manage` | Create audit with supplier, schedule, scope and versioned checklist |
| GET | `/organizations/:organizationId/supplier-audits/:auditId` | `supplier-audits:read` | Retrieve audit, checklist, findings and review |
| PATCH | `/organizations/:organizationId/supplier-audits/:auditId/status` | `supplier-audits:manage` | Schedule, start, submit, review or close |
| POST | `/organizations/:organizationId/supplier-audits/:auditId/findings/:findingKey/corrective-action` | `supplier-audits:manage` | Create SCAR linked to a failed finding |

Audit submission requires exactly one result per checklist criterion; failed results require notes and severity. Critical/major findings block audit closure until their linked SCARs are closed with effective verification. Minor findings remain visible but do not require a SCAR for closure. The linked SCAR inherits the supplier from the audit; the client cannot select another supplier.

## Authorization and tenant boundaries

Every organization-scoped router authenticates the caller, resolves an active membership for the requested organization, then checks the required permission. Database queries use the organization ID from the resolved membership. Roles are `owner`, `admin`, `quality_manager`, `quality_engineer`, `inspector` and `production_supervisor`; exact grants are maintained in `apps/api/src/modules/organizations/permissions.ts`.

## Errors and operational limits

Errors use `{ error: { code, message, issues? } }`. Common statuses: 400 validation/invalid input, 401 missing or invalid authentication/session, 403 insufficient permission, 404 inaccessible or missing tenant resource, 409 duplicate identifiers or invalid lifecycle transition, 422 insufficient source data for a scorecard. JSON body size is limited to 1 MB; API rate limiting is 120 requests per minute, with stricter authentication-specific limiters.

This reference does not claim OpenAPI generation, file upload/storage, electronic signatures, supplier portals, external ERP/MES integration, remote audit execution or external certification.
