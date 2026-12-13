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

function fallbackIntent(question, history = []) {
  const previousQuestions = history
    .filter((message) => message.role === "USER")
    .slice(-4)
    .map((message) => message.content || "");

  const context = [
    ...previousQuestions,
    question,
  ].join(" ").toLowerCase();

  const categoryMatch = context.match(
    /\b(?:on|for)\s+(?:the\s+)?([a-z][a-z0-9 &'/-]{1,40}?)(?:\?|\.|$)/i
  );

  if (
    categoryMatch &&
    /\b(spent|spending|expense|expenses)\b/.test(context)
  ) {
    return {
      intent: "category_spending",
      category: categoryMatch[1].trim(),
    };
  }

  if (
    /\b(income|earned|salary|money came in)\b/.test(context)
  ) {
    return { intent: "total_income" };
  }

  if (
    /\b(subscription|recurring payment|recurring expense)\b/.test(
      context
    )
  ) {
    return { intent: "subscription_count" };
  }

  if (
    /\b(debt|loan|owe|outstanding balance)\b/.test(context)
  ) {
    return { intent: "debt_total" };
  }

  if (
    /\b(spent|spending|expenses|expense)\b/.test(context)
  ) {
    return { intent: "total_spending" };
  }

  return { intent: "unknown" };
}

export async function parseFinanceIntent(
  question,
  history = []
) {
  const safeQuestion = z
    .string()
    .trim()
    .min(1)
    .max(1000)
    .parse(question);

  const safeHistory = z
    .array(
      z.object({
        role: z.enum(["USER", "ASSISTANT"]),
        content: z.string().max(2000),
      })
    )
    .max(8)
    .safeParse(history);

  const context = safeHistory.success
    ? safeHistory.data
    : [];

  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    return fallbackIntent(safeQuestion, context);
  }

  const genAI = new GoogleGenerativeAI(apiKey);

  const model = genAI.getGenerativeModel({
    model: "gemini-2.5-flash",
  });

  const conversation = context
    .map((message) => {
      const speaker =
        message.role === "USER"
          ? "User"
          : "Assistant";

      return `${speaker}: ${message.content}`;
    })
    .join("\n");

  const prompt = `
You classify a question for a personal-finance application.

Return only one valid JSON object, with no markdown or explanation.

Allowed intents:
- category_spending: requires a category string
- total_spending
- total_income
- subscription_count
- debt_total

Use the recent conversation to resolve follow-up references
such as "that", "it", "the same category" or "what about this".

Do not invent a category. If the question cannot be
resolved to one of the allowed intents, use total_spending
only when the user clearly asks about overall spending.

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

Recent conversation:
${conversation || "No previous messages."}

Latest question:
${JSON.stringify(safeQuestion)}
`;

  try {
    const result = await model.generateContent(prompt);

    const responseText = result.response
      .text()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    const jsonMatch = responseText.match(
      /\{[\s\S]*\}/
    );

    if (!jsonMatch) {
      return fallbackIntent(safeQuestion, context);
    }

    const parsed = JSON.parse(jsonMatch[0]);
    const validated = intentSchema.safeParse(parsed);

    return validated.success
      ? validated.data
      : fallbackIntent(safeQuestion, context);
  } catch (error) {
    console.error(
      "Finance intent parsing failed:",
      error
    );

    return fallbackIntent(safeQuestion, context);
  }
}