export function driverNameSearch(value: unknown) {
  if (typeof value !== 'string') return null;

  const terms = value.trim().split(/\s+/).filter(Boolean);

  if (!terms.length) return null;

  return {
    AND: terms.map((term) => ({
      name: {
        contains: term,
        mode: 'insensitive' as const,
      },
    })),
  };
}
