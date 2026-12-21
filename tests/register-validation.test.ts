import { describe, expect, it } from "vitest";
import { registerUserSchema } from "@/server/submissions/schemas";

describe("registerUserSchema", () => {
  it("menerima kata sandi sampai 72 byte", () => {
    const result = registerUserSchema.safeParse({
      name: "Kontributor Uji",
      email: "kontributor@example.test",
      password: "a".repeat(72),
    });
    expect(result.success).toBe(true);
  });

  it("menolak kata sandi lebih dari 72 byte (batas bcrypt)", () => {
    const ascii = registerUserSchema.safeParse({
      name: "Kontributor Uji",
      email: "kontributor@example.test",
      password: "a".repeat(73),
    });
    expect(ascii.success).toBe(false);

    const multibyte = registerUserSchema.safeParse({
      name: "Kontributor Uji",
      email: "kontributor@example.test",
      password: "é".repeat(37), // 74 byte UTF-8
    });
    expect(multibyte.success).toBe(false);
  });
});
