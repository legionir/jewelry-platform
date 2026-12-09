import fs from 'node:fs';
const NL = String.fromCharCode(10);
const P = 'apps/api/src/routes/index.ts';
let t = fs.readFileSync(P, 'utf8');
function mustHave(x, w) { if (!t.includes(x)) throw new Error('missing[' + w + ']: ' + x.slice(0, 80)); }
// 1. imports (insert before registerRoutes function)
const imports = [
  "import { registerIdentityRoutes, type IdentityRoutesDeps } from '../contexts/identity/presentation/identity.routes.js';",
  "import { InMemoryUserRepository, InMemoryOtpRepository, InMemorySessionRepository } from '../contexts/identity/infrastructure/in-memory.repositories.js';",
  "import { FakeSmsProvider } from '../contexts/identity/infrastructure/sms-provider.js';",
  "import { registerOrganizationRoutes, type OrganizationRoutesDeps } from '../contexts/organizations/presentation/organizations.routes.js';",
  "import { InMemoryOrganizationRepository, InMemoryLocationRepository, InMemoryCapabilityRepository } from '../contexts/organizations/infrastructure/in-memory.repositories.js';",
  "import { registerMembershipRoutes, type MembershipRoutesDeps } from '../contexts/memberships/presentation/membership.routes.js';",
  "import { InMemoryMembershipRepository, InMemoryInvitationRepository, InMemoryUserDirectory } from '../contexts/memberships/infrastructure/in-memory.repositories.js';",
  "import { FakeInvitationSmsSender } from '../contexts/memberships/infrastructure/fake-sms-sender.js';",
  "import { registerGoldLedgerRoutes, type GoldLedgerRoutesDeps } from '../contexts/gold-ledger/presentation/gold-ledger.routes.js';",
  "import { InMemoryMetalAccountRepository, InMemoryMetalMovementRepository } from '../contexts/gold-ledger/infrastructure/in-memory.repositories.js';",
  "import { registerFinancialRoutes, type FinancialRoutesDeps } from '../contexts/financial-accounting/presentation/financial.routes.js';",
  "import { InMemoryAccountRepository, InMemoryJournalEntryRepository, InMemoryPartyLedgerRepository, InMemoryReceiptRepository, InMemoryPaymentRepository } from '../contexts/financial-accounting/infrastructure/in-memory.repositories.js';",
  "import { registerInventoryRoutes, type InventoryRoutesDeps } from '../contexts/inventory/presentation/inventory.routes.js';",
  "import { InMemoryWarehouseRepository, InMemoryLocationRepository as InMemoryInventoryLocationRepository, InMemoryLotRepository, InMemoryReservationRepository, InMemoryStockMovementRepository } from '../contexts/inventory/infrastructure/in-memory.repositories.js';",
  "import { registerNetworkRoutes, type NetworkRoutesDeps } from '../contexts/network/presentation/network.routes.js';",
  "import { InMemoryRelationshipRepository, InMemoryConsentRepository } from '../contexts/network/infrastructure/in-memory.repositories.js';",
  "import { registerNotificationRoutes, type NotificationRoutesDeps } from '../contexts/notifications/presentation/notification.routes.js';",
  "import { InMemoryNotificationRepository } from '../contexts/notifications/infrastructure/in-memory.repositories.js';",
].join(NL);
const sig = 'export function registerRoutes(app: FastifyInstance): void {';
mustHave(sig, 'sig');
const optsIface = 'export interface RegisterRoutesOptions {' + NL + '  /** secret هش OTP (env OTP_SECRET)؛ بدون آن routeهای identity سوار نمی‌شوند. */' + NL + '  otpSecret?: string;' + NL + '  /** secret امضای JWT (env JWT_SECRET)؛ بدون آن routeهای identity سوار نمی‌شوند. */' + NL + '  jwtSecret?: string;' + NL + '}' + NL + NL;
t = t.replace(sig, imports + NL + NL + optsIface + 'export function registerRoutes(app: FastifyInstance, opts?: RegisterRoutesOptions): void {');
// 2. wiring blocks before final close of registerRoutes (anchor on ops register line)
const anchor = '  registerOpsRoutes(app, opsDeps);';
mustHave(anchor, 'ops');
const blocks = [
  '',
  '  // Identity: OTP/session (SPEC API §3). بدون secrets سوار نمی‌شود.',
  '  if (opts !== undefined && opts.otpSecret !== undefined && opts.jwtSecret !== undefined) {',
  '    const identityDeps: IdentityRoutesDeps = {',
  '      otpRepository: new InMemoryOtpRepository(),',
  '      userRepository: new InMemoryUserRepository(),',
  '      sessionRepository: new InMemorySessionRepository(),',
  '      smsProvider: new FakeSmsProvider(),',
  '      clock: systemClock,',
  '      idGenerator: uuidGenerator,',
  '      otpSecret: opts.otpSecret,',
  '      jwtSecret: opts.jwtSecret,',
  '    };',
  '    registerIdentityRoutes(app, identityDeps);',
  '  }',
  '',
  '  const organizationDeps: OrganizationRoutesDeps = {',
  '    organizationRepository: new InMemoryOrganizationRepository(),',
  '    locationRepository: new InMemoryLocationRepository(),',
  '    capabilityRepository: new InMemoryCapabilityRepository(),',
  '    clock: systemClock,',
  '    idGenerator: uuidGenerator,',
  '  };',
  '  registerOrganizationRoutes(app, organizationDeps);',
  '',
  '  const membershipDeps: MembershipRoutesDeps = {',
  '    membershipRepository: new InMemoryMembershipRepository(),',
  '    invitationRepository: new InMemoryInvitationRepository(),',
  '    userDirectory: new InMemoryUserDirectory(),',
  '    smsSender: new FakeInvitationSmsSender(),',
  '    clock: systemClock,',
  '    idGenerator: uuidGenerator,',
  '  };',
  '  registerMembershipRoutes(app, membershipDeps);',
  '',
  '  const metalAccountRepository = new InMemoryMetalAccountRepository();',
  '  const metalMovementRepository = new InMemoryMetalMovementRepository();',
  '  const goldLedgerDeps: GoldLedgerRoutesDeps = {',
  '    metalAccountRepository,',
  '    metalMovementRepository,',
  '    idGenerator: uuidGenerator,',
  '    createMetalAccountDeps: { metalAccountRepository, idGenerator: uuidGenerator },',
  '  };',
  '  registerGoldLedgerRoutes(app, goldLedgerDeps);',
  '',
  '  const financialDeps: FinancialRoutesDeps = {',
  '    accountRepository: new InMemoryAccountRepository(),',
  '    journalEntryRepository: new InMemoryJournalEntryRepository(),',
  '    partyLedgerRepository: new InMemoryPartyLedgerRepository(),',
  '    receiptRepository: new InMemoryReceiptRepository(),',
  '    paymentRepository: new InMemoryPaymentRepository(),',
  '  };',
  '  registerFinancialRoutes(app, financialDeps);',
  '',
  '  const inventoryDeps: InventoryRoutesDeps = {',
  '    warehouseRepository: new InMemoryWarehouseRepository(),',
  '    locationRepository: new InMemoryInventoryLocationRepository(),',
  '    lotRepository: new InMemoryLotRepository(),',
  '    reservationRepository: new InMemoryReservationRepository(),',
  '    movementRepository: new InMemoryStockMovementRepository(),',
  '    clock: systemClock,',
  '    idGenerator: uuidGenerator,',
  '  };',
  '  registerInventoryRoutes(app, inventoryDeps);',
  '',
  '  const networkDeps: NetworkRoutesDeps = {',
  '    relationshipRepository: new InMemoryRelationshipRepository(),',
  '    consentRepository: new InMemoryConsentRepository(),',
  '    clock: systemClock,',
  '    idGenerator: uuidGenerator,',
  '  };',
  '  registerNetworkRoutes(app, networkDeps);',
  '',
  '  const notificationDeps: NotificationRoutesDeps = {',
  '    notificationRepository: new InMemoryNotificationRepository(),',
  '    clock: systemClock,',
  '    idGenerator: uuidGenerator,',
  '  };',
  '  registerNotificationRoutes(app, notificationDeps);',
].join(NL);
t = t.replace(anchor, blocks + NL + anchor);
fs.writeFileSync(P, t);
console.log('wired OK, lines:' + t.split(/\r?\n/).length);
// 3. app.ts passes secrets
const A = 'apps/api/src/app.ts';
let a = fs.readFileSync(A, 'utf8');
const ac = '  registerRoutes(app);';
if (!a.includes(ac)) throw new Error('app anchor missing');
a = a.replace(ac, '  registerRoutes(app, { otpSecret: env.OTP_SECRET, jwtSecret: env.JWT_SECRET });');
fs.writeFileSync(A, a);
console.log('app.ts patched');
