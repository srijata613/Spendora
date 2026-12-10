import "server-only";

import { Resend } from "resend";
import { z } from "zod";

const emailPayloadSchema = z
  .object({
    to: z.union([
      z.string().email(),
      z.array(z.string().email()).min(1).max(20),
    ]),

    subject: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .refine(
        (value) => !/[\r\n]/.test(value),
        {
          message: "Email subject cannot contain line breaks.",
        }
      ),

    react: z.unknown().optional(),

    text: z.string().max(20_000).optional(),

    html: z.string().max(100_000).optional(),
  })
  .refine(
    (value) => value.react || value.text || value.html,
    {
      message: "An email body is required.",
    }
  );

export async function sendEmail(payload) {
  const input = emailPayloadSchema.parse(payload);

  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey) {
    throw new Error("RESEND_API_KEY is not configured.");
  }

  const resend = new Resend(apiKey);

  const { data, error } = await resend.emails.send({
    from:
      process.env.RESEND_FROM_EMAIL ||
      "Spendora <onboarding@resend.dev>",

    ...input,
  });

  if (error) {
    console.error("Resend delivery failed:", error.message);

    throw new Error("Email could not be sent.");
  }

  return data;
}