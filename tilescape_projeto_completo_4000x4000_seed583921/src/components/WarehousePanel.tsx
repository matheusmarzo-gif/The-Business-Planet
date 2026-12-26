import { useEffect, useMemo, useState } from 'react';
import { PRODUCTS } from '../types/product';
import { getDailyWorkPoints } from '../types/employment';
import { RESIDENCES, RESIDENCE_STATS, type ResidentialBuilding } from '../types/residence';
import {
  MAX_WAREHOUSE_STOCK,
  MAX_WAREHOUSE_PRICE,
  DEFAULT_WAREHOUSE_SETTING,
  type WarehouseAutomationSettings,
  type WarehouseDemand,
  type WarehouseProductSetting,
  type WarehouseTradeMode,
  supportsWarehouseSupplier,
} from '../types/warehouse';

interface WarehousePanelProps {
  building: ResidentialBuilding;
  isOwner: boolean;
  automation: WarehouseAutomationSettings;
  automationLoaded: boolean;
  settings: Map<string, WarehouseProductSetting>;
  stock: Map<string, number>;
  galpaoStock: Map<string, number>;
  linkedGalpaoCount: number;
  averagePrices: Map<string, number>;
  estimatedUnitCosts: Map<string, number | null>;
  demand: WarehouseDemand | null;
  isSaving: boolean;
  isSearchingSuppliers: boolean;
  error: string;
  supplierMessage: string;
  onSaveAutomation: (settings: WarehouseAutomationSettings) => void;
  onSave: (setting: WarehouseProductSetting) => void;
  onTransfer: (productId: string) => void;
  onSearchSuppliers: () => void;
  onClose: () => void;
}

interface Draft {
  minimumStock: string;
  maximumStock: string;
  price: string;
  mode: WarehouseTradeMode;
}

const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const volume = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });
const unitCost = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 6 });

export default function WarehousePanel({
  building,
  isOwner,
  automation,
  automationLoaded,
  settings,
  stock,
  galpaoStock,
  linkedGalpaoCount,
  averagePrices,
  estimatedUnitCosts,
  demand,
  isSaving,
  isSearchingSuppliers,
  error,
  supplierMessage,
  onSaveAutomation,
  onSave,
  onTransfer,
  onSearchSuppliers,
  onClose,
}: WarehousePanelProps) {
  const capacity = RESIDENCES[building.type].storageCapacityM3 ?? 0;
  const allowedProductIds = RESIDENCES[building.type].allowedStorageProductIds;
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [search, setSearch] = useState('');
  const filteredProducts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('pt-BR');
    return PRODUCTS.filter(
      (product) =>
        (!allowedProductIds || allowedProductIds.includes(product.id)) &&
        (!query || product.name.toLocaleLowerCase('pt-BR').includes(query)),
    );
  }, [allowedProductIds, search]);
  const getWarehouseQuantity = (productId: string) =>
    Math.max(
      0,
      (stock.get(productId) ?? 0) - (galpaoStock.get(productId) ?? 0),
    );
  const usedM3 = PRODUCTS.reduce(
    (total, product) => total + getWarehouseQuantity(product.id) * product.volumeM3,
    0,
  );
  const forecast =
    building.employed *
    getDailyWorkPoints(
      building.workHoursPerDay,
      RESIDENCE_STATS.health,
      building.averageWorkerTechnique ?? 10,
    );
  const wp = (value: number) => number.format(Math.round(value * 10) / 10);

  useEffect(() => {
    const next: Record<string, Draft> = {};
    for (const [productId, setting] of settings) {
      next[productId] = {
        minimumStock: String(setting.minimumStock),
        maximumStock: setting.maximumStock === null ? 'MAX' : String(setting.maximumStock),
        price: String(setting.price),
        mode: setting.mode,
      };
    }
    setDrafts(next);
  }, [building.id, settings]);

  const draftFor = (productId: string): Draft =>
    drafts[productId] ?? {
      minimumStock: String(DEFAULT_WAREHOUSE_SETTING.minimumStock),
      maximumStock: 'MAX',
      price: String(DEFAULT_WAREHOUSE_SETTING.price),
      mode: DEFAULT_WAREHOUSE_SETTING.mode,
    };
  const update = (productId: string, patch: Partial<Draft>) =>
    setDrafts((current) => ({ ...current, [productId]: { ...draftFor(productId), ...patch } }));

  return (
    <section
      className="warehouse-panel"
      data-tutorial-target="warehouse-panel"
      aria-label={`Estoque do ${building.type === 'silo' ? 'silo' : 'armazém'}`}
    >
      <div className="panel-title">
        <div className="eyebrow">{building.type === 'silo' ? 'SILO' : 'ARMAZÉM'}</div>
        <h1>Produtos e estoque</h1>
        <button type="button" className="panel-close" aria-label="Fechar estoque" onClick={onClose}>
          ×
        </button>
      </div>
      <p className="warehouse-summary">
        Espaço ocupado neste {building.type === 'silo' ? 'silo' : 'armazém'}:{' '}
        {number.format(Math.round(usedM3 * 1000) / 1000)} / {number.format(capacity)} m³
        {!isOwner && ' · Somente o dono pode editar.'}
      </p>
      {error && <p role="alert" className="warehouse-error">{error}</p>}
      <fieldset className="warehouse-automation">
        <legend>Automação de transporte</legend>
        <label className="warehouse-automation-option">
          <input
            type="checkbox"
            checked={automation.collectorActive}
            disabled={!isOwner || isSaving || !automationLoaded}
            onChange={(event) =>
              onSaveAutomation({ ...automation, collectorActive: event.target.checked })
            }
          />
          <span>
            <strong>Coletor ativo</strong>
            <small>Recolhe produção excedente das suas construções dentro do raio, após os vínculos normais.</small>
          </span>
        </label>
        {supportsWarehouseSupplier(building.type) && (
          <label className="warehouse-automation-option">
            <input
              type="checkbox"
              checked={automation.supplierActive}
              disabled={!isOwner || isSaving || !automationLoaded}
              onChange={(event) =>
                onSaveAutomation({ ...automation, supplierActive: event.target.checked })
              }
            />
            <span>
              <strong>Fornecedor ativo</strong>
              <small>Abastece as suas construções com demanda dentro do raio, após os vínculos normais.</small>
            </span>
          </label>
        )}
        <label className="warehouse-automation-option">
          <input
            type="checkbox"
            checked={automation.equalizationActive}
            disabled={!isOwner || isSaving || !automationLoaded}
            onChange={(event) =>
              onSaveAutomation({ ...automation, equalizationActive: event.target.checked })
            }
          />
          <span>
            <strong>Equalização dos armazéns/silos</strong>
            <small>
              Este depósito equaliza os produtos somente com outros {building.type === 'silo' ? 'silos' : 'armazéns'} próprios a até 60 tiles;
              os vizinhos não precisam ativar a opção. Entre depósitos ativos, quem envia paga e
              preserva o mínimo configurado. Se a origem estiver desativada, este depósito pode
              retirar todo o estoque e paga o transporte com seus próprios Work Points.
            </small>
          </span>
        </label>
      </fieldset>
      <p className="warehouse-summary">
        Demanda de Work Points no dia mais recente registrado{demand?.lastDay ? ` (${demand.lastDay})` : ''}: {wp(demand?.last ?? 0)}
        {' · '}Média do último mês: {wp(demand?.monthAverage ?? 0)}
        {' · '}Previsão de geração no próximo dia: {wp(forecast)}
        {demand && forecast < demand.monthAverage && ' · Contrate mais funcionários.'}
      </p>
      <div className="warehouse-actions">
        <button
          type="button"
          className="warehouse-search-suppliers"
          disabled={!isOwner || isSearchingSuppliers || isSaving}
          onClick={onSearchSuppliers}
        >
          {isSearchingSuppliers ? 'Procurando fornecedores…' : 'Procurar fornecedores'}
        </button>
        <label className="warehouse-search">
          <span>Buscar produto</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Ex.: trigo, leite, madeira"
          />
        </label>
      </div>
      {supplierMessage && <p role="status" className="warehouse-success">{supplierMessage}</p>}
      <div className="warehouse-list">
        <div className="warehouse-row warehouse-head">
          <span>Produto</span>
          <span>Estoque</span>
          <span>Preço médio</span>
          <span>Custo estimado</span>
          <span>Estoque Máximo Desejável</span>
          <span>Estoque Mínimo Desejável</span>
          <span>Valor (C$)</span>
          <span>Tipo</span>
          <span>Ações</span>
        </div>
        {filteredProducts.map((product) => {
          const draft = draftFor(product.id);
          const averagePrice = averagePrices.get(product.id);
          const estimatedUnitCost = estimatedUnitCosts.get(product.id) ?? null;
          const quantity = stock.get(product.id) ?? 0;
          const galpaoQuantity = galpaoStock.get(product.id) ?? 0;
          const warehouseQuantity = getWarehouseQuantity(product.id);
          const totalWeight = quantity * product.weightKg;
          const warehouseVolume = warehouseQuantity * product.volumeM3;
          const unit = product.unit === 'liter' ? 'L' : 'un.';
          return (
            <div className="warehouse-row" key={product.id}>
              <span className="warehouse-product">
                <img
                  src={product.icon}
                  alt=""
                  title={`${product.name} — peso: ${number.format(product.weightKg)} kg/un. (${number.format(totalWeight)} kg no estoque); volume: ${volume.format(product.volumeM3)} m³/un. (${volume.format(warehouseVolume)} m³ ocupados neste ${building.type === 'silo' ? 'silo' : 'armazém'}).`}
                />
                {product.name}
              </span>
              <span
                title={
                  linkedGalpaoCount > 0
                    ? `Armazém: ${number.format(warehouseQuantity)} ${unit} · Galpão: ${number.format(galpaoQuantity)} ${unit}`
                    : undefined
                }
              >
                {number.format(quantity)} {unit}
              </span>
              <span>
                {averagePrice !== undefined
                  ? `C$ ${number.format(averagePrice)}`
                  : '—'}
              </span>
              <span>
                {estimatedUnitCost === null
                  ? '—'
                  : `C$ ${unitCost.format(estimatedUnitCost)} / un.`}
              </span>
              <input
                type="text"
                inputMode="numeric"
                min={0}
                max={MAX_WAREHOUSE_STOCK}
                aria-label={`Estoque máximo desejável de ${product.name}`}
                value={draft.maximumStock}
                disabled={!isOwner || isSaving}
                onChange={(event) => update(product.id, { maximumStock: event.target.value })}
              />
              <input
                type="number"
                min={0}
                max={MAX_WAREHOUSE_STOCK}
                step={1}
                aria-label={`Estoque mínimo desejável de ${product.name}`}
                value={draft.minimumStock}
                disabled={!isOwner || isSaving}
                onChange={(event) => update(product.id, { minimumStock: event.target.value })}
              />
              <input
                type="number"
                inputMode="decimal"
                min={0}
                max={MAX_WAREHOUSE_PRICE}
                step={0.01}
                aria-label={`Valor de ${product.name}`}
                value={draft.price}
                disabled={!isOwner || isSaving}
                onChange={(event) => update(product.id, { price: event.target.value })}
              />
              <select
                aria-label={`Venda ou compra de ${product.name}`}
                value={draft.mode}
                disabled={!isOwner || isSaving}
                onChange={(event) => update(product.id, { mode: event.target.value as WarehouseTradeMode })}
              >
                <option value="sell">Venda</option>
                <option value="buy">Compra</option>
              </select>
              <span className="warehouse-row-actions">
                <button
                  type="button"
                  disabled={!isOwner || isSaving}
                  onClick={() =>
                    onSave({
                      productId: product.id,
                      minimumStock: Number(draft.minimumStock),
                      maximumStock:
                        draft.maximumStock.trim().toUpperCase() === 'MAX'
                          ? null
                          : Number(draft.maximumStock),
                      price: Number(draft.price),
                      mode: draft.mode,
                    })
                  }
                >
                  Salvar
                </button>
                <button
                  type="button"
                  disabled={!isOwner || isSaving || (stock.get(product.id) ?? 0) <= 0}
                  onClick={() => onTransfer(product.id)}
                >
                  Transferir
                </button>
              </span>
            </div>
          );
        })}
        {filteredProducts.length === 0 && (
          <p className="warehouse-empty">Nenhum produto encontrado.</p>
        )}
      </div>
    </section>
  );
}
