import fs from 'node:fs';
const NL = String.fromCharCode(10);
// credential.ts: extend DomainError
let d = fs.readFileSync('apps/api/src/contexts/identity/domain/credential.ts', 'utf8');
function mustHave(t, x, w) { if (!t.includes(x)) throw new Error('missing[' + w + ']'); }
mustHave(d, "import { createHash, randomBytes } from 'node:crypto';", 'crypto');
d = d.replace("import { createHash, randomBytes } from 'node:crypto';",
  "import { createHash, randomBytes } from 'node:crypto';" + NL + "import { DomainError } from '../../../plugins/error-handler.js';");
const oldErr = d.slice(d.indexOf('/** خطای دامنه اعتبار. */'), d.indexOf('/** تولید secret خام'));
const newErr = '/** خطای دامنه اعتبار. */' + NL +
  'export class CredentialError extends DomainError {' + NL +
  '  constructor(code: string, message: string, statusCode = 400) {' + NL +
  '    super(code, message, statusCode);' + NL +
  "    this.name = 'CredentialError';" + NL +
  '  }' + NL +
  '}' + NL + NL +
  '/** اعتبار یافت نشد یا متعلق به کاربر نیست. */' + NL +
  'export class CredentialNotFoundError extends CredentialError {' + NL +
  '  constructor() {' + NL +
  "    super('CREDENTIAL_NOT_FOUND', 'اعتبار یافت نشد.', 404);" + NL +
  '  }' + NL +
  '}' + NL + NL +
  '/** شناسه کاربر جاری الزامی است. */' + NL +
  'export class CredentialUserRequiredError extends CredentialError {' + NL +
  '  constructor() {' + NL +
  "    super('USER_REQUIRED', 'شناسه کاربر جاری الزامی است.', 401);" + NL +
  '  }' + NL +
  '}' + NL + NL;
d = d.replace(oldErr, newErr);
fs.writeFileSync('apps/api/src/contexts/identity/domain/credential.ts', d);
// application: use typed not-found
let a = fs.readFileSync('apps/api/src/contexts/identity/application/credentials.ts', 'utf8');
mustHave(a, "import {", 'appimp');
a = a.replace("import {", "import { CredentialNotFoundError,");
a = a.split("throw new Error('CREDENTIAL_NOT_FOUND');").join('throw new CredentialNotFoundError();');
fs.writeFileSync('apps/api/src/contexts/identity/application/credentials.ts', a);
// routes: userIdOf throws typed
let r = fs.readFileSync('apps/api/src/contexts/identity/presentation/identity.routes.ts', 'utf8');
mustHave(r, "import { CredentialType } from '../domain/credential.js';", 'credimp');
r = r.replace("import { CredentialType } from '../domain/credential.js';",
  "import { CredentialType, CredentialUserRequiredError } from '../domain/credential.js';");
r = r.replace("    throw new Error('USER_REQUIRED');", '    throw new CredentialUserRequiredError();');
fs.writeFileSync('apps/api/src/contexts/identity/presentation/identity.routes.ts', r);
console.log('error types fixed');
