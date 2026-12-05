import type { Types } from "mongoose";
import type { OrganizationRole } from "../modules/organizations/permissions.js";
export interface AccessClaims { sub: string; sid: string; typ: "access"; }
export interface AuthContext { userId: Types.ObjectId; sessionId: Types.ObjectId; }
declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
      organizationMembership?: { organizationId: Types.ObjectId; userId: Types.ObjectId; role: OrganizationRole };
    }
  }
}
