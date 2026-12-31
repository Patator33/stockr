import test from 'node:test';
import assert from 'node:assert/strict';
process.env.SESSION_SECRET = 'secret-de-test-0123456789-0123456789';
const { signToken, verifyToken, sessionSecretProblem } = await import('../lib/sessionToken.ts');
const { readBodyLimited } = await import('../lib/readBody.ts');
const DAY = 86400000;

test('un jeton signé est accepté', () => assert.deepEqual(verifyToken(signToken('u1')), { userId: 'u1' }));
test('ancien jeton non signé refusé', () => {
  const old = Buffer.from(JSON.stringify({ userId: 'u1', ts: Date.now() })).toString('base64');
  assert.equal(verifyToken(old), null);
  assert.equal(verifyToken(`${old}.`), null);
});
test('charge modifiée ou signature fausse refusée', () => {
  const sig = signToken('u1').split('.')[1];
  const forged = Buffer.from(JSON.stringify({ userId: 'u2', ts: Date.now() })).toString('base64url');
  assert.equal(verifyToken(`${forged}.${sig}`), null);
  for (const bad of ['', '.', 'a.b', 'a.b.c', `${forged}.${'A'.repeat(43)}`]) assert.equal(verifyToken(bad), null);
});
test('signé avec un autre secret : refusé', () => {
  const token = signToken('u1');
  const keep = process.env.SESSION_SECRET;
  process.env.SESSION_SECRET = 'un-autre-secret-0123456789-0123456789';
  assert.equal(verifyToken(token), null);
  process.env.SESSION_SECRET = keep;
});
test('expire après 90 jours', () => {
  assert.ok(verifyToken(signToken('u1', Date.now() - 89 * DAY)));
  assert.equal(verifyToken(signToken('u1', Date.now() - 91 * DAY)), null);
  assert.equal(verifyToken(signToken('u1', Date.now() + DAY)), null);
});
test('secrets refusés', () => {
  assert.ok(sessionSecretProblem(''));
  assert.ok(sessionSecretProblem('changez_moi_par_une_cle_de_64_caracteres_aleatoires_xxxxxxxxx'));
  assert.ok(sessionSecretProblem('court'));
  assert.equal(sessionSecretProblem('a'.repeat(64)), null);
});
test('corps trop lourd coupé en cours de lecture, sans Content-Length', async () => {
  let sent = 0;
  const body = new ReadableStream({ pull(c) { sent++; c.enqueue(new Uint8Array(1000)); } }); // sans fin
  assert.equal(await readBodyLimited(new Request('http://x', { method: 'PUT', body, duplex: 'half' }), 5000), null);
  assert.ok(sent < 10);
  const ok = await readBodyLimited(new Request('http://x', { method: 'PUT', body: new Uint8Array(5000) }), 5000);
  assert.equal(ok.length, 5000);
});
