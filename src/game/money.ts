/** 17000000 becomes "$17M", and 650000 becomes "$650K". */
export function formatMoney(dollars: number): string {
  const sign = dollars < 0 ? "−" : "";
  const amount = Math.abs(dollars);
  if (amount >= 1_000_000) {
    return `${sign}$${Number((amount / 1_000_000).toFixed(2))}M`;
  }
  return `${sign}$${Math.round(amount / 1000)}K`;
}
