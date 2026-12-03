/**
 * Organizations context — پیاده‌سازی in-memory پورت‌های repository.
 *
 * برای تست‌های واحد (بدون PostgreSQL واقعی) استفاده می‌شود و دقیقاً همان
 * قرارداد پورت‌های application را پیاده می‌کند. قید «فقط یک شعبه اصلی» و
 * یکتایی slug در همین لایه اعمال می‌شود.
 */

import type { Organization } from '../domain/organization.js';
import { DuplicateSlugError } from '../domain/errors.js';
import type { OrganizationLocation } from '../domain/location.js';
import type { Capability, OrganizationCapability } from '../domain/capability.js';
import type {
  CapabilityRepository,
  LocationRepository,
  OrganizationProfilePatch,
  OrganizationRepository,
} from '../application/ports.js';

/** repository سازمان‌ها در حافظه. */
export class InMemoryOrganizationRepository implements OrganizationRepository {
  private readonly organizations = new Map<string, Organization>();

  async findById(id: string): Promise<Organization | null> {
    return this.organizations.get(id) ?? null;
  }

  async findBySlug(slug: string): Promise<Organization | null> {
    for (const organization of this.organizations.values()) {
      if (organization.slug === slug) {
        return organization;
      }
    }
    return null;
  }

  async create(organization: Organization): Promise<Organization> {
    if ((await this.findBySlug(organization.slug)) !== null) {
      throw new DuplicateSlugError(organization.slug);
    }
    this.organizations.set(organization.id, organization);
    return organization;
  }

  async updateProfile(
    id: string,
    patch: OrganizationProfilePatch,
  ): Promise<Organization | null> {
    const existing = this.organizations.get(id);
    if (existing === undefined) {
      return null;
    }
    const updated: Organization = {
      ...existing,
      ...(patch.name !== undefined ? { name: patch.name } : {}),
      ...(patch.type !== undefined ? { type: patch.type } : {}),
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      updatedAt: new Date(),
    };
    this.organizations.set(id, updated);
    return updated;
  }

  /** فقط تست: دسترسی مستقیم. */
  get(id: string): Organization | undefined {
    return this.organizations.get(id);
  }
}

/** repository شعبه‌ها در حافظه. */
export class InMemoryLocationRepository implements LocationRepository {
  private readonly locations = new Map<string, OrganizationLocation>();

  async listByOrganization(organizationId: string): Promise<OrganizationLocation[]> {
    const result: OrganizationLocation[] = [];
    for (const location of this.locations.values()) {
      if (location.organizationId === organizationId) {
        result.push(location);
      }
    }
    return result;
  }

  async findById(
    organizationId: string,
    locationId: string,
  ): Promise<OrganizationLocation | null> {
    const location = this.locations.get(locationId);
    if (location === undefined || location.organizationId !== organizationId) {
      return null;
    }
    return location;
  }

  async create(location: OrganizationLocation): Promise<OrganizationLocation> {
    if (location.isPrimary) {
      await this.clearPrimary(location.organizationId);
    }
    this.locations.set(location.id, location);
    return location;
  }

  async setPrimary(
    organizationId: string,
    locationId: string,
  ): Promise<OrganizationLocation | null> {
    const target = this.locations.get(locationId);
    if (target === undefined || target.organizationId !== organizationId) {
      return null;
    }
    await this.clearPrimary(organizationId);
    const updated: OrganizationLocation = { ...target, isPrimary: true };
    this.locations.set(locationId, updated);
    return updated;
  }

  /** غیراصلی‌کردن همه شعبه‌های یک سازمان. */
  private async clearPrimary(organizationId: string): Promise<void> {
    for (const [id, location] of this.locations) {
      if (location.organizationId === organizationId && location.isPrimary) {
        this.locations.set(id, { ...location, isPrimary: false });
      }
    }
  }

  /** فقط تست: تعداد شعبه‌های اصلی یک سازمان. */
  countPrimary(organizationId: string): number {
    let count = 0;
    for (const location of this.locations.values()) {
      if (location.organizationId === organizationId && location.isPrimary) {
        count += 1;
      }
    }
    return count;
  }
}

/** repository قابلیت‌ها در حافظه. */
export class InMemoryCapabilityRepository implements CapabilityRepository {
  private readonly capabilities = new Map<string, OrganizationCapability>();

  async listByOrganization(organizationId: string): Promise<OrganizationCapability[]> {
    const result: OrganizationCapability[] = [];
    for (const capability of this.capabilities.values()) {
      if (capability.organizationId === organizationId) {
        result.push(capability);
      }
    }
    return result;
  }

  async grant(capability: OrganizationCapability): Promise<OrganizationCapability> {
    const existing = this.findExisting(capability.organizationId, capability.capability);
    if (existing !== undefined) {
      return existing;
    }
    this.capabilities.set(capability.id, capability);
    return capability;
  }

  async revoke(organizationId: string, capability: Capability): Promise<boolean> {
    const existing = this.findExisting(organizationId, capability);
    if (existing === undefined) {
      return false;
    }
    this.capabilities.delete(existing.id);
    return true;
  }

  private findExisting(
    organizationId: string,
    capability: Capability,
  ): OrganizationCapability | undefined {
    for (const record of this.capabilities.values()) {
      if (
        record.organizationId === organizationId &&
        record.capability === capability
      ) {
        return record;
      }
    }
    return undefined;
  }
}
