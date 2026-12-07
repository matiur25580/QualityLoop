import { describe, expect, it } from "vitest";
import { extractBearerToken } from "./auth.middleware.js";

describe("extractBearerToken", () => {
  it("accepts the standard bearer scheme", () => {
    expect(extractBearerToken("Bearer access-token")).toBe("access-token");
  });

  it("accepts a case-insensitive scheme and surrounding whitespace", () => {
    expect(extractBearerToken("  bearer   access-token  ")).toBe("access-token");
  });

  it.each([undefined, "", "Basic access-token", "Bearer", "Bearer token extra", "Bearer   "])(
    "rejects malformed authorization headers",
    header => expect(extractBearerToken(header)).toBeNull()
  );
});
