import { CONSUMPTION_PRODUCT_IDS } from './commerceDemand.js';

export interface LocalDemandResidence {
  id: string;
  occupants: number;
  activeResidents: number;
  dependentResidents: number;
  employed: number;
  wageTotal: number;
  wellbeingContributionByProduct: ReadonlyMap<string, number>;
}

export interface LocalDemandShop {
  productId: string;
  offer: number;
  potentialDemand: number;
  price: number;
}

export interface LocalDemandProduct {
  productId: string;
  potentialDemandTotal: number;
  offerTotal: number;
  fullNeedQuantity: number;
  weightedPrice: number | null;
  averageWellbeingContribution: number | null;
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
  shops: readonly LocalDemandShop[],
  openJobOffers: number,
  dailyDemandByProduct: ReadonlyMap<string, number>,
): LocalDemandSummary {
  if (!Number.isSafeInteger(openJobOffers) || openJobOffers < 0) {
    throw new RangeError('O total de vagas locais é inválido.');
  }

  let population = 0;
  let activeResidents = 0;
  let dependentResidents = 0;
  let employedResidents = 0;
  let wageTotal = 0;
  const weightedWellbeingContributionTotals = new Map<string, number>(
    CONSUMPTION_PRODUCT_IDS.map((productId) => [productId, 0] as const),
  );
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
    population += residence.occupants;
    activeResidents += residence.activeResidents;
    dependentResidents += residence.dependentResidents;
    employedResidents += residence.employed;
    wageTotal += residence.wageTotal;
    for (const productId of CONSUMPTION_PRODUCT_IDS) {
      const contribution = residence.wellbeingContributionByProduct.get(productId);
      if (contribution === undefined) {
        throw new Error(`A contribuição de bem-estar de ${productId} não está disponível.`);
      }
      if (!Number.isFinite(contribution) || contribution < 0) {
        throw new RangeError(`A contribuição de bem-estar de ${productId} é inválida.`);
      }
      weightedWellbeingContributionTotals.set(
        productId,
        (weightedWellbeingContributionTotals.get(productId) ?? 0) +
          contribution * residence.employed,
      );
    }
  }

  const totalsByProduct = new Map<
    string,
    {
      potentialDemandTotal: number;
      offerTotal: number;
      weightedRevenue: number;
      priceWeight: number;
    }
  >(
    CONSUMPTION_PRODUCT_IDS.map((productId) => [
      productId,
      {
        potentialDemandTotal: 0,
        offerTotal: 0,
        weightedRevenue: 0,
        priceWeight: 0,
      },
    ]),
  );
  for (const shop of shops) {
    const totals = totalsByProduct.get(shop.productId);
    if (!totals) continue;
    if (
      !Number.isFinite(shop.offer) ||
      shop.offer < 0 ||
      !Number.isFinite(shop.potentialDemand) ||
      shop.potentialDemand < 0 ||
      !Number.isFinite(shop.price) ||
      shop.price < 0
    ) {
      throw new RangeError('Os dados de oferta ou demanda das lojas locais são inválidos.');
    }
    const priceWeight = Math.min(shop.offer, shop.potentialDemand);
    totals.potentialDemandTotal += shop.potentialDemand;
    totals.offerTotal += shop.offer;
    totals.weightedRevenue += shop.price * priceWeight;
    totals.priceWeight += priceWeight;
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
        weightedPrice:
          totals.priceWeight > 0 ? totals.weightedRevenue / totals.priceWeight : null,
        averageWellbeingContribution:
          employedResidents > 0
            ? (weightedWellbeingContributionTotals.get(productId) ?? 0) / employedResidents
            : null,
      };
    }),
  };
}
