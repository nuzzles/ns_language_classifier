export function ms(value: number) {
  if (value === 0) return "≈ 0 ms";
  return (value < 0.1 ? "< 0.1" : value.toFixed(1)) + " ms";
}
