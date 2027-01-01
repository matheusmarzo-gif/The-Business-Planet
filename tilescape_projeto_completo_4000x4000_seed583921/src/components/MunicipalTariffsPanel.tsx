import { useEffect, useState } from 'react';
import { PRODUCTS } from '../types/product';
import {
  MAX_IMPORT_EXPORT_TARIFF_PERCENT,
  type ImportExportTariffs,
} from '../types/exportImportMarket';

interface MunicipalTariffsPanelProps {
  cityName: string;
  canEdit: boolean;
  onLoad: () => Promise<ImportExportTariffs>;
  onSave: (tariffs: ImportExportTariffs) => Promise<ImportExportTariffs>;
  onClose: () => void;
}

const emptyTariffs = (): ImportExportTariffs =>
  Object.fromEntries(
    PRODUCTS.map((product) => [product.id, { exportPercent: 0, importPercent: 0 }]),
  );

export default function MunicipalTariffsPanel({
  cityName,
  canEdit,
  onLoad,
  onSave,
  onClose,
}: MunicipalTariffsPanelProps) {
  const [tariffs, setTariffs] = useState<ImportExportTariffs>(emptyTariffs);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError('');
    void onLoad()
      .then((loaded) => {
        if (active) setTariffs(loaded);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'Não foi possível carregar as tarifas.');
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [onLoad]);

  const updateRate = (
    productId: string,
    key: 'exportPercent' | 'importPercent',
    value: number,
  ) => {
    setTariffs((current) => ({
      ...current,
      [productId]: { ...current[productId], [key]: value },
    }));
  };

  const save = async () => {
    setIsSaving(true);
    setError('');
    setMessage('');
    try {
      setTariffs(await onSave(tariffs));
      setMessage('Tarifas atualizadas imediatamente.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Não foi possível salvar as tarifas.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="municipal-laws-backdrop municipal-tariffs-backdrop">
      <section className="municipal-laws-panel municipal-tariffs-panel" aria-label={`Tarifas de ${cityName}`}>
        <div className="panel-title">
          <div className="eyebrow">GOVERNO MUNICIPAL</div>
          <h1>Tarifas de comércio</h1>
          <button type="button" className="panel-close" aria-label="Fechar tarifas" onClick={onClose}>
            ×
          </button>
        </div>
        <p className="warehouse-summary">
          Defina separadamente as tarifas de exportação e importação por produto. Cada alíquota
          pode variar de 0% a {MAX_IMPORT_EXPORT_TARIFF_PERCENT}%. Tarifas só incidem em compras
          entre cidades e usam os valores vigentes no momento da compra.
        </p>
        {!canEdit && <p className="municipal-laws-readonly">Somente o prefeito ou Master pode alterar estas tarifas.</p>}
        {error && <p className="municipal-laws-error" role="alert">{error}</p>}
        {message && <p className="municipal-laws-notice" role="status">{message}</p>}
        {isLoading ? <p role="status">Carregando tarifas…</p> : (
          <div className="municipal-tariff-list">
            {PRODUCTS.map((product) => {
              const rates = tariffs[product.id] ?? { exportPercent: 0, importPercent: 0 };
              return (
                <div className="municipal-tariff-row" key={product.id}>
                  <strong>{product.name}</strong>
                  <label>
                    Exportação: {rates.exportPercent}%
                    <input
                      type="range"
                      min={0}
                      max={MAX_IMPORT_EXPORT_TARIFF_PERCENT}
                      step={1}
                      value={rates.exportPercent}
                      disabled={!canEdit || isSaving}
                      onChange={(event) => updateRate(product.id, 'exportPercent', Number(event.target.value))}
                    />
                  </label>
                  <label>
                    Importação: {rates.importPercent}%
                    <input
                      type="range"
                      min={0}
                      max={MAX_IMPORT_EXPORT_TARIFF_PERCENT}
                      step={1}
                      value={rates.importPercent}
                      disabled={!canEdit || isSaving}
                      onChange={(event) => updateRate(product.id, 'importPercent', Number(event.target.value))}
                    />
                  </label>
                </div>
              );
            })}
          </div>
        )}
        <div className="municipal-laws-actions">
          {canEdit && (
            <button type="button" className="auth-submit" disabled={isLoading || isSaving} onClick={() => void save()}>
              {isSaving ? 'Salvando…' : 'Salvar tarifas'}
            </button>
          )}
          <button type="button" className="auth-mode-toggle" onClick={onClose}>Fechar</button>
        </div>
      </section>
    </div>
  );
}
