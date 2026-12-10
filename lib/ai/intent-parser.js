
import { GoogleGenerativeAI } from "@google/generative-ai";
import { z } from "zod";

const intentSchema = z.discriminatedUnion("intent", [
  z.object({
    intent: z.literal("category_spending"),
    category: z.string().trim().min(1).max(80),
  }),
  z.object({
    intent: z.enum([
      "total_spending",
      "total_income",
      "subscription_count",
      "debt_total",
    ]),
  }),
]);

function fallbackIntent(question) {
  const value = question.toLowerCase();

  if (/\b(income|earned|salary|money came in)\b/.test(value)) {
    return { intent: "total_income" };
  }

  if (/\b(subscription|recurring payment|recurring expense)\b/.test(value)) {
    return { intent: "subscription_count" };
  }

  if (/\b(debt|loan|owe|outstanding balance)\b/.test(value)) {
    return { intent: "debt_total" };
  }

  if (/\b(spent|spending|expenses|expense)\b/.test(value)) {
    return { intent: "total_spending" };
  }

  return { intent: "unknown" };
}

export async function parseFinanceIntent(question) {
  const safeQuestion = z
    .string()
    .trim()
    .min(1)
    .max(1000)
    .parse(question);

  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    return fallbackIntent(safeQuestion);
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({
    model: "gemini-2.5-flash",
  });

  const prompt = `
You classify a question for a personal-finance application.
Return only one valid JSON object, with no markdown or explanation.

Allowed intents:
- category_spending: requires a category string
- total_spending
- total_income
- subscription_count
- debt_total

Examples:
Question: "How much did I spend on food?"
{"intent":"category_spending","category":"Food"}
Question: "What is my total spending?"
{"intent":"total_spending"}
Question: "How much income did I receive?"
{"intent":"total_income"}
Question: "How many recurring payments do I have?"
{"intent":"subscription_count"}
Question: "How much debt do I have?"
{"intent":"debt_total"}

Question to classify:
${JSON.stringify(safeQuestion)}
`;

  try {
    const result = await model.generateContent(prompt);

    const responseText = result.response
      .text()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    const jsonMatch = responseText.match(/\{[\s\S]*\}/);

    if (!jsonMatch) {
      return fallbackIntent(safeQuestion);
    }

    const parsed = JSON.parse(jsonMatch[0]);
    const validated = intentSchema.safeParse(parsed);

    return validated.success
      ? validated.data
      : fallbackIntent(safeQuestion);
  } catch (error) {
    console.error("Finance intent parsing failed:", error);
    return fallbackIntent(safeQuestion);
  }
}
