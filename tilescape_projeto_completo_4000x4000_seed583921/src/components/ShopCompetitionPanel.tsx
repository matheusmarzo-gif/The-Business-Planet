import { getResidentialBuildingName } from '../types/residence';
import type { ShopCompetitionSummary } from '../types/commerce';
import { PRODUCTS } from '../types/product';
import { formatMoney } from '../types/wallet';

interface ShopCompetitionPanelProps {
  summary: ShopCompetitionSummary | null;
  isLoading: boolean;
  error: string;
  onViewBuilding: (buildingId: string) => void;
  onClose: () => void;
}

const quantity = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 20 });

export default function ShopCompetitionPanel({
  summary,
  isLoading,
  error,
  onViewBuilding,
  onClose,
}: ShopCompetitionPanelProps) {
  const productName = PRODUCTS.find((product) => product.id === summary?.productId)?.name
    ?? summary?.productId
    ?? '';

  return (
    <section className="warehouse-panel shop-competition-panel" aria-label="Concorrência das lojas">
      <div className="panel-title">
        <div className="eyebrow">MESMA CIDADE · RAIO DE 60 TILES</div>
        <h1>Concorrência</h1>
        {productName && <p>{productName}</p>}
        <button
          type="button"
          className="panel-close"
          aria-label="Fechar concorrência"
          onClick={onClose}
        >
          ×
        </button>
      </div>
      <p className="warehouse-summary">
        O benefício médio é ponderado pelos empregados das residências. A demanda potencial
        distribui consumidores entre as lojas pelo benefício associado e oferta efetiva,
        aplica a demanda base por pessoa e não é limitada pela oferta da loja.
      </p>
      {isLoading && <p className="warehouse-summary">Carregando concorrência…</p>}
      {error && <p role="alert" className="warehouse-error">{error}</p>}
      {summary && (
        <div className="shop-competition-table-wrap">
          <table className="shop-competition-table">
            <thead>
              <tr>
                <th scope="col">Loja</th>
                <th scope="col">Dono</th>
                <th scope="col">Oferta</th>
                <th scope="col">Benefício médio</th>
                <th scope="col">Demanda potencial</th>
                <th scope="col">Preço</th>
                <th scope="col">Ação</th>
              </tr>
            </thead>
            <tbody>
              {summary.shops.map((shop) => (
                <tr key={shop.id}>
                  <th scope="row">{getResidentialBuildingName(shop.type, shop.buildingNumber)}</th>
                  <td>{shop.ownerName}</td>
                  <td
                    title={`Estoque ${quantity.format(shop.stockAvailable)} · capacidade ${quantity.format(shop.capacityAvailable)}`}
                  >
                    {quantity.format(shop.offer)}
                  </td>
                  <td
                    title={[
                      `Variância: ${quantity.format(shop.associatedBenefitVariance)} = Σ (benefício da residência − benefício médio)²`,
                      `Variância em torno do centro (1): ${quantity.format(shop.associatedBenefitVarianceAroundCenter)} = Σ (benefício da residência − 1)²`,
                    ].join('\n')}
                  >
                    {quantity.format(shop.averageAssociatedBenefit)}
                  </td>
                  <td>{quantity.format(shop.potentialDemand)}</td>
                  <td>{formatMoney(shop.price)}</td>
                  <td>
                    <button
                      type="button"
                      className="shop-competition-view"
                      onClick={() => onViewBuilding(shop.id)}
                    >
                      Ver
                    </button>
                  </td>
                </tr>
              ))}
              {summary.shops.length === 0 && !isLoading && (
                <tr>
                  <td colSpan={7}>Nenhuma loja concorrente foi encontrada no raio.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
