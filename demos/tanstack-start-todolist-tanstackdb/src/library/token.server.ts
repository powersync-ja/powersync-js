import { SignJWT } from 'jose';

// This signing key is public and only for the local Docker stack.
export function createToken() {
  return new SignJWT({})
    .setProtectedHeader({ alg: 'HS256', kid: 'demo' })
    .setAudience('ssr-demo')
    .setSubject('demo')
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(Buffer.from('ZGVtby1vbmx5LWxvY2FsLXBvd2Vyc3luYy1zc3ItcHJvb2Y', 'base64url'));
}

export async function issueToken() {
  return new Response(await createToken(), { headers: { 'Cache-Control': 'no-store' } });
}
