export function normalizeBangladeshPhone(input: string): string | null {
  let value = input.replace(/[\\s()-]/g, '');
  if (value.startsWith('+')) value = value.slice(1);
  if (value.startsWith('880')) value = value.slice(3);
  if (value.startsWith('0')) value = value.slice(1);
  if (!/^1[3-9]\\d{8}$/.test(value)) return null;
  return `+88${value}`;
}
