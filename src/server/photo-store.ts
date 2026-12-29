// Where scale photos and documents are kept when object storage is set up in .env (Neon Object Storage, or anything else that speaks S3).
// Without those settings they stay in the database, and nothing here is used.
import { AwsClient } from 'aws4fetch';

const { AWS_ENDPOINT_URL_S3: endpoint, AWS_REGION: region = 'us-east-1', AWS_ACCESS_KEY_ID: accessKeyId, AWS_SECRET_ACCESS_KEY: secretAccessKey, PHOTO_BUCKET: bucket } = process.env;

/** Is object storage set up? */
export const hasStore = Boolean(endpoint && accessKeyId && secretAccessKey && bucket);

/** One signed request. The bucket is part of the path, not of the host name. */
async function send(path: string, init: RequestInit): Promise<Response> {
  const client = new AwsClient({ accessKeyId: accessKeyId!, secretAccessKey: secretAccessKey!, region, service: 's3', retries: 2 });
  const answer = await client.fetch(`${endpoint!.replace(/\/+$/, '')}/${bucket}/${path}`, { ...init, signal: AbortSignal.timeout(12_000) });
  if (!answer.ok) throw new Error(`Photo storage answered ${answer.status}`);
  return answer;
}
export const save = (path: string, file: Uint8Array<ArrayBuffer>, type: string) => send(path, { method: 'PUT', body: file, headers: { 'content-type': type } });
export const load = async (path: string) => new Uint8Array(await (await send(path, { method: 'GET' })).arrayBuffer());
