/**
 * Organizations context — routeهای سازمان (Fastify).
 *
 * routeها نازک هستند: اعتبارسنجی ورودی با zod، فراخوانی use case، و نگاشت خطا
 * به پاسخ استاندارد {error:{code,message}} (که error handler سراسری انجام می‌دهد).
 *
 * routeها به‌صورت factory ساخته می‌شوند تا در تست‌ها با وابستگی‌های in-memory
 * تزریق شوند و نیازی به PostgreSQL نباشد.
 */

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { sliceList } from '../../../common-api/pagination.js';
import { createOrganizationUseCase } from '../application/create-organization.js';
import { getOrganization } from '../application/get-organization.js';
import { updateProfile } from '../application/update-profile.js';
import { addLocation } from '../application/add-location.js';
import { listLocations } from '../application/list-locations.js';
import { setPrimaryLocation } from '../application/set-primary-location.js';
import { grantCapabilityUseCase } from '../application/grant-capability.js';
import { revokeCapabilityUseCase } from '../application/revoke-capability.js';
import { listCapabilities } from '../application/list-capabilities.js';
import { ORGANIZATION_TYPES, ORGANIZATION_STATUSES } from '../domain/organization.js';
import { CAPABILITIES } from '../domain/capability.js';
import type {
  CapabilityRepository,
  Clock,
  IdGenerator,
  LocationRepository,
  OrganizationRepository,
} from '../application/ports.js';

/** schema ایجاد سازمان. */
const createOrganizationSchema = z.object({
  name: z.string().min(2).max(200),
  type: z.enum(ORGANIZATION_TYPES as unknown as [string, ...string[]]),
  slug: z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(64)
    .optional(),
});

/** schema به‌روزرسانی پروفایل. */
const updateProfileSchema = z
  .object({
    name: z.string().min(2).max(200).optional(),
    type: z.enum(ORGANIZATION_TYPES as unknown as [string, ...string[]]).optional(),
    status: z.enum(ORGANIZATION_STATUSES as unknown as [string, ...string[]]).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'حداقل یک فیلد باید ارسال شود.',
  });

/** schema افزودن شعبه. */
const addLocationSchema = z.object({
  name: z.string().min(1).max(200),
  address: z.string().max(500).optional(),
  city: z.string().max(100).optional(),
  province: z.string().max(100).optional(),
  isPrimary: z.boolean().optional(),
});

/** schema اعطای قابلیت. */
const grantCapabilitySchema = z.object({
  capability: z.enum(CAPABILITIES as unknown as [string, ...string[]]),
});

/** وابستگی‌های تزریق‌شونده به routeهای organizations. */
export interface OrganizationRoutesDeps {
  organizationRepository: OrganizationRepository;
  locationRepository: LocationRepository;
  capabilityRepository: CapabilityRepository;
  clock: Clock;
  idGenerator: IdGenerator;
  /**
   * قلاب پس از ایجاد سازمان (مثلاً شروع خودکار trial اشتراک پلتفرم).
   * خطای قلاب نباید ایجاد سازمان را شکست دهد.
   */
  onOrganizationCreated?: (organization: { id: string; type: string }) => Promise<void>;
}

/** ثبت routeهای organizations روی instance. */
export function registerOrganizationRoutes(
  app: FastifyInstance,
  deps: OrganizationRoutesDeps,
): void {
  // POST /organizations — ایجاد سازمان.
  app.post('/organizations', async (request, reply) => {
    const body = createOrganizationSchema.parse(request.body);
    const result = await createOrganizationUseCase(
      {
        organizationRepository: deps.organizationRepository,
        idGenerator: deps.idGenerator,
        clock: deps.clock,
      },
      { name: body.name, type: body.type, ...(body.slug !== undefined ? { slug: body.slug } : {}) },
    );
    if (deps.onOrganizationCreated !== undefined) {
      try {
        await deps.onOrganizationCreated({ id: result.id, type: result.type });
      } catch (error) {
        request.log.warn({ err: error, organizationId: result.id }, 'auto trial provisioning failed');
      }
    }
    return reply.status(201).send(result);
  });

  // GET /organizations/:id — خواندن سازمان.
  app.get('/organizations/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const result = await getOrganization(
      { organizationRepository: deps.organizationRepository },
      id,
    );
    return reply.status(200).send(result);
  });

  // PATCH /organizations/:id/profile — به‌روزرسانی پروفایل.
  app.patch('/organizations/:id/profile', async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = updateProfileSchema.parse(request.body);
    await updateProfile(
      { organizationRepository: deps.organizationRepository, clock: deps.clock },
      id,
      {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.type !== undefined ? { type: body.type } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
      },
    );
    return reply.status(200).send({ updated: true });
  });

  // POST /organizations/:id/locations — افزودن شعبه.
  app.post('/organizations/:id/locations', async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = addLocationSchema.parse(request.body);
    const result = await addLocation(
      {
        organizationRepository: deps.organizationRepository,
        locationRepository: deps.locationRepository,
        idGenerator: deps.idGenerator,
        clock: deps.clock,
      },
      {
        organizationId: id,
        name: body.name,
        address: body.address ?? null,
        city: body.city ?? null,
        province: body.province ?? null,
        isPrimary: body.isPrimary ?? false,
      },
    );
    return reply.status(201).send(result);
  });

  // GET /organizations/:id/locations — فهرست شعبه‌ها.
  app.get('/organizations/:id/locations', async (request, reply) => {
    const { id } = request.params as { id: string };
    const result = await listLocations(
      {
        organizationRepository: deps.organizationRepository,
        locationRepository: deps.locationRepository,
      },
      id,
    );
    const query = z
      .object({
        limit: z.coerce.number().int().min(1).max(500).optional(),
        offset: z.coerce.number().int().min(0).optional(),
      })
      .parse(request.query);
    const page = sliceList(result, query);
    return reply.status(200).send({ locations: page.items, total: page.total, limit: page.limit, offset: page.offset, hasMore: page.hasMore });
  });

  // PUT /organizations/:id/locations/:locId/primary — تعیین شعبه اصلی.
  app.put('/organizations/:id/locations/:locId/primary', async (request, reply) => {
    const { id, locId } = request.params as { id: string; locId: string };
    await setPrimaryLocation(
      {
        organizationRepository: deps.organizationRepository,
        locationRepository: deps.locationRepository,
      },
      id,
      locId,
    );
    return reply.status(200).send({ updated: true });
  });

  // POST /organizations/:id/capabilities — اعطای قابلیت.
  app.post('/organizations/:id/capabilities', async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = grantCapabilitySchema.parse(request.body);
    const result = await grantCapabilityUseCase(
      {
        organizationRepository: deps.organizationRepository,
        capabilityRepository: deps.capabilityRepository,
        idGenerator: deps.idGenerator,
        clock: deps.clock,
      },
      { organizationId: id, capability: body.capability },
    );
    return reply.status(201).send(result);
  });

  // DELETE /organizations/:id/capabilities/:cap — سلب قابلیت.
  app.delete('/organizations/:id/capabilities/:cap', async (request, reply) => {
    const { id, cap } = request.params as { id: string; cap: string };
    const result = await revokeCapabilityUseCase(
      {
        organizationRepository: deps.organizationRepository,
        capabilityRepository: deps.capabilityRepository,
      },
      { organizationId: id, capability: cap },
    );
    return reply.status(200).send(result);
  });

  // GET /organizations/:id/capabilities — فهرست قابلیت‌ها.
  app.get('/organizations/:id/capabilities', async (request, reply) => {
    const { id } = request.params as { id: string };
    const result = await listCapabilities(
      {
        organizationRepository: deps.organizationRepository,
        capabilityRepository: deps.capabilityRepository,
      },
      id,
    );
    const query = z
      .object({
        limit: z.coerce.number().int().min(1).max(500).optional(),
        offset: z.coerce.number().int().min(0).optional(),
      })
      .parse(request.query);
    const page = sliceList(result, query);
    return reply.status(200).send({ capabilities: page.items, total: page.total, limit: page.limit, offset: page.offset, hasMore: page.hasMore });
  });
}
