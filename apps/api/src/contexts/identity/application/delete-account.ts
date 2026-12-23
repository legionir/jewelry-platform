import type { AccountDeletionRepository, Clock } from './ports.js';

export async function deleteAccountUseCase(
  deps: { repository: AccountDeletionRepository; clock: Clock },
  input: { userId: string },
): Promise<'deleted' | 'already_deleted' | 'not_found'> {
  return deps.repository.deleteAndAnonymize(input.userId, deps.clock.now());
}
