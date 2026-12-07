import { CONSUMPTION_PRODUCT_IDS } from './commerceDemand.js';

export interface LocalDemandResidence {
  id: string;
  occupants: number;
  activeResidents: number;
  dependentResidents: number;
  employed: number;
  wageTotal: number;
}

export interface LocalDemandProductHistory {
  residenceId: string;
  productId: string;
  monthQuantity: number;
  monthSpent: number;
  monthConsumedQuantity: number;
  monthConsumerDays: number;
  monthDesiredQuantity: number;
  monthDesiredConsumerDays: number;
}

export interface LocalDemandProduct {
  productId: string;
  potentialDemandTotal: number;
  offerTotal: number;
  fullNeedQuantity: number;
  weightedPrice: number | null;
}

export interface LocalDemandSummary {
  population: number;
  activeResidents: number;
  dependentResidents: number;
  employedResidents: number;
  openJobOffers: number;
  averageWage: number;
  products: LocalDemandProduct[];
}

export function calculateLocalDemandSummary(
  residences: readonly LocalDemandResidence[],
  history: readonly LocalDemandProductHistory[],
  openJobOffers: number,
  dailyDemandByProduct: ReadonlyMap<string, number>,
): LocalDemandSummary {
  if (!Number.isSafeInteger(openJobOffers) || openJobOffers < 0) {
    throw new RangeError('O total de vagas locais é inválido.');
  }

  const residencesById = new Map<string, LocalDemandResidence>();
  let population = 0;
  let activeResidents = 0;
  let dependentResidents = 0;
  let employedResidents = 0;
  let wageTotal = 0;
  for (const residence of residences) {
    if (
      !Number.isSafeInteger(residence.occupants) ||
      residence.occupants < 0 ||
      !Number.isSafeInteger(residence.activeResidents) ||
      residence.activeResidents < 0 ||
      !Number.isSafeInteger(residence.dependentResidents) ||
      residence.dependentResidents < 0 ||
      !Number.isSafeInteger(residence.employed) ||
      residence.employed < 0 ||
      !Number.isFinite(residence.wageTotal) ||
      residence.wageTotal < 0
    ) {
      throw new RangeError('Os dados de população ou emprego locais são inválidos.');
    }
    residencesById.set(residence.id, residence);
    population += residence.occupants;
    activeResidents += residence.activeResidents;
    dependentResidents += residence.dependentResidents;
    employedResidents += residence.employed;
    wageTotal += residence.wageTotal;
  }

  const totalsByProduct = new Map<
    string,
    {
      potentialDemandTotal: number;
      offerTotal: number;
      quantity: number;
      spent: number;
    }
  >();
  for (const productId of CONSUMPTION_PRODUCT_IDS) {
    totalsByProduct.set(productId, {
      potentialDemandTotal: 0,
      offerTotal: 0,
      quantity: 0,
      spent: 0,
    });
  }

  for (const entry of history) {
    const residence = residencesById.get(entry.residenceId);
    const totals = totalsByProduct.get(entry.productId);
    if (!residence || !totals) continue;
    if (
      !Number.isFinite(entry.monthQuantity) ||
      entry.monthQuantity < 0 ||
      !Number.isFinite(entry.monthSpent) ||
      entry.monthSpent < 0 ||
      !Number.isFinite(entry.monthConsumedQuantity) ||
      entry.monthConsumedQuantity < 0 ||
      !Number.isFinite(entry.monthConsumerDays) ||
      entry.monthConsumerDays < 0 ||
      !Number.isFinite(entry.monthDesiredQuantity) ||
      entry.monthDesiredQuantity < 0 ||
      !Number.isFinite(entry.monthDesiredConsumerDays) ||
      entry.monthDesiredConsumerDays < 0
    ) {
      throw new RangeError('O histórico de consumo local contém valores inválidos.');
    }
    if (entry.monthConsumerDays > 0) {
      totals.offerTotal +=
        (entry.monthConsumedQuantity / entry.monthConsumerDays) * residence.employed;
    }
    if (entry.monthDesiredConsumerDays > 0) {
      totals.potentialDemandTotal +=
        (entry.monthDesiredQuantity / entry.monthDesiredConsumerDays) * residence.employed;
    }
    totals.quantity += entry.monthQuantity;
    totals.spent += entry.monthSpent;
  }

  return {
    population,
    activeResidents,
    dependentResidents,
    employedResidents,
    openJobOffers,
    averageWage: employedResidents > 0 ? wageTotal / employedResidents : 0,
    products: CONSUMPTION_PRODUCT_IDS.map((productId) => {
      const totals = totalsByProduct.get(productId);
      if (!totals) {
        throw new Error(`O produto ${productId} não tem agregação local.`);
      }
      const dailyNeedPerResident = dailyDemandByProduct.get(productId);
      if (dailyNeedPerResident === undefined) {
        throw new Error(`A demanda diária não está configurada para ${productId}.`);
      }
      if (!Number.isFinite(dailyNeedPerResident) || dailyNeedPerResident < 0) {
        throw new RangeError(`A demanda diária de ${productId} é inválida.`);
      }
      return {
        productId,
        potentialDemandTotal: totals.potentialDemandTotal,
        offerTotal: totals.offerTotal,
        fullNeedQuantity: population * dailyNeedPerResident,
        weightedPrice: totals.quantity > 0 ? totals.spent / totals.quantity : null,
      };
    }),
  };
}
