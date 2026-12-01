import { FormEvent, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  CityAssembly,
  MAX_CITY_MINIMUM_WAGE,
  MIN_CITY_MINIMUM_WAGE,
  parseCityMinimumWage,
} from '../types/city';
import type { MunicipalGovernance } from '../types/municipality';

const money = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const percent = new Intl.NumberFormat('pt-BR', {
  style: 'percent',
  maximumFractionDigits: 2,
});
interface CityAssemblyModalProps {
  city: CityAssembly | null;
  name: string;
  isMaster: boolean;
  canManageCity: boolean;
  isCreating: boolean;
  isBusy: boolean;
  error: string;
  governance: MunicipalGovernance | null;
  isGovernanceLoading: boolean;
  governanceError: string;
  isMunicipalityAccountActive: boolean;
  isMunicipalActionBusy: boolean;
  onNameChange: (name: string) => void;
  onClose: () => void;
  onSave: () => void;
  onSaveMinimumWage: (minimumWage: number) => void;
  onChooseLocation: () => void;
  onManageZones: () => void;
  onOpenConsumption: () => void;
  onApplyForMayor: () => void;
  onVoteForMayor: (candidateId: string) => void;
  onEnterMunicipality: () => void;
}

export default function CityAssemblyModal({
  city,
  name,
  isMaster,
  canManageCity,
  isCreating,
  isBusy,
  error,
  governance,
  isGovernanceLoading,
  governanceError,
  isMunicipalityAccountActive,
  isMunicipalActionBusy,
  onNameChange,
  onClose,
  onSave,
  onSaveMinimumWage,
  onChooseLocation,
  onManageZones,
  onOpenConsumption,
  onApplyForMayor,
  onVoteForMayor,
  onEnterMunicipality,
}: CityAssemblyModalProps) {
  const canEditName = isMaster && (isCreating || city !== null);
  const nameChanged = city !== null && name.trim() !== city.name;
  const [minimumWageDraft, setMinimumWageDraft] = useState(String(city?.minimumWage ?? MIN_CITY_MINIMUM_WAGE));
  const parsedMinimumWage = parseCityMinimumWage(Number(minimumWageDraft));
  const minimumWageChanged =
    city !== null && parsedMinimumWage !== null && parsedMinimumWage !== city.minimumWage;
  const populationChange = city?.populationChangeLastMonth ?? 0;

  useEffect(() => {
    setMinimumWageDraft(String(city?.minimumWage ?? MIN_CITY_MINIMUM_WAGE));
  }, [city?.id, city?.minimumWage]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isCreating) onChooseLocation();
    else if (nameChanged) onSave();
  };

  return (
    <div className="city-modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="city-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="city-modal-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button className="city-modal-close" type="button" aria-label="Fechar" onClick={onClose}>
          <X size={18} />
        </button>
        <p className="auth-eyebrow">PREFEITURA · ESTRUTURA FUNDAMENTAL</p>
        <h2 id="city-modal-title">{isCreating ? 'Nova assembleia' : `Assembleia de ${city?.name}`}</h2>
        <p className="auth-description">
          {isCreating
            ? 'Defina o nome da cidade. Depois, escolha o centro da área municipal no mapa.'
            : `Área municipal de 303 × 303 tiles · Centro X ${city?.centerX}, Y ${city?.centerY}`}
        </p>

        {error && <p className="auth-message auth-error" role="alert">{error}</p>}

        <form className="city-details-form" onSubmit={handleSubmit}>
          <label>
            NOME DA CIDADE
            {canEditName ? (
              <input
                autoFocus
                maxLength={80}
                minLength={1}
                required
                value={name}
                onChange={(event) => onNameChange(event.target.value)}
              />
            ) : (
              <strong>{city?.name}</strong>
            )}
          </label>

          <dl className="city-stat-list">
            <div><dt>POPULAÇÃO</dt><dd>{city?.population ?? 0}</dd></div>
            <div>
              <dt>
                {populationChange < 0
                  ? 'DECRESCIMENTO POPULACIONAL NO ÚLTIMO MÊS:'
                  : 'CRESCIMENTO POPULACIONAL NO ÚLTIMO MÊS:'}
              </dt>
              <dd>{Math.abs(populationChange)}</dd>
            </div>
            <div><dt>BEM-ESTAR</dt><dd>{money.format(city?.wellbeing ?? 0)}</dd></div>
            <div><dt>ECONOMIA</dt><dd>{city?.economy ?? 0}</dd></div>
            <div><dt>PESSOAS EMPREGADAS</dt><dd>{city?.employed ?? 0}</dd></div>
            <div><dt>OFERTAS DE EMPREGO</dt><dd>{city?.jobOffers ?? 0}</dd></div>
            <div><dt>SALÁRIO MÉDIO DIÁRIO</dt><dd>C$ {money.format(city?.averageWage ?? 0)}</dd></div>
            <div>
              <dt>SALÁRIO MÍNIMO DIÁRIO</dt>
              <dd>
                {canManageCity && city ? (
                  <input
                    type="number"
                    min={MIN_CITY_MINIMUM_WAGE}
                    max={MAX_CITY_MINIMUM_WAGE}
                    step={0.01}
                    aria-label="Salário mínimo diário da cidade"
                    aria-invalid={parsedMinimumWage === null}
                    value={minimumWageDraft}
                    onChange={(event) => setMinimumWageDraft(event.target.value)}
                  />
                ) : (
                  `C$ ${money.format(city?.minimumWage ?? MIN_CITY_MINIMUM_WAGE)}`
                )}
              </dd>
            </div>
          </dl>

          {canManageCity && city && parsedMinimumWage === null && (
            <small role="alert">
              Informe um valor entre C$ {money.format(MIN_CITY_MINIMUM_WAGE)} e C$ {money.format(MAX_CITY_MINIMUM_WAGE)}, com até 2 casas decimais.
            </small>
          )}

          {canManageCity && city && (
            <button
              className="auth-submit"
              type="button"
              disabled={isBusy || !minimumWageChanged}
              onClick={() => {
                if (parsedMinimumWage !== null) onSaveMinimumWage(parsedMinimumWage);
              }}
            >
              Salvar salário mínimo
            </button>
          )}

          {city && (
            <button className="auth-submit city-consumption-button" type="button" onClick={onOpenConsumption}>
              Consumo
            </button>
          )}

          {isMaster && (
            <button className="auth-submit" type="submit" disabled={isBusy}>
              {isBusy
                ? 'Aguarde…'
                : isCreating
                  ? 'Escolher local no mapa'
                  : nameChanged
                    ? 'Salvar nome da cidade'
                    : 'Nome da cidade'}
            </button>
          )}
        </form>

        {canManageCity && city && (
          <button className="auth-submit city-zone-manage-button" type="button" onClick={onManageZones}>
            Configurar áreas urbanas e rurais
          </button>
        )}

        {city && (
          <section className="municipal-governance" aria-labelledby="municipal-governance-title">
            <h3 id="municipal-governance-title">Governo municipal</h3>
            {isGovernanceLoading && <p>Carregando mandato e eleições…</p>}
            {governanceError && <p className="auth-message auth-error" role="alert">{governanceError}</p>}
            {governance && (
              <>
                <p>
                  Ano {governance.currentYear} · mandato {governance.mandateYear}/4 ·{' '}
                  {governance.phase === 'candidacy'
                    ? 'período de candidaturas'
                    : governance.phase === 'voting'
                      ? 'período de votação'
                      : 'mandato em curso'}
                </p>
                <p>Prefeito: <strong>{governance.mayorName}</strong></p>
                <p>Sua parcela do patrimônio nesta cidade: {percent.format(governance.cityPatrimonyShare)}</p>
                {governance.canAccessMunicipalityAccount && !isMunicipalityAccountActive && (
                  <button className="auth-submit" type="button" onClick={onEnterMunicipality}>
                    Acessar prefeitura
                  </button>
                )}
                {isMunicipalityAccountActive && governance.isMayor && (
                  <p role="status">Você está usando a conta da prefeitura.</p>
                )}
                {governance.canRun && (
                  <button
                    className="auth-submit"
                    type="button"
                    disabled={isMunicipalActionBusy}
                    onClick={onApplyForMayor}
                  >
                    {isMunicipalActionBusy ? 'Aguarde…' : 'Candidatar-se a prefeito'}
                  </button>
                )}
                {governance.hasApplied && <p>Você já está inscrito como candidato neste mandato.</p>}
                {governance.candidates.length > 0 && (
                  <div className="municipal-candidates">
                    <h4>{governance.phase === 'voting' ? 'Candidatos e votos' : 'Candidatos inscritos'}</h4>
                    {governance.candidates.map((candidate) => (
                      <div className="municipal-candidate" key={candidate.id}>
                        <span>
                          {candidate.name}
                          {candidate.votes !== null && ` · ${candidate.votes} voto(s)`}
                        </span>
                        {governance.canVote && (
                          <button
                            type="button"
                            disabled={isMunicipalActionBusy}
                            onClick={() => onVoteForMayor(candidate.id)}
                          >
                            Votar
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {governance.hasVoted && <p>Seu voto nesta eleição já foi registrado.</p>}
                <div className="municipal-tax-history">
                  <h4>Impostos arrecadados por ano</h4>
                  {governance.taxHistory.length === 0
                    ? <p>Nenhuma arrecadação registrada.</p>
                    : governance.taxHistory.map((taxYear) => (
                      <div className="municipal-tax-year" key={taxYear.year}>
                        <strong>{taxYear.year}</strong>
                        <span>C$ {money.format(taxYear.total)}</span>
                        <small>{taxYear.taxpayers} contribuinte(s)</small>
                      </div>
                    ))}
                </div>
              </>
            )}
          </section>
        )}

        <button className="auth-mode-toggle" type="button" onClick={onClose}>
          Fechar
        </button>
      </section>
    </div>
  );
}
