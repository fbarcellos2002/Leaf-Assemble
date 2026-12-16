"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { passwordPolicySchema } from "@/lib/auth/password-policy";
import { createClient } from "@/lib/supabase/server";

const resetPasswordSchema = z
  .object({
    password: passwordPolicySchema,
    confirmation: z.string(),
  })
  .refine((data) => data.password === data.confirmation, { path: ["confirmation"] });

export async function updatePassword(formData: FormData) {
  const parsed = resetPasswordSchema.safeParse({
    password: formData.get("password"),
    confirmation: formData.get("confirmation"),
  });
  if (!parsed.success) redirect("/reset-password?error=invalid-password");

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) redirect("/login");

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) redirect("/reset-password?error=update-failed");
  redirect("/dashboard?notice=password-updated");
}
