# ADR-014: Import Adapter Strategy and Historical Data Policy

- Status: Accepted
- Date: 2026-12-08
- Owners: Engineering

## Context

مهاجرت از نرم‌افزارهای قدیمی با فرمت‌های ناهمگون و داده کثیف.

## Decision Drivers

- dry-run قبل از commit واقعی.
- duplicate درون‌فایلی و رزومه‌پذیری commit.
- reconciliation بعد از ورود.

## Options Considered

- ورود مستقیم بدون dry-run (رد: ریسک فساد داده).
- adapter registry + mapping wizard + commit چندمرحله‌ای (انتخاب).

## Decision

هر فرمت adapter خودش را دارد؛ mapping ستون ذخیره می‌شود (import_mappings)؛
commit با cursor قابل‌ازسرگیری است و گزارش reconciliation تولید می‌کند.
داده تاریخی snapshot می‌ماند، بازنویسی نمی‌شود.

## Consequences

- ورود ناقص قابل‌ادامه است؛ هیچ‌وقت نیمه‌کاره رها نمی‌شود.

## Security / Data / Migration Impact

- batchها سازمان‌محور و RLSدارند.

## Rollback or Evolution Path

حذف batch واردشده با سند معکوس دامنه‌ای، نه delete فیزیکی.

## References

- jewelry-platform-spec/IMPORT_MIGRATION.md
