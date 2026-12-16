import { z } from "zod";

export const minimumPasswordLength = 8;
export const maximumPasswordLength = 128;

export const passwordPolicyMessage =
  "Use no mínimo 8 caracteres, incluindo uma letra maiúscula, uma minúscula, um número e um caractere especial.";

export const passwordPolicyPattern =
  "(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9])(?=.*[^A-Za-z0-9]).{8,}";

export function isPasswordPolicySatisfied(password: string) {
  const length = [...password].length;
  return (
    length >= minimumPasswordLength &&
    password.length <= maximumPasswordLength &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /[0-9]/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

export const passwordPolicySchema = z
  .string()
  .min(minimumPasswordLength, passwordPolicyMessage)
  .max(maximumPasswordLength, passwordPolicyMessage)
  .refine(isPasswordPolicySatisfied, passwordPolicyMessage);
