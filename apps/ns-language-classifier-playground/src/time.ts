export function ms(value: number) {
  return (value < 0.1 ? "< 0.1" : value.toFixed(1)) + " ms";
}
