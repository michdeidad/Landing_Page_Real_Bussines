import { describe, expect, it } from "vitest";
import { getSecurityHeaders } from "./_core/security";

describe("security headers", () => {
  it("allows the managed preview frame only in development", () => {
    const headers = getSecurityHeaders(true);
    expect(headers["X-Frame-Options"]).toBeUndefined();
    expect(headers["Cross-Origin-Resource-Policy"]).toBe("cross-origin");
    expect(headers["Content-Security-Policy"]).toContain("https://manus.im");
    expect(headers["Content-Security-Policy"]).toContain("https://*.manus.computer");
    expect(headers["Content-Security-Policy"]).toContain("http://localhost:*");
  });

  it("keeps production protected against framing", () => {
    const headers = getSecurityHeaders(false);
    expect(headers["X-Frame-Options"]).toBe("DENY");
    expect(headers["Cross-Origin-Resource-Policy"]).toBe("same-site");
    expect(headers["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
    expect(headers["Strict-Transport-Security"]).toContain("max-age=31536000");
  });
});
