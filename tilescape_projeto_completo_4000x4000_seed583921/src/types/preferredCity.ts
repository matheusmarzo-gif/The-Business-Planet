export interface PreferredCityCandidate {
  cityId: string;
  patrimony: number;
}

export function selectPreferredCity<T extends PreferredCityCandidate>(
  cities: readonly T[],
): T | null {
  let preferredCity: T | null = null;
  for (const city of cities) {
    if (!Number.isFinite(city.patrimony)) {
      throw new RangeError('O patrimônio da cidade precisa ser um número finito.');
    }
    if (
      !preferredCity ||
      city.patrimony > preferredCity.patrimony ||
      (city.patrimony === preferredCity.patrimony && city.cityId < preferredCity.cityId)
    ) {
      preferredCity = city;
    }
  }
  return preferredCity;
}
