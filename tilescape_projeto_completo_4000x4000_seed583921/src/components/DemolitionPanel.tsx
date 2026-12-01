import type { ResidenceType } from '../types/residence';

export type DemolitionItemId = ResidenceType | 'road';

export interface DemolitionItem {
  id: DemolitionItemId;
  name: string;
  asset: string;
  count: number;
  countLabel: string;
}

interface DemolitionPanelProps {
  items: DemolitionItem[];
  selectedItem: DemolitionItemId | null;
  isLoading: boolean;
  message: string;
  onSelect: (itemId: DemolitionItemId) => void;
  onClose: () => void;
}

export default function DemolitionPanel({
  items,
  selectedItem,
  isLoading,
  message,
  onSelect,
  onClose,
}: DemolitionPanelProps) {
  return (
    <aside className="demolition-drawer" aria-label="Construções para demolir">
      <div className="construction-drawer-heading">
        <div>
          <h2>Demolir construções</h2>
          <p>Selecione um tipo para localizar suas construções no mapa.</p>
        </div>
        <button type="button" aria-label="Fechar demolição" onClick={onClose}>×</button>
      </div>
      {message && <p className="demolition-panel-message" role="alert">{message}</p>}
      {isLoading && <p className="construction-empty" role="status">Carregando estradas...</p>}
      {!isLoading && items.length === 0 && (
        <p className="construction-empty">Você ainda não possui construções ou estradas.</p>
      )}
      <div className="demolition-list">
        {items.map((item) => (
          <button
            key={item.id}
            className={`demolition-card${selectedItem === item.id ? ' active' : ''}`}
            type="button"
            aria-pressed={selectedItem === item.id}
            onClick={() => onSelect(item.id)}
          >
            <img src={item.asset} alt="" />
            <span className="demolition-card-copy">
              <strong>{item.name}</strong>
              <small>{item.count} {item.countLabel}</small>
            </span>
          </button>
        ))}
      </div>
    </aside>
  );
}
