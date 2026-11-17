/** Password hashing round-trip: node server/password.test.mjs */
import { hashPassword, verifyPassword } from './password.js';

let pass = 0;
let fail = 0;
const eq = (label, actual, expected) => {
  if (JSON.stringify(actual) === JSON.stringify(expected)) { pass++; console.log(`  ok   ${label}`); }
  else { fail++; console.log(`  FAIL ${label}\n         got ${actual}, expected ${expected}`); }
};

const secret = 'correct horse battery staple';
const hash = await hashPassword(secret);

console.log('\nhash format');
eq('is scrypt-tagged', hash.startsWith('scrypt$16384$8$1$'), true);
eq('has 6 $-separated parts', hash.split('$').length, 6);

console.log('\nverification');
eq('accepts the right password', await verifyPassword(secret, hash), true);
eq('rejects the wrong password', await verifyPassword('wrong', hash), false);
eq('rejects a near-miss', await verifyPassword(secret + ' ', hash), false);
eq('rejects empty', await verifyPassword('', hash), false);

console.log('\nsalting');
const second = await hashPassword(secret);
eq('same password hashes differently each time', hash !== second, true);
eq('but both still verify', await verifyPassword(secret, second), true);

console.log('\nmalformed stored values are rejected, not thrown');
for (const bad of ['', 'garbage', 'scrypt$1$2$3', 'bcrypt$a$b$c$d$e', null, undefined]) {
  eq(`rejects ${JSON.stringify(bad)}`, await verifyPassword(secret, bad), false);
}

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
