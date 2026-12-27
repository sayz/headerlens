export const example = `HTTP/2 200
Content-Type: text/html; charset=utf-8
Content-Security-Policy: default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'
Strict-Transport-Security: max-age=31536000
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Set-Cookie: example=demo; Secure; HttpOnly; SameSite=Lax`;
export const reviewExample = `HTTP/1.1 200 OK
Content-Type: text/html; charset=utf-8
Content-Security-Policy-Report-Only: default-src 'self'
X-Frame-Options: ALLOW-FROM https://example.com
Referrer-Policy: unsafe-url
Set-Cookie: example=demo; SameSite=None
Access-Control-Allow-Origin: *
Access-Control-Allow-Credentials: true`;
