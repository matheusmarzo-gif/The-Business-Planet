import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  CityAssembly,
  MAX_CITY_MINIMUM_WAGE,
  MIN_CITY_MINIMUM_WAGE,
  parseCityMinimumWage,
} from '../types/city';
import type {
  MunicipalGovernance,
  MunicipalResidentDetails,
} from '../types/municipality';
import type { MunicipalLaws } from '../types/municipalLaws';
import { openExtraordinaryResidentWindow } from '../utils/extraordinaryResidentWindow';
import MunicipalLawsPanel, {
  type MunicipalLawsPanelData,
} from './MunicipalLawsPanel';
import MunicipalTariffsPanel from './MunicipalTariffsPanel';
import type { ImportExportTariffs } from '../types/exportImportMarket';

const money = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const percent = new Intl.NumberFormat('pt-BR', {
  style: 'percent',
  maximumFractionDigits: 2,
});
const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const educationNames = [
  'Sem escolaridade',
  'Escolaridade nível 1',
  'Escolaridade nível 2',
  'Escolaridade nível 3',
  'Escolaridade nível 4',
];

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
  onLoadResidents: () => Promise<MunicipalResidentDetails>;
  onNameChange: (name: string) => void;
  onClose: () => void;
  onSave: () => void;
  onSaveMinimumWage: (minimumWage: number) => void;
  onChooseLocation: () => void;
  onManageZones: () => void;
  onViewZones: (city: CityAssembly) => void;
  onOpenConsumption: () => void;
  onLoadMunicipalLaws: (cityId: string) => Promise<MunicipalLawsPanelData>;
  onSaveMunicipalLaws: (cityId: string, laws: MunicipalLaws) => Promise<MunicipalLawsPanelData>;
  onLoadImportExportTariffs: (cityId: string) => Promise<ImportExportTariffs>;
  onSaveImportExportTariffs: (
    cityId: string,
    tariffs: ImportExportTariffs,
  ) => Promise<ImportExportTariffs>;
  onVoteMunicipalLaw: (cityId: string, position: 'favor' | 'oppose') => Promise<MunicipalLawsPanelData>;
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
  onLoadResidents,
  onNameChange,
  onClose,
  onSave,
  onSaveMinimumWage,
  onChooseLocation,
  onManageZones,
  onViewZones,
  onOpenConsumption,
  onLoadMunicipalLaws,
  onSaveMunicipalLaws,
  onLoadImportExportTariffs,
  onSaveImportExportTariffs,
  onVoteMunicipalLaw,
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
  const economyDetails = city?.economyDetails;
  const economyTooltip = economyDetails
    ? [
        `Gastos residenciais com produtos nos últimos 30 dias: C$ ${money.format(economyDetails.monthlySpending)}`,
        `Empregados remunerados considerados: ${number.format(economyDetails.wageEmployees)}`,
        `Salário médio diário considerado: C$ ${money.format(economyDetails.averageDailyWage)}`,
        `Massa salarial mensal = 30 × C$ ${money.format(economyDetails.averageDailyWage)} × ${number.format(economyDetails.wageEmployees)} = C$ ${money.format(economyDetails.monthlyPayroll)}`,
        economyDetails.monthlyPayroll === 0
          ? 'Economia = 0 (sem massa salarial mensal).'
          : `Economia = piso((100 × C$ ${money.format(economyDetails.monthlySpending)}) ÷ C$ ${money.format(economyDetails.monthlyPayroll)}) = ${economyDetails.economy}`,
        `Aluguéis residenciais gerados nos últimos 30 dias: C$ ${money.format(economyDetails.monthlyRentRevenue)} (informativo; não entram no índice de economia).`,
      ].join('\n')
    : undefined;
  const [areResidentsOpen, setAreResidentsOpen] = useState(false);
  const [areLawsOpen, setAreLawsOpen] = useState(false);
  const [areTariffsOpen, setAreTariffsOpen] = useState(false);
  const [residentDetails, setResidentDetails] = useState<MunicipalResidentDetails | null>(null);
  const [isLoadingResidents, setIsLoadingResidents] = useState(false);
  const [residentsError, setResidentsError] = useState('');
  const residentRequestId = useRef(0);
  const cityId = city?.id ?? '';

  useEffect(() => {
    setMinimumWageDraft(String(city?.minimumWage ?? MIN_CITY_MINIMUM_WAGE));
  }, [city?.id, city?.minimumWage]);

  useEffect(() => {
    residentRequestId.current += 1;
    setAreResidentsOpen(false);
    setAreTariffsOpen(false);
    setResidentDetails(null);
    setIsLoadingResidents(false);
    setResidentsError('');
  }, [city?.id]);

  const loadImportExportTariffs = useCallback(
    () => onLoadImportExportTariffs(cityId),
    [cityId, onLoadImportExportTariffs],
  );
  const saveImportExportTariffs = useCallback(
    (tariffs: ImportExportTariffs) => onSaveImportExportTariffs(cityId, tariffs),
    [cityId, onSaveImportExportTariffs],
  );

  const toggleResidents = async () => {
    if (areResidentsOpen) {
      setAreResidentsOpen(false);
      return;
    }
    setAreResidentsOpen(true);
    setResidentsError('');
    const requestId = residentRequestId.current + 1;
    residentRequestId.current = requestId;
    setIsLoadingResidents(true);
    try {
      const details = await onLoadResidents();
      if (residentRequestId.current === requestId) setResidentDetails(details);
    } catch (loadError) {
      if (residentRequestId.current === requestId) {
        setResidentsError(
          loadError instanceof Error
            ? loadError.message
            : 'Não foi possível carregar os moradores desta cidade.',
        );
      }
    } finally {
      if (residentRequestId.current === requestId) setIsLoadingResidents(false);
    }
  };

  const handleViewResident = (
    person: MunicipalResidentDetails['extraordinaryResidents'][number],
  ) => {
    setResidentsError(
      openExtraordinaryResidentWindow(person, city?.name ?? '')
        ? ''
        : 'Permita pop-ups para abrir os dados do morador em uma nova janela.',
    );
  };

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
            {!isCreating && governance?.lawProposal && (
              <span className="municipal-law-voting-tag" role="status">
                Lei em Votação
              </span>
            )}
          </label>

          <dl className="city-stat-list">
            <div>
              <dt>POPULAÇÃO</dt>
              <dd
                title={
                  city?.residentialCapacity === undefined
                    ? undefined
                    : `Vagas totais para moradores (incluindo as ocupadas): ${number.format(city.residentialCapacity)}`
                }
              >
                {city?.population ?? 0}
              </dd>
            </div>
            <div>
              <dt>
                {populationChange < 0
                  ? 'DECRESCIMENTO POPULACIONAL NO ÚLTIMO MÊS:'
                  : 'CRESCIMENTO POPULACIONAL NO ÚLTIMO MÊS:'}
              </dt>
              <dd>{Math.abs(populationChange)}</dd>
            </div>
            <div><dt>BEM-ESTAR</dt><dd>{money.format(city?.wellbeing ?? 0)}</dd></div>
            <div>
              <dt>ECONOMIA</dt>
              <dd title={economyTooltip} tabIndex={economyTooltip ? 0 : undefined}>
                {city?.economy ?? 0}
              </dd>
            </div>
            <div><dt>PESSOAS EMPREGADAS</dt><dd>{city?.employed ?? 0}</dd></div>
            <div>
              <dt>OFERTAS DE EMPREGO</dt>
              <dd
                title={
                  city?.jobOffers === 0 && city.activeUnemployed !== undefined
                    ? `${number.format(city.activeUnemployed)} pessoas ativas desempregadas`
                    : undefined
                }
              >
                {city?.jobOffers ?? 0}
              </dd>
            </div>
            <div>
              <dt>TRABALHADORES TEMPORÁRIOS DISPONÍVEIS</dt>
              <dd>{city?.temporaryWorkersAvailable ?? 0}</dd>
            </div>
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
            <button
              className="auth-submit city-zones-view-button"
              data-tutorial-target="city-zones-button"
              type="button"
              onClick={() => onViewZones(city)}
            >
              Zonas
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
            <button
              className="auth-submit municipal-laws-open-button"
              type="button"
              onClick={() => setAreLawsOpen(true)}
            >
              Leis
            </button>
            <button
              className="auth-submit municipal-laws-open-button"
              type="button"
              onClick={() => setAreTariffsOpen(true)}
            >
              Tarifas
            </button>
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
                {governance.lawProposal && (
                  <div className="municipal-law-proposal" role="status">
                    <strong>Lei em votação</strong>
                    <span>
                      Ano {governance.lawProposal.startYear}–{governance.lawProposal.endYear} ·
                      Favoráveis {governance.lawProposal.favorableVotes} ·
                      Contrários {governance.lawProposal.opposingVotes}
                    </span>
                    {governance.lawProposal.description.length > 0 && (
                      <ul className="municipal-law-proposal-description">
                        {governance.lawProposal.description.map((change) => (
                          <li key={change}>{change}</li>
                        ))}
                      </ul>
                    )}
                    {governance.lawProposal.canVote && (
                      <div className="municipal-law-vote-actions">
                        <button
                          type="button"
                          disabled={isMunicipalActionBusy}
                          onClick={() => void onVoteMunicipalLaw(city!.id, 'favor')}
                        >
                          Votar favorável
                        </button>
                        <button
                          type="button"
                          disabled={isMunicipalActionBusy}
                          onClick={() => void onVoteMunicipalLaw(city!.id, 'oppose')}
                        >
                          Votar contrário
                        </button>
                      </div>
                    )}
                    {governance.lawProposal.hasVoted && (
                      <small>
                        Seu voto: {governance.lawProposal.currentVote === 'favor'
                          ? 'favorável'
                          : 'contrário'}.
                      </small>
                    )}
                  </div>
                )}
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
                <button
                    className="auth-submit"
                    type="button"
                    onClick={() => void toggleResidents()}
                >
                    {areResidentsOpen ? 'Fechar moradores' : 'Ver moradores'}
                </button>
                {areResidentsOpen && (
                    <section className="municipal-residents" aria-labelledby="municipal-residents-title">
                      <h4 id="municipal-residents-title">Moradores da cidade</h4>
                      {isLoadingResidents && <p>Carregando moradores…</p>}
                      {residentsError && <p className="auth-message auth-error" role="alert">{residentsError}</p>}
                      {residentDetails && (
                        <>
                          <h5>Grupos de população</h5>
                          <div className="municipal-resident-groups-wrap">
                            <table className="municipal-resident-groups">
                              <thead>
                                <tr><th>Grupo</th><th>Pessoas</th><th>QA média</th></tr>
                              </thead>
                              <tbody>
                                {residentDetails.groups.map((group) => (
                                  <tr key={`${group.status}-${group.educationLevel}`}>
                                    <th scope="row">
                                      {group.status === 'active' ? 'Ativos' : 'Dependentes'} ·{' '}
                                      {educationNames[group.educationLevel]}
                                    </th>
                                    <td>{number.format(group.people)}</td>
                                    <td>
                                      {group.people > 0
                                        ? number.format(group.averageQualification)
                                        : '—'}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          <h5>Moradores extraordinários</h5>
                          {residentDetails.extraordinaryResidents.length === 0 ? (
                            <p>Nenhum morador extraordinário nesta cidade.</p>
                          ) : (
                            <div className="municipal-extraordinary-residents">
                              {residentDetails.extraordinaryResidents.map((person) => (
                                <div className="municipal-extraordinary-resident" key={person.id}>
                                  <span>
                                    {person.name} · {number.format(person.age)} anos ·{' '}
                                    {person.status === 'active' ? 'Ativo' : 'Dependente'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleViewResident(person)}
                                  >
                                    Visualizar
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </section>
                )}
              </>
            )}
          </section>
        )}

        <button className="auth-mode-toggle" type="button" onClick={onClose}>
          Fechar
        </button>
      </section>
      {areLawsOpen && city && (
        <MunicipalLawsPanel
          cityId={city.id}
          cityName={city.name}
          onLoad={onLoadMunicipalLaws}
          onSave={onSaveMunicipalLaws}
          onVoteLaw={onVoteMunicipalLaw}
          onClose={() => setAreLawsOpen(false)}
        />
      )}
      {areTariffsOpen && city && (
        <MunicipalTariffsPanel
          cityName={city.name}
          canEdit={canManageCity || isMaster}
          onLoad={loadImportExportTariffs}
          onSave={saveImportExportTariffs}
          onClose={() => setAreTariffsOpen(false)}
        />
      )}
    </div>
  );
}
