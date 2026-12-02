export function fixed(value: number, digits: number): string {
  return Number.isFinite(value) ? value.toFixed(digits) : "–";
}

export function whole(value: number): string {
  return Number.isFinite(value) ? String(Math.round(value)) : "–";
}

export function percentOf(part: number, total: number): string {
  if (total === 0) return "–";

  return `${fixed((part / total) * 100, 1)}%`;
}
