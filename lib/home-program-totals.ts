export type ProgramTotals = {
  totalCollected: number;
  totalDonors: number;
  totalPrograms: number;
};

// Preserve the existing widget's public API arithmetic; the homepage takes
// the same real-time snapshot as its program cards instead of re-fetching it.
export function calculateProgramTotals(programs: readonly {
  collectedRaw?: number; collectedAmount?: number; donorsCount?: number
}[]): ProgramTotals {
  const totals = programs.reduce((acc, program) => ({
    totalCollected: acc.totalCollected + Number(program.collectedRaw || program.collectedAmount || 0),
    totalDonors: acc.totalDonors + Number(program.donorsCount || 0),
  }), { totalCollected: 0, totalDonors: 0 });
  return { ...totals, totalPrograms: programs.length };
}
