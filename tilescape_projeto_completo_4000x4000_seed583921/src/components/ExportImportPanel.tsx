import { useEffect, useMemo, useRef, useState } from 'react';
import {
  canMarketOfferBePurchased,
  getMarketOfferUnitPriceIncludingImportTax,
  getMarketOfferTransportWorkPoints,
  getMarketTradeAmounts,
  getQuantityWeightedMarketOfferAverage,
  getAutomaticMarketOrderEstimatedDays,
  isMarketBuyOfferPriceWithinLimit,
  MAX_AUTOMATIC_MARKET_ORDER_DAYS,
  MAX_OPEN_MARKET_BUY_OFFERS_PER_CENTER,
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
  expiresWorldDate: string;
}

export interface ExportImportBuyOffer {
  id: string;
  buyerCenterId: string;
  buyerCityId: string;
  buyerCityName: string;
  productId: string;
  remainingQuantity: number;
  maxUnitPriceIncludingTaxes: number;
  maxBuyerWorkPointsPerUnit: number;
  isOwnOffer: boolean;
  buyerImportTariffPercent: number;
  expiresWorldDate: string;
}

export interface ExportImportAutomaticOrder {
  id: string;
  type: 'sale_offer' | 'buy_offer';
  productId: string;
  quantity: number;
  remainingQuantity: number;
  startedDay: string;
  expiresDay: string;
}

export interface ExportImportMarketData {
  offers: ExportImportOffer[];
  buyOffers: ExportImportBuyOffer[];
  automaticOrders: ExportImportAutomaticOrder[];
  ownedOpenBuyOfferCount: number;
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
  onCreateBuyOffer: (offer: {
    productId: string;
    quantity: number;
    maxUnitPriceIncludingTaxes: number;
    maxBuyerWorkPointsPerUnit: number;
  }) => void;
  onQuoteOffer: (offerId: string, quantity: number) => Promise<MarketPurchaseQuote>;
  onQuoteBuyOffer: (
    offerId: string,
    quantity: number,
    unitPrice: number,
  ) => Promise<MarketPurchaseQuote>;
  onCancelOffer: (sellerCenterId: string, offerId: string) => void;
  onCancelBuyOffer: (buyerCenterId: string, offerId: string) => void;
  onCancelAutomaticOrder: (orderId: string) => void;
  onBuyOffer: (offerId: string, quantity: number) => void;
  onFulfillBuyOffer: (offerId: string, quantity: number, unitPrice: number) => void;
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

function getOfferBuyerUnitPrice(offer: ExportImportOffer, buyerCityId: string): number {
  return getMarketOfferUnitPriceIncludingImportTax({
    unitPrice: offer.unitPrice,
    quantity: offer.remainingQuantity,
    importTariffPercent: offer.importTariffPercent,
    isCrossCity: offer.sellerCityId !== buyerCityId,
  });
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
  onCreateBuyOffer,
  onQuoteOffer,
  onQuoteBuyOffer,
  onCancelOffer,
  onCancelBuyOffer,
  onCancelAutomaticOrder,
  onBuyOffer,
  onFulfillBuyOffer,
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
  const [activeTab, setActiveTab] = useState<'sales' | 'purchases'>('sales');
  const [marketOfferSort, setMarketOfferSort] = useState<'default' | 'lowest' | 'highest'>('default');
  const [buyProductId, setBuyProductId] = useState('');
  const [buyQuantity, setBuyQuantity] = useState('1');
  const [buyMaxUnitPrice, setBuyMaxUnitPrice] = useState('1');
  const [buyMaxWorkPointsPerUnit, setBuyMaxWorkPointsPerUnit] = useState('1000');
  const [purchaseQuantities, setPurchaseQuantities] = useState<Record<string, string>>({});
  const [fulfillmentQuantities, setFulfillmentQuantities] = useState<Record<string, string>>({});
  const [fulfillmentPrices, setFulfillmentPrices] = useState<Record<string, string>>({});
  const [offerQuotes, setOfferQuotes] = useState<Record<string, OfferQuoteState>>({});
  const [orderConfirmationError, setOrderConfirmationError] = useState('');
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
  const selectedBuyQuantity = Number(buyQuantity);
  const parsedBuyMaxUnitPrice = Number(buyMaxUnitPrice);
  const parsedBuyMaxWorkPointsPerUnit = Number(buyMaxWorkPointsPerUnit);
  const canCreateBuy =
    isOwner &&
    data !== null &&
    (data?.ownedOpenBuyOfferCount ?? 0) < MAX_OPEN_MARKET_BUY_OFFERS_PER_CENTER &&
    PRODUCTS.some((product) => product.id === buyProductId) &&
    Number.isSafeInteger(selectedBuyQuantity) &&
    selectedBuyQuantity > 0 &&
    isCurrencyAmount(parsedBuyMaxUnitPrice) &&
    parsedBuyMaxUnitPrice >= 0.01 &&
    parsedBuyMaxUnitPrice <= MAX_WAREHOUSE_PRICE &&
    Number.isFinite(parsedBuyMaxWorkPointsPerUnit) &&
    parsedBuyMaxWorkPointsPerUnit >= 0 &&
    parsedBuyMaxWorkPointsPerUnit <= 1_000_000_000_000 &&
    Math.abs(parsedBuyMaxWorkPointsPerUnit * 10_000 -
      Math.round(parsedBuyMaxWorkPointsPerUnit * 10_000)) <= 1e-7;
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
  const buyOffers = data?.buyOffers ?? [];
  const sortedMarketOffers = useMemo(() => {
    if (marketOfferSort === 'default') return marketOffers;
    const direction = marketOfferSort === 'lowest' ? 1 : -1;
    return [...marketOffers].sort((first, second) =>
      direction * (
        getOfferBuyerUnitPrice(first, building.cityId) -
        getOfferBuyerUnitPrice(second, building.cityId)
      ) || first.id.localeCompare(second.id),
    );
  }, [building.cityId, marketOfferSort, marketOffers]);
  const sortedBuyOffers = useMemo(() => {
    if (marketOfferSort === 'default') return buyOffers;
    const direction = marketOfferSort === 'lowest' ? 1 : -1;
    return [...buyOffers].sort((first, second) =>
      direction * (
        first.maxUnitPriceIncludingTaxes - second.maxUnitPriceIncludingTaxes
      ) || first.id.localeCompare(second.id),
    );
  }, [buyOffers, marketOfferSort]);
  const weightedAverageOfferPrice = useMemo(
    () => selectedProductId
      ? getQuantityWeightedMarketOfferAverage(marketOffers.map((offer) => ({
          unitPrice: offer.unitPrice,
          quantity: offer.remainingQuantity,
          importTariffPercent: offer.importTariffPercent,
          isCrossCity: offer.sellerCityId !== building.cityId,
        })))
      : null,
    [building.cityId, marketOffers, selectedProductId],
  );
  const weightedAverageOfferQuantity = marketOffers.reduce(
    (total, offer) => total + offer.remainingQuantity,
    0,
  );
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

  const confirmAutomaticOrder = async (
    offerLabel: string,
    quoteRequest: () => Promise<MarketPurchaseQuote>,
    quantity: number,
    startOrder: () => void,
  ) => {
    setOrderConfirmationError('');
    try {
      const quote = await quoteRequest();
      const estimatedDays = getAutomaticMarketOrderEstimatedDays({
        ...quote,
        sellerTransportWorkPoints: quote.sellerTransportWorkPoints * quantity,
        buyerTransportWorkPoints: quote.buyerTransportWorkPoints * quantity,
      });
      const daysLabel = estimatedDays === MAX_AUTOMATIC_MARKET_ORDER_DAYS
        ? `até ${MAX_AUTOMATIC_MARKET_ORDER_DAYS} dias`
        : `${estimatedDays} ${estimatedDays === 1 ? 'dia' : 'dias'}`;
      const message = estimatedDays === 0
        ? `${offerLabel}\n\nEstimativa: a compra pode ser concluída hoje com os Work Points disponíveis. Se não for possível concluir tudo, a maior quantidade possível será adquirida agora e o restante será tentado no início dos próximos dias, por até ${MAX_AUTOMATIC_MARKET_ORDER_DAYS} dias. As unidades ainda não compradas não ficam reservadas. Iniciar?`
        : `${offerLabel}\n\nEstimativa para concluir: ${daysLabel}, considerando os Work Points atuais dos dois Centros. A ordem tenta adquirir a maior quantidade possível agora e repete a tentativa no início de cada dia. As unidades ainda não compradas não ficam reservadas; se a oferta se esgotar ou a ordem atingir ${MAX_AUTOMATIC_MARKET_ORDER_DAYS} dias, ela será encerrada. Iniciar?`;
      if (window.confirm(message)) startOrder();
    } catch (error: unknown) {
      setOrderConfirmationError(
        error instanceof Error
          ? error.message
          : 'Não foi possível estimar o prazo da ordem automática.',
      );
    }
  };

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
      {orderConfirmationError && (
        <p className="warehouse-error" role="alert">{orderConfirmationError}</p>
      )}

      <div className="market-offer-tabs" role="tablist" aria-label="Tipo de oferta">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'sales'}
          className="accounting-view-button"
          onClick={() => setActiveTab('sales')}
        >
          Ofertas de venda
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'purchases'}
          className="accounting-view-button"
          onClick={() => setActiveTab('purchases')}
        >
          Ofertas de compra
        </button>
      </div>

      {isOwner && (data?.automaticOrders.length ?? 0) > 0 && (
        <section className="market-offer-section" aria-label="Ordens automáticas em andamento">
          <h2>Ordens automáticas em andamento</h2>
          <div className="market-offer-list">
            {data?.automaticOrders.map((order) => {
              const product = PRODUCTS.find((item) => item.id === order.productId);
              return (
                <article className="market-offer-card" key={order.id}>
                  <strong>{product?.name ?? order.productId}</strong>
                  <span>
                    {order.type === 'sale_offer' ? 'Compra automática' : 'Venda automática'} ·{' '}
                    {number.format(order.remainingQuantity)} de {number.format(order.quantity)} unidade(s)
                  </span>
                  <small>
                    Iniciada em {order.startedDay}; prazo até {order.expiresDay}.
                  </small>
                  <button
                    type="button"
                    className="accounting-view-button"
                    disabled={isBusy}
                    onClick={() => onCancelAutomaticOrder(order.id)}
                  >
                    Cancelar ordem
                  </button>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {isOwner && activeTab === 'sales' && (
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

      {isOwner && activeTab === 'purchases' && (
        <form
          className="market-create-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (canCreateBuy) {
              onCreateBuyOffer({
                productId: buyProductId,
                quantity: selectedBuyQuantity,
                maxUnitPriceIncludingTaxes: parsedBuyMaxUnitPrice,
                maxBuyerWorkPointsPerUnit: parsedBuyMaxWorkPointsPerUnit,
              });
            }
          }}
        >
          <h2>Publicar oferta de compra</h2>
          <small>
            Ordens abertas neste Centro: {data?.ownedOpenBuyOfferCount ?? 0} /{' '}
            {MAX_OPEN_MARKET_BUY_OFFERS_PER_CENTER}. A ordem não reserva dinheiro nem Work Points.
          </small>
          <label>
            Produto desejado
            <select
              value={buyProductId}
              onChange={(event) => setBuyProductId(event.target.value)}
              disabled={isBusy}
            >
              <option value="">Selecione um produto</option>
              {PRODUCTS.map((product) => (
                <option key={product.id} value={product.id}>{product.name}</option>
              ))}
            </select>
          </label>
          <label>
            Quantidade desejada
            <input
              type="number"
              min={1}
              max={1_000_000}
              step={1}
              value={buyQuantity}
              onChange={(event) => setBuyQuantity(event.target.value)}
              disabled={isBusy}
            />
          </label>
          <label>
            Preço máximo por unidade, incluindo impostos (C$)
            <input
              type="number"
              min={0.01}
              max={MAX_WAREHOUSE_PRICE}
              step={0.01}
              value={buyMaxUnitPrice}
              onChange={(event) => setBuyMaxUnitPrice(event.target.value)}
              disabled={isBusy}
            />
          </label>
          <label>
            Work Points máximos do comprador por unidade
            <input
              type="number"
              min={0}
              max={1_000_000_000_000}
              step={0.01}
              value={buyMaxWorkPointsPerUnit}
              onChange={(event) => setBuyMaxWorkPointsPerUnit(event.target.value)}
              disabled={isBusy}
            />
          </label>
          <button type="submit" className="accounting-view-button" disabled={!canCreateBuy || isBusy}>
            {isBusy ? 'Processando…' : 'Publicar oferta de compra'}
          </button>
          <small>
            Um vendedor pode aceitar uma quantidade parcial e definir o preço por unidade; a aceitação
            inicia uma ordem automática de venda de até 120 dias. A oferta publicada expira após dez anos.
          </small>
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
        <label>
          {activeTab === 'sales'
            ? 'Ordenar pelo custo final por unidade'
            : 'Ordenar pelo preço máximo por unidade'}
          <select
            value={marketOfferSort}
            onChange={(event) => {
              const value = event.target.value;
              if (value === 'default' || value === 'lowest' || value === 'highest') {
                setMarketOfferSort(value);
              }
            }}
          >
            <option value="default">Ordem padrão</option>
            <option value="lowest">Menor total com impostos</option>
            <option value="highest">Maior total com impostos</option>
          </select>
        </label>
      </div>
      {activeTab === 'sales' && (
        <aside className="market-offer-summary">
          <strong>Preço médio ponderado, incluindo impostos</strong>
          <span>
            {!selectedProductId
              ? 'Selecione um produto para consultar a média.'
              : weightedAverageOfferPrice === null
                ? 'Não há ofertas para calcular a média.'
                : `C$ ${money.format(weightedAverageOfferPrice)} / unidade · ${number.format(weightedAverageOfferQuantity)} unidade(s) em ${marketOffers.length} oferta(s)`}
          </span>
          <small>
            Média das ofertas de venda do produto, ponderada pela quantidade disponível e incluindo
            a tarifa de importação quando há venda entre cidades.
          </small>
        </aside>
      )}
      {isLoading && <p role="status">Carregando ofertas…</p>}

      {activeTab === 'sales' && <section className="market-offer-section">
        <h2>Ofertas do mercado</h2>
        {marketOffers.length === 0 && !isLoading ? (
          <p>Nenhuma oferta disponível para este filtro.</p>
        ) : (
          <div className="market-offer-list">
            {sortedMarketOffers.map((offer) => {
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
                  <small>Expira em {offer.expiresWorldDate} (tempo do jogo).</small>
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
                        onClick={() => void confirmAutomaticOrder(
                          `Comprar ${number.format(buyQuantity)} unidade(s) de ${product?.name ?? offer.productId}.`,
                          () => onQuoteOffer(offer.id, 1),
                          buyQuantity,
                          () => onBuyOffer(offer.id, buyQuantity),
                        )}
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
      </section>}

      {activeTab === 'purchases' && (
        <section className="market-offer-section">
          <h2>Ofertas de compra do mercado</h2>
          {buyOffers.length === 0 && !isLoading ? (
            <p>Nenhuma oferta de compra disponível para este filtro.</p>
          ) : (
            <div className="market-offer-list">
              {sortedBuyOffers.map((offer) => {
                const product = PRODUCTS.find((item) => item.id === offer.productId);
                const fulfillQuantity = Number(fulfillmentQuantities[offer.id] ?? '1');
                const available = availableByProduct.get(offer.productId) ?? 0;
                const importRate = offer.buyerImportTariffPercent;
                const suggestedUnitPrice =
                  Math.max(0.01, Math.floor(
                    (offer.maxUnitPriceIncludingTaxes / (1 + importRate / 100)) * 100,
                  ) / 100);
                const fulfillPrice = Number(
                  fulfillmentPrices[offer.id] ?? String(suggestedUnitPrice),
                );
                const validFulfillQuantity =
                  Number.isSafeInteger(fulfillQuantity) &&
                  fulfillQuantity > 0 &&
                  fulfillQuantity <= offer.remainingQuantity &&
                  fulfillQuantity <= available;
                const fulfillmentAmounts =
                  validFulfillQuantity &&
                  isCurrencyAmount(fulfillPrice) &&
                  fulfillPrice >= 0.01 &&
                  fulfillPrice <= MAX_WAREHOUSE_PRICE
                    ? getMarketTradeAmounts({
                        quantity: fulfillQuantity,
                        unitPrice: fulfillPrice,
                        exportTariffPercent: exportTariffs.get(offer.productId) ?? 0,
                        importTariffPercent: importRate,
                        isCrossCity: building.cityId !== offer.buyerCityId,
                      })
                    : null;
                const withinBuyerLimit =
                  fulfillmentAmounts !== null &&
                  isMarketBuyOfferPriceWithinLimit(
                    fulfillmentAmounts.buyerTotal,
                    fulfillQuantity,
                    offer.maxUnitPriceIncludingTaxes,
                  );
                const canFulfillOffer =
                  isOwner &&
                  canMarketOfferBePurchased(
                    offer.isOwnOffer,
                    offer.buyerCityId,
                    building.cityId,
                  ) &&
                  validFulfillQuantity &&
                  fulfillmentAmounts !== null &&
                  withinBuyerLimit;
                return (
                  <article className="market-offer-card" key={offer.id}>
                    <strong>{product?.name ?? offer.productId}</strong>
                    {offer.isOwnOffer && <span>Sua oferta de compra</span>}
                    <span>
                      {number.format(offer.remainingQuantity)} desejadas · máximo C${' '}
                      {money.format(offer.maxUnitPriceIncludingTaxes)} por unidade, já com impostos
                    </span>
                    <span>Cidade compradora: {offer.buyerCityName}</span>
                    <span>
                      Limite de transporte do comprador: {number.format(offer.maxBuyerWorkPointsPerUnit)}{' '}
                      Work Points por unidade · tarifa de importação atual: {number.format(importRate)}%
                    </span>
                    <small>Expira em {offer.expiresWorldDate} (tempo do jogo).</small>
                    {offer.isOwnOffer && (
                      <button
                        type="button"
                        className="accounting-view-button"
                        disabled={isBusy}
                        onClick={() => onCancelBuyOffer(offer.buyerCenterId, offer.id)}
                      >
                        Cancelar oferta de compra
                      </button>
                    )}
                    {isOwner && canMarketOfferBePurchased(
                      offer.isOwnOffer,
                      offer.buyerCityId,
                      building.cityId,
                    ) && (
                      <div className="market-buy-controls">
                        <label>
                          Quantidade a atender (disponível: {number.format(available)})
                          <input
                            type="number"
                            min={1}
                            max={Math.min(offer.remainingQuantity, available)}
                            step={1}
                            value={fulfillmentQuantities[offer.id] ?? '1'}
                            onChange={(event) =>
                              setFulfillmentQuantities((current) => ({
                                ...current,
                                [offer.id]: event.target.value,
                              }))
                            }
                            disabled={isBusy}
                          />
                        </label>
                        <label>
                          Seu preço por unidade (C$)
                          <input
                            type="number"
                            min={0.01}
                            max={MAX_WAREHOUSE_PRICE}
                            step={0.01}
                            value={fulfillmentPrices[offer.id] ?? String(suggestedUnitPrice)}
                            onChange={(event) =>
                              setFulfillmentPrices((current) => ({
                                ...current,
                                [offer.id]: event.target.value,
                              }))
                            }
                            disabled={isBusy}
                          />
                        </label>
                        {fulfillmentAmounts && (
                          <small>
                            Total do comprador com importação: C$ {money.format(fulfillmentAmounts.buyerTotal)}{' '}
                            (limite: C$ {money.format(
                              roundCurrency(offer.maxUnitPriceIncludingTaxes * fulfillQuantity),
                            )}) · valor líquido do vendedor: C$ {money.format(fulfillmentAmounts.sellerNet)}.
                          </small>
                        )}
                        {!withinBuyerLimit && fulfillmentAmounts && (
                          <small>O preço excede o limite total desta ordem, incluindo a importação.</small>
                        )}
                        {!canFulfillOffer && available <= 0 && (
                          <small>Não há estoque vendável deste produto na cidade do Centro.</small>
                        )}
                        <button
                          type="button"
                          className="accounting-view-button"
                          disabled={isBusy || !canFulfillOffer}
                          onClick={() => void confirmAutomaticOrder(
                            `Vender ${number.format(fulfillQuantity)} unidade(s) de ${product?.name ?? offer.productId} por C$ ${money.format(fulfillPrice)} cada.`,
                            () => onQuoteBuyOffer(offer.id, 1, fulfillPrice),
                            fulfillQuantity,
                            () => onFulfillBuyOffer(offer.id, fulfillQuantity, fulfillPrice),
                          )}
                        >
                          Atender oferta
                        </button>
                      </div>
                    )}
                    {offer.isOwnOffer && offer.buyerCityId === building.cityId && (
                      <small>Para atender sua própria ordem, use um Centro seu em outra cidade.</small>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
    </section>
  );
}
