
const FALLBACK_CURRENCY = "USD";

export function formatCurrency(
  amount,
  currency = FALLBACK_CURRENCY,
  locale = "en-IN"
) {
  const value = Number(amount);
  const code = String(currency || FALLBACK_CURRENCY).toUpperCase();

  if (!Number.isFinite(value)) return "—";

  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: code,
      currencyDisplay: "symbol",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${code} ${new Intl.NumberFormat(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value)}`;
  }
}
