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
A non-conformance may return from verification to CAPA if further corrective work is required. Verification requires its linked CAPA to be closed.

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
