export const PERMISSIONS = [
  "organization:read", "organization:update", "members:read", "members:invite", "members:role:update",
  "facilities:read", "facilities:manage", "suppliers:read", "suppliers:manage", "supplier-audits:read", "supplier-audits:manage", "products:read", "products:manage",
  "inspection-plans:read", "inspection-plans:manage", "inspections:read", "inspections:create", "inspections:submit",
  "nonconformances:read", "nonconformances:create", "nonconformances:manage", "capas:read", "capas:manage", "audit:read", "supplier-audits:read", "supplier-audits:manage",
] as const;
export type Permission = typeof PERMISSIONS[number];
export const ORGANIZATION_ROLES = ["owner", "admin", "quality_manager", "quality_engineer", "inspector", "production_supervisor"] as const;
export type OrganizationRole = typeof ORGANIZATION_ROLES[number];
const grants: Record<OrganizationRole, readonly Permission[]> = {
  owner: PERMISSIONS,
  admin: PERMISSIONS,
  quality_manager: PERMISSIONS.filter(p => p !== "organization:update"),
  quality_engineer: ["organization:read", "members:read", "facilities:read", "suppliers:read", "supplier-audits:read", "products:read", "inspection-plans:read", "inspection-plans:manage", "inspections:read", "inspections:create", "inspections:submit", "nonconformances:read", "nonconformances:create", "nonconformances:manage", "capas:read", "capas:manage", "audit:read", "supplier-audits:read", "supplier-audits:manage"],
  inspector: ["organization:read", "facilities:read", "suppliers:read", "supplier-audits:read", "products:read", "inspection-plans:read", "inspections:read", "inspections:create", "inspections:submit", "nonconformances:read", "nonconformances:create"],
  production_supervisor: ["organization:read", "members:read", "facilities:read", "suppliers:read", "products:read", "inspection-plans:read", "inspections:read", "nonconformances:read", "nonconformances:create", "capas:read"],
};
export function hasPermission(role: OrganizationRole, permission: Permission): boolean { return grants[role]?.includes(permission) ?? false; }
