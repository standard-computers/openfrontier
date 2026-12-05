import type { Stranger } from '../types/game';

/** Remove citizens whose health has run out and release their relationships. */
export function removeDeadCitizens(citizens: Stranger[]): Stranger[] {
  const deadIds = new Set(citizens.filter(citizen => citizen.health <= 0).map(citizen => citizen.id));
  if (deadIds.size === 0) return citizens;

  return citizens
    .filter(citizen => !deadIds.has(citizen.id))
    .map(citizen => citizen.partnerId && deadIds.has(citizen.partnerId)
      ? { ...citizen, partnerId: undefined }
      : citizen);
}
