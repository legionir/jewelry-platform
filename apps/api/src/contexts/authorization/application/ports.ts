/** Authorization ports. */
import type { SensitiveApproval } from '../domain/approval.js';

export interface IdGenerator { generate(): string; }
export interface Clock { now(): Date; }
export const systemClock: Clock = { now: () => new Date() };
export const uuidGenerator: IdGenerator = { generate: () => crypto.randomUUID() };

export interface ApprovalRepository {
  create(approval: SensitiveApproval): Promise<SensitiveApproval>;
  findById(organizationId: string, id: string): Promise<SensitiveApproval | null>;
  listByOrg(organizationId: string): Promise<SensitiveApproval[]>;
  update(approval: SensitiveApproval): Promise<SensitiveApproval>;
}
