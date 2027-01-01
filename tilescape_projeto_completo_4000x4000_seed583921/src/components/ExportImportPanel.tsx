import { useEffect, useMemo, useRef, useState } from 'react';
import {
  canMarketOfferBePurchased,
  getMarketOfferTransportWorkPoints,
  getMarketTradeAmounts,
  type MarketPurchaseQuote,
  type MarketStorageStock,
} from '../types/exportImportMarket';
import { isCurrencyAmount, roundCurrency } from '../types/currency';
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
  stockSources: { productId: string; sources: MarketStorageStock[] }[];
  estimatedUnitCosts: { productId: string; unitCost: number | null }[];
  exportTariffs: { productId: string; percent: number }[];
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
  onQuoteOffer: (offerId: string, quantity: number) => Promise<MarketPurchaseQuote>;
  onCancelOffer: (sellerCenterId: string, offerId: string) => void;
  onBuyOffer: (offerId: string, quantity: number) => void;
  onClose: () => void;
}

const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const money = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

interface OfferQuoteRequest {
  offerId: string;
  quantity: number;
  requestKey: string;
}

interface OfferQuoteState {
  requestKey: string;
  status: 'loading' | 'ready' | 'error';
  quote: MarketPurchaseQuote | null;
  error: string | null;
}

function getOfferQuoteRequestKey(
  offer: ExportImportOffer,
  quantity: number,
  buyerCenter: ResidentialBuilding,
): string {
  return JSON.stringify([
    buyerCenter.id,
    buyerCenter.x,
    buyerCenter.y,
    offer.id,
    quantity,
    offer.unitPrice,
    offer.remainingQuantity,
    offer.sellerCityId,
    offer.importTariffPercent,
  ]);
}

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
  onQuoteOffer,
  onCancelOffer,
  onBuyOffer,
  onClose,
}: ExportImportPanelProps) {
  const availableByProduct = useMemo(
    () => new Map((data?.availableStock ?? []).map((item) => [item.productId, item.quantity])),
    [data?.availableStock],
  );
  const stockSourcesByProduct = useMemo(
    () => new Map((data?.stockSources ?? []).map((item) => [item.productId, item.sources])),
    [data?.stockSources],
  );
  const estimatedUnitCosts = useMemo(
    () => new Map((data?.estimatedUnitCosts ?? []).map((item) => [item.productId, item.unitCost])),
    [data?.estimatedUnitCosts],
  );
  const exportTariffs = useMemo(
    () => new Map((data?.exportTariffs ?? []).map((item) => [item.productId, item.percent])),
    [data?.exportTariffs],
  );
  const [newProductId, setNewProductId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitPrice, setUnitPrice] = useState('1');
  const [purchaseQuantities, setPurchaseQuantities] = useState<Record<string, string>>({});
  const [offerQuotes, setOfferQuotes] = useState<Record<string, OfferQuoteState>>({});
  const offerQuotesRef = useRef(offerQuotes);
  const [search, setSearch] = useState('');
  const selectedQuantity = Number(quantity);
  const parsedPrice = Number(unitPrice);
  const selectedAvailable = availableByProduct.get(newProductId) ?? 0;
  const hasValidSelectedQuantity =
    Number.isSafeInteger(selectedQuantity) &&
    selectedQuantity > 0 &&
    selectedQuantity <= selectedAvailable;
  const estimatedTransportWorkPoints =
    newProductId && hasValidSelectedQuantity
      ? getMarketOfferTransportWorkPoints(
          newProductId,
          selectedQuantity,
          stockSourcesByProduct.get(newProductId) ?? [],
          building,
        )
      : null;
  const estimatedUnitCost = estimatedUnitCosts.get(newProductId) ?? null;
  const exportTariffPercent = exportTariffs.get(newProductId) ?? 0;
  const estimatedTotalProductCost =
    estimatedUnitCost !== null && hasValidSelectedQuantity
      ? roundCurrency(estimatedUnitCost * selectedQuantity)
      : null;
  const estimatedExportTariff =
    hasValidSelectedQuantity &&
    isCurrencyAmount(parsedPrice) &&
    parsedPrice >= 0.01
      ? getMarketTradeAmounts({
          quantity: selectedQuantity,
          unitPrice: parsedPrice,
          exportTariffPercent,
          importTariffPercent: 0,
          isCrossCity: true,
        }).exportTariff
      : null;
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
  const marketOffers = data?.offers ?? [];
  const quoteRequests = useMemo(
    () =>
      isOwner
        ? marketOffers.flatMap((offer) => {
            const requestedQuantity = Number(purchaseQuantities[offer.id] ?? '1');
            if (
              !Number.isSafeInteger(requestedQuantity) ||
              requestedQuantity <= 0 ||
              requestedQuantity > offer.remainingQuantity ||
              !canMarketOfferBePurchased(
                offer.isOwnOffer,
                offer.sellerCityId,
                building.cityId,
              )
            ) {
              return [];
            }
            return [{
              offerId: offer.id,
              quantity: requestedQuantity,
              requestKey: getOfferQuoteRequestKey(offer, requestedQuantity, building),
            }];
          })
        : [],
    [building, isOwner, marketOffers, purchaseQuantities],
  );
  const quoteRequestPayload = JSON.stringify(quoteRequests);

  useEffect(() => {
    const offersById = new Map(marketOffers.map((offer) => [offer.id, offer]));
    setPurchaseQuantities((current) => {
      let changed = false;
      const next: Record<string, string> = {};
      for (const [offerId, value] of Object.entries(current)) {
        const offer = offersById.get(offerId);
        if (!offer) {
          changed = true;
          continue;
        }
        const parsed = Number(value);
        const nextValue =
          Number.isSafeInteger(parsed) && parsed > 0 && parsed <= offer.remainingQuantity
            ? value
            : '1';
        if (nextValue !== value) changed = true;
        next[offerId] = nextValue;
      }
      return changed ? next : current;
    });
  }, [marketOffers]);

  useEffect(() => {
    const requests = JSON.parse(quoteRequestPayload) as OfferQuoteRequest[];
    const missingQuotes = requests.filter(
      (request) => offerQuotesRef.current[request.offerId]?.requestKey !== request.requestKey,
    );
    if (missingQuotes.length === 0) return;

    let isCurrent = true;
    const timer = window.setTimeout(() => {
      const nextQuotes = { ...offerQuotesRef.current };
      for (const request of missingQuotes) {
        nextQuotes[request.offerId] = {
          requestKey: request.requestKey,
          status: 'loading',
          quote: null,
          error: null,
        };
      }
      offerQuotesRef.current = nextQuotes;
      setOfferQuotes(nextQuotes);

      for (const request of missingQuotes) {
        void onQuoteOffer(request.offerId, request.quantity)
          .then((quote) => {
            if (!isCurrent || offerQuotesRef.current[request.offerId]?.requestKey !== request.requestKey) {
              return;
            }
            const updatedQuotes = {
              ...offerQuotesRef.current,
              [request.offerId]: {
                requestKey: request.requestKey,
                status: 'ready' as const,
                quote,
                error: null,
              },
            };
            offerQuotesRef.current = updatedQuotes;
            setOfferQuotes(updatedQuotes);
          })
          .catch((error: unknown) => {
            if (!isCurrent || offerQuotesRef.current[request.offerId]?.requestKey !== request.requestKey) {
              return;
            }
            const updatedQuotes = {
              ...offerQuotesRef.current,
              [request.offerId]: {
                requestKey: request.requestKey,
                status: 'error' as const,
                quote: null,
                error: error instanceof Error ? error.message : 'Falha ao estimar os custos da compra.',
              },
            };
            offerQuotesRef.current = updatedQuotes;
            setOfferQuotes(updatedQuotes);
          });
      }
    }, 250);
    return () => {
      isCurrent = false;
      window.clearTimeout(timer);
    };
  }, [onQuoteOffer, quoteRequestPayload]);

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
            <>
              <small>
                Custo unitário estimado do produto:{' '}
                {estimatedUnitCost === null
                  ? 'indisponível'
                  : `C$ ${money.format(estimatedUnitCost)} / unidade`}
                {estimatedTotalProductCost !== null &&
                  ` · Total estimado: C$ ${money.format(estimatedTotalProductCost)}`}
              </small>
              <small>
                Tarifa de exportação estimada para venda entre cidades:{' '}
                {estimatedExportTariff === null
                  ? 'informe uma quantidade e um preço válidos'
                  : `C$ ${money.format(estimatedExportTariff)} (${number.format(exportTariffPercent)}%)`}
              </small>
              <small>
                Transporte estimado para a quantidade atual:{' '}
                {estimatedTransportWorkPoints === null
                  ? 'indisponível para essa quantidade'
                  : `${number.format(estimatedTransportWorkPoints)} Work Points`}
                . O custo é pago pelo vendedor conforme as compras forem realizadas, não ao publicar.
              </small>
              <small>
                O estoque é reservado nos depósitos da cidade, começando pelos mais próximos deste Centro.
                Produtos perecíveis continuam se deteriorando e podem reduzir a quantidade da oferta.
              </small>
            </>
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

      <section className="market-offer-section">
        <h2>Ofertas do mercado</h2>
        {marketOffers.length === 0 && !isLoading ? (
          <p>Nenhuma oferta disponível para este filtro.</p>
        ) : (
          <div className="market-offer-list">
            {marketOffers.map((offer) => {
              const product = PRODUCTS.find((item) => item.id === offer.productId);
              const buyQuantity = Number(purchaseQuantities[offer.id] ?? '1');
              const importFee = offer.importTariffPercent;
              const canBuyOffer = canMarketOfferBePurchased(
                offer.isOwnOffer,
                offer.sellerCityId,
                building.cityId,
              );
              const validBuyQuantity =
                Number.isSafeInteger(buyQuantity) &&
                buyQuantity > 0 &&
                buyQuantity <= offer.remainingQuantity;
              const tradeAmounts = validBuyQuantity
                ? getMarketTradeAmounts({
                    quantity: buyQuantity,
                    unitPrice: offer.unitPrice,
                    exportTariffPercent: 0,
                    importTariffPercent: importFee,
                    isCrossCity: offer.sellerCityId !== building.cityId,
                  })
                : null;
              const quoteRequestKey = getOfferQuoteRequestKey(offer, buyQuantity, building);
              const quoteState = offerQuotes[offer.id];
              const quote =
                quoteState?.requestKey === quoteRequestKey && quoteState.status === 'ready'
                  ? quoteState.quote
                  : null;
              const displayedImportFee = quote?.importTariffPercent ?? importFee;
              const displayedTradeAmounts = quote ?? tradeAmounts;
              return (
                <article className="market-offer-card" key={offer.id}>
                  <strong>{product?.name ?? offer.productId}</strong>
                  {offer.isOwnOffer && (
                    <span>Sua oferta</span>
                  )}
                  <span>
                    {number.format(offer.remainingQuantity)} disponíveis · C$ {money.format(offer.unitPrice)} / unidade
                  </span>
                  <span>Cidade da oferta: {offer.sellerCityName}</span>
                  {displayedTradeAmounts && (
                    <small>
                      Produto: C$ {money.format(displayedTradeAmounts.subtotal)} · Tarifa de importação
                      ({number.format(displayedImportFee)}%): C$ {money.format(displayedTradeAmounts.importTariff)} ·
                      {' '}Total produto + importação: C$ {money.format(displayedTradeAmounts.buyerTotal)}
                    </small>
                  )}
                  {quote && (
                    <>
                      <small>
                        Work Points: vendedor {number.format(quote.sellerTransportWorkPoints)} ·
                        {' '}comprador {number.format(quote.buyerTransportWorkPoints)} ·
                        {' '}total {number.format(quote.sellerTransportWorkPoints + quote.buyerTransportWorkPoints)}
                      </small>
                      {offer.isOwnOffer && (
                        <small>
                          Débito líquido da sua carteira, incluindo as tarifas: C$ {money.format(quote.buyerCashCost)}.
                        </small>
                      )}
                      {quote.exportTariff > 0 && (
                        <small>
                          Tarifa de exportação paga pelo vendedor
                          ({number.format(quote.exportTariffPercent)}%): C$ {money.format(quote.exportTariff)}.
                        </small>
                      )}
                      {quote.sellerTransportWorkPoints > quote.sellerWorkPointsAvailable && (
                        <small>O Centro vendedor não tem Work Points suficientes para esta compra.</small>
                      )}
                      {quote.buyerTransportWorkPoints > quote.buyerWorkPointsAvailable && (
                        <small>Seu Centro não tem Work Points suficientes para esta compra.</small>
                      )}
                    </>
                  )}
                  {isOwner && canBuyOffer && quoteState?.requestKey === quoteRequestKey &&
                    quoteState.status === 'loading' && (
                      <small role="status">Calculando os Work Points para esta quantidade…</small>
                    )}
                  {isOwner && canBuyOffer && quoteState?.requestKey === quoteRequestKey &&
                    quoteState.status === 'error' && (
                      <small role="alert">Não foi possível estimar os custos da compra: {quoteState.error}</small>
                    )}
                  {offer.isOwnOffer && !canBuyOffer && (
                    <small>Para comprar sua própria oferta, use um Centro seu em outra cidade.</small>
                  )}
                  {offer.isOwnOffer && (
                    <button
                      type="button"
                      className="accounting-view-button"
                      disabled={isBusy}
                      onClick={() => onCancelOffer(offer.sellerCenterId, offer.id)}
                    >
                      Cancelar oferta
                    </button>
                  )}
                  {isOwner && canBuyOffer && (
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
                          !validBuyQuantity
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
