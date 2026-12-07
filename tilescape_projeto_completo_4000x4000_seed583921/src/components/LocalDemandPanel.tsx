import { Fragment } from 'react';
import { CONSUMPTION_PRODUCT_IDS } from '../types/commerceDemand';
import { PRODUCTS } from '../types/product';
import type { LocalDemandSummary } from '../types/localDemand';
import { formatMoney } from '../types/wallet';
import {
  ADVANCED_BASKET_PRODUCT_IDS,
  ADVANCED_GOODS_BASKET_PRODUCT_IDS,
  BASIC_BASKET_PRODUCT_IDS,
  GOODS_BASKET_PRODUCT_IDS,
  INTERMEDIATE_BASKET_PRODUCT_IDS,
  INTERMEDIATE_GOODS_BASKET_PRODUCT_IDS,
  NOBLE_BASKET_PRODUCT_IDS,
  NOBLE_GOODS_BASKET_PRODUCT_IDS,
} from '../types/commerceDemand';

interface LocalDemandPanelProps {
  summary: LocalDemandSummary | null;
  isLoading: boolean;
  error: string;
  onClose: () => void;
}

const quantity = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });
const needQuantity = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 4 });
const wellbeingPoints = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const money = (value: number | null) => value === null ? '—' : formatMoney(value);

export default function LocalDemandPanel({
  summary,
  isLoading,
  error,
  onClose,
}: LocalDemandPanelProps) {
  const products = new Map(summary?.products.map((item) => [item.productId, item]) ?? []);
  const stats = [
    { label: 'Moradores ativos', value: summary ? quantity.format(summary.activeResidents) : '—' },
    { label: 'Moradores dependentes', value: summary ? quantity.format(summary.dependentResidents) : '—' },
    { label: 'Moradores empregados', value: summary ? quantity.format(summary.employedResidents) : '—' },
    { label: 'Vagas de emprego', value: summary ? quantity.format(summary.openJobOffers) : '—' },
    { label: 'Salário médio diário', value: summary ? money(summary.averageWage) : '—' },
  ];

  return (
    <section className="warehouse-panel local-demand-panel" aria-label="Demanda local">
      <div className="panel-title">
        <div className="eyebrow">RAIO DE 60 TILES</div>
        <h1>Demanda Local</h1>
        <button type="button" className="panel-close" aria-label="Fechar demanda local" onClick={onClose}>
          ×
        </button>
      </div>
      <div className="accounting-summary-grid local-demand-stats">
        {stats.map((item) => (
          <article key={item.label}>
            <span>{item.label}</span>
            <strong>{item.value}</strong>
          </article>
        ))}
      </div>
      <p className="warehouse-summary">
        A demanda potencial total soma a demanda potencial de cada loja do produto
        a até 60 tiles desta construção, calculada pelo benefício e pela oferta
        efetiva como em Ver concorrência. A oferta total soma a oferta efetiva
        (mínimo entre estoque e capacidade de venda) dessas lojas. O preço ponderado
        usa como peso o mínimo entre a oferta e a demanda potencial de cada loja.
        100% usa os moradores no raio e a demanda diária configurada por pessoa.
        Bem-estar médio é ponderado pelo número de moradores empregados em cada
        residência, com base nos pontos que cada produto contribuiu nos últimos
        30 dias. Sem moradores empregados no raio, a média aparece como —.
        {isLoading && ' Carregando…'}
      </p>
      {error && <p role="alert" className="warehouse-error">{error}</p>}
      <div className="warehouse-list local-demand-list">
        <div className="local-demand-row warehouse-head">
          <span>Produto</span>
          <span title="Média ponderada pelo número de moradores empregados em cada residência concluída no raio, nos últimos 30 dias.">
            Bem-estar médio
          </span>
          <span>Demanda Potencial Total</span>
          <span>Oferta total</span>
          <span title="Quantidade diária para atender 100% da demanda configurada por morador.">
            100% para as necessidades
          </span>
          <span>Preço ponderado</span>
        </div>
        {CONSUMPTION_PRODUCT_IDS.map((productId) => {
          const product = PRODUCTS.find((item) => item.id === productId);
          const data = products.get(productId);
          const averageWellbeingContribution = data?.averageWellbeingContribution;
          return (
            <Fragment key={productId}>
              {productId === BASIC_BASKET_PRODUCT_IDS[0] && (
                <div className="consumption-basket-group">Cesta básica</div>
              )}
              {productId === INTERMEDIATE_BASKET_PRODUCT_IDS[0] && (
                <div className="consumption-basket-group">Cesta intermediária</div>
              )}
              {productId === ADVANCED_BASKET_PRODUCT_IDS[0] && (
                <div className="consumption-basket-group">Cesta avançada</div>
              )}
              {productId === NOBLE_BASKET_PRODUCT_IDS[0] && (
                <div className="consumption-basket-group">Cesta nobre</div>
              )}
              {productId === GOODS_BASKET_PRODUCT_IDS[0] && (
                <div className="consumption-basket-group">Cesta básica de bens</div>
              )}
              {productId === INTERMEDIATE_GOODS_BASKET_PRODUCT_IDS[0] && (
                <div className="consumption-basket-group">Cesta intermediária de bens</div>
              )}
              {productId === ADVANCED_GOODS_BASKET_PRODUCT_IDS[0] && (
                <div className="consumption-basket-group">Cesta avançada de bens</div>
              )}
              {productId === NOBLE_GOODS_BASKET_PRODUCT_IDS[0] && (
                <div className="consumption-basket-group">Cesta nobre de bens</div>
              )}
              <div className="local-demand-row">
                <span className="warehouse-product">
                  {product && <img src={product.icon} alt="" />}
                  {product?.name ?? productId}
                </span>
                <span>
                  {summary && averageWellbeingContribution !== null &&
                  averageWellbeingContribution !== undefined
                    ? `${wellbeingPoints.format(averageWellbeingContribution)} pts`
                    : '—'}
                </span>
                <span>{summary ? quantity.format(data?.potentialDemandTotal ?? 0) : '—'}</span>
                <span>{summary ? quantity.format(data?.offerTotal ?? 0) : '—'}</span>
                <span>{summary ? needQuantity.format(data?.fullNeedQuantity ?? 0) : '—'}</span>
                <span>{money(data?.weightedPrice ?? null)}</span>
              </div>
            </Fragment>
          );
        })}
      </div>
    </section>
  );
}
