
import "server-only";

const SUPPORTED_CURRENCIES = new Set(["USD", "INR", "EUR", "GBP"]);

function validateCurrency(currency) {
  const code = String(currency || "").toUpperCase();

  if (!SUPPORTED_CURRENCIES.has(code)) {
    throw new Error(`Unsupported currency: ${currency}`);
  }

  return code;
}

export async function getExchangeRatesToBase(
  baseCurrency,
  sourceCurrencies = []
) {
  const base = validateCurrency(baseCurrency);

  const sources = [
    ...new Set(sourceCurrencies.map(validateCurrency)),
  ]
    .filter((currency) => currency !== base)
    .sort();

  const rates = {
    [base]: { rate: 1, date: null },
  };

  await Promise.all(
    sources.map(async (source) => {
      const url = `https://api.frankfurter.dev/v2/rate/${source.toLowerCase()}/${base.toLowerCase()}`;

      const response = await fetch(url, {
        headers: { Accept: "application/json" },
        next: { revalidate: 60 * 60 },
        signal: AbortSignal.timeout(8000),
      });

      if (!response.ok) {
        throw new Error(
          `Exchange-rate lookup failed for ${source}/${base} (HTTP ${response.status}).`
        );
      }

      const result = await response.json();
      const rate = Number(result?.rate);

      if (
        result?.base?.toUpperCase() !== source ||
        result?.quote?.toUpperCase() !== base ||
        !Number.isFinite(rate) ||
        rate <= 0 ||
        typeof result?.date !== "string"
      ) {
        throw new Error(
          `Exchange-rate response for ${source}/${base} was invalid.`
        );
      }

      rates[source] = {
        rate,
        date: result.date,
      };
    })
  );

  const rateDates = Object.values(rates)
    .map((item) => item.date)
    .filter(Boolean)
    .sort();

  return {
    baseCurrency: base,
    rates,
    rateDate: rateDates[0] || null,
  };
}

export function convertAmount(
  amount,
  fromCurrency,
  toCurrency,
  rateSet
) {
  const value = Number(amount);
  const from = validateCurrency(fromCurrency);
  const to = validateCurrency(toCurrency);

  if (!Number.isFinite(value)) {
    throw new Error("Amount must be a finite number.");
  }

  if (from === to) return value;

  if (!rateSet || rateSet.baseCurrency !== to) {
    throw new Error(
      `Exchange rates for base currency ${to} are unavailable.`
    );
  }

  const quote = rateSet.rates?.[from];
  const rate = Number(quote?.rate);

  if (!Number.isFinite(rate) || rate <= 0) {
    throw new Error(`Exchange rate ${from}/${to} is unavailable.`);
  }

  return value * rate;
}

export function getSupportedCurrencies() {
  return [...SUPPORTED_CURRENCIES];
}
