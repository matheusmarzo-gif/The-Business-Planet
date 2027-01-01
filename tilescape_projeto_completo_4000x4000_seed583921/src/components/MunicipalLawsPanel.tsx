import { FormEvent, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  applyMunicipalTerritorialLaw,
  getMunicipalIncomeSupplementEstimate,
  MUNICIPAL_TERRITORIAL_EXTRA_MAX_RATE,
  MUNICIPAL_TERRITORIAL_EXEMPTION_MAX_REFUND_RATE,
  MUNICIPAL_TERRITORIAL_EXEMPTION_MAX_THRESHOLD,
  MUNICIPAL_BUSINESS_INCENTIVE_RATE,
  MUNICIPAL_SALARY_TAX_RATE,
  getMunicipalStudyIncentiveDailyCost,
  getMunicipalSubsidizedBooksDailyCost,
  getMunicipalLocalFestivalDaysRemaining,
  type MunicipalFoodProductId,
  type MunicipalLawEstimateData,
  type MunicipalLaws,
  type MunicipalTaxableCategory,
} from '../types/municipalLaws';

const foodProductNames: Record<MunicipalFoodProductId, string> = {
  rice: 'Arroz',
  wheat: 'Trigo',
  barley: 'Cevada',
  corn: 'Milho',
  potato: 'Batata',
  fish: 'Peixe',
  red_meat: 'Carne vermelha',
  milk: 'Leite',
};

const taxCategoryNames: Record<MunicipalTaxableCategory, string> = {
  industrias: 'Indústria',
  comerciais: 'Comércio',
  fazendas: 'Fazendas',
  artesanais: 'Construções artesanais',
};

const amountFormatter = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const quantityFormatter = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });

export interface MunicipalLawsPanelData {
  laws: MunicipalLaws;
  canEdit: boolean;
  baseDemandByProduct: Record<MunicipalFoodProductId, number>;
  treasuryBalance: number;
  currentYear: number;
  currentDay: string;
  festivalNextProposalYear: number | null;
  estimates: MunicipalLawEstimateData;
  lawProposal: {
    id: string;
    startYear: number;
    endYear: number;
    description: string[];
    favorableVotes: number;
    opposingVotes: number;
    canVote: boolean;
    hasVoted: boolean;
    currentVote: 'favor' | 'oppose' | null;
    proposalCost: number;
  } | null;
}

interface MunicipalLawsPanelProps {
  cityId: string;
  cityName: string;
  onLoad: (cityId: string) => Promise<MunicipalLawsPanelData>;
  onSave: (cityId: string, laws: MunicipalLaws) => Promise<MunicipalLawsPanelData>;
  onVoteLaw: (cityId: string, position: 'favor' | 'oppose') => Promise<MunicipalLawsPanelData>;
  onClose: () => void;
}

export default function MunicipalLawsPanel({
  cityId,
  cityName,
  onLoad,
  onSave,
  onVoteLaw,
  onClose,
}: MunicipalLawsPanelProps) {
  const [data, setData] = useState<MunicipalLawsPanelData | null>(null);
  const [laws, setLaws] = useState<MunicipalLaws | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError('');
    void onLoad(cityId)
      .then((result) => {
        if (!active) return;
        setData(result);
        setLaws(result.laws);
      })
      .catch((loadError: unknown) => {
        if (!active) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Não foi possível carregar as leis municipais.',
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [cityId, onLoad]);

  const saveLaws = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!laws || !data?.canEdit) return;
    setIsSaving(true);
    setError('');
    setNotice('');
    try {
      const saved = await onSave(cityId, laws);
      setData(saved);
      setLaws(saved.laws);
      setNotice(saved.lawProposal
        ? `Mudança apresentada à Assembleia para votação por 1 ano. C$ ${amountFormatter.format(saved.lawProposal.proposalCost)} foram debitados da prefeitura, mesmo que a proposta seja rejeitada.`
        : 'Nenhuma mudança precisa ser submetida.');
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : 'Não foi possível salvar as leis municipais.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const voteLaw = async (position: 'favor' | 'oppose') => {
    setIsSaving(true);
    setError('');
    setNotice('');
    try {
      const saved = await onVoteLaw(cityId, position);
      setData(saved);
      setLaws(saved.laws);
      setNotice(position === 'favor'
        ? 'Seu voto favorável foi registrado.'
        : 'Seu voto contrário foi registrado.');
    } catch (voteError) {
      setError(voteError instanceof Error
        ? voteError.message
        : 'Não foi possível registrar o voto na lei.');
    } finally {
      setIsSaving(false);
    }
  };

  const setFoodLimit = (productId: MunicipalFoodProductId, value: number) => {
    setLaws((current) => current && ({
      ...current,
      foodRestriction: {
        ...current.foodRestriction,
        maximumConsumptionPerPerson: {
          ...current.foodRestriction.maximumConsumptionPerPerson,
          [productId]: value,
        },
      },
    }));
  };

  const setTaxCategory = (category: MunicipalTaxableCategory, active: boolean) => {
    setLaws((current) => current && ({
      ...current,
      salaryTax: {
        ...current.salaryTax,
        categories: { ...current.salaryTax.categories, [category]: active },
      },
    }));
  };
  const estimatedIncomeSupplement = laws && data
    ? getMunicipalIncomeSupplementEstimate(
        laws.incomeSupplement.dailyIncomeThreshold,
        laws.salaryTax,
        data.estimates.incomeSupplementHouseholds,
      )
    : 0;
  const estimateIncentive = (category: MunicipalTaxableCategory) =>
    (data?.estimates.grossDailySalaryByCategory[category] ?? 0) *
    MUNICIPAL_BUSINESS_INCENTIVE_RATE;
  const estimateSalaryTax = (category: MunicipalTaxableCategory) =>
    (data?.estimates.grossDailySalaryByCategory[category] ?? 0) *
    MUNICIPAL_SALARY_TAX_RATE;
  const territorialEstimate = laws && data
    ? (data.estimates.territorialLawBaseTerritoryTaxes ?? []).reduce(
        (total, baseTerritoryTax) => {
          const adjustment = applyMunicipalTerritorialLaw(baseTerritoryTax, laws);
          total.refundExpense = total.refundExpense + adjustment.refundAmount;
          total.extraRevenue = total.extraRevenue + adjustment.extraTaxAmount;
          return total;
        },
        { refundExpense: 0, extraRevenue: 0 },
      )
    : { refundExpense: 0, extraRevenue: 0 };
  const studyIncentiveDailyCost = laws && data && laws.studyIncentive.active
    ? getMunicipalStudyIncentiveDailyCost(
        data.estimates.averageNetDailySalary,
        data.estimates.studyingPopulation,
        laws.studyIncentive.level,
      )
    : 0;
  const subsidizedBooksDailyCost = laws && data && laws.subsidizedChildrenBooks
      ? getMunicipalSubsidizedBooksDailyCost(
          data.estimates.averageNetDailySalary,
          data.estimates.schoolIStudentCount,
        )
      : 0;
  const localFestivalActivation = laws && data &&
      laws.localFestival.active && !data.laws.localFestival.active;
  const estimatedProposalCost = data
      ? data.estimates.proposalPromulgationCost +
        (localFestivalActivation ? data.estimates.localFestivalActivationCost : 0)
      : 0;
  const localFestivalCooldownActive = data?.festivalNextProposalYear !== null &&
      data?.festivalNextProposalYear !== undefined &&
      data.currentYear < data.festivalNextProposalYear &&
      !data.laws.localFestival.active;
  const localFestivalDaysRemaining = data
      ? getMunicipalLocalFestivalDaysRemaining(
          data.currentDay,
          data.laws.localFestival.endsAtDay,
        )
      : 0;
  const territorialLawCountdown = (
    expiresAtYear: number | null,
    active: boolean,
    currentYear: number,
  ) => {
    if (!active) return null;
    const effectiveExpiryYear = expiresAtYear ?? currentYear + 4;
    const remainingYears = Math.max(0, effectiveExpiryYear - currentYear);
    return `${remainingYears} ${remainingYears === 1 ? 'ano restante' : 'anos restantes'}`;
  };
  const territorialExemptionCountdown = data
    ? territorialLawCountdown(
        data.laws.territorialExemption.expiresAtYear,
        data.laws.territorialExemption.active,
        data.currentYear,
      )
    : null;
  const territorialTaxExtraCountdown = data
    ? territorialLawCountdown(
        data.laws.territorialTaxExtra.expiresAtYear,
        data.laws.territorialTaxExtra.active,
        data.currentYear,
      )
    : null;

  return (
    <div
      className="city-modal-backdrop municipal-laws-backdrop"
      role="presentation"
      onMouseDown={onClose}
    >
      <section
        className="city-modal municipal-laws-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="municipal-laws-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button className="city-modal-close" type="button" aria-label="Fechar leis" onClick={onClose}>
          <X size={18} />
        </button>
        <p className="auth-eyebrow">PREFEITURA · LEGISLAÇÃO MUNICIPAL</p>
        <h2 id="municipal-laws-title">Leis de {cityName}</h2>
        <p className="auth-description">
          Promulgue leis para esta cidade. Seus efeitos e custos são processados a cada dia do jogo.
        </p>

        {error && <p className="auth-message auth-error" role="alert">{error}</p>}
        {notice && <p className="auth-message municipal-laws-notice" role="status">{notice}</p>}
        {isLoading && <p>Carregando leis municipais…</p>}
        {!isLoading && laws && data && (
          <form
            className="municipal-laws-form"
            data-readonly={!data.canEdit}
            onSubmit={(event) => void saveLaws(event)}
          >
            <p className="municipal-laws-treasury">
              Saldo da prefeitura: <strong>C$ {amountFormatter.format(data.treasuryBalance)}</strong>
            </p>
            {!data.canEdit && (
              <p className="municipal-laws-readonly">
                Somente o prefeito pode apresentar mudanças à votação.
              </p>
            )}
            {data.lawProposal && (
              <div className="municipal-law-proposal" role="status">
                <strong>Lei em votação</strong>
                <span>
                  Vigência da votação: ano {data.lawProposal.startYear} até {data.lawProposal.endYear}.
                  Favoráveis: {data.lawProposal.favorableVotes} · Contrários: {data.lawProposal.opposingVotes}
                </span>
                {data.lawProposal.description.length > 0 && (
                  <ul className="municipal-law-proposal-description">
                    {data.lawProposal.description.map((change) => (
                      <li key={change}>{change}</li>
                    ))}
                  </ul>
                )}
                {data.lawProposal.canVote && (
                  <div className="municipal-law-vote-actions">
                    <button type="button" disabled={isSaving} onClick={() => void voteLaw('favor')}>
                      Votar favorável
                    </button>
                    <button type="button" disabled={isSaving} onClick={() => void voteLaw('oppose')}>
                      Votar contrário
                    </button>
                  </div>
                )}
                {data.lawProposal.hasVoted && (
                  <small>
                    Seu voto: {data.lawProposal.currentVote === 'favor' ? 'favorável' : 'contrário'}.
                  </small>
                )}
              </div>
            )}

            <fieldset className="municipal-law-card">
              <legend>
                <label>
                  <input
                    type="checkbox"
                    checked={laws.incomeSupplement.active}
                    disabled={!data.canEdit}
                    onChange={(event) => setLaws({
                      ...laws,
                      incomeSupplement: {
                        ...laws.incomeSupplement,
                        active: event.target.checked,
                      },
                    })}
                  />
                  Complementação de Renda
                </label>
              </legend>
              <p>
                Completa a renda diária média líquida por pessoa até o patamar definido. O pagamento
                considera todos os moradores da residência, inclusive dependentes, e usa os fundos
                disponíveis da prefeitura.
              </p>
              <label className="municipal-law-field">
                Patamar diário por morador (C$)
                <input
                  type="number"
                  min={0}
                  max={100000}
                  step={0.01}
                  value={laws.incomeSupplement.dailyIncomeThreshold}
                  disabled={!data.canEdit || !laws.incomeSupplement.active}
                  onChange={(event) => setLaws({
                    ...laws,
                    incomeSupplement: {
                      ...laws.incomeSupplement,
                      dailyIncomeThreshold: Number(event.target.value),
                    },
                  })}
                />
                <small className="municipal-law-estimate">
                  Custo diário estimado: C$ {amountFormatter.format(estimatedIncomeSupplement)}.
                  Estimativa antes do limite do saldo da prefeitura.
                </small>
              </label>
            </fieldset>

            <fieldset className="municipal-law-card">
              <legend>
                <label>
                  <input
                    type="checkbox"
                    checked={laws.territorialExemption.active}
                    disabled={!data.canEdit}
                    onChange={(event) => setLaws({
                      ...laws,
                      territorialExemption: {
                        ...laws.territorialExemption,
                        active: event.target.checked,
                      },
                    })}
                  />
                  Isenção Territorial
                  {territorialExemptionCountdown && (
                    <small className="municipal-law-duration">
                      {territorialExemptionCountdown}
                    </small>
                  )}
                </label>
              </legend>
              <p>
                Reembolsa uma porcentagem do imposto territorial anual de contribuintes cuja
                parcela nesta cidade seja igual ou inferior ao patamar definido.
              </p>
              <label className="municipal-law-field">
                Patamar anual nesta cidade (C$)
                <input
                  type="number"
                  min={0}
                  max={MUNICIPAL_TERRITORIAL_EXEMPTION_MAX_THRESHOLD}
                  step={0.01}
                  value={laws.territorialExemption.threshold}
                  disabled={!data.canEdit}
                  onChange={(event) => setLaws({
                    ...laws,
                    territorialExemption: {
                      ...laws.territorialExemption,
                      threshold: Number(event.target.value),
                    },
                  })}
                />
              </label>
              <label className="municipal-law-field">
                Taxa de reembolso (%)
                <input
                  type="number"
                  min={0}
                  max={MUNICIPAL_TERRITORIAL_EXEMPTION_MAX_REFUND_RATE * 100}
                  step={1}
                  value={laws.territorialExemption.refundRate * 100}
                  disabled={!data.canEdit || !laws.territorialExemption.active}
                  onChange={(event) => setLaws({
                    ...laws,
                    territorialExemption: {
                      ...laws.territorialExemption,
                      refundRate: Number(event.target.value) / 100,
                    },
                  })}
                />
                <small className="municipal-law-estimate">
                  Custo anual estimado: C$ {amountFormatter.format(
                    territorialEstimate.refundExpense,
                  )}.
                </small>
              </label>
            </fieldset>

            <fieldset className="municipal-law-card">
              <legend>
                <label>
                  <input
                    type="checkbox"
                    checked={laws.territorialTaxExtra.active}
                    disabled={!data.canEdit}
                    onChange={(event) => setLaws({
                      ...laws,
                      territorialTaxExtra: {
                        ...laws.territorialTaxExtra,
                        active: event.target.checked,
                      },
                    })}
                  />
                  Taxação Territorial Extra
                  {territorialTaxExtraCountdown && (
                    <small className="municipal-law-duration">
                      {territorialTaxExtraCountdown}
                    </small>
                  )}
                </label>
              </legend>
              <p>
                Cobra uma alíquota extra sobre a parcela do imposto territorial anual acima
                do mesmo patamar utilizado pela isenção. Pode funcionar em conjunto com ela.
              </p>
              <label className="municipal-law-field">
                Alíquota extra (% acima do valor territorial)
                <input
                  type="number"
                  min={0}
                  max={MUNICIPAL_TERRITORIAL_EXTRA_MAX_RATE * 100}
                  step={1}
                  value={laws.territorialTaxExtra.extraRate * 100}
                  disabled={!data.canEdit || !laws.territorialTaxExtra.active}
                  onChange={(event) => setLaws({
                    ...laws,
                    territorialTaxExtra: {
                      ...laws.territorialTaxExtra,
                      extraRate: Number(event.target.value) / 100,
                    },
                  })}
                />
                <small className="municipal-law-estimate">
                  Receita anual estimada: C$ {amountFormatter.format(
                    territorialEstimate.extraRevenue,
                  )}. Resultado líquido estimado: C$ {amountFormatter.format(
                    territorialEstimate.extraRevenue - territorialEstimate.refundExpense,
                  )}.
                </small>
              </label>
            </fieldset>

            <fieldset className="municipal-law-card">
              <legend>
                <label>
                  <input
                    type="checkbox"
                    checked={laws.foodRestriction.active}
                    disabled={!data.canEdit}
                    onChange={(event) => setLaws({
                      ...laws,
                      foodRestriction: {
                        ...laws.foodRestriction,
                        active: event.target.checked,
                      },
                    })}
                  />
                  Restrição Alimentar
                </label>
              </legend>
              <p>
                Define o consumo máximo diário por pessoa. Todas as residências recebem o ajuste de
                bem-estar: 87,5% do valor calculado + 12,5 pontos. Custo diário: 0,05 × salário médio
                municipal × população = C$ {amountFormatter.format(
                  data.estimates.foodRestrictionDailyCost,
                )}.
              </p>
              <div className="municipal-food-limits">
                {(Object.keys(foodProductNames) as MunicipalFoodProductId[]).map((productId) => (
                  <label key={productId}>
                    <span>{foodProductNames[productId]}</span>
                    <input
                      type="number"
                      min={data.baseDemandByProduct[productId]}
                      max={1000}
                      step={0.01}
                      aria-label={`Limite diário de ${foodProductNames[productId]} por pessoa`}
                      value={laws.foodRestriction.maximumConsumptionPerPerson[productId]}
                      disabled={!data.canEdit || !laws.foodRestriction.active}
                      onChange={(event) => setFoodLimit(productId, Number(event.target.value))}
                    />
                    <small>
                      Demanda-base: {quantityFormatter.format(data.baseDemandByProduct[productId])}
                    </small>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="municipal-law-card">
              <legend>
                <label>
                  <input
                    type="checkbox"
                    checked={laws.localFestival.active}
                    disabled={
                      !data.canEdit ||
                      data.laws.localFestival.active ||
                      localFestivalCooldownActive
                    }
                    onChange={(event) => setLaws({
                      ...laws,
                      localFestival: {
                        ...laws.localFestival,
                        active: event.target.checked,
                      },
                    })}
                  />
                  Festa Local da Cidade
                  {data.laws.localFestival.active && (
                    <small className="municipal-law-duration">
                      {localFestivalDaysRemaining} dias restantes
                    </small>
                  )}
                </label>
              </legend>
              <p>
                Tenta atrair 1 imigrante por dia durante 60 dias corridos. Os dias contam mesmo
                sem vagas; cada chegada exige uma residência com espaço e ao menos uma vaga de
                emprego na cidade. A lei pode ser proposta novamente um ano após o início da
                votação anterior.
              </p>
              <small className="municipal-law-estimate">
                Custo único da ativação: Sm × 60 × 3.600 = C$ {amountFormatter.format(
                  data.estimates.localFestivalActivationCost,
                )}. Este valor soma-se ao custo geral da proposta.
                {localFestivalCooldownActive && data.festivalNextProposalYear !== null &&
                  ` Disponível para nova votação a partir do ano ${data.festivalNextProposalYear}.`}
              </small>
            </fieldset>

            <fieldset className="municipal-law-card">
              <legend>
                <label>
                  <input
                    type="checkbox"
                    checked={laws.subsidizedChildrenBooks}
                    disabled={!data.canEdit}
                    onChange={(event) => setLaws({
                      ...laws,
                      subsidizedChildrenBooks: event.target.checked,
                    })}
                  />
                  Livros Infantis Subsidiados
                </label>
              </legend>
              <p>
                Aumenta em 1 ponto o ganho total de QA de cada aluno da Escola I ao longo do ciclo
                escolar. O efeito é proporcional aos dias em que a lei estiver ativa.
              </p>
              <small className="municipal-law-estimate">
                Sm = C$ {amountFormatter.format(data.estimates.averageNetDailySalary)} de salário
                líquido médio diário; alunos na Escola I: {data.estimates.schoolIStudentCount}.
                Custo diário estimado (Sm × alunos): C$ {amountFormatter.format(
                  subsidizedBooksDailyCost,
                )}.
              </small>
            </fieldset>

            <fieldset className="municipal-law-card">
              <legend>Incentivo ao Estudo</legend>
              <p>
                Reduz a chance anual de dependentes que estudam se tornarem ativos.
                Quem não está estudando continua com a taxa normal de 9%.
              </p>
              <div className="municipal-study-incentive-options">
                {([
                  ['off', 'Desativado'],
                  ['low', 'Baixo · 6,3% · Cb × Pe / 2'],
                  ['medium', 'Médio · 2,7% · Cb × 2 × Pe'],
                  ['high', 'Alto · 0% · Cb × 12 × Pe'],
                ] as const).map(([level, label]) => (
                  <label className="municipal-law-toggle" key={level}>
                    <input
                      type="radio"
                      name={`study-incentive-${cityId}`}
                      checked={level === 'off'
                        ? !laws.studyIncentive.active
                        : laws.studyIncentive.active && laws.studyIncentive.level === level}
                      disabled={!data.canEdit}
                      onChange={() => setLaws({
                        ...laws,
                        studyIncentive: level === 'off'
                          ? { ...laws.studyIncentive, active: false }
                          : { active: true, level },
                      })}
                    />
                    {label}
                  </label>
                ))}
              </div>
              <small className="municipal-law-estimate">
                Cb = C$ {amountFormatter.format(data.estimates.averageNetDailySalary)} de
                salário líquido médio diário; Pe = {data.estimates.studyingPopulation} estudantes.
                Custo diário estimado para a opção atual: C$ {amountFormatter.format(
                  studyIncentiveDailyCost,
                )}. Redução para estudantes: 30%, 70% ou 100% da taxa-base de 9%.
              </small>
            </fieldset>

            <fieldset className="municipal-law-card">
              <legend>Incentivos à Produção</legend>
              <p>Devolve diariamente às empresas 10% dos salários pagos, com recursos municipais.</p>
              <div className="municipal-law-estimate-row">
                <label className="municipal-law-toggle">
                  <input
                    type="checkbox"
                    checked={laws.industryIncentive}
                    disabled={!data.canEdit}
                    onChange={(event) => setLaws({ ...laws, industryIncentive: event.target.checked })}
                  />
                  Incentivo à indústria (exceto lojas e fazendas)
                </label>
                <small className="municipal-law-estimate">
                  Custo diário estimado: C$ {amountFormatter.format(estimateIncentive('industrias'))}
                </small>
              </div>
              <div className="municipal-law-estimate-row">
                <label className="municipal-law-toggle">
                  <input
                    type="checkbox"
                    checked={laws.farmIncentive}
                    disabled={!data.canEdit}
                    onChange={(event) => setLaws({ ...laws, farmIncentive: event.target.checked })}
                  />
                  Incentivo às Fazendas
                </label>
                <small className="municipal-law-estimate">
                  Custo diário estimado: C$ {amountFormatter.format(estimateIncentive('fazendas'))}
                </small>
              </div>
              <div className="municipal-law-estimate-row">
                <label className="municipal-law-toggle">
                  <input
                    type="checkbox"
                    checked={laws.commerceIncentive}
                    disabled={!data.canEdit}
                    onChange={(event) => setLaws({ ...laws, commerceIncentive: event.target.checked })}
                  />
                  Incentivo ao Comércio
                </label>
                <small className="municipal-law-estimate">
                  Custo diário estimado: C$ {amountFormatter.format(estimateIncentive('comerciais'))}
                </small>
              </div>
            </fieldset>

            <fieldset className="municipal-law-card">
              <legend>
                <label>
                  <input
                    type="checkbox"
                    checked={laws.salaryTax.active}
                    disabled={!data.canEdit}
                    onChange={(event) => setLaws({
                      ...laws,
                      salaryTax: { ...laws.salaryTax, active: event.target.checked },
                    })}
                  />
                  Imposto sobre Salários
                </label>
              </legend>
              <p>
                Retém 10% do salário nas categorias selecionadas e transfere o valor à prefeitura,
                reduzindo a renda líquida dos moradores.
              </p>
              {(Object.keys(taxCategoryNames) as MunicipalTaxableCategory[]).map((category) => (
                <div className="municipal-law-estimate-row" key={category}>
                  <label className="municipal-law-toggle">
                    <input
                      type="checkbox"
                      checked={laws.salaryTax.categories[category]}
                      disabled={!data.canEdit || !laws.salaryTax.active}
                      onChange={(event) => setTaxCategory(category, event.target.checked)}
                    />
                    {taxCategoryNames[category]}
                  </label>
                  <small className="municipal-law-estimate">
                    Ganho diário estimado: C$ {amountFormatter.format(estimateSalaryTax(category))}
                  </small>
                </div>
              ))}
            </fieldset>

            <div className="municipal-laws-actions">
              <p className="municipal-law-proposal-cost">
                Custo ao apresentar esta proposta: C$ {amountFormatter.format(
                  estimatedProposalCost,
                )}. Inclui P × Cb × 100 e, ao ativar a Festa Local, o custo único
                Sm × 60 × 3.600. A prefeitura paga no envio, mesmo se a proposta for rejeitada.
              </p>
              <button
                className="auth-submit"
                type="submit"
                disabled={!data.canEdit || isSaving || Boolean(data.lawProposal)}
              >
                {!data.canEdit
                  ? 'Somente o prefeito pode alterar'
                  : data.lawProposal
                  ? 'Mudança aguardando votação'
                  : isSaving
                    ? 'Apresentando…'
                    : 'Apresentar mudança à votação'}
              </button>
              <button className="auth-mode-toggle" type="button" onClick={onClose}>
                Fechar
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
