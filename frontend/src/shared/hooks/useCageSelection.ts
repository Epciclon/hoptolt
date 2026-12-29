import { useState, useMemo, useEffect } from 'react';
import type { AssignedRabbit } from '@/modules/assignments/types/assignment.types';
import type { CageItem } from '@/shared/ui';
import { groupRabbitsByCage } from '@/shared/utils/rabbitUtils';

const DEFAULT_ITEMS_PER_PAGE = 12;

export function useCageSelection(
  assignedRabbits: AssignedRabbit[],
  searchTerm = '',
  itemsPerPage = DEFAULT_ITEMS_PER_PAGE
) {
  const [selectedRabbitIds, setSelectedRabbitIds] = useState<number[]>([]);

  const [selectedCageNumbers, setSelectedCageNumbers] = useState<number[]>([]);

  const [currentPage, setCurrentPage] = useState(1);

  const allCageGroups = useMemo<CageItem[]>(() => {
    const groupedByCage = groupRabbitsByCage(assignedRabbits);
    return Object.values(groupedByCage).sort((a, b) => a.cageNumber - b.cageNumber);
  }, [assignedRabbits]);

  const cageGroups = useMemo<CageItem[]>(() => {
    if (!searchTerm) return allCageGroups;
    const q = searchTerm.toLowerCase().trim();
    if (!q) return allCageGroups;

    const isOnlyDigits = /^\d+$/.test(q);
    if (isOnlyDigits) {
      const targetNum = Number.parseInt(q, 10);
      const exactMatch = allCageGroups.filter(g => g.cageNumber === targetNum);
      if (exactMatch.length > 0) return exactMatch;
      return allCageGroups.filter(g => g.cageNumber.toString().startsWith(q));
    }

    const cageMatch = /^(?:jaula|j)\s*(\d+)$/i.exec(q);
    if (cageMatch) {
      const targetNum = Number.parseInt(cageMatch[1], 10);
      return allCageGroups.filter(g => g.cageNumber === targetNum);
    }

    return allCageGroups.filter(g =>
      g.rabbits.some(r =>
        Boolean(r.name?.toLowerCase().includes(q)) ||
        Boolean(r.code?.toLowerCase().includes(q))
      )
    );
  }, [allCageGroups, searchTerm]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);

  const totalPages = Math.ceil(cageGroups.length / itemsPerPage) || 1;
  const paginatedGroups = cageGroups.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const toggleRabbit = (rabbitId: number) => {
    setSelectedRabbitIds(prev =>
      prev.includes(rabbitId)
        ? prev.filter(id => id !== rabbitId)
        : [...prev, rabbitId]
    );
  };

  const toggleCageRabbits = (rabbitIds: number[]) => {
    setSelectedRabbitIds(prev => {
      const allSelected = rabbitIds.every(id => prev.includes(id));
      if (allSelected) return prev.filter(id => !rabbitIds.includes(id));
      return Array.from(new Set([...prev, ...rabbitIds]));
    });
  };

  const selectAllRabbits = () => {
    if (selectedRabbitIds.length === assignedRabbits.length && assignedRabbits.length > 0) {
      setSelectedRabbitIds([]);
    } else {
      setSelectedRabbitIds(assignedRabbits.map(r => r.id));
    }
  };

  const toggleCage = (cageNumber: number) => {
    setSelectedCageNumbers(prev =>
      prev.includes(cageNumber)
        ? prev.filter(n => n !== cageNumber)
        : [...prev, cageNumber]
    );
  };

  const selectAllCages = () => {
    if (selectedCageNumbers.length === cageGroups.length && cageGroups.length > 0) {
      setSelectedCageNumbers([]);
    } else {
      setSelectedCageNumbers(cageGroups.map(g => g.cageNumber));
    }
  };

  const clearSelection = () => {
    setSelectedRabbitIds([]);
    setSelectedCageNumbers([]);
  };

  const isAllRabbitsSelected = selectedRabbitIds.length === assignedRabbits.length && assignedRabbits.length > 0;
  const isAllCagesSelected = selectedCageNumbers.length === cageGroups.length && cageGroups.length > 0;

  return {
    selectedRabbitIds,
    setSelectedRabbitIds,
    toggleRabbit,
    toggleCageRabbits,
    selectAllRabbits,
    isAllSelected: isAllRabbitsSelected,
    isAllRabbitsSelected,

    selectedCageNumbers,
    setSelectedCageNumbers,
    toggleCage,
    selectAllCages,
    isAllCagesSelected,

    clearSelection,
    allCageGroups,
    cageGroups,
    paginatedGroups,
    currentPage,
    totalPages,
    setCurrentPage,
  };
}

export function formatBatchRabbitError(err: unknown, selectedCount: number): string {
  const errorMessage = err instanceof Error ? err.message : 'Error inesperado.';
  const errorLines = errorMessage.split('\n').filter(line => line.trim().startsWith('El conejo'));
  const hasValidRabbits = errorLines.length < selectedCount;

  if (hasValidRabbits) {
    return `${errorMessage}\n\nPor favor, deselecciona los conejos con problemas mencionados arriba para registrar los demás.`;
  }
  return errorMessage;
}
