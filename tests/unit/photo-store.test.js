// Photos in object storage: sent to a small stand-in for S3 that checks the signature by itself, the way Amazon describes it (Signature Version 4).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHash, createHmac } from 'node:crypto';

const KEY = 'AKIATEST', SECRET = 'a test secret, not a real one', REGION = 'ap-southeast-1';
const sha = (x) => createHash('sha256').update(x).digest('hex');
const mac = (key, x) => createHmac('sha256', key).update(x).digest();

/** Works out the signature again from what arrived; true when it is the same. */
function rightlySigned(req, body) {
  const [, id, day, region, names, signature] = req.headers.authorization?.match(/^AWS4-HMAC-SHA256 Credential=([^/]+)\/(\d{8})\/([^/]+)\/s3\/aws4_request, ?SignedHeaders=([^,]+), ?Signature=([0-9a-f]{64})$/) ?? [];
  const time = req.headers['x-amz-date'], hash = req.headers['x-amz-content-sha256'];
  if (id !== KEY || region !== REGION || !time?.startsWith(day) || Math.abs(Date.now() - Date.parse(time.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/, '$1-$2-$3T$4:$5:$6Z'))) > 60000) return false;
  if (!names.split(';').includes('host') || !names.split(';').includes('x-amz-date') || (hash !== 'UNSIGNED-PAYLOAD' && hash !== sha(body))) return false;
  const url = new URL(req.url, 'http://x'), headers = names.split(';').map((n) => `${n}:${String(req.headers[n]).trim()}\n`).join('');
  const asked = [req.method, url.pathname, url.search.slice(1), headers, names, hash].join('\n');
  const key = [day, REGION, 's3', 'aws4_request'].reduce(mac, `AWS4${SECRET}`);
  return mac(key, ['AWS4-HMAC-SHA256', time, `${day}/${REGION}/s3/aws4_request`, sha(asked)].join('\n')).toString('hex') === signature;
}

const files = new Map();
let server, store, broken = false;
before(async () => {
  server = createServer(async (req, res) => {
    const parts = [];
    for await (const part of req) parts.push(part);
    const body = Buffer.concat(parts);
    if (broken) return res.writeHead(403).end('<Error/>');
    if (!rightlySigned(req, body)) return res.writeHead(403).end('SignatureDoesNotMatch');
    if (req.method === 'PUT') { files.set(req.url, { body, type: req.headers['content-type'] }); return res.end(); }
    return files.has(req.url) ? res.end(files.get(req.url).body) : res.writeHead(404).end();
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  Object.assign(process.env, { AWS_ENDPOINT_URL_S3: `http://127.0.0.1:${server.address().port}/`, AWS_REGION: REGION, AWS_ACCESS_KEY_ID: KEY, AWS_SECRET_ACCESS_KEY: SECRET, PHOTO_BUCKET: 'scale' });
  store = await import('../../src/server/photo-store.ts');
});
after(() => server.close());

const PATH = '0b9f2c1e-1111-4222-8333-444455556666/0b9f2c1e-7777-4888-8999-aaaabbbbcccc.jpg';

test('a photo goes up signed and comes back the same', async () => {
  assert.equal(store.hasStore, true);
  const photo = new Uint8Array([0xff, 0xd8, 0xff, ...Array(5000).fill(9)]);
  await store.save(PATH, photo, 'image/jpeg');
  assert.deepEqual([...files.keys()], [`/scale/${PATH}`], 'the bucket is in the path');
  assert.equal(files.get(`/scale/${PATH}`).type, 'image/jpeg');
  assert.deepEqual(await store.load(PATH), photo);
});
test('a "no" from the storage is an error, so the row in the database is not kept', async () => {
  await assert.rejects(store.load(PATH.replace('0b9f', 'ffff')), /404/);
  broken = true;
  await assert.rejects(store.save(PATH, new Uint8Array([1]), 'image/jpeg'), /403/);
});
test('the stand-in really checks: a changed request is refused', async () => {
  broken = false;
  const { AwsClient } = await import('aws4fetch');
  const url = `${process.env.AWS_ENDPOINT_URL_S3}scale/${PATH}`, wrong = new AwsClient({ accessKeyId: KEY, secretAccessKey: 'another secret', region: REGION, service: 's3', retries: 0 });
  assert.equal((await wrong.fetch(url)).status, 403);
  const signed = await new AwsClient({ accessKeyId: KEY, secretAccessKey: SECRET, region: REGION, service: 's3' }).sign(url);
  assert.equal((await fetch(url.replace('scale', 'other'), { headers: signed.headers })).status, 403);
  assert.equal((await fetch(signed)).status, 200);
});
