/** Consumer-discovery unit tests. */
import { describe, expect, it } from 'vitest';
import { answerInquiryUseCase, addFavoriteUseCase, closeInquiryUseCase, createInquiryUseCase, reviewModerationUseCase, searchSellersUseCase, submitModerationUseCase, upsertSellerProfileUseCase } from './application/discovery.js';
import { InMemoryFavoriteRepository, InMemoryInquiryRepository, InMemoryModerationRepository, InMemorySellerProfileRepository } from './infrastructure/in-memory.repositories.js';

function deps() {
  let n = 0;
  return {
    sellers: new InMemorySellerProfileRepository(),
    inquiries: new InMemoryInquiryRepository(),
    favorites: new InMemoryFavoriteRepository(),
    moderation: new InMemoryModerationRepository(),
    clock: { now: () => new Date('2026-02-01T00:00:00.000Z') },
    idGenerator: { generate: () => 'c-' + (++n) },
  };
}

describe('consumer-discovery', () => {
  it('upserts profiles and searches by city/capability', async () => {
    const d = deps();
    await upsertSellerProfileUseCase(d, { organizationId: 's1', displayName: 'گالری تهران', city: 'تهران', capabilities: ['سکه', 'شمش'] });
    await upsertSellerProfileUseCase(d, { organizationId: 's2', displayName: 'جواهر اصفهان', city: 'اصفهان', capabilities: ['سکه'] });
    const tehran = await searchSellersUseCase(d, { city: 'تهران' });
    expect(tehran.total).toBe(1);
    const coin = await searchSellersUseCase(d, { capability: 'سکه' });
    expect(coin.total).toBe(2);
    const q = await searchSellersUseCase(d, { q: 'اصفهان' });
    expect(q.total).toBe(1);
    await expect(upsertSellerProfileUseCase(d, { organizationId: 's3', displayName: 'x', city: 'تهران' })).rejects.toThrow();
  });

  it('rejects inquiry without consent and enforces sla', async () => {
    const d = deps();
    await upsertSellerProfileUseCase(d, { organizationId: 's1', displayName: 'گالری', city: 'تهران' });
    await expect(createInquiryUseCase(d, {
      sellerOrganizationId: 's1', message: 'سلام', contact: '09120000000', consentGiven: false,
    })).rejects.toThrow();
    const q = await createInquiryUseCase(d, {
      sellerOrganizationId: 's1', message: 'قیمت سکه؟', contact: '09120000000', consentGiven: true,
    });
    expect(q.dueAt.getTime() - q.createdAt.getTime()).toBe(48 * 60 * 60 * 1000);
    const ans = await answerInquiryUseCase(d, { sellerOrganizationId: 's1', inquiryId: q.id, message: 'پاسخ' });
    expect(ans.withinSla).toBe(true);
    await expect(answerInquiryUseCase(d, { sellerOrganizationId: 's1', inquiryId: q.id, message: 'دوباره' })).rejects.toThrow();
  });

  it('marks overdue inquiries', async () => {
    const d = deps();
    await upsertSellerProfileUseCase(d, { organizationId: 's1', displayName: 'گالری', city: 'تهران' });
    const q = await createInquiryUseCase(d, {
      sellerOrganizationId: 's1', message: 'سلام', contact: '09120000000', consentGiven: true,
    });
    d.clock.now = () => new Date('2026-02-10T00:00:00.000Z');
    const late = await answerInquiryUseCase(d, { sellerOrganizationId: 's1', inquiryId: q.id, message: 'دیر' });
    expect(late.withinSla).toBe(false);
  });

  it('manages favorites per consumer key', async () => {
    const d = deps();
    await addFavoriteUseCase(d, { consumerKey: 'user-1', kind: 'seller', refId: 's1' });
    await expect(addFavoriteUseCase(d, { consumerKey: 'user-1', kind: 'seller', refId: 's1' })).rejects.toThrow();
    await addFavoriteUseCase(d, { consumerKey: 'user-2', kind: 'seller', refId: 's1' });
    const mine = await d.favorites.listByConsumer('user-1');
    expect(mine.length).toBe(1);
  });

  it('runs moderation lifecycle', async () => {
    const d = deps();
    const r = await submitModerationUseCase(d, {
      targetType: 'seller', targetOrgId: 's1', targetId: 's1', reason: 'توضیح کافی برای بررسی گزارش تخلف',
    });
    expect(r.status).toBe('pending');
    await expect(submitModerationUseCase(d, {
      targetType: 'seller', targetOrgId: 's1', targetId: 's1', reason: 'کم',
    })).rejects.toThrow();
    const done = await reviewModerationUseCase(d, { targetOrgId: 's1', reportId: r.id, action: 'dismiss' });
    expect(done.status).toBe('dismissed');
    await expect(reviewModerationUseCase(d, { targetOrgId: 'other', reportId: r.id, action: 'action' })).rejects.toThrow();
  });

  it('closes inquiries', async () => {
    const d = deps();
    await upsertSellerProfileUseCase(d, { organizationId: 's1', displayName: 'گالری', city: 'تهران' });
    const q = await createInquiryUseCase(d, {
      sellerOrganizationId: 's1', message: 'سلام', contact: '09120000000', consentGiven: true,
    });
    const closed = await closeInquiryUseCase(d, { sellerOrganizationId: 's1', inquiryId: q.id });
    expect(closed.status).toBe('closed');
    await expect(closeInquiryUseCase(d, { sellerOrganizationId: 's1', inquiryId: q.id })).rejects.toThrow();
  });
});
