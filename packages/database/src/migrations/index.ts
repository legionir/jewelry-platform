/**
 * @jip/database — فهرست مرتب migrationها.
 *
 * هر migration جدید باید با شماره یکتا و به ترتیب صعودی به این آرایه اضافه شود.
 * runner فقط migrationهای اجرانشده را اجرا می‌کند، بنابراین ترتیب این آرایه
 * باید ترتیب واقعی تحول اسکیما باشد.
 */

import type { Migration } from './runner.ts';
import { migration as initial } from './001_initial.ts';

export const migrations: readonly Migration[] = [
  initial,
];

export { runMigrations } from './runner.ts';
export type { Migration, MigrationResult } from './runner.ts';
