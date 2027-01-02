import { PRODUCTS } from '../types/product';
import { RESIDENCES, type ResidenceType } from '../types/residence';

export interface WarehouseLogEvent {
  day: string;
  linkedId?: string | null;
  buildingType: string;
  productId: string;
  direction: 'in' | 'out';
  wanted: number;
  moved: number;
  workPoints: number;
  phase?: string | null;
  sourceId?: string | null;
  sourceType?: string | null;
  destinationId?: string | null;
  destinationType?: string | null;
  sourceStockBefore?: number | null;
  sourceStockAfter?: number | null;
  destinationStockBefore?: number | null;
  destinationStockAfter?: number | null;
  unitPrice?: number | null;
  reason: string | null;
  errorDetail?: string | null;
}

export interface WarehouseLogDay {
  day: string;
  workPoints: number;
}

interface WarehouseLogPanelProps {
  days: WarehouseLogDay[];
  events: WarehouseLogEvent[];
  isLoading: boolean;
  error: string;
  onClose: () => void;
}

const REASONS: Record<string, string> = {
  desired_reached: 'Estoque máximo desejável do armazém atingido',
  no_space: 'Sem espaço livre no armazém (m³)',
  no_work_points: 'Work Points de transporte insuficientes',
  warehouse_empty: 'Armazém sem estoque do produto',
  insufficient_stock: 'Estoque disponível insuficiente após preservar o mínimo desejável; unidades repartidas proporcionalmente entre as construções ligadas',
  error: 'Erro interno ao processar o transporte deste armazém',
};

const PHASES: Record<string, string> = {
  production_to_warehouse: 'Coleta de produção',
  warehouse_to_linked_building: 'Abastecimento',
  warehouse_to_galpao: 'Reposição do Galpão',
  galpao_to_production: 'Abastecimento pelo Galpão',
  galpao_collection: 'Coleta ativa do Galpão',
  warehouse_equalization: 'Equalização entre depósitos do mesmo tipo',
  galpao_equalization: 'Equalização entre Galpões',
  warehouse_purchase: 'Compra no mercado de depósitos',
  warehouse_sale: 'Venda no mercado de depósitos',
  manual_transfer: 'Transferência manual',
  internal_error: 'Falha interna',
};

const integer = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const workPointNumber = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });
const priceNumber = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const formatDay = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;
const getBuildingName = (type: string) => {
  const names: Record<string, string> = {
    warehouse: 'Armazém',
    silo: 'Silo',
    galpao: 'Galpão',
    warehouse_and_galpaos: 'Armazém + Galpões',
  };
  return names[type] ?? RESIDENCES[type as ResidenceType]?.name ?? type;
};
const getBuildingLabel = (type: string, id: string | null | undefined) =>
  `${getBuildingName(type)}${id ? ` #${id.slice(0, 8)}` : ''}`;

export default function WarehouseLogPanel({ days, events, isLoading, error, onClose }: WarehouseLogPanelProps) {
  const pointsByDay = new Map(days.map((item) => [item.day, item.workPoints]));
  const eventDays = [...new Set([...days.map((item) => item.day), ...events.map((item) => item.day)])].sort().reverse();

  return (
    <section className="warehouse-panel" aria-label="Histórico do armazém">
      <div className="panel-title">
        <div className="eyebrow">ARMAZÉM</div>
        <h1>Histórico do armazém</h1>
        <button type="button" className="panel-close" aria-label="Fechar histórico" onClick={onClose}>
          ×
        </button>
      </div>
      <p className="warehouse-summary">
        Work Points gerados, transportes tentados e compras e vendas registradas nos últimos dias.
        {isLoading && ' Carregando…'}
      </p>
      {error && <p role="alert" className="warehouse-error">{error}</p>}
      <div className="warehouse-list">
        {!isLoading && eventDays.length === 0 && (
          <p className="warehouse-summary">Ainda sem registros de transporte ou negociações.</p>
        )}
        {eventDays.map((day) => (
          <div key={day} className="log-day">
            <h2 className="master-heading">
              {formatDay(day)} · Work Points gerados: {integer.format(pointsByDay.get(day) ?? 0)}
            </h2>
            {events.some((item) => item.day === day) && (
              <div className="log-row log-header">
                <span>Atividade</span>
                <span>Produto</span>
                <span>Quantidade</span>
                <span>WP gastos</span>
                <span>Rota e saldos antes → depois</span>
                <span>Resultado</span>
              </div>
            )}
            {events
              .filter((item) => item.day === day)
              .map((item, index) => {
                const product = PRODUCTS.find((entry) => entry.id === item.productId);
                const isError = item.reason === 'error';
                const building = RESIDENCES[item.buildingType as ResidenceType]?.name ?? item.buildingType;
                const isLegacyGalpaoSupply =
                  item.phase === 'galpao_to_production' &&
                  Boolean(item.linkedId) &&
                  item.sourceId === item.destinationId;
                const route =
                  item.phase === 'galpao_to_production' && item.linkedId
                    ? {
                        sourceType: item.sourceType ?? 'galpao',
                        sourceId: item.sourceId,
                        destinationType: item.buildingType,
                        destinationId: item.linkedId,
                      }
                    : item.sourceType && item.destinationType
                    ? {
                        sourceType: item.sourceType,
                        sourceId: item.sourceId,
                        destinationType: item.destinationType,
                        destinationId: item.destinationId,
                      }
                    : null;
                const sourceStockBefore =
                  typeof item.sourceStockBefore === 'number' ? item.sourceStockBefore : null;
                const sourceStockAfter =
                  typeof item.sourceStockAfter === 'number' ? item.sourceStockAfter : null;
                const hasSourceBalance = sourceStockBefore !== null && sourceStockAfter !== null;
                const balances =
                  !isLegacyGalpaoSupply &&
                  hasSourceBalance &&
                  typeof item.destinationStockBefore === 'number' &&
                  typeof item.destinationStockAfter === 'number'
                    ? {
                        sourceBefore: sourceStockBefore,
                        sourceAfter: sourceStockAfter,
                        destinationBefore: item.destinationStockBefore,
                        destinationAfter: item.destinationStockAfter,
                      }
                    : null;
                return (
                  <div className="log-row" key={`${day}-${index}`}>
                    <span>
                      <strong>
                        {route
                          ? `${getBuildingName(route.sourceType)} → ${getBuildingName(route.destinationType)}`
                          : isError
                            ? 'Falha na rotina de transporte'
                            : item.direction === 'out'
                              ? `${building} → Armazém`
                              : `Armazém → ${building}`}
                      </strong>
                      {route && (
                        <small className="log-route-ids">
                          {getBuildingLabel(route.sourceType, route.sourceId)} →{' '}
                          {getBuildingLabel(route.destinationType, route.destinationId)}
                        </small>
                      )}
                      {item.phase && <small className="log-phase">{PHASES[item.phase] ?? item.phase}</small>}
                      {typeof item.unitPrice === 'number' && (
                        <small className="log-phase">
                          Preço unitário: C$ {priceNumber.format(item.unitPrice)}
                        </small>
                      )}
                    </span>
                    <span>{isError ? '—' : product?.name ?? item.productId}</span>
                    <span>{isError ? '—' : `${integer.format(item.moved)} de ${integer.format(item.wanted)}`}</span>
                    <span>{isError ? '—' : `${workPointNumber.format(item.workPoints)} WP`}</span>
                    <span className="log-balances">
                      {isLegacyGalpaoSupply &&
                      route &&
                      sourceStockBefore !== null &&
                      sourceStockAfter !== null
                        ? <>
                            <span>{getBuildingLabel(route.sourceType, route.sourceId)}: {integer.format(sourceStockBefore)} → {integer.format(sourceStockAfter)}</span>
                            <span>Saldo de destino incorreto no registro original</span>
                          </>
                        : balances && route
                        ? <>
                            <span>{getBuildingLabel(route.sourceType, route.sourceId)}: {integer.format(balances.sourceBefore)} → {integer.format(balances.sourceAfter)}</span>
                            <span>{getBuildingLabel(route.destinationType, route.destinationId)}: {integer.format(balances.destinationBefore)} → {integer.format(balances.destinationAfter)}</span>
                          </>
                        : item.phase === 'warehouse_purchase' || item.phase === 'warehouse_sale'
                          ? 'Saldos da negociação não registrados'
                          : 'Saldos não registrados'}
                    </span>
                    <span>
                      {isError
                        ? item.errorDetail ?? REASONS.error
                        : item.reason
                          ? REASONS[item.reason] ?? item.reason
                          : 'Concluído'}
                    </span>
                  </div>
                );
              })}
            {!events.some((item) => item.day === day) && (
              <p className="warehouse-summary">Nenhum transporte tentado neste dia.</p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
