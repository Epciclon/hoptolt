export function groupRabbitsByCage<T extends { cageNumber?: number; cageType?: string; cageId?: number }>(rabbits: T[]) {
  return rabbits.reduce((acc, rabbit) => {
    const cageId = rabbit.cageNumber?.toString() || 'Sin asignar';
    if (!acc[cageId]) {
      acc[cageId] = {
        cageNumber: rabbit.cageNumber || 0,
        cageType: rabbit.cageType || 'desconocido',
        cageId: rabbit.cageId || 0,
        rabbits: []
      };
    }
    acc[cageId].rabbits.push(rabbit);
    return acc;
  }, {} as Record<string, { cageNumber: number; cageType: string; cageId: number; rabbits: T[] }>);
}

export const formatRabbitAge = (age: number | null | undefined) => {
  if (age === null || age === undefined) return '-';
  return `${age} ${age === 1 ? 'mes' : 'meses'}`;
};

export const rabbitSexOptions = [
  { label: 'Macho', value: 'macho' },
  { label: 'Hembra', value: 'hembra' }
];

export function matchesSmartSearch(
  query: string,
  cageNumber?: number | null,
  rabbitCode?: string | null,
  rabbitName?: string | null
): boolean {
  if (!query) return true;
  const q = query.toLowerCase().trim();
  if (!q) return true;

  if (/^\d+$/.test(q)) {
    const targetNum = Number.parseInt(q, 10);
    if (cageNumber === targetNum) return true;
    return cageNumber !== null && cageNumber !== undefined ? cageNumber.toString().startsWith(q) : false;
  }

  const cageMatch = /^(?:jaula|j)\s*(\d+)$/i.exec(q);
  if (cageMatch) {
    const targetNum = Number.parseInt(cageMatch[1], 10);
    return cageNumber === targetNum;
  }

  return (
    Boolean(rabbitCode?.toLowerCase().includes(q)) ||
    Boolean(rabbitName?.toLowerCase().includes(q))
  );
}
