import { describe, expect, it } from "vitest";
import { adminLink, tokenFromInput } from "@/lib/storage";

describe("tokenFromInput", () => {
  const token = "U9WvHXUXjg6I-B8xarD69hwkjfU9QhAu8y_2DjfmLxk";

  it("accepts the full admin link, with surrounding whitespace, or the bare token", () => {
    expect(tokenFromInput(adminLink("https://pubgolf.example", token))).toBe(token);
    expect(tokenFromInput(`  ${adminLink("https://pubgolf.example", token)}\n`)).toBe(token);
    expect(tokenFromInput(token)).toBe(token);
  });

  it("rejects anything else", () => {
    for (const bad of ["", "ABC234", "https://pubgolf.example/join/ABC234", "https://x.example/admin?token=%"]) expect(tokenFromInput(bad)).toBeNull();
  });
});
