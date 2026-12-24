import { Fragment } from 'react';
import { PRODUCTS } from '../types/product';
import { formatMoney } from '../types/wallet';
import type { BasketType } from '../types/commerce';
import type { ResidenceProductWellbeingContribution } from '../types/wellbeing';
import {
  BASIC_BASKET_PRODUCT_IDS,
  CONSUMPTION_PRODUCT_IDS,
  ADVANCED_BASKET_PRODUCT_IDS,
  ADVANCED_GOODS_BASKET_PRODUCT_IDS,
  GOODS_BASKET_PRODUCT_IDS,
  INTERMEDIATE_GOODS_BASKET_PRODUCT_IDS,
  INTERMEDIATE_BASKET_PRODUCT_IDS,
  NOBLE_BASKET_PRODUCT_IDS,
  NOBLE_GOODS_BASKET_PRODUCT_IDS,
} from '../types/commerceDemand';

export interface ProductConsumption {
  productId: string;
  lastDayPerPerson: number;
  lastDayDesiredPerPerson: number | null;
  monthPerPerson: number;
  monthDesiredPerPerson: number | null;
  lastDayAveragePrice: number | null;
  monthAveragePrice: number | null;
}

const basketGroups = [
  {
    basketType: 'basic',
    firstProductId: BASIC_BASKET_PRODUCT_IDS[0],
    label: 'Cesta básica',
    productIds: BASIC_BASKET_PRODUCT_IDS,
  },
  {
    basketType: 'intermediate',
    firstProductId: INTERMEDIATE_BASKET_PRODUCT_IDS[0],
    label: 'Cesta intermediária',
    productIds: INTERMEDIATE_BASKET_PRODUCT_IDS,
  },
  {
    basketType: 'advanced',
    firstProductId: ADVANCED_BASKET_PRODUCT_IDS[0],
    label: 'Cesta avançada',
    productIds: ADVANCED_BASKET_PRODUCT_IDS,
  },
  {
    basketType: 'noble',
    firstProductId: NOBLE_BASKET_PRODUCT_IDS[0],
    label: 'Cesta nobre',
    productIds: NOBLE_BASKET_PRODUCT_IDS,
  },
  {
    basketType: 'goods',
    firstProductId: GOODS_BASKET_PRODUCT_IDS[0],
    label: 'Cesta básica de bens',
    productIds: GOODS_BASKET_PRODUCT_IDS,
  },
  {
    basketType: 'goodsIntermediate',
    firstProductId: INTERMEDIATE_GOODS_BASKET_PRODUCT_IDS[0],
    label: 'Cesta intermediária de bens',
    productIds: INTERMEDIATE_GOODS_BASKET_PRODUCT_IDS,
  },
  {
    basketType: 'goodsAdvanced',
    firstProductId: ADVANCED_GOODS_BASKET_PRODUCT_IDS[0],
    label: 'Cesta avançada de bens',
    productIds: ADVANCED_GOODS_BASKET_PRODUCT_IDS,
  },
  {
    basketType: 'goodsNoble',
    firstProductId: NOBLE_GOODS_BASKET_PRODUCT_IDS[0],
    label: 'Cesta nobre de bens',
    productIds: NOBLE_GOODS_BASKET_PRODUCT_IDS,
  },
] as const;

export const CONSUMED_PRODUCT_IDS = CONSUMPTION_PRODUCT_IDS;

interface ConsumptionPanelProps {
  consumption: Map<string, ProductConsumption>;
  commerceBasketCosts?: Partial<Record<BasketType, number>> | null;
  baseConsumptionByProduct?: Readonly<Record<string, number>>;
  wellbeingContributionByProduct?: Readonly<Record<string, number>>;
  wellbeingContributionDetailsByProduct?: Readonly<
    Record<string, Omit<ResidenceProductWellbeingContribution, 'totalContribution'>>
  >;
  isLoading: boolean;
  error: string;
  scope?: 'RESIDÊNCIA' | 'CIDADE';
  title?: string;
  onClose: () => void;
}

const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });
const baseConsumptionDecimal = new Intl.NumberFormat('pt-BR', { maximumSignificantDigits: 12 });
const wellbeingContributionDecimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const price = (value: number | null) => (value === null ? '—' : formatMoney(value));
const quantityWithDesired = (quantity: number, desired: number | null | undefined) =>
  `${decimal.format(quantity)} (${desired == null ? '—' : decimal.format(desired)})`;

function getBasketCost(
  consumption: Map<string, ProductConsumption>,
  productIds: readonly string[],
  period: 'lastDay' | 'month',
  isLoading: boolean,
  error: string,
): number | null {
  if (isLoading || error) return null;

  return productIds.reduce<number | null>((total, productId) => {
    if (total === null) return null;
    const data = consumption.get(productId);
    if (!data) return total;

    const quantity = period === 'lastDay' ? data.lastDayPerPerson : data.monthPerPerson;
    if (quantity === 0) return total;

    const averagePrice =
      period === 'lastDay' ? data.lastDayAveragePrice : data.monthAveragePrice;
    return averagePrice === null ? null : total + quantity * averagePrice;
  }, 0);
}

export default function ConsumptionPanel({
  consumption,
  commerceBasketCosts,
  baseConsumptionByProduct,
  wellbeingContributionByProduct,
  wellbeingContributionDetailsByProduct,
  isLoading,
  error,
  scope = 'RESIDÊNCIA',
  title = 'Consumo da casa',
  onClose,
}: ConsumptionPanelProps) {
  return (
    <section className="warehouse-panel" aria-label={`Consumo ${scope.toLocaleLowerCase('pt-BR')}`}>
      <div className="panel-title">
        <div className="eyebrow">{scope}</div>
        <h1>{title}</h1>
        <button type="button" className="panel-close" aria-label="Fechar consumo" onClick={onClose}>
          ×
        </button>
      </div>
      <p className="warehouse-summary">
        Quantidade consumida por pessoa (quantidade desejada entre parênteses).
        A média mensal é diária e considera os últimos 30 dias de jogo.
        {scope === 'RESIDÊNCIA' &&
          ' O custo de cada cesta por pessoa aparece no último dia e na média diária mensal. O preço médio (mês) na linha da cesta mostra o valor de referência usado pelo comércio para calcular a demanda.'}
        {isLoading && ' Carregando…'}
      </p>
      {error && <p role="alert" className="warehouse-error">{error}</p>}
      <div className="warehouse-list">
        <div className="consumption-row warehouse-head">
          <span>Produto</span>
          <span>Último dia</span>
          <span>Média no mês</span>
          <span>Preço médio (dia)</span>
          <span>Preço médio (mês)</span>
        </div>
        {CONSUMED_PRODUCT_IDS.map((productId) => {
          const product = PRODUCTS.find((item) => item.id === productId);
          const basketGroup = basketGroups.find((group) => group.firstProductId === productId);
          const baseConsumption = baseConsumptionByProduct?.[productId];
          const wellbeingContribution = wellbeingContributionByProduct?.[productId];
          const wellbeingDetails = wellbeingContributionDetailsByProduct?.[productId];
          const data = consumption.get(productId);
          const lastDayDesired = data?.lastDayDesiredPerPerson;
          const monthDesired = data?.monthDesiredPerPerson;
          return (
            <Fragment key={productId}>
              {basketGroup && (
                <div className="consumption-basket-group">
                  {scope === 'RESIDÊNCIA' ? (
                    <>
                      <span>{basketGroup.label}</span>
                      <span
                        className="consumption-basket-cost"
                        title="Custo por pessoa no último dia"
                      >
                        {price(getBasketCost(
                          consumption,
                          basketGroup.productIds,
                          'lastDay',
                          isLoading,
                          error,
                        ))}
                      </span>
                      <span
                        className="consumption-basket-cost"
                        title="Custo médio diário por pessoa no mês"
                      >
                        {price(getBasketCost(
                          consumption,
                          basketGroup.productIds,
                          'month',
                          isLoading,
                          error,
                        ))}
                      </span>
                      <span />
                      <span
                        className="consumption-basket-reference-cost"
                        title="Valor de referência da cesta usado pelo comércio; consulte o histórico do comércio para ver o cálculo"
                      >
                        {price(commerceBasketCosts?.[basketGroup.basketType] ?? null)}
                      </span>
                    </>
                  ) : (
                    <span className="consumption-basket-label">{basketGroup.label}</span>
                  )}
                </div>
              )}
              <div className="consumption-row">
                <span className="warehouse-product">
                  {product && (
                    <img
                      src={product.icon}
                      alt=""
                      title={
                        scope === 'CIDADE' && baseConsumption !== undefined
                          ? `Consumo base: ${baseConsumptionDecimal.format(baseConsumption)} ${
                              product.unit === 'liter' ? 'L' : 'un.'
                            } por morador/dia`
                          : scope === 'RESIDÊNCIA' && wellbeingContribution !== undefined
                            ? [
                                `Contribuição atual ao bem-estar: ${wellbeingContributionDecimal.format(
                                  wellbeingContribution,
                                )} pontos nos últimos 30 dias.`,
                                wellbeingDetails
                                  ? `Contribuição própria: ${wellbeingContributionDecimal.format(
                                      wellbeingDetails.ownContribution,
                                    )} pontos.`
                                  : '',
                                ...(wellbeingDetails?.substitutions.map(({ productId: coveredId, contribution }) =>
                                  `Contribui com ${wellbeingContributionDecimal.format(contribution)} pontos para ${
                                    PRODUCTS.find((coveredProduct) => coveredProduct.id === coveredId)?.name
                                      ?? coveredId
                                  }.`,
                                ) ?? []),
                              ].filter(Boolean).join(' ')
                            : undefined
                      }
                    />
                  )}
                  {product?.name ?? productId}
                </span>
                <span>
                  {quantityWithDesired(data?.lastDayPerPerson ?? 0, lastDayDesired)}
                </span>
                <span>
                  {quantityWithDesired(data?.monthPerPerson ?? 0, monthDesired)}
                </span>
                <span>{price(data?.lastDayAveragePrice ?? null)}</span>
                <span>{price(data?.monthAveragePrice ?? null)}</span>
              </div>
            </Fragment>
          );
        })}
      </div>
    </section>
  );
}
