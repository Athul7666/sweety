export function parseGlucose(input) {
  const text = input.trim();
  if (!text) throw Error("Please enter a glucose value.");
  if (!/^[0-9]+$/.test(text) || Number(text) < 40 || Number(text) > 600)
    throw Error("Enter a whole number between 40 and 600 mg/dl.");
  return Number(text);
}

export function average(values) {
  if (!values.length) return null;
  // Positive integer readings, at most 124 per report. Round in tenths.
  const sum = values.reduce((total, n) => total + n, 0);
  const tenths = Math.floor((20 * sum + values.length) / (2 * values.length));
  return (tenths / 10).toFixed(1);
}
