# QualityLoop security and test coverage matrix

This matrix separates automated evidence already present from areas that remain unverified. It is not a penetration-test report or a production security certification.

## Existing automated evidence

| Area | Existing tests | Coverage boundary |
|---|---|---|
| API foundation | Service metadata, liveness and consistent 404 response in `apps/api/src/app.test.ts` | Does not prove readiness against a live database |
| Authentication primitives | Password hash/verify, opaque refresh token generation/hash, access-token claims | Not an end-to-end database-backed login/refresh/logout test |
| Role permission helpers | Inspector restrictions and quality-manager oversight assertions | Not an exhaustive role × permission or HTTP route matrix |
| Inspection evaluation | Passing, failing and missing required checkpoints | Pure deterministic logic, not persistence or HTTP authorization |
| Non-conformance/CAPA transitions | Prevents skipped stages and premature CAPA closure | Does not test concurrent or database-backed state changes |
| Supplier scorecards | Score boundaries, weighted finding severity, invalid/empty period rejection | Does not test aggregation correctness against seeded tenant records |
| Supplier audit workflow | Allowed transitions, exact checklist result set, failure notes/severity, finding remediation requirements | Does not prove HTTP-level membership isolation or race safety |
| Supplier corrective actions | Lifecycle transitions and complete response validation | Does not exercise full persisted response/review/verification flow |

## Prioritized gaps

| Priority | Gap | Recommended next verification |
|---|---|---|
| P0 | Cross-tenant access control | Database-backed tests with two organizations for every list/detail/create/update and linked-record relationship |
| P0 | Role authorization at HTTP boundary | Valid-token route matrix for all six roles, including explicit 403 outcomes and owner-only admin grant |
| P0 | Session lifecycle | Persisted tests for refresh rotation, token replay, expiry, logout revocation and disabled/deleted users |
| P0 | Audit immutability and completeness | Verify append-only event creation for all material transitions and ensure application paths cannot mutate prior events |
| P1 | Duplicate/concurrent operations | Race tests for scorecard period uniqueness, finding-to-SCAR uniqueness, audit closure and lifecycle transitions |
| P1 | Query/input hardening | Malformed ObjectIds, oversized values, pagination bounds, unexpected properties and filter abuse |
| P1 | Cookie/CSRF boundary | Verify production Secure/SameSite/Path settings and CSRF protections for refresh-cookie requests |
| P1 | Evidence references | Validate allowed schemes/metadata and confirm there is no unintended server-side fetch or unsafe upload path |
| P2 | Operational security | Rate-limit and CORS tests, security-header assertions, secret rotation, log redaction and backup/restore exercises |

## Commands

Run from the repository root:

```bash
npm run typecheck
npm test
npm audit --omit=dev --audit-level=high
npm run build
npm run lint
npm run format:check
```

A successful CI run is evidence only for the checks executed against that exact commit. The gaps above remain open until separately tested and reviewed.
