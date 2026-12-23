#!/usr/bin/env node
import process from 'node:process';

// Pure-Node environment validator (no external dependencies).
// Fails fast on the first missing/invalid required variable.

const REQUIRED = [
  {
    name: 'NODE_ENV',
    description: 'Runtime environment',
    allowed: ['development', 'test', 'production'],
  },
  {
    name: 'PORT',
    description: 'HTTP server port',
    validate: (value) => {
      const port = Number(value);
      return Number.isInteger(port) && port >= 1 && port <= 65535;
    },
    hint: 'integer between 1 and 65535',
  },
  {
    name: 'DATABASE_URL',
    description: 'PostgreSQL connection string',
    validate: (value) => value.startsWith('postgres://') || value.startsWith('postgresql://'),
    hint: 'must start with postgres:// or postgresql://',
  },
  {
    name: 'REDIS_URL',
    description: 'Redis connection string',
    validate: (value) => value.startsWith('redis://') || value.startsWith('rediss://'),
    hint: 'must start with redis:// or rediss://',
  },
];

const OPTIONAL_ENUMS = [
  { name: 'SMS_PROVIDER', allowed: ['fake', 'smsir', 'kavenegar'] },
  { name: 'PAYMENT_PROVIDER', allowed: ['fake', 'zarinpal', 'idpay'] },
  { name: 'TAX_ADAPTER', allowed: ['fake', 'real'] },
  { name: 'RATE_FEED', allowed: ['fake', 'real'] },
];

const OPTIONAL_URLS = [
  'SMS_PROVIDER_BASE_URL',
  'PAYMENT_PROVIDER_BASE_URL',
  'TAX_ADAPTER_BASE_URL',
  'RATE_FEED_BASE_URL',
  'NOTIFICATION_WEBHOOK_URL',
];

const OPTIONAL_TIMEOUTS = [
  'SMS_PROVIDER_TIMEOUT_MS',
  'PAYMENT_PROVIDER_TIMEOUT_MS',
  'TAX_ADAPTER_TIMEOUT_MS',
  'RATE_FEED_TIMEOUT_MS',
  'NOTIFICATION_TIMEOUT_MS',
];

const errors = [];

for (const spec of REQUIRED) {
  const value = process.env[spec.name];

  if (value === undefined || value === '') {
    errors.push(`${spec.name} is required (${spec.description})`);
    continue;
  }

  if (spec.allowed && !spec.allowed.includes(value)) {
    errors.push(`${spec.name} must be one of: ${spec.allowed.join(', ')} (got "${value}")`);
    continue;
  }

  if (spec.validate && !spec.validate(value)) {
    errors.push(`${spec.name} is invalid: expected ${spec.hint} (got "${value}")`);
  }
}

// سازگار با apps/api/src/env.ts — این کلیدها همیشه لازم‌اند (هیچ مقدار پیش‌فرض dev در کد نیست).
const REQUIRED_SECRETS = [
  { name: 'JWT_SECRET', minLength: 32 },
  { name: 'OTP_SECRET', minLength: 32 },
];

for (const spec of REQUIRED_SECRETS) {
  const value = process.env[spec.name];
  if (value === undefined || value === '') {
    errors.push(`${spec.name} is required (secret, at least ${spec.minLength} characters)`);
    continue;
  }
  if (value.length < spec.minLength) {
    errors.push(`${spec.name} must be at least ${spec.minLength} characters long`);
  }
}

// در production کلید ادمین پلتفرم و کلید امضای اسناد باید صریحاً تنظیم شده باشند.
if (process.env.NODE_ENV === 'production') {
  const adminKey = process.env.PLATFORM_ADMIN_KEY;
  if (adminKey === undefined || adminKey === '') {
    errors.push('PLATFORM_ADMIN_KEY is required in production');
  } else if (adminKey.length < 16) {
    errors.push('PLATFORM_ADMIN_KEY must be at least 16 characters long');
  }

  const docSecret = process.env.DOCUMENT_SIGNING_SECRET;
  if (docSecret === undefined || docSecret === '') {
    errors.push('DOCUMENT_SIGNING_SECRET is required in production (at least 32 characters)');
  } else if (docSecret.length < 32) {
    errors.push('DOCUMENT_SIGNING_SECRET must be at least 32 characters long');
  }
} else if (
  process.env.DOCUMENT_SIGNING_SECRET !== undefined &&
  process.env.DOCUMENT_SIGNING_SECRET !== '' &&
  process.env.DOCUMENT_SIGNING_SECRET.length < 32
) {
  errors.push('DOCUMENT_SIGNING_SECRET must be at least 32 characters long');
}

for (const spec of OPTIONAL_ENUMS) {
  const value = process.env[spec.name];
  if (value === undefined || value === '') continue;
  if (!spec.allowed.includes(value)) {
    errors.push(`${spec.name} must be one of: ${spec.allowed.join(', ')} (got "${value}")`);
  }
}

for (const name of OPTIONAL_URLS) {
  const value = process.env[name];
  if (value === undefined || value === '') continue;
  if (!value.startsWith('http://') && !value.startsWith('https://')) {
    errors.push(`${name} must start with http:// or https:// (got "${value}")`);
  }
}

for (const name of OPTIONAL_TIMEOUTS) {
  const value = process.env[name];
  if (value === undefined || value === '') continue;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    errors.push(`${name} must be a positive number of milliseconds (got "${value}")`);
  }
}

if (errors.length > 0) {
  process.stderr.write('Environment validation failed:\n');
  for (const error of errors) {
    process.stderr.write(`- ${error}\n`);
  }
  process.exit(1);
}

process.stdout.write(
  `Environment validation passed: ${REQUIRED.length} required variables + ${REQUIRED_SECRETS.length} secrets checked.\n`,
);
