import { Router } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { authenticate, requireOrganization, requirePermission } from "../auth/auth.middleware.js";
import { AuditEvent } from "../audit/audit-event.model.js";
import { Supplier } from "../quality/quality.models.js";
import { SupplierAudit } from "./supplier-audit.model.js";
import { SupplierCorrectiveAction } from "./supplier-corrective-action.model.js";
import { canTransitionSupplierAudit, validateAuditResults, unresolvedMajorFindingKeys, type SupplierAuditStatus } from "./supplier-audit.logic.js";

export const supplierAuditRouter = Router();
supplierAuditRouter.use(authenticate);
supplierAuditRouter.use("/:organizationId", requireOrganization);
const objectId = z.string().refine(mongoose.isValidObjectId);
const createSchema = z.object({
  supplierId: objectId, reference: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9_-]+$/),
  title: z.string().trim().min(3).max(180), scope: z.string().trim().min(10).max(3000),
  auditType: z.enum(["initial_qualification", "periodic", "process", "remote"]), scheduledAt: z.string().datetime(),
  criteria: z.array(z.object({ key: z.string().trim().min(2).max(48).regex(/^[a-zA-Z0-9_-]+$/).transform(v => v.toLowerCase()), label: z.string().trim().min(2).max(180), guidance: z.string().trim().max(1000).optional() })).min(1).max(40),
}).superRefine((value, ctx) => { if (new Set(value.criteria.map(item => item.key)).size !== value.criteria.length) ctx.addIssue({ code: "custom", message: "Criterion keys must be unique.", path: ["criteria"] }); });
const resultSchema = z.object({ key: z.string().trim().min(1).max(48), outcome: z.enum(["pass", "fail", "not_applicable"]), notes: z.string().trim().max(2000).optional(), severity: z.enum(["critical", "major", "minor"]).optional(), evidence: z.string().trim().max(500).optional() });
const transitionSchema = z.object({ status: z.enum(["scheduled", "in_progress", "submitted", "accepted", "closed"]), results: z.array(resultSchema).max(40).optional(), decision: z.enum(["accepted", "rework"]).optional(), notes: z.string().trim().max(2000).optional() });
const scarSchema = z.object({ reference: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9_-]+$/), dueDate: z.string().datetime(), priority: z.enum(["low", "normal", "high", "critical"]).default("normal") });

supplierAuditRouter.get("/:organizationId/supplier-audits", requirePermission("supplier-audits:read"), async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1), limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
    const filter: Record<string, unknown> = { organizationId: req.organizationMembership!.organizationId };
    if (typeof req.query.status === "string" && ["draft","scheduled","in_progress","submitted","accepted","closed"].includes(req.query.status)) filter.status = req.query.status;
    if (typeof req.query.supplierId === "string" && mongoose.isValidObjectId(req.query.supplierId)) filter.supplierId = req.query.supplierId;
    const [items,total] = await Promise.all([SupplierAudit.find(filter).sort({ scheduledAt: -1, createdAt: -1 }).skip((page-1)*limit).limit(limit).populate("supplierId","code name status").populate("leadAuditorId","fullName email").populate("findings.correctiveActionId","reference status").lean(), SupplierAudit.countDocuments(filter)]);
    res.json({ items, pagination: { page, limit, total, pages: Math.ceil(total/limit) } });
  } catch (error) { next(error); }
});

supplierAuditRouter.post("/:organizationId/supplier-audits", requirePermission("supplier-audits:manage"), async (req,res,next) => {
  try {
    const parsed=createSchema.safeParse(req.body); if(!parsed.success){res.status(400).json({error:{code:"VALIDATION_ERROR",issues:parsed.error.issues}});return;}
    const organizationId=req.organizationMembership!.organizationId;
    const supplier=await Supplier.findOne({_id:parsed.data.supplierId,organizationId,status:{$ne:"suspended"}}).select("_id").lean();
    if(!supplier){res.status(404).json({error:{code:"SUPPLIER_NOT_FOUND",message:"Supplier was not found in this organization."}});return;}
    const item=await SupplierAudit.create({...parsed.data,organizationId,scheduledAt:new Date(parsed.data.scheduledAt),leadAuditorId:req.auth!.userId});
    await AuditEvent.create({organizationId,actorUserId:req.auth!.userId,action:"quality.supplier_audit.created",targetType:"supplier_audit",targetId:item.id,metadata:{reference:item.reference,supplierId:String(supplier._id),auditType:item.auditType},ipAddress:req.ip});
    res.status(201).json({item});
  } catch(error){next(error);}
});

supplierAuditRouter.get("/:organizationId/supplier-audits/:auditId", requirePermission("supplier-audits:read"), async(req,res,next)=>{
  try {
    const item=await SupplierAudit.findOne({_id:req.params.auditId,organizationId:req.organizationMembership!.organizationId}).populate("supplierId","code name status").populate("leadAuditorId","fullName email").populate("review.reviewedBy","fullName email").populate("findings.correctiveActionId","reference status priority dueDate").lean();
    if(!item){res.status(404).json({error:{code:"SUPPLIER_AUDIT_NOT_FOUND",message:"Supplier audit was not found."}});return;}
    res.json({item});
  }catch(error){next(error);}
});

supplierAuditRouter.post("/:organizationId/supplier-audits/:auditId/findings/:findingKey/corrective-action", requirePermission("supplier-audits:manage"), async(req,res,next)=>{
  try {
    const parsed=scarSchema.safeParse(req.body); if(!parsed.success){res.status(400).json({error:{code:"VALIDATION_ERROR",issues:parsed.error.issues}});return;}
    const organizationId=req.organizationMembership!.organizationId;
    if(new Date(parsed.data.dueDate)<=new Date()){res.status(400).json({error:{code:"INVALID_DUE_DATE",message:"Corrective action due date must be in the future."}});return;}
    const audit=await SupplierAudit.findOne({_id:req.params.auditId,organizationId});
    if(!audit){res.status(404).json({error:{code:"SUPPLIER_AUDIT_NOT_FOUND",message:"Supplier audit was not found."}});return;}
    if(!["submitted","accepted"].includes(audit.status)){res.status(409).json({error:{code:"AUDIT_NOT_REVIEWABLE",message:"Only submitted or accepted audits can raise a finding action."}});return;}
    const finding=audit.findings.find(entry=>entry.key===req.params.findingKey);
    if(!finding || finding.outcome!=="fail"){res.status(404).json({error:{code:"AUDIT_FINDING_NOT_FOUND",message:"Failed audit finding was not found."}});return;}
    if(finding.correctiveActionId){res.status(409).json({error:{code:"FINDING_ALREADY_LINKED",message:"This finding already has a linked corrective action."}});return;}
    const item=await SupplierCorrectiveAction.create({organizationId,supplierId:audit.supplierId,sourceAuditId:audit._id,sourceFindingKey:finding.key,reference:parsed.data.reference,title:`Audit finding: ${finding.key}`,problemStatement:finding.notes ?? "Supplier audit finding requires documented root cause and remediation.",requestedResponse:"Provide root cause, containment, corrective action and preventive action addressing this audit finding.",priority:parsed.data.priority,dueDate:new Date(parsed.data.dueDate),createdBy:req.auth!.userId});
    finding.correctiveActionId=item._id;
    await audit.save();
    await AuditEvent.create({organizationId,actorUserId:req.auth!.userId,action:"quality.supplier_audit.finding_action_linked",targetType:"supplier_audit",targetId:audit.id,metadata:{findingKey:finding.key,correctiveActionId:item.id,reference:item.reference},ipAddress:req.ip});
    res.status(201).json({item,audit});
  }catch(error){next(error);}
});

supplierAuditRouter.patch("/:organizationId/supplier-audits/:auditId/status", requirePermission("supplier-audits:manage"), async(req,res,next)=>{
  try {
    const parsed=transitionSchema.safeParse(req.body); if(!parsed.success){res.status(400).json({error:{code:"VALIDATION_ERROR",issues:parsed.error.issues}});return;}
    const organizationId=req.organizationMembership!.organizationId;
    const item=await SupplierAudit.findOne({_id:req.params.auditId,organizationId});
    if(!item){res.status(404).json({error:{code:"SUPPLIER_AUDIT_NOT_FOUND",message:"Supplier audit was not found."}});return;}
    const nextStatus=parsed.data.status as SupplierAuditStatus;
    if(item.status==="submitted" && nextStatus==="in_progress" && (parsed.data.decision!=="rework" || !parsed.data.notes?.trim())){res.status(400).json({error:{code:"AUDIT_REWORK_RATIONALE_REQUIRED",message:"A rework decision and rationale are required."}});return;}
    if(!canTransitionSupplierAudit(item.status as SupplierAuditStatus,nextStatus)){res.status(409).json({error:{code:"INVALID_STATUS_TRANSITION",message:"This supplier audit transition is not allowed."}});return;}
    if(nextStatus==="submitted"){
      if(!parsed.data.results || !validateAuditResults(item.criteria,parsed.data.results)){res.status(400).json({error:{code:"AUDIT_RESULTS_INCOMPLETE",message:"Provide exactly one result per criterion; every failed criterion needs notes and severity."}});return;}
      item.set("results", parsed.data.results); item.set("findings", parsed.data.results.filter(result=>result.outcome==="fail")); item.submittedAt=new Date();
    }
    if(nextStatus==="accepted" || (item.status==="submitted" && nextStatus==="in_progress")){
      if(nextStatus==="accepted" && (!parsed.data.notes?.trim() || parsed.data.decision!=="accepted")){res.status(400).json({error:{code:"AUDIT_REVIEW_REQUIRED",message:"Acceptance requires a decision and rationale."}});return;}
      item.review={decision:parsed.data.decision,notes:parsed.data.notes,reviewedBy:req.auth!.userId,reviewedAt:new Date()};
    }
    if(nextStatus==="closed"){
      const required=item.findings.filter(f=>f.severity==="critical" || f.severity==="major");
      const ids=required.map(f=>f.correctiveActionId).filter(Boolean);
      const closedActions=ids.length ? await SupplierCorrectiveAction.find({organizationId,_id:{$in:ids},sourceAuditId:item._id,status:"closed","verification.result":"effective"}).select("_id").lean() : [];
      const closedIds=new Set(closedActions.map(action=>String(action._id)));
      const unresolved=unresolvedMajorFindingKeys(item.findings.map(f=>({key:f.key,severity:f.severity as "critical"|"major"|"minor"|undefined,correctiveActionId:f.correctiveActionId ? String(f.correctiveActionId) : undefined})),closedIds);
      if(unresolved.length){res.status(409).json({error:{code:"AUDIT_FINDINGS_NOT_REMEDIATED",message:"Every critical or major finding must have a linked supplier corrective action effectively verified and closed.",details:{unresolvedFindingKeys:unresolved}}});return;}
    }
    item.status=nextStatus; if(nextStatus==="closed")item.closedAt=new Date(); await item.save();
    await AuditEvent.create({organizationId,actorUserId:req.auth!.userId,action:"quality.supplier_audit.status_changed",targetType:"supplier_audit",targetId:item.id,metadata:{status:item.status,findings:item.findings.length,decision:item.review?.decision},ipAddress:req.ip});
    res.json({item});
  }catch(error){next(error);}
});
