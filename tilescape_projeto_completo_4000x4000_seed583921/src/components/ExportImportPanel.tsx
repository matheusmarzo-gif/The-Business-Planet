import { useEffect, useMemo, useState } from 'react';
import { isCurrencyAmount } from '../types/currency';
import type { ResidentialBuilding } from '../types/residence';
import { PRODUCTS } from '../types/product';
import { MAX_WAREHOUSE_PRICE } from '../types/warehouse';

export interface ExportImportOffer {
  id: string;
  sellerCenterId: string;
  sellerCityId: string;
  sellerCityName: string;
  productId: string;
  unitPrice: number;
  remainingQuantity: number;
  isOwnOffer: boolean;
  importTariffPercent: number;
}

export interface ExportImportMarketData {
  offers: ExportImportOffer[];
  availableStock: { productId: string; quantity: number }[];
  workPoints: { available: number; generated: number; spent: number };
}

interface ExportImportPanelProps {
  building: ResidentialBuilding;
  cityName: string;
  isOwner: boolean;
  data: ExportImportMarketData | null;
  selectedProductId: string;
  isLoading: boolean;
  isBusy: boolean;
  error: string;
  message: string;
  onFilterChange: (productId: string) => void;
  onCreateOffer: (offer: { productId: string; quantity: number; unitPrice: number }) => void;
  onCancelOffer: (offerId: string) => void;
  onBuyOffer: (offerId: string, quantity: number) => void;
  onClose: () => void;
}

const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const money = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function ExportImportPanel({
  building,
  cityName,
  isOwner,
  data,
  selectedProductId,
  isLoading,
  isBusy,
  error,
  message,
  onFilterChange,
  onCreateOffer,
  onCancelOffer,
  onBuyOffer,
  onClose,
}: ExportImportPanelProps) {
  const availableByProduct = useMemo(
    () => new Map((data?.availableStock ?? []).map((item) => [item.productId, item.quantity])),
    [data?.availableStock],
  );
  const [newProductId, setNewProductId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitPrice, setUnitPrice] = useState('1');
  const [purchaseQuantities, setPurchaseQuantities] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');
  const selectedQuantity = Number(quantity);
  const parsedPrice = Number(unitPrice);
  const selectedAvailable = availableByProduct.get(newProductId) ?? 0;
  const canCreate =
    isOwner &&
    Number.isSafeInteger(selectedQuantity) &&
    selectedQuantity > 0 &&
    selectedQuantity <= selectedAvailable &&
    isCurrencyAmount(parsedPrice) &&
    parsedPrice >= 0.01 &&
    parsedPrice <= MAX_WAREHOUSE_PRICE;
  const filteredProducts = PRODUCTS.filter((product) => {
    const term = search.trim().toLocaleLowerCase('pt-BR');
    return !term || product.name.toLocaleLowerCase('pt-BR').includes(term);
  });
  const chosenProduct = PRODUCTS.find((product) => product.id === newProductId);
  const ownOffers = (data?.offers ?? []).filter((offer) => offer.isOwnOffer);
  const publicOffers = (data?.offers ?? []).filter((offer) => !offer.isOwnOffer);

  useEffect(() => {
    setPurchaseQuantities({});
  }, [data?.offers]);

  return (
    <section className="warehouse-panel market-panel" aria-label="Centro de Exportação e Importação">
      <div className="panel-title">
        <div className="eyebrow">CENTRO DE EXPORTAÇÃO E IMPORTAÇÃO</div>
        <h1>Produtos e estoque</h1>
        <button type="button" className="panel-close" aria-label="Fechar mercado" onClick={onClose}>
          ×
        </button>
      </div>
      <p className="warehouse-summary">
        As ofertas ficam disponíveis para todos os Centros do mundo. Compras podem ser parciais;
        o transporte e as tarifas são cobrados somente na compra.
      </p>
      {isOwner && data && (
        <p className="warehouse-summary">
          Work Points disponíveis hoje: {number.format(data.workPoints.available)} /{' '}
          {number.format(data.workPoints.generated)} gerados
          {' · '}Cidade: {cityName}
        </p>
      )}
      {error && <p className="warehouse-error" role="alert">{error}</p>}
      {message && <p className="warehouse-success" role="status">{message}</p>}

      {isOwner && (
        <form
          className="market-create-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (canCreate) onCreateOffer({ productId: newProductId, quantity: selectedQuantity, unitPrice: parsedPrice });
          }}
        >
          <h2>Publicar oferta</h2>
          <label>
            Produto
            <select
              value={newProductId}
              onChange={(event) => {
                setNewProductId(event.target.value);
                setQuantity('1');
              }}
              disabled={isBusy}
            >
              <option value="">Selecione um produto</option>
              {PRODUCTS.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name} — disponível: {number.format(availableByProduct.get(product.id) ?? 0)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Quantidade
            <input
              type="number"
              min={1}
              max={selectedAvailable}
              step={1}
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              disabled={!newProductId || isBusy}
            />
          </label>
          <label>
            Preço por unidade (C$)
            <input
              type="number"
              min={0.01}
              max={MAX_WAREHOUSE_PRICE}
              step={0.01}
              value={unitPrice}
              onChange={(event) => setUnitPrice(event.target.value)}
              disabled={isBusy}
            />
          </label>
          <button type="submit" className="accounting-view-button" disabled={!canCreate || isBusy}>
            {isBusy ? 'Processando…' : 'Publicar oferta'}
          </button>
          {chosenProduct && (
            <small>
              O estoque é reservado nos depósitos da cidade, começando pelos mais próximos deste Centro.
              Produtos perecíveis continuam se deteriorando e podem reduzir a quantidade da oferta.
            </small>
          )}
        </form>
      )}

      <div className="market-offer-filters">
        <label>
          Buscar produto
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Digite o nome do produto"
          />
        </label>
        <label>
          Filtrar ofertas
          <select value={selectedProductId} onChange={(event) => onFilterChange(event.target.value)}>
            <option value="">Todos os produtos</option>
            {filteredProducts.map((product) => (
              <option key={product.id} value={product.id}>{product.name}</option>
            ))}
          </select>
        </label>
      </div>
      {isLoading && <p role="status">Carregando ofertas…</p>}

      {isOwner && (
        <section className="market-offer-section">
          <h2>Minhas ofertas</h2>
          {ownOffers.length === 0 ? <p>Você não tem ofertas abertas.</p> : (
            <div className="market-offer-list">
              {ownOffers.map((offer) => {
                const product = PRODUCTS.find((item) => item.id === offer.productId);
                return (
                  <article className="market-offer-card" key={offer.id}>
                    <strong>{product?.name ?? offer.productId}</strong>
                    <span>{number.format(offer.remainingQuantity)} disponíveis · C$ {money.format(offer.unitPrice)} / unidade</span>
                    <button
                      type="button"
                      className="accounting-view-button"
                      disabled={isBusy}
                      onClick={() => onCancelOffer(offer.id)}
                    >
                      Cancelar oferta
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      <section className="market-offer-section">
        <h2>Ofertas do mercado</h2>
        {publicOffers.length === 0 && !isLoading ? (
          <p>Nenhuma oferta disponível para este filtro.</p>
        ) : (
          <div className="market-offer-list">
            {publicOffers.map((offer) => {
              const product = PRODUCTS.find((item) => item.id === offer.productId);
              const buyQuantity = Number(purchaseQuantities[offer.id] ?? '1');
              const importFee = offer.importTariffPercent;
              return (
                <article className="market-offer-card" key={offer.id}>
                  <strong>{product?.name ?? offer.productId}</strong>
                  <span>
                    {number.format(offer.remainingQuantity)} disponíveis · C$ {money.format(offer.unitPrice)} / unidade
                  </span>
                  <span>Vendedor: {offer.sellerCityName}</span>
                  {importFee > 0 && (
                    <small>Tarifa de importação vigente: {number.format(importFee)}% (entre cidades).</small>
                  )}
                  {isOwner && (
                    <div className="market-buy-controls">
                      <label>
                        Quantidade
                        <input
                          type="number"
                          min={1}
                          max={offer.remainingQuantity}
                          step={1}
                          value={purchaseQuantities[offer.id] ?? '1'}
                          onChange={(event) =>
                            setPurchaseQuantities((current) => ({ ...current, [offer.id]: event.target.value }))
                          }
                          disabled={isBusy}
                        />
                      </label>
                      <button
                        type="button"
                        className="accounting-view-button"
                        disabled={
                          isBusy ||
                          !Number.isSafeInteger(buyQuantity) ||
                          buyQuantity <= 0 ||
                          buyQuantity > offer.remainingQuantity
                        }
                        onClick={() => onBuyOffer(offer.id, buyQuantity)}
                      >
                        Comprar
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </section>
  );
}
