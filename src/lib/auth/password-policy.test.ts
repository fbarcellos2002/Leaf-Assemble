import { describe, expect, it } from "vitest";

import { isPasswordPolicySatisfied, passwordPolicySchema } from "@/lib/auth/password-policy";

describe("política de senha", () => {
  it("aceita senhas com pelo menos 8 caracteres, maiúscula, minúscula, número e símbolo", () => {
    expect(isPasswordPolicySatisfied("Leaf@2026")).toBe(true);
    expect(passwordPolicySchema.safeParse("Montagem#1").success).toBe(true);
  });

  it("rejeita senhas curtas, longas demais ou sem algum requisito obrigatório", () => {
    expect(isPasswordPolicySatisfied("Ab1!234")).toBe(false);
    expect(isPasswordPolicySatisfied("leaf@2026")).toBe(false);
    expect(isPasswordPolicySatisfied("LEAF@2026")).toBe(false);
    expect(isPasswordPolicySatisfied("Leaf@abcd")).toBe(false);
    expect(isPasswordPolicySatisfied("Leaf2026")).toBe(false);
    expect(isPasswordPolicySatisfied(`A1a!${"x".repeat(125)}`)).toBe(false);
    expect(passwordPolicySchema.safeParse("senha-simples").success).toBe(false);
  });
});
