export function getSecurityHeaders(isDevelopment: boolean) {
  const frameAncestors = isDevelopment
    ? "'self' https://manus.im https://*.manus.im https://*.manus.computer https://*.manuspre.computer https://*.manus-asia.computer https://*.manusvm.computer https://*.manuscomputer.ai http://localhost:* http://127.0.0.1:*"
    : "'none'";

  const contentSecurityPolicy = isDevelopment
    ? `default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors ${frameAncestors}; img-src 'self' data: blob: https:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; script-src 'self' 'unsafe-inline' 'unsafe-eval' https:; connect-src 'self' https: ws: wss:;`
    : `default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors ${frameAncestors}; img-src 'self' data: blob: https:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; script-src 'self' https:; connect-src 'self' https: wss:; form-action 'self' https:; upgrade-insecure-requests;`;

  return {
    "X-Content-Type-Options": "nosniff",
    ...(isDevelopment ? {} : { "X-Frame-Options": "DENY" }),
    "X-DNS-Prefetch-Control": "off",
    "X-Permitted-Cross-Domain-Policies": "none",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
    "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
    "Cross-Origin-Resource-Policy": isDevelopment ? "cross-origin" : "same-site",
    "Content-Security-Policy": contentSecurityPolicy,
    ...(isDevelopment ? {} : { "Strict-Transport-Security": "max-age=31536000; includeSubDomains" }),
  };
}
