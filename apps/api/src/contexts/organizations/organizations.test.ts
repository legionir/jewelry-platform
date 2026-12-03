/**
 * تست‌های context organizations با repositoryهای in-memory.
 */

import { describe, expect, it } from 'vitest';
import {
  InMemoryCapabilityRepository,
  InMemoryLocationRepository,
  InMemoryOrganizationRepository,
} from './infrastructure/in-memory.repositories.js';
import { createOrganizationUseCase } from './application/create-organization.js';
import { addLocation } from './application/add-location.js';
import { setPrimaryLocation } from './application/set-primary-location.js';
import { grantCapabilityUseCase } from './application/grant-capability.js';
import { revokeCapabilityUseCase } from './application/revoke-capability.js';
import { listCapabilities } from './application/list-capabilities.js';
import { systemClock, uuidGenerator } from './application/ports.js';
import { DuplicateSlugError, InvalidCapabilityError } from './domain/errors.js';

const clock = systemClock;
const idGenerator = uuidGenerator;

function makeDeps() {
  const organizationRepository = new InMemoryOrganizationRepository();
  const locationRepository = new InMemoryLocationRepository();
  const capabilityRepository = new InMemoryCapabilityRepository();
  return { organizationRepository, locationRepository, capabilityRepository };
}

async function createOrg(deps: ReturnType<typeof makeDeps>, slug = 'org-a') {
  return createOrganizationUseCase(
    {
      organizationRepository: deps.organizationRepository,
      idGenerator,
      clock,
    },
    { name: 'سازمان آزمایشی', type: 'manufacturer', slug },
  );
}

describe('createOrganizationUseCase', () => {
  it('سازمان می‌سازد و slug یکتا تولید می‌کند', async () => {
    const deps = makeDeps();
    const result = await createOrg(deps);

    expect(result.name).toBe('سازمان آزمایشی');
    expect(result.slug).toBe('org-a');
    expect(result.type).toBe('manufacturer');
    expect(result.status).toBe('pending');
  });

  it('slug تکراری خطای DuplicateSlugError می‌دهد', async () => {
    const deps = makeDeps();
    await createOrg(deps, 'dup');

    // درج مستقیم با همان slug از طریق repository باید خطا بدهد.
    await expect(
      deps.organizationRepository.create({
        id: idGenerator.generate(),
        name: 'دیگر',
        slug: 'dup',
        type: 'retailer',
        status: 'pending',
        createdAt: clock.now(),
        updatedAt: clock.now(),
      }),
    ).rejects.toThrow(DuplicateSlugError);
  });
});

describe('addLocation / setPrimaryLocation', () => {
  it('شعبه می‌افزاید و فقط یک شعبه اصلی می‌ماند', async () => {
    const deps = makeDeps();
    const org = await createOrg(deps);

    const first = await addLocation(
      {
        organizationRepository: deps.organizationRepository,
        locationRepository: deps.locationRepository,
        idGenerator,
        clock,
      },
      { organizationId: org.id, name: 'شعبه مرکزی', isPrimary: true },
    );
    const second = await addLocation(
      {
        organizationRepository: deps.organizationRepository,
        locationRepository: deps.locationRepository,
        idGenerator,
        clock,
      },
      { organizationId: org.id, name: 'شعبه دوم', isPrimary: true },
    );

    expect(first.isPrimary).toBe(true);
    expect(second.isPrimary).toBe(true);
    // فقط یکی از دو شعبه اصلی است.
    expect(deps.locationRepository.countPrimary(org.id)).toBe(1);
  });

  it('تعیین شعبه اصلی شعبه قبلی را غیراصلی می‌کند', async () => {
    const deps = makeDeps();
    const org = await createOrg(deps);
    const locDeps = {
      organizationRepository: deps.organizationRepository,
      locationRepository: deps.locationRepository,
      idGenerator,
      clock,
    };
    const first = await addLocation(locDeps, {
      organizationId: org.id,
      name: 'اول',
      isPrimary: true,
    });
    const second = await addLocation(locDeps, {
      organizationId: org.id,
      name: 'دوم',
    });

    await setPrimaryLocation(
      {
        organizationRepository: deps.organizationRepository,
        locationRepository: deps.locationRepository,
      },
      org.id,
      second.id,
    );

    const locations = await deps.locationRepository.listByOrganization(org.id);
    const byId = new Map(locations.map((location) => [location.id, location]));
    expect(byId.get(first.id)?.isPrimary).toBe(false);
    expect(byId.get(second.id)?.isPrimary).toBe(true);
  });
});

describe('grantCapability / revokeCapability', () => {
  it('قابلیت مجاز را اعطا و سلب می‌کند', async () => {
    const deps = makeDeps();
    const org = await createOrg(deps);

    const granted = await grantCapabilityUseCase(
      {
        organizationRepository: deps.organizationRepository,
        capabilityRepository: deps.capabilityRepository,
        idGenerator,
        clock,
      },
      { organizationId: org.id, capability: 'manufacturing.custom_order' },
    );
    expect(granted.capability).toBe('manufacturing.custom_order');

    let list = await listCapabilities(
      {
        organizationRepository: deps.organizationRepository,
        capabilityRepository: deps.capabilityRepository,
      },
      org.id,
    );
    expect(list).toHaveLength(1);

    const revoked = await revokeCapabilityUseCase(
      {
        organizationRepository: deps.organizationRepository,
        capabilityRepository: deps.capabilityRepository,
      },
      { organizationId: org.id, capability: 'manufacturing.custom_order' },
    );
    expect(revoked.revoked).toBe(true);

    list = await listCapabilities(
      {
        organizationRepository: deps.organizationRepository,
        capabilityRepository: deps.capabilityRepository,
      },
      org.id,
    );
    expect(list).toHaveLength(0);
  });

  it('قابلیت نامعتبر خطای InvalidCapabilityError می‌دهد', async () => {
    const deps = makeDeps();
    const org = await createOrg(deps);

    await expect(
      grantCapabilityUseCase(
        {
          organizationRepository: deps.organizationRepository,
          capabilityRepository: deps.capabilityRepository,
          idGenerator,
          clock,
        },
        { organizationId: org.id, capability: 'not.a.real.capability' },
      ),
    ).rejects.toThrow(InvalidCapabilityError);
  });
});
