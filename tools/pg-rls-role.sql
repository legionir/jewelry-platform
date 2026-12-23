-- نقش برنامه برای اثبات RLS با کاربر غیر-superuser (BE-PRC-04/BE-PRD-04).
-- اجرا پس از migrationها با کاربر مالک اسکیما (postgres):
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f tools/pg-rls-role.sql
-- سپس تست‌ها با DATABASE_URL=postgres://jip_app:jip_app@localhost:5432/jip
-- و PG_SKIP_MIGRATIONS=1 اجرا می‌شوند (migrationها قبلاً با مالک اجرا شده‌اند).
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'jip_app') THEN
    CREATE ROLE jip_app LOGIN PASSWORD 'jip_app' NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
  END IF;
END $$;
GRANT CONNECT ON DATABASE jip TO jip_app;
GRANT USAGE ON SCHEMA public TO jip_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO jip_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO jip_app;
