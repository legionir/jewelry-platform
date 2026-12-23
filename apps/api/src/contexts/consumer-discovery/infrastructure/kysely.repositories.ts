/**
 * Consumer-discovery — پیاده‌سازی Kysely روی جداول 018_discovery.
 *
 * تفکیک ایزولاسیون (طبق migration 018 و 033):
 *  - seller_profiles: RLS سازمانی + سیاست خواندن عمومی وقتی هیچ سازمانی در
 *    نشست تنظیم نیست (جست‌وجوی عمومی، findByOrg، upsert داخل همان سازمان).
 *  - inquiries/favorites/moderation_reports: بدون RLS؛ جداسازی در لایه
 *    application با sellerOrganizationId/consumerKey انجام می‌شود.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '@jip/database';
import { withEffectiveTenant } from '../../shared/infrastructure/tenant-db.js';
import type { Favorite, FavoriteKind } from '../domain/favorite.js';
import type { Inquiry, InquiryStatus } from '../domain/inquiry.js';
import type { ModerationReport, ModerationStatus, ModerationTargetType } from '../domain/moderation.js';
import type { SellerProfile } from '../domain/seller-profile.js';
import type {
  FavoriteRepository, InquiryRepository, ModerationRepository, SellerProfileRepository,
} from '../application/ports.js';

type Db = Kysely<Database>;
type Row = Record<string, unknown>;

const str = (v: unknown): string => String(v);
const optStr = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));
const date = (v: unknown): Date => (v instanceof Date ? v : new Date(String(v)));
const optDate = (v: unknown): Date | null =>
  v === null || v === undefined ? null : v instanceof Date ? v : new Date(String(v));
const json = <T>(v: unknown, fallback: T): T => {
  if (v === null || v === undefined) return fallback;
  return (typeof v === 'string' ? JSON.parse(v) : v) as T;
};

function toSeller(r: Row): SellerProfile {
  return {
    organizationId: str(r.organization_id), displayName: str(r.display_name), city: str(r.city),
    bio: str(r.bio), capabilities: json<string[]>(r.capabilities, []), verified: r.verified === true,
    updatedAt: date(r.updated_at),
  };
}
function toInquiry(r: Row): Inquiry {
  return {
    id: str(r.id), sellerOrganizationId: str(r.seller_organization_id), consumerKey: str(r.consumer_key),
    listingRef: optStr(r.listing_ref), message: str(r.message), contact: str(r.contact),
    consentGiven: r.consent_given === true, status: str(r.status) as InquiryStatus,
    createdAt: date(r.created_at), dueAt: date(r.due_at), answeredAt: optDate(r.answered_at),
    answerMessage: optStr(r.answer_message), closedAt: optDate(r.closed_at),
  };
}
function toFavorite(r: Row): Favorite {
  return {
    id: str(r.id), consumerKey: str(r.consumer_key), kind: str(r.kind) as FavoriteKind,
    refId: str(r.ref_id), createdAt: date(r.created_at),
  };
}
function toModeration(r: Row): ModerationReport {
  return {
    id: str(r.id), targetType: str(r.target_type) as ModerationTargetType,
    targetOrgId: str(r.target_org_id), targetId: str(r.target_id), reason: str(r.reason),
    reporterContact: optStr(r.reporter_contact), status: str(r.status) as ModerationStatus,
    createdAt: date(r.created_at), reviewedAt: optDate(r.reviewed_at),
  };
}

export class KyselySellerProfileRepository implements SellerProfileRepository {
  constructor(private readonly d: Db) {}

  async upsert(profile: SellerProfile): Promise<SellerProfile> {
    const saved = await withEffectiveTenant(this.d, profile.organizationId, async (trx) => {
      const db = trx as unknown as Db;
      await db.insertInto('seller_profiles').values({
        organization_id: profile.organizationId, display_name: profile.displayName, city: profile.city,
        bio: profile.bio, capabilities: JSON.stringify(profile.capabilities), verified: false,
        updated_at: profile.updatedAt,
      } as never).onConflict((oc) => oc.column('organization_id').doUpdateSet({
        display_name: profile.displayName, city: profile.city, bio: profile.bio,
        capabilities: JSON.stringify(profile.capabilities), updated_at: profile.updatedAt,
      } as never)).execute();
      return db.selectFrom('seller_profiles').selectAll()
        .where('organization_id', '=', profile.organizationId).executeTakeFirst();
    });
    return saved === undefined ? profile : toSeller(saved as Row);
  }

  async findByOrg(organizationId: string): Promise<SellerProfile | null> {
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('seller_profiles').selectAll()
        .where('organization_id', '=', organizationId).executeTakeFirst());
    return row === undefined ? null : toSeller(row as Row);
  }

  async list(): Promise<SellerProfile[]> {
    // خواندن عمومی: در تراکنش تازه با تنظیم خالی سازمان تا سیاست عمومی 033 عمل کند
    // حتی اگر فراخوانی داخل یک بستر tenant انجام شده باشد.
    return this.d.transaction().execute(async (trx) => {
      await sql`select set_config('app.current_organization_id', '', true)`.execute(trx);
      const rows = await (trx as unknown as Db).selectFrom('seller_profiles').selectAll()
        .orderBy('updated_at', 'desc').execute();
      return rows.map((r) => toSeller(r as Row));
    });
  }
}

export class KyselyInquiryRepository implements InquiryRepository {
  constructor(private readonly d: Db) {}

  async create(inquiry: Inquiry): Promise<Inquiry> {
    await this.d.insertInto('inquiries').values({
      id: inquiry.id, seller_organization_id: inquiry.sellerOrganizationId,
      consumer_key: inquiry.consumerKey, listing_ref: inquiry.listingRef, message: inquiry.message,
      contact: inquiry.contact, consent_given: inquiry.consentGiven, status: inquiry.status,
      created_at: inquiry.createdAt, due_at: inquiry.dueAt, answered_at: inquiry.answeredAt,
      answer_message: inquiry.answerMessage, closed_at: inquiry.closedAt,
    } as never).execute();
    return inquiry;
  }

  async findById(id: string): Promise<Inquiry | null> {
    const row = await this.d.selectFrom('inquiries').selectAll()
      .where('id', '=', id).executeTakeFirst();
    return row === undefined ? null : toInquiry(row as Row);
  }

  async listBySeller(sellerOrganizationId: string): Promise<Inquiry[]> {
    const rows = await this.d.selectFrom('inquiries').selectAll()
      .where('seller_organization_id', '=', sellerOrganizationId)
      .orderBy('created_at', 'asc').execute();
    return rows.map((r) => toInquiry(r as Row));
  }

  async update(inquiry: Inquiry): Promise<Inquiry> {
    await this.d.updateTable('inquiries').set({
      status: inquiry.status, answered_at: inquiry.answeredAt,
      answer_message: inquiry.answerMessage, closed_at: inquiry.closedAt,
    } as never).where('id', '=', inquiry.id).execute();
    return inquiry;
  }
}

export class KyselyFavoriteRepository implements FavoriteRepository {
  constructor(private readonly d: Db) {}

  async add(favorite: Favorite): Promise<Favorite> {
    await this.d.insertInto('favorites').values({
      id: favorite.id, consumer_key: favorite.consumerKey, kind: favorite.kind,
      ref_id: favorite.refId, created_at: favorite.createdAt,
    } as never).execute();
    return favorite;
  }

  async find(consumerKey: string, kind: string, refId: string): Promise<Favorite | null> {
    const row = await this.d.selectFrom('favorites').selectAll()
      .where('consumer_key', '=', consumerKey).where('kind', '=', kind)
      .where('ref_id', '=', refId).executeTakeFirst();
    return row === undefined ? null : toFavorite(row as Row);
  }

  async remove(id: string): Promise<void> {
    await this.d.deleteFrom('favorites').where('id', '=', id).execute();
  }

  async listByConsumer(consumerKey: string): Promise<Favorite[]> {
    const rows = await this.d.selectFrom('favorites').selectAll()
      .where('consumer_key', '=', consumerKey).orderBy('created_at', 'asc').execute();
    return rows.map((r) => toFavorite(r as Row));
  }
}

export class KyselyModerationRepository implements ModerationRepository {
  constructor(private readonly d: Db) {}

  async create(report: ModerationReport): Promise<ModerationReport> {
    await this.d.insertInto('moderation_reports').values({
      id: report.id, target_type: report.targetType, target_org_id: report.targetOrgId,
      target_id: report.targetId, reason: report.reason, reporter_contact: report.reporterContact,
      status: report.status, created_at: report.createdAt, reviewed_at: report.reviewedAt,
    } as never).execute();
    return report;
  }

  async findById(id: string): Promise<ModerationReport | null> {
    const row = await this.d.selectFrom('moderation_reports').selectAll()
      .where('id', '=', id).executeTakeFirst();
    return row === undefined ? null : toModeration(row as Row);
  }

  async listByTargetOrg(targetOrgId: string): Promise<ModerationReport[]> {
    const rows = await this.d.selectFrom('moderation_reports').selectAll()
      .where('target_org_id', '=', targetOrgId).orderBy('created_at', 'asc').execute();
    return rows.map((r) => toModeration(r as Row));
  }

  async update(report: ModerationReport): Promise<ModerationReport> {
    await this.d.updateTable('moderation_reports').set({
      status: report.status, reviewed_at: report.reviewedAt,
    } as never).where('id', '=', report.id).execute();
    return report;
  }
}
