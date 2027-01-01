import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  MAX_CITY_MINIMUM_WAGE,
  MIN_CITY_MINIMUM_WAGE,
} from '../types/city';
import {
  MAX_WAGE,
  MAX_WAGE_PER_TECHNIQUE_RATE,
  MAX_WORK_HOURS,
  MAX_WORKER_TECHNIQUE,
  MIN_RENT,
  MIN_WORK_HOURS,
  MIN_WORKER_TECHNIQUE,
  RESIDENCE_STATS,
  WORKER_SEARCH_RADIUS,
  RESIDENCES,
  getRequiredConstructionWorkPoints,
  getMaxRentForCityPopulation,
  getProductionRuleForBuilding,
  getSelectedOutputProductId,
  supportsLocalDemand,
  getMaxWorkPointsMode,
  getResidentialBuildingName,
  isWarehouseExtension,
  supportsProductionHistory,
  type ResidentialBuilding,
  type ResidenceType,
} from '../types/residence';
import { getMaxDesiredWorkers } from '../types/employment';
import { canLinkToWarehouse, LINK_RADIUS } from '../types/logistics';
import { PRODUCTS } from '../types/product';
import { formatMoney } from '../types/wallet';
import {
  getHarvestDay,
  getMonthOfDay,
  getPlantingFactor,
  isAutomatableFarmType,
  type FarmAutomationSettings,
} from '../types/farming';
import { getDairyFarmEfficiency } from '../types/dairy';
import { GAME_RULES } from '../generated/gameConfig';
import type { ResidenceBenefitCalculation } from '../types/residence-relocation';
import {
  getWorkerTechnique,
  RESIDENCE_WELLBEING_BASKET_LABELS,
  type ResidenceWellbeingBasketId,
  type ResidenceWellbeingBreakdown,
} from '../types/wellbeing';
import {
  SCHOOL_RULES,
  isSchoolType,
  type SchoolClassSummary,
  type SchoolEnrollmentSimulation,
  type SchoolEnrollmentSimulationSettings,
  type SchoolSummary,
} from '../types/schools';
import {
  getStockCapacity,
  getStockCapacitySlots,
  getStockLevel,
  type StockCapacityKey,
  type StockCapacityUpgradeQuote,
} from '../types/stockCapacity';
import type {
  AvailabilityPricePreview,
  DynamicPricePreview,
  ShopSalesSimulation,
} from '../types/commerce';
import type { ResidenceResidentDetails } from '../types/resident-qualification';
import { openExtraordinaryResidentWindow } from '../utils/extraordinaryResidentWindow';

interface ResidencePanelProps {
  building: ResidentialBuilding;
  cityPopulation: number | null;
  cityMinimumWage: number;
  isOwner: boolean;
  isSaving: boolean;
  error: string;
  onSave: (settings: {
    wage: number;
    wageByTechnique: boolean;
    wagePerTechniqueRate: number;
    workHoursPerDay: number;
    desiredWorkers: number;
    desiredWorkersByWorkPoints: boolean;
    desiredWorkPointsPerDay: number;
    maxWorkPointsEnabled: boolean;
    minimumWorkerTechnique: number;
  }) => void;
  onSaveRent: (rent: number) => void;
  residenceBenefit: ResidenceBenefitCalculation | null;
  onSimulateRent: (rent: number) => Promise<ResidenceBenefitCalculation>;
  onSavePrice: (price: number) => void;
  onSaveDynamicPrice: (enabled: boolean) => void;
  onLoadDynamicPricePreview: (buildingId: string) => Promise<DynamicPricePreview>;
  onSaveAvailabilityPrice: (enabled: boolean) => void;
  onLoadAvailabilityPricePreview: (buildingId: string) => Promise<AvailabilityPricePreview>;
  onSaveSchoolSettings: (settings: {
    classSize: number;
    minimumStudentQualification: number;
    minimumTeacherQualification: number;
  }) => void;
  onLoadSchoolSummary: (buildingId: string) => Promise<SchoolSummary>;
  onLoadSchoolClasses: (buildingId: string) => Promise<SchoolClassSummary[]>;
  onSimulateSchoolEnrollment: (
    buildingId: string,
    settings: SchoolEnrollmentSimulationSettings,
  ) => Promise<SchoolEnrollmentSimulation>;
  onChangeSchoolCycle: (action: 'start' | 'stop') => void;
  onSimulateSale: (
    settings: {
      price: number;
      wage: number;
      wageByTechnique: boolean;
      wagePerTechniqueRate: number;
      workHoursPerDay: number;
    },
  ) => Promise<ShopSalesSimulation>;
  onSimulateHiring: (settings: {
    wage: number;
    wageByTechnique: boolean;
    wagePerTechniqueRate: number;
    workHoursPerDay: number;
    desiredWorkers: number;
    desiredWorkersByWorkPoints: boolean;
    desiredWorkPointsPerDay: number;
    minimumWorkerTechnique: number;
  }) => Promise<number>;
  onSaveInputProduct: (productId: string) => void;
  onSaveOutputProduct: (productId: string) => void;
  onDraftOutputProduct: (productId: string) => void;
  onOpenWarehouse: () => void;
  onOpenExportImport: () => void;
  warehouseStock: ReadonlyMap<string, number>;
  warehouseGalpaoStock: ReadonlyMap<string, number>;
  warehouseStockLoaded: boolean;
  onOpenConsumption: () => void;
  onLoadWellbeingBreakdown: (
    buildingId: string,
  ) => Promise<ResidenceWellbeingBreakdown | null>;
  onLoadResidents: () => Promise<ResidenceResidentDetails>;
  onOpenLocalDemand: () => void;
  onOpenCompetition: () => void;
  onOpenProductionHistory: () => void;
  onOpenCommerceHistory: () => void;
  onOpenWarehouseLog: () => void;
  linkedWarehouses: { id: string; name: string }[];
  isLinking: boolean;
  onStartLink: () => void;
  onCancelLink: () => void;
  onUnlink: (warehouseId: string | null) => void;
  onSaveGalpaoCollection: (active: boolean) => Promise<boolean>;
  onSaveGalpaoEqualization: (active: boolean) => Promise<boolean>;
  onPlant: () => void;
  onSaveFarmAutomation: (settings: FarmAutomationSettings) => void;
  stockUpgradeQuotes: readonly StockCapacityUpgradeQuote[];
  onChangeStockLevel: (key: StockCapacityKey, direction: 'upgrade' | 'downgrade') => void;
  showInfluence: boolean;
  onToggleInfluence: () => void;
  onToggleActive: (active: boolean) => void;
  onClose: () => void;
}

const number = new Intl.NumberFormat('pt-BR');
const benefitNumber = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 6 });
const wellbeingNumber = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const monthNumber = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const classSizeNumber = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const percentNumber = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const formatDay = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;
const detailRow = (label: string, value: string): [string, string] => [label, value];
const wellbeingBasketOrder: readonly ResidenceWellbeingBasketId[] = [
  'basic',
  'intermediate',
  'advanced',
  'goods',
  'noble',
  'intermediateGoods',
  'advancedGoods',
  'nobleGoods',
];

function getWellbeingTooltipContent(
  breakdown: ResidenceWellbeingBreakdown | null,
  isLoading: boolean,
  error: string,
): string {
  if (isLoading) return 'Carregando a composição do bem-estar…';
  if (error) return `Não foi possível carregar a composição do bem-estar: ${error}`;
  if (!breakdown) {
    return 'A composição do bem-estar será registrada no próximo processamento diário.';
  }
  const formatChange = (before: number, after: number) => {
    const change = after - before;
    const sign = change > 0 ? '+' : change < 0 ? '−' : '';
    return `${sign}${wellbeingNumber.format(Math.abs(change))} pontos`;
  };
  return [
    `Último cálculo diário: ${formatDay(breakdown.processedDay)}`,
    'Composição por cesta:',
    ...wellbeingBasketOrder.map((basket) =>
      `${RESIDENCE_WELLBEING_BASKET_LABELS[basket]}: ${
        wellbeingNumber.format(breakdown.basketContributions[basket])
      } pontos`,
    ),
    `Bem-estar pelo consumo: ${wellbeingNumber.format(breakdown.consumptionWellbeing)} pontos`,
    breakdown.foodRestriction.active
      ? `Restrição Alimentar: ${formatChange(
          breakdown.foodRestriction.before,
          breakdown.foodRestriction.after,
        )} (aplicada).`
      : 'Restrição Alimentar: não aplicada.',
    breakdown.incomeSupplement.active
      ? breakdown.incomeSupplement.received
        ? `Complementação de Renda: recebida (+4 pontos; efeito calculado ${formatChange(
            breakdown.incomeSupplement.before,
            breakdown.incomeSupplement.after,
          )}).`
        : `Complementação de Renda: não recebida (penalidade de 4%; efeito calculado ${formatChange(
            breakdown.incomeSupplement.before,
            breakdown.incomeSupplement.after,
          )}).`
      : 'Complementação de Renda: não aplicada.',
    `Bem-estar final: ${wellbeingNumber.format(breakdown.totalWellbeing)} pontos`,
  ].join('\n');
}
const monthNames = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];
const educationNames = [
  'Sem escolaridade',
  'Escolaridade nível 1',
  'Escolaridade nível 2',
  'Escolaridade nível 3',
  'Escolaridade nível 4',
];

type PanelDetailRow =
  | [string, string]
  | {
      type: 'tooltip';
      label: string;
      value: string;
      title: string;
    }
  | {
      type: 'stock';
      key: StockCapacityKey;
      label: string;
      quantity: number;
      capacity: number;
      level: number;
      quote: StockCapacityUpgradeQuote | undefined;
    };

function getProductionDescription(
  type: ResidenceType,
  selectedInputProductId: string | null,
  selectedOutputProductId: string | null,
): string | null {
  const definition = RESIDENCES[type];
  if (definition.kind === 'farm') {
    if (type === 'farm_dairy' && definition.production) {
      return `Produção sazonal de leite: ${number.format(definition.production.workPointsPerUnit)} Work Points efetivos por litro. Eficiência: meses 1–3, ${number.format(getDairyFarmEfficiency(1) * 100)}%; 4–6, ${number.format(getDairyFarmEfficiency(4) * 100)}%; 7–9, ${number.format(getDairyFarmEfficiency(7) * 100)}%; 10–12, ${number.format(getDairyFarmEfficiency(10) * 100)}%.`;
    }
    const cropRule = definition.cropRule;
    if (cropRule) {
      const seasonalEfficiency = cropRule.plantingEfficiencyByQuarter
        .map((efficiency, index) => `${index * 3 + 1}–${index * 3 + 3}: ${number.format(efficiency * 100)}%`)
        .join(', ');
      return `Ciclo de ${number.format(cropRule.growthMonths)} meses: ${number.format(cropRule.dailyWorkPoints)} Work Points por dia garantem produtividade plena; na colheita ou corte, cada unidade consome ${number.format(cropRule.harvestWorkPointsPerUnit)} Work Points. Eficiência pelo mês do plantio: ${seasonalEfficiency}.`;
    }
  }
  if (definition.kind === 'shop') {
    if (definition.salesPerWorkerPerDay) {
      return `Cada funcionário permite vender até ${number.format(definition.salesPerWorkerPerDay)} ${definition.stockProduct?.toLowerCase() ?? 'unidades'} por dia, limitado pela demanda e pelo estoque abastecido pelo armazém ligado.`;
    }
    const workPointsPerUnit =
      definition.salesWorkPointsPerUnit ??
      (type === 'shop_milk'
        ? GAME_RULES.consumption.salesCapacity.literWorkPointsPerSale
        : GAME_RULES.consumption.salesCapacity.unitWorkPointsPerSale);
    const unit = definition.stockProductId === 'milk' ? 'litro' : 'unidade';
    return `A cada ${number.format(workPointsPerUnit)} Work Point${workPointsPerUnit === 1 ? '' : 's'} gerados pelos funcionários, a loja ganha capacidade para vender até 1 ${unit}. As vendas dependem da demanda e do estoque disponível, abastecido pelo armazém ligado.`;
  }
  if (definition.kind === 'warehouse') {
    return `Não fabrica produtos: os Work Points dos funcionários são usados no transporte de mercadorias; cada carga consome ${number.format(GAME_RULES.transport.workPointsPerCubicMeter)} Work Points por m³ e ${number.format(GAME_RULES.transport.workPointsPerKilogram)} por kg.`;
  }

  const rule = getProductionRuleForBuilding(type, selectedOutputProductId);
  if (!rule || !definition.stockProduct) return null;
  const outputProductId = getSelectedOutputProductId(type, selectedOutputProductId);
  const product = (
    PRODUCTS.find(({ id }) => id === outputProductId)?.name ?? definition.stockProduct
  ).toLocaleLowerCase('pt-BR');
  if (rule.mode === 'batch') {
    const batchProductId = definition.selectableInputProductIds
      ? selectedInputProductId ?? definition.defaultInputProductId
      : rule.batchStockProductId;
    const batchProduct = PRODUCTS.find(({ id }) => id === batchProductId);
    const inputs = [
      ...Object.entries(rule.batchInputs ?? {}).map(([productId, amount]) => {
        const input = PRODUCTS.find((item) => item.id === productId);
        const quantity = number.format(amount);
        return input?.unit === 'liter'
          ? `${quantity} litros de ${input.name.toLocaleLowerCase('pt-BR')}`
          : `${quantity} ${input?.name.toLocaleLowerCase('pt-BR') ?? productId}`;
      }),
      batchProductId
        ? `${number.format(rule.batchStockAmount ?? 0)}${batchProduct?.unit === 'liter' ? ' litros de ' : ' '}${batchProduct?.name.toLocaleLowerCase('pt-BR') ?? batchProductId}`
        : '',
      rule.batchWood ? `${number.format(rule.batchWood)} madeiras` : '',
      rule.batchIron ? `${number.format(rule.batchIron)} ferro` : '',
      rule.batchCharcoal ? `${number.format(rule.batchCharcoal)} carvões` : '',
    ].filter(Boolean);
    return `A cada ${number.format(rule.workPointsPerUnit)} Work Points${inputs.length ? ` + ${inputs.join(' + ')}` : ''}, produz ${number.format(rule.batchSize ?? 1)} ${product}.`;
  }
  if (rule.mode === 'chance') {
    return `Cada bloco completo de ${number.format(rule.workPointsPerUnit)} Work Points efetivos produz 1 ${product}; o restante dá chance proporcional de produzir mais uma unidade.`;
  }
  return `Cada ${number.format(rule.workPointsPerUnit)} Work Points efetivos produz 1 ${product}; o progresso restante é acumulado para o próximo dia.`;
}

export default function ResidencePanel({
  building,
  cityPopulation,
  cityMinimumWage,
  isOwner,
  isSaving,
  error,
  onSave,
  onSaveRent,
  residenceBenefit,
  onSimulateRent,
  onSavePrice,
  onSaveDynamicPrice,
  onLoadDynamicPricePreview,
  onSaveAvailabilityPrice,
  onLoadAvailabilityPricePreview,
  onSaveSchoolSettings,
  onLoadSchoolSummary,
  onLoadSchoolClasses,
  onSimulateSchoolEnrollment,
  onChangeSchoolCycle,
  onSimulateSale,
  onSimulateHiring,
  onSaveInputProduct,
  onSaveOutputProduct,
  onDraftOutputProduct,
  onOpenWarehouse,
  onOpenExportImport,
  warehouseStock,
  warehouseGalpaoStock,
  warehouseStockLoaded,
  onOpenConsumption,
  onLoadWellbeingBreakdown,
  onLoadResidents,
  onOpenLocalDemand,
  onOpenCompetition,
  onOpenProductionHistory,
  onOpenCommerceHistory,
  onOpenWarehouseLog,
  linkedWarehouses,
  isLinking,
  onStartLink,
  onCancelLink,
  onUnlink,
  onSaveGalpaoCollection,
  onSaveGalpaoEqualization,
  onPlant,
  onSaveFarmAutomation,
  stockUpgradeQuotes,
  onChangeStockLevel,
  showInfluence,
  onToggleInfluence,
  onClose,
  onToggleActive,
}: ResidencePanelProps) {
  const definition = RESIDENCES[building.type];
  const maximumRent = getMaxRentForCityPopulation(cityPopulation);
  const maxWorkPointsMode = getMaxWorkPointsMode(building.type);
  const schoolRule = isSchoolType(building.type) ? SCHOOL_RULES[building.type] : undefined;
  const isSchool = definition.kind === 'school' && schoolRule !== undefined;
  const isResidence = definition.kind === 'residence';
  const isFixedProductionResidence =
    isResidence &&
    definition.fixedResidentWorkers === true &&
    Boolean(definition.production && definition.stockProductId);
  const isFarm = !isResidence && !isSchool;
  const [wage, setWage] = useState(String(building.wage));
  const [wageByTechnique, setWageByTechnique] = useState(building.wageByTechnique);
  const [wagePerTechniqueRate, setWagePerTechniqueRate] = useState(
    String(
      building.wageByTechnique
        ? building.wagePerTechniqueRate
        : Number((building.wage / (building.averageWorkerTechnique ?? 10)).toFixed(2)),
    ),
  );
  const [hours, setHours] = useState(String(building.workHoursPerDay));
  const [rent, setRent] = useState(String(building.rent));
  const [desired, setDesired] = useState(String(building.desiredWorkers));
  const [desiredByWorkPoints, setDesiredByWorkPoints] = useState(
    building.desiredWorkersByWorkPoints,
  );
  const [desiredWorkPoints, setDesiredWorkPoints] = useState(
    String(building.desiredWorkPointsPerDay),
  );
  const [maxWorkPointsEnabled, setMaxWorkPointsEnabled] = useState(
    building.maxWorkPointsEnabled,
  );
  const [minimumWorkerTechnique, setMinimumWorkerTechnique] = useState(
    String(building.minimumWorkerTechnique),
  );
  const [price, setPrice] = useState(String(building.price));
  const [dynamicPricePreview, setDynamicPricePreview] = useState<DynamicPricePreview | null>(null);
  const [dynamicPricePreviewError, setDynamicPricePreviewError] = useState('');
  const [isLoadingDynamicPricePreview, setIsLoadingDynamicPricePreview] = useState(false);
  const [isDynamicPriceTooltipOpen, setIsDynamicPriceTooltipOpen] = useState(false);
  const dynamicPricePreviewRequestId = useRef(0);
  const dynamicPricePreviewLoadingRef = useRef(false);
  const [availabilityPricePreview, setAvailabilityPricePreview] =
    useState<AvailabilityPricePreview | null>(null);
  const [availabilityPricePreviewError, setAvailabilityPricePreviewError] = useState('');
  const [isLoadingAvailabilityPricePreview, setIsLoadingAvailabilityPricePreview] = useState(false);
  const [isAvailabilityPriceTooltipOpen, setIsAvailabilityPriceTooltipOpen] = useState(false);
  const availabilityPricePreviewRequestId = useRef(0);
  const availabilityPricePreviewLoadingRef = useRef(false);
  const [schoolClassSize, setSchoolClassSize] = useState(String(building.schoolClassSize ?? 40));
  const [schoolMinimumStudentQualification, setSchoolMinimumStudentQualification] = useState(
    String(building.schoolMinimumStudentQualification ?? 0),
  );
  const [schoolMinimumTeacherQualification, setSchoolMinimumTeacherQualification] = useState(
    String(building.schoolMinimumTeacherQualification ?? 0),
  );
  const [schoolSummary, setSchoolSummary] = useState<SchoolSummary | null>(null);
  const [isLoadingSchoolSummary, setIsLoadingSchoolSummary] = useState(false);
  const [schoolSummaryError, setSchoolSummaryError] = useState('');
  const [schoolClasses, setSchoolClasses] = useState<SchoolClassSummary[]>([]);
  const [isSchoolClassesOpen, setIsSchoolClassesOpen] = useState(false);
  const [isLoadingSchoolClasses, setIsLoadingSchoolClasses] = useState(false);
  const [schoolClassesError, setSchoolClassesError] = useState('');
  const [schoolTeacherProfileError, setSchoolTeacherProfileError] = useState('');
  const [schoolEnrollmentSimulation, setSchoolEnrollmentSimulation] =
    useState<SchoolEnrollmentSimulation | null>(null);
  const [isSimulatingSchoolEnrollment, setIsSimulatingSchoolEnrollment] = useState(false);
  const [schoolEnrollmentSimulationError, setSchoolEnrollmentSimulationError] = useState('');
  const [saleSimulationMessage, setSaleSimulationMessage] = useState('');
  const [isSimulatingSale, setIsSimulatingSale] = useState(false);
  const saleSimulationRequestId = useRef(0);
  const [simulatedResidenceBenefit, setSimulatedResidenceBenefit] =
    useState<ResidenceBenefitCalculation | null>(null);
  const [rentSimulationMessage, setRentSimulationMessage] = useState('');
  const [isSimulatingRent, setIsSimulatingRent] = useState(false);
  const rentSimulationRequestId = useRef(0);
  const [hiringSimulationMessage, setHiringSimulationMessage] = useState('');
  const [isSimulatingHiring, setIsSimulatingHiring] = useState(false);
  const [inputProductId, setInputProductId] = useState(
    building.selectedInputProductId ?? definition.defaultInputProductId ?? '',
  );
  const [outputProductId, setOutputProductId] = useState(
    building.selectedOutputProductId ?? definition.defaultOutputProductId ?? '',
  );
  const [isFarmAdvancedOpen, setIsFarmAdvancedOpen] = useState(false);
  const [farmAutomation, setFarmAutomation] = useState<FarmAutomationSettings>(building.farmAutomation);
  const [galpaoCollectionActive, setGalpaoCollectionActive] = useState(
    building.galpaoCollectActive ?? false,
  );
  const [galpaoEqualizationActive, setGalpaoEqualizationActive] = useState(
    building.galpaoEqualizationActive ?? false,
  );
  const [isResidentsOpen, setIsResidentsOpen] = useState(false);
  const [residentDetails, setResidentDetails] = useState<ResidenceResidentDetails | null>(null);
  const [isLoadingResidents, setIsLoadingResidents] = useState(false);
  const [residentDetailsError, setResidentDetailsError] = useState('');
  const residentRequestId = useRef(0);
  const [wellbeingBreakdown, setWellbeingBreakdown] =
    useState<ResidenceWellbeingBreakdown | null>(null);
  const [isLoadingWellbeingBreakdown, setIsLoadingWellbeingBreakdown] = useState(false);
  const [wellbeingBreakdownError, setWellbeingBreakdownError] = useState('');

  useEffect(() => {
    setPrice(String(building.price));
  }, [building.id, building.price]);
  useEffect(() => {
    dynamicPricePreviewRequestId.current += 1;
    dynamicPricePreviewLoadingRef.current = false;
    setDynamicPricePreview(null);
    setDynamicPricePreviewError('');
    setIsLoadingDynamicPricePreview(false);
    setIsDynamicPriceTooltipOpen(false);
    availabilityPricePreviewRequestId.current += 1;
    availabilityPricePreviewLoadingRef.current = false;
    setAvailabilityPricePreview(null);
    setAvailabilityPricePreviewError('');
    setIsLoadingAvailabilityPricePreview(false);
    setIsAvailabilityPriceTooltipOpen(false);
  }, [building.id]);
  const refreshDynamicPricePreview = async () => {
    if (dynamicPricePreviewLoadingRef.current) return;
    const requestId = ++dynamicPricePreviewRequestId.current;
    dynamicPricePreviewLoadingRef.current = true;
    setDynamicPricePreviewError('');
    setIsLoadingDynamicPricePreview(true);
    try {
      const preview = await onLoadDynamicPricePreview(building.id);
      if (requestId === dynamicPricePreviewRequestId.current) {
        setDynamicPricePreview(preview);
      }
    } catch (error) {
      if (requestId === dynamicPricePreviewRequestId.current) {
        setDynamicPricePreviewError(
          error instanceof Error
            ? error.message
            : 'Não foi possível calcular o próximo preço.',
        );
      }
    } finally {
      if (requestId === dynamicPricePreviewRequestId.current) {
        dynamicPricePreviewLoadingRef.current = false;
        setIsLoadingDynamicPricePreview(false);
      }
    }
  };
  const refreshAvailabilityPricePreview = async () => {
    if (availabilityPricePreviewLoadingRef.current) return;
    const requestId = ++availabilityPricePreviewRequestId.current;
    availabilityPricePreviewLoadingRef.current = true;
    setAvailabilityPricePreviewError('');
    setIsLoadingAvailabilityPricePreview(true);
    try {
      const preview = await onLoadAvailabilityPricePreview(building.id);
      if (requestId === availabilityPricePreviewRequestId.current) {
        setAvailabilityPricePreview(preview);
      }
    } catch (error) {
      if (requestId === availabilityPricePreviewRequestId.current) {
        setAvailabilityPricePreviewError(
          error instanceof Error
            ? error.message
            : 'Não foi possível calcular o próximo preço.',
        );
      }
    } finally {
      if (requestId === availabilityPricePreviewRequestId.current) {
        availabilityPricePreviewLoadingRef.current = false;
        setIsLoadingAvailabilityPricePreview(false);
      }
    }
  };
  useEffect(() => {
    setSchoolClassSize(String(building.schoolClassSize ?? 40));
    setSchoolMinimumStudentQualification(String(building.schoolMinimumStudentQualification ?? 0));
    setSchoolMinimumTeacherQualification(String(building.schoolMinimumTeacherQualification ?? 0));
  }, [
    building.id,
    building.schoolClassSize,
    building.schoolMinimumStudentQualification,
    building.schoolMinimumTeacherQualification,
  ]);
  const refreshSchoolSummary = useCallback(async () => {
    setIsLoadingSchoolSummary(true);
    setSchoolSummaryError('');
    try {
      setSchoolSummary(await onLoadSchoolSummary(building.id));
    } catch (loadError) {
      setSchoolSummaryError(
        loadError instanceof Error
          ? loadError.message
          : 'Não foi possível carregar a frequência desta escola.',
      );
    } finally {
      setIsLoadingSchoolSummary(false);
    }
  }, [building.id, onLoadSchoolSummary]);
  useEffect(() => {
    if (!isSchoolType(building.type) || building.status !== 'completed') {
      setSchoolSummary(null);
      return;
    }
    void refreshSchoolSummary();
  }, [building.status, building.type, refreshSchoolSummary]);
  useEffect(() => {
    setIsSchoolClassesOpen(false);
    setSchoolClasses([]);
    setSchoolClassesError('');
    setSchoolTeacherProfileError('');
  }, [building.id]);

  useEffect(() => {
    setInputProductId(building.selectedInputProductId ?? definition.defaultInputProductId ?? '');
  }, [building.id, building.selectedInputProductId, definition.defaultInputProductId]);
  useEffect(() => {
    setOutputProductId(
      building.selectedOutputProductId ?? definition.defaultOutputProductId ?? '',
    );
  }, [building.id, building.selectedOutputProductId, definition.defaultOutputProductId]);
  useEffect(() => {
    setGalpaoCollectionActive(building.galpaoCollectActive ?? false);
  }, [building.id, building.galpaoCollectActive]);
  useEffect(() => {
    setGalpaoEqualizationActive(building.galpaoEqualizationActive ?? false);
  }, [building.id, building.galpaoEqualizationActive]);

  useEffect(() => {
    residentRequestId.current += 1;
    setIsResidentsOpen(false);
    setResidentDetails(null);
    setIsLoadingResidents(false);
    setResidentDetailsError('');
  }, [building.id]);

  useEffect(() => {
    let active = true;
    if (!isResidence || building.status !== 'completed') {
      setWellbeingBreakdown(null);
      setIsLoadingWellbeingBreakdown(false);
      setWellbeingBreakdownError('');
      return () => {
        active = false;
      };
    }

    setWellbeingBreakdown(null);
    setIsLoadingWellbeingBreakdown(true);
    setWellbeingBreakdownError('');
    void onLoadWellbeingBreakdown(building.id)
      .then((breakdown) => {
        if (active) setWellbeingBreakdown(breakdown);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setWellbeingBreakdownError(
            loadError instanceof Error
              ? loadError.message
              : 'Erro inesperado ao consultar a composição.',
          );
        }
      })
      .finally(() => {
        if (active) setIsLoadingWellbeingBreakdown(false);
      });
    return () => {
      active = false;
    };
  }, [
    building.id,
    building.status,
    building.wellbeing,
    isResidence,
    onLoadWellbeingBreakdown,
  ]);

  useEffect(() => {
    saleSimulationRequestId.current += 1;
    rentSimulationRequestId.current += 1;
    setWage(String(building.wage));
    setWageByTechnique(building.wageByTechnique);
    setWagePerTechniqueRate(String(building.wagePerTechniqueRate));
    if (!building.wageByTechnique) {
      setWagePerTechniqueRate(
        String(Number((building.wage / (building.averageWorkerTechnique ?? 10)).toFixed(2))),
      );
    }
    setHours(String(building.workHoursPerDay));
    setRent(String(building.rent));
    setDesired(String(building.fixedDesiredWorkers));
    setDesiredByWorkPoints(building.desiredWorkersByWorkPoints);
    setDesiredWorkPoints(String(building.desiredWorkPointsPerDay));
    setMaxWorkPointsEnabled(building.maxWorkPointsEnabled);
    setMinimumWorkerTechnique(String(building.minimumWorkerTechnique));
    setSaleSimulationMessage('');
    setIsSimulatingSale(false);
    setSimulatedResidenceBenefit(null);
    setRentSimulationMessage('');
    setIsSimulatingRent(false);
    setHiringSimulationMessage('');
  }, [
    building.id,
    building.wage,
    building.wageByTechnique,
    building.wagePerTechniqueRate,
    building.averageWorkerTechnique,
    building.workHoursPerDay,
    building.rent,
    building.desiredWorkers,
    building.fixedDesiredWorkers,
    building.desiredWorkersByWorkPoints,
    building.desiredWorkPointsPerDay,
    building.maxWorkPointsEnabled,
    building.minimumWorkerTechnique,
  ]);

  useEffect(() => {
    setFarmAutomation({
      ...building.farmAutomation,
      plantingMonths: [...building.farmAutomation.plantingMonths],
      harvestDeadlineMonths: [...building.farmAutomation.harvestDeadlineMonths],
    });
  }, [
    building.id,
    building.farmAutomation.enabled,
    building.farmAutomation.plantingMonths.join(','),
    building.farmAutomation.plantingWorkers,
    building.farmAutomation.plantingWorkersByWorkPoints,
    building.farmAutomation.plantingWorkPointsPerDay,
    building.farmAutomation.harvestWorkers,
    building.farmAutomation.harvestWorkersByWorkPoints,
    building.farmAutomation.harvestWorkPointsPerDay,
    building.farmAutomation.harvestWorkersByEndDate,
    building.farmAutomation.harvestDeadlineMonths.join(','),
  ]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSave({
      wage: Number(wage),
      wageByTechnique: isSchool ? false : wageByTechnique,
      wagePerTechniqueRate: Number(wagePerTechniqueRate),
      workHoursPerDay: isSchool ? 8 : Number(hours),
      desiredWorkers: Number(desired),
      desiredWorkersByWorkPoints: isSchool ? false : desiredByWorkPoints,
      desiredWorkPointsPerDay: isSchool ? 0 : Number(desiredWorkPoints),
      maxWorkPointsEnabled: !isSchool && maxWorkPointsEnabled,
      minimumWorkerTechnique: isSchool
        ? MIN_WORKER_TECHNIQUE
        : Number(minimumWorkerTechnique),
    });
  };
  const openSchoolClasses = async () => {
    setIsSchoolClassesOpen(true);
    setIsLoadingSchoolClasses(true);
    setSchoolClassesError('');
    setSchoolTeacherProfileError('');
    try {
      setSchoolClasses(await onLoadSchoolClasses(building.id));
    } catch (loadError) {
      setSchoolClassesError(
        loadError instanceof Error
          ? loadError.message
          : 'Não foi possível carregar as turmas desta escola.',
      );
    } finally {
      setIsLoadingSchoolClasses(false);
    }
  };
  const submitRent = (event: FormEvent) => {
    event.preventDefault();
    onSaveRent(Number(rent));
  };
  const submitFarmAutomation = (event: FormEvent) => {
    event.preventDefault();
    onSaveFarmAutomation(farmAutomation);
  };
  const togglePlantingMonth = (month: number) => {
    setFarmAutomation((current) => ({
      ...current,
      plantingMonths: current.plantingMonths.includes(month)
        ? current.plantingMonths.filter((value) => value !== month)
        : [...current.plantingMonths, month].sort((a, b) => a - b),
    }));
  };
  const toggleHarvestDeadlineMonth = (month: number) => {
    setFarmAutomation((current) => ({
      ...current,
      harvestDeadlineMonths: current.harvestDeadlineMonths.includes(month)
        ? current.harvestDeadlineMonths.filter((value) => value !== month)
        : [...current.harvestDeadlineMonths, month].sort((a, b) => a - b),
    }));
  };
  const toggleResidents = async () => {
    if (isResidentsOpen) {
      setIsResidentsOpen(false);
      return;
    }
    setIsResidentsOpen(true);
    setResidentDetailsError('');
    if (residentDetails) return;
    const requestId = residentRequestId.current + 1;
    residentRequestId.current = requestId;
    setIsLoadingResidents(true);
    try {
      const details = await onLoadResidents();
      if (residentRequestId.current === requestId) setResidentDetails(details);
    } catch (loadError) {
      if (residentRequestId.current === requestId) {
        setResidentDetailsError(
          loadError instanceof Error
            ? loadError.message
            : 'Não foi possível carregar os moradores desta residência.',
        );
      }
    } finally {
      if (residentRequestId.current === requestId) setIsLoadingResidents(false);
    }
  };

  const cropRule = definition.cropRule;
  const cropProduct = definition.stockProduct ?? 'produto';
  const cropAction =
    building.type === 'farm_cattle' ? 'Iniciar criação' : `Plantar ${cropProduct.toLowerCase()}`;
  const productionDescription = getProductionDescription(
    building.type,
    building.selectedInputProductId,
    building.selectedOutputProductId ?? null,
  );
  const maxDesiredWorkers = getMaxDesiredWorkers(building.type, building.status);
  const openJobs = Math.max(0, Math.min(building.desiredWorkers, maxDesiredWorkers) - building.employed);
  const jobRows: [string, string][] = [
    [isSchool ? 'Professores atuais' : 'Funcionários atuais', number.format(building.employed)],
    [isSchool ? 'Professores desejados' : 'Funcionários desejados', number.format(building.desiredWorkers)],
    [isSchool ? 'Vagas para professores' : 'Vagas ofertadas', number.format(openJobs)],
    [isSchool ? 'Máximo de professores' : 'Máximo de funcionários', number.format(maxDesiredWorkers)],
    [isSchool ? 'Raio de busca de professores' : 'Raio de busca de trabalhadores', `${WORKER_SEARCH_RADIUS} tiles`],
    ...(isSchool
      ? []
      : [[
          'Técnica média dos trabalhadores',
          building.averageWorkerTechnique === null
            ? '—'
            : wellbeingNumber.format(building.averageWorkerTechnique),
        ] as [string, string]]),
  ];
  const warehouseUsedM3 = PRODUCTS.reduce(
    (total, product) =>
      total +
      Math.max(
        0,
        (warehouseStock.get(product.id) ?? 0) -
          (warehouseGalpaoStock.get(product.id) ?? 0),
      ) *
        product.volumeM3,
    0,
  );
  const extensionUsedM3 = (definition.allowedStorageProductIds ?? []).reduce(
    (total, productId) =>
      total +
      (building.inputStocks[productId] ?? 0) *
        (PRODUCTS.find((product) => product.id === productId)?.volumeM3 ?? 0),
    0,
  );
  const extensionStorageRows: PanelDetailRow[] = isWarehouseExtension(building.type)
    ? [
        detailRow(
          'Espaço ocupado',
          `${number.format(Math.round(extensionUsedM3 * 1000) / 1000)} / ${number.format(definition.storageCapacityM3 ?? 0)} m³`,
        ),
        ...(definition.allowedStorageProductIds ?? []).map((productId) => {
          const product = PRODUCTS.find((entry) => entry.id === productId);
          return detailRow(
            `Estoque de ${product?.name ?? productId}`,
            number.format(building.inputStocks[productId] ?? 0),
          );
        }),
      ]
    : [];
  const stockRows: PanelDetailRow[] = getStockCapacitySlots(
    definition,
    building.selectedInputProductId,
    building.selectedOutputProductId,
  ).map(({ key }) => {
    const level = getStockLevel(building.stockLevels, key);
    const productId = key.startsWith('input:') ? key.slice('input:'.length) : null;
    const product = productId ? PRODUCTS.find((entry) => entry.id === productId) : null;
    const outputProductId = getSelectedOutputProductId(
      building.type,
      building.selectedOutputProductId,
    );
    const outputProduct = outputProductId
      ? PRODUCTS.find(({ id }) => id === outputProductId)
      : undefined;
    const label = key === 'stock'
      ? `Estoque de ${outputProduct?.name ?? definition.stockProduct ?? 'produto'}`
      : key === 'tools'
        ? 'Estoque de Ferramentas'
        : key === 'wood'
          ? 'Estoque de Madeira'
          : key === 'iron'
            ? 'Estoque de Ferro'
            : key === 'charcoal'
              ? 'Estoque de Carvão'
              : key === 'sugarcane'
                ? 'Estoque de Cana'
                : `Estoque de ${product?.name ?? productId ?? key}`;
    const quantity = key === 'stock'
      ? building.stock
      : key === 'tools'
        ? building.toolStock
        : key === 'wood'
          ? building.woodStock
          : key === 'iron'
            ? building.ironStock
            : key === 'charcoal'
              ? building.charcoalStock
              : key === 'sugarcane'
                ? building.sugarcaneStock
                : building.inputStocks[productId ?? ''] ?? 0;
    return {
      type: 'stock',
      key,
      label: `${label}${(key === 'stock' ? outputProduct : product)?.unit === 'liter' ? ' (litros)' : ''}`,
      quantity,
      capacity: getStockCapacity(
        definition,
        key,
        building.stockLevels,
        building.selectedOutputProductId,
      ),
      level,
      quote: stockUpgradeQuotes.find((quote) => quote.key === key),
    };
  });
  const wellbeingDetailRow: PanelDetailRow = isResidence
    ? {
        type: 'tooltip',
        label: 'Bem-estar dos moradores',
        value: wellbeingNumber.format(building.wellbeing),
        title: getWellbeingTooltipContent(
          wellbeingBreakdown,
          isLoadingWellbeingBreakdown,
          wellbeingBreakdownError,
        ),
      }
    : detailRow('Bem-estar dos trabalhadores', wellbeingNumber.format(building.wellbeing));
  const detailRows: PanelDetailRow[] =
    building.status === 'under_construction'
      ? [
          detailRow('Work Points completados', number.format(Math.floor(building.workPointsDone))),
          detailRow(
            'Work Points necessários',
            number.format(
              getRequiredConstructionWorkPoints(
                building.type,
                building.buildingNumber ?? 2,
              ),
            ),
          ),
          ...jobRows,
        ]
      : isFixedProductionResidence
        ? [
            detailRow('Ocupantes atuais', number.format(building.occupants)),
            detailRow('Máximo de ocupantes', number.format(definition.capacity)),
            detailRow('Funcionários residentes fixos', number.format(building.employed)),
            detailRow(
              'Renda média dos moradores',
              `C$ ${building.averageIncome.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}`,
            ),
            wellbeingDetailRow,
            ...stockRows,
          ]
        : isFarm
        ? [
            ...jobRows,
            ...extensionStorageRows,
            ...(definition.kind === 'warehouse'
              ? [detailRow(
                  'Espaço ocupado',
                  warehouseStockLoaded
                    ? `${number.format(Math.round(warehouseUsedM3 * 1000) / 1000)} / ${number.format(definition.storageCapacityM3 ?? 0)} m³`
                    : 'Consulte em Produtos e estoque',
                )]
              : []),
            ...stockRows,
            ...(definition.toolDemandPerWorker
              ? [
                  detailRow(
                    'Demanda de Ferramentas por dia',
                    `${(building.employed * definition.toolDemandPerWorker).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}`,
                  ),
                  detailRow('Penalidade de eficiência', `${building.efficiencyPenalty}%`),
                ]
              : []),
          ]
        : isSchool
          ? [
              ...jobRows,
              detailRow(
                'Alunos atualmente',
                schoolSummary
                  ? number.format(schoolSummary.students)
                  : building.status !== 'completed'
                    ? 'Aguardando conclusão'
                    : isLoadingSchoolSummary
                      ? 'Carregando…'
                      : schoolSummaryError
                        ? 'Indisponível'
                        : '—',
              ),
              detailRow(
                'Progresso médio',
                schoolSummary
                  ? `${wellbeingNumber.format(schoolSummary.averageProgressMonths)} meses`
                  : '—',
              ),
              detailRow(
                'Receita da última diária',
                schoolSummary ? formatMoney(schoolSummary.dailyRevenue) : '—',
              ),
              detailRow(
                'Último processamento',
                schoolSummary?.lastProcessedDay
                  ? formatDay(schoolSummary.lastProcessedDay)
                  : 'Ainda não processada',
              ),
              detailRow('Nível escolar', `Nível ${(schoolRule?.educationLevel ?? 0) + 1}`),
              detailRow('Duração do ciclo', `${schoolRule?.cycleYears ?? 0} anos de jogo`),
            ]
        : [
            detailRow('Ocupantes atuais', number.format(building.occupants)),
            detailRow('Máximo de ocupantes', number.format(definition.capacity)),
            detailRow(
              'Técnica média dos trabalhadores',
              wellbeingNumber.format(getWorkerTechnique(building.wellbeing)),
            ),
            detailRow('Saúde dos trabalhadores', String(RESIDENCE_STATS.health)),
            wellbeingDetailRow,
            detailRow('Pessoas empregadas', number.format(building.employed)),
            detailRow(
              'Renda média dos trabalhadores',
              `C$ ${building.averageIncome.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}`,
            ),
          ];
  const rows: PanelDetailRow[] = [
    detailRow('Proprietário', building.ownerName || 'Jogador'),
    ...detailRows,
  ];

  return (
    <aside className="realm-panel" data-tutorial-target="building-panel">
      <div className="panel-title">
        <div className="eyebrow">
          {building.status === 'under_construction'
            ? 'EM CONSTRUÇÃO'
            : definition.kind === 'farm'
              ? 'FAZENDA'
              : definition.kind === 'resource'
                ? 'RECURSO'
                : definition.kind === 'fishery' || definition.kind === 'workshop'
                ? 'CONSTRUÇÃO ARTESANAL'
                : definition.kind === 'industry'
                  ? 'INDÚSTRIA'
                : definition.kind === 'shop'
                ? 'COMÉRCIO'
                : definition.kind === 'warehouse'
                  ? 'INDÚSTRIA'
                  : isSchool
                    ? 'ESCOLA'
                  : 'RESIDÊNCIA'}
        </div>
        <h1>{getResidentialBuildingName(building.type, building.buildingNumber)}</h1>
        <button type="button" className="panel-close" aria-label="Fechar painel" onClick={onClose}>
          ×
        </button>
      </div>
      {productionDescription && <p className="production-description">{productionDescription}</p>}
      {isOwner && (
        <button
          type="button"
          className={`construction-active-toggle${building.active !== false ? '' : ' inactive'}`}
          disabled={isSaving}
          onClick={() => onToggleActive(building.active === false)}
        >
          {isSaving
            ? 'Salvando…'
            : building.active !== false
              ? 'Desativar construção'
              : 'Ativar construção'}
        </button>
      )}
      <div className="panel-divider" />
      <dl className="detail-list">
        {rows.map((row) => {
          if (Array.isArray(row)) {
            const [label, value] = row;
            return (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            );
          }
          if (row.type === 'tooltip') {
            return (
              <div key={row.label}>
                <dt>{row.label}</dt>
                <dd
                  className="wellbeing-tooltip-value"
                  title={row.title}
                  tabIndex={0}
                >
                  {row.value}
                </dd>
              </div>
            );
          }
          if (row.type === 'stock') {
            const upgradeTitle = row.quote?.upgradeCost === null
              ? 'Realizar upgrade: preço indisponível até haver preços de materiais nos armazéns.'
              : row.quote?.upgradeCost !== undefined
                ? `Realizar upgrade irá custar ${formatMoney(row.quote.upgradeCost)}.`
                : 'Consultando o custo do upgrade…';
            const downgradeTitle = row.quote?.canDowngrade === false
              ? 'Deseja reduzir o estoque? Esvazie o estoque até caber na capacidade do nível inferior.'
              : 'Deseja reduzir o estoque?';
            return (
              <div className="stock-capacity-row" key={row.key}>
                <dt>{row.label}</dt>
                <dd className="stock-capacity-value">
                  <span>{number.format(row.quantity)} / {number.format(row.capacity)}</span>
                  <span className="stock-capacity-level">Nível {row.level}</span>
                  {isOwner && (
                    <span className="stock-level-controls">
                      <button
                        type="button"
                        aria-label={`Aumentar nível de ${row.label}`}
                        title={upgradeTitle}
                        disabled={
                          isSaving ||
                          !row.quote ||
                          row.quote.nextLevel === null ||
                          row.quote.upgradeCost === null
                        }
                        onClick={() => onChangeStockLevel(row.key, 'upgrade')}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        aria-label={`Reduzir nível de ${row.label}`}
                        title={downgradeTitle}
                        disabled={
                          isSaving ||
                          !row.quote ||
                          row.quote.previousCapacity === null ||
                          !row.quote.canDowngrade
                        }
                        onClick={() => onChangeStockLevel(row.key, 'downgrade')}
                      >
                        ↓
                      </button>
                    </span>
                  )}
                </dd>
              </div>
            );
          }
          return null;
        })}
      </dl>
      {building.type === 'galpao' && building.status === 'completed' && (
        <div className="crop-panel">
          <label
            title={`Busca Madeira, Pedra, Ferro e Aço em construções e armazéns próprios a até ${LINK_RADIUS} tiles do Galpão. ${
              galpaoEqualizationActive
                ? 'Como a equalização está ativa, ignora os outros Galpões para priorizar a redistribuição entre eles.'
                : 'Também pode recolher de outros Galpões com a busca desativada; Galpões com a busca ativa são ignorados para evitar transferências circulares.'
            } O transporte usa os Work Points do armazém vinculado.`}
          >
            <input
              type="checkbox"
              checked={galpaoCollectionActive}
              disabled={!isOwner || isSaving}
              onChange={(event) => {
                const previous = galpaoCollectionActive;
                const active = event.target.checked;
                setGalpaoCollectionActive(active);
                void onSaveGalpaoCollection(active).then((saved) => {
                  if (!saved) setGalpaoCollectionActive(previous);
                });
              }}
            />
            Procurar cargas ativamente
          </label>
          <label
            title={`Redistribui Madeira, Pedra, Ferro e Aço entre Galpões próprios a até ${LINK_RADIUS} tiles. Os Galpões vizinhos não precisam ativar a opção. Se um Galpão desativado tiver estoque, este Galpão pode retirá-lo; nesse caso, o transporte é pago pelos Work Points restantes do armazém vinculado.`}
          >
            <input
              type="checkbox"
              checked={galpaoEqualizationActive}
              disabled={!isOwner || isSaving}
              onChange={(event) => {
                const previous = galpaoEqualizationActive;
                const active = event.target.checked;
                setGalpaoEqualizationActive(active);
                void onSaveGalpaoEqualization(active).then((saved) => {
                  if (!saved) setGalpaoEqualizationActive(previous);
                });
              }}
            />
            Equalização estoque entre galpões
          </label>
        </div>
      )}
      <div className="crop-panel">
        <button
          type="button"
          data-tutorial-target="warehouse-influence-button"
          aria-pressed={showInfluence}
          onClick={onToggleInfluence}
        >
          {showInfluence ? 'Ocultar influência' : 'Ver influência'}
        </button>
      </div>
      {definition.kind === 'residence' && building.status === 'completed' && (
        <>
          <button type="button" className="warehouse-open" onClick={toggleResidents}>
            {isResidentsOpen ? 'Fechar moradores' : 'Ver Moradores'}
          </button>
          {isResidentsOpen && (
            <section className="resident-details" aria-live="polite">
              <h2>Moradores</h2>
              {isLoadingResidents && <p>Carregando moradores…</p>}
              {residentDetailsError && <p role="alert">{residentDetailsError}</p>}
              {residentDetails && (
                <>
                  <h3>Grupos de população</h3>
                  <div className="resident-groups-table-wrap">
                    <table className="resident-groups-table">
                      <thead>
                        <tr>
                          <th>Grupo</th>
                          <th>Pessoas</th>
                          <th>QA média</th>
                        </tr>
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
                                ? wellbeingNumber.format(group.averageQualification)
                                : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <h3>Lista dos extraordinários</h3>
                  {residentDetails.extraordinaryResidents.length === 0 ? (
                    <p>Nenhum morador extraordinário nesta residência.</p>
                  ) : (
                    <dl className="detail-list resident-extraordinary-list">
                      {residentDetails.extraordinaryResidents.map((person) => (
                        <div key={person.id}>
                          <dt>
                            {person.name}, {number.format(person.age)} anos ·{' '}
                            {person.status === 'active' ? 'Ativo' : 'Dependente'} ·{' '}
                            {educationNames[person.educationLevel]}
                          </dt>
                          <dd>
                            QA {wellbeingNumber.format(person.qualification)} ·{' '}
                            {person.workplace ?? 'Sem emprego'}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </>
              )}
            </section>
          )}
          <button type="button" className="warehouse-open" onClick={onOpenConsumption}>
            Ver consumo da casa
          </button>
        </>
      )}
      {building.status === 'completed' &&
        supportsLocalDemand(definition.kind, building.type) && (
          <button type="button" className="warehouse-open" onClick={onOpenLocalDemand}>
            Demanda Local
          </button>
        )}
      {building.status === 'completed' &&
        definition.kind === 'shop' &&
        definition.stockProductId && (
          <button type="button" className="warehouse-open" onClick={onOpenCompetition}>
            Ver concorrência
          </button>
        )}
      {supportsProductionHistory(building.type) &&
        !isWarehouseExtension(building.type) &&
        building.status === 'completed' && (
        <button type="button" className="warehouse-open" onClick={onOpenProductionHistory}>
          Histórico de produção
        </button>
      )}
      {isOwner && definition.kind === 'shop' && building.status === 'completed' && (
        <button type="button" className="warehouse-open" onClick={onOpenCommerceHistory}>
          Histórico do comércio
        </button>
      )}
      {definition.kind === 'warehouse' && building.status === 'completed' && (
        <button
          type="button"
          className="warehouse-open"
          data-tutorial-target="warehouse-open"
          onClick={onOpenWarehouse}
        >
          Produtos e estoque
        </button>
      )}
      {definition.kind === 'warehouse' && building.status === 'completed' && (
        <button type="button" className="warehouse-open" onClick={onOpenWarehouseLog}>
          Histórico do armazém
        </button>
      )}
      {building.type === 'export_import_center' && building.status === 'completed' && (
        <button type="button" className="warehouse-open" onClick={onOpenExportImport}>
          Produtos e estoque
        </button>
      )}
      {cropRule && building.status === 'completed' && (
        <div className="crop-panel">
          {building.crop === null ? (
            <p>Nenhum ciclo ativo. {cropAction} para iniciar o ciclo de {cropRule.growthMonths} meses.</p>
          ) : building.crop.phase === 'growing' ? (
            <p>
              {building.type === 'farm_cattle' ? 'Em criação' : 'Crescendo'} desde{' '}
              {formatDay(building.crop.plantedDay)};{' '}
              {building.type === 'farm_cattle' ? 'corte' : 'colheita'} em{' '}
              {formatDay(getHarvestDay(building.crop.plantedDay, cropRule.growthMonths))}. Fator do mês do plantio:{' '}
              {Math.round(
                getPlantingFactor(
                  getMonthOfDay(building.crop.plantedDay),
                  cropRule.plantingEfficiencyByQuarter,
                ) * 100,
              )}%
              {building.crop.days > 0 &&
                ` · Work Points até agora: ${Math.round((building.crop.ratioSum / building.crop.days) * 100)}% de ${number.format(cropRule.dailyWorkPoints)}/dia`}
              .
            </p>
          ) : (
            <p>
              {building.type === 'farm_cattle' ? 'Cortando' : 'Colhendo'}: {number.format(building.crop.harvested)} /{' '}
              {number.format(building.crop.yieldUnits)} unidades de {cropProduct.toLowerCase()} (
              {number.format(cropRule.harvestWorkPointsPerUnit)} Work Points por unidade).
            </p>
          )}
          {isOwner && building.crop?.phase !== 'harvesting' && (
            <button type="button" disabled={isSaving} onClick={onPlant}>
              {building.crop ? 'Reiniciar ciclo (zera o contador)' : cropAction}
            </button>
          )}
          {isOwner && isAutomatableFarmType(building.type) && (
            <>
              <button
                type="button"
                aria-expanded={isFarmAdvancedOpen}
                onClick={() => setIsFarmAdvancedOpen((open) => !open)}
              >
                {isFarmAdvancedOpen ? 'Fechar configurações avançadas' : 'Configurações avançadas'}
              </button>
              {isFarmAdvancedOpen && (
                <form className="farm-automation-settings" onSubmit={submitFarmAutomation}>
                  <label className="farm-automation-toggle">
                    <input
                      type="checkbox"
                      checked={farmAutomation.enabled}
                      disabled={isSaving}
                      onChange={(event) =>
                        setFarmAutomation((current) => ({ ...current, enabled: event.target.checked }))
                      }
                    />
                    Automatizar os ciclos desta fazenda
                  </label>
                  <p>
                    Quando a fazenda estiver sem ciclo, o plantio ou a criação começará no primeiro
                    processamento diário de um mês selecionado. Ciclos em andamento não serão interrompidos.
                  </p>
                  <fieldset>
                    <legend>
                      {building.type === 'farm_cattle'
                        ? 'Meses permitidos para iniciar criação'
                        : 'Meses permitidos para replantar'}
                    </legend>
                    <div className="farm-automation-months">
                      {monthNames.map((monthName, index) => {
                        const month = index + 1;
                        return (
                          <label key={month}>
                            <input
                              type="checkbox"
                              checked={farmAutomation.plantingMonths.includes(month)}
                              disabled={isSaving}
                              onChange={() => togglePlantingMonth(month)}
                            />
                            {monthName}
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                  <label className="farm-automation-toggle">
                    <input
                      type="checkbox"
                      checked={farmAutomation.plantingWorkersByWorkPoints}
                      disabled={isSaving}
                      onChange={(event) =>
                        setFarmAutomation((current) => ({
                          ...current,
                          plantingWorkersByWorkPoints: event.target.checked,
                        }))
                      }
                    />
                    Definir equipe de {building.type === 'farm_cattle' ? 'criação' : 'plantio e crescimento'} por Work Points?
                  </label>
                  <label>
                    {farmAutomation.plantingWorkersByWorkPoints
                      ? 'Work Points desejados por dia'
                      : `Funcionários durante ${building.type === 'farm_cattle' ? 'a criação' : 'o plantio e crescimento'} (0 a ${definition.maxWorkers})`}
                    <input
                      type="number"
                      min={0}
                      max={farmAutomation.plantingWorkersByWorkPoints
                        ? 1_000_000_000
                        : definition.maxWorkers}
                      step={1}
                      value={farmAutomation.plantingWorkersByWorkPoints
                        ? farmAutomation.plantingWorkPointsPerDay
                        : farmAutomation.plantingWorkers}
                      disabled={isSaving}
                      onChange={(event) =>
                        setFarmAutomation((current) => ({
                          ...current,
                          ...(current.plantingWorkersByWorkPoints
                            ? { plantingWorkPointsPerDay: Number(event.target.value) }
                            : { plantingWorkers: Number(event.target.value) }),
                        }))
                      }
                    />
                  </label>
                  {farmAutomation.plantingWorkersByWorkPoints && (
                    <small>
                      A equipe calculada não ultrapassará o limite de {definition.maxWorkers} funcionários.
                    </small>
                  )}
                  <label className="farm-automation-toggle">
                    <input
                      type="checkbox"
                      checked={farmAutomation.harvestWorkersByWorkPoints}
                      disabled={isSaving}
                      onChange={(event) =>
                        setFarmAutomation((current) => ({
                          ...current,
                          harvestWorkersByWorkPoints: event.target.checked,
                          ...(event.target.checked
                            ? { harvestWorkersByEndDate: false }
                            : {}),
                        }))
                      }
                    />
                    Definir equipe de {building.type === 'farm_cattle' ? 'abate' : 'colheita'} por Work Points?
                  </label>
                  <label className="farm-automation-toggle">
                    <input
                      type="checkbox"
                      checked={farmAutomation.harvestWorkersByEndDate}
                      disabled={isSaving}
                      onChange={(event) =>
                        setFarmAutomation((current) => ({
                          ...current,
                          harvestWorkersByEndDate: event.target.checked,
                          ...(event.target.checked
                            ? { harvestWorkersByWorkPoints: false }
                            : {}),
                        }))
                      }
                    />
                    Definir equipe de {building.type === 'farm_cattle' ? 'abate' : 'colheita'} por data de término
                  </label>
                  {farmAutomation.harvestWorkersByEndDate && (
                    <>
                      <fieldset>
                        <legend>Meses limite para concluir {building.type === 'farm_cattle' ? 'o abate' : 'a colheita'}</legend>
                        <div className="farm-automation-months">
                          {monthNames.map((monthName, index) => {
                            const month = index + 1;
                            return (
                              <label key={month}>
                                <input
                                  type="checkbox"
                                  checked={farmAutomation.harvestDeadlineMonths.includes(month)}
                                  disabled={isSaving}
                                  onChange={() => toggleHarvestDeadlineMonth(month)}
                                />
                                {monthName}
                              </label>
                            );
                          })}
                        </div>
                      </fieldset>
                      <small>
                        Work Points por dia = teto(unidades restantes × Work Points por unidade ÷ dias até o próximo dia 1º marcado). A equipe é limitada a {definition.maxWorkers} funcionários.
                      </small>
                    </>
                  )}
                  {!farmAutomation.harvestWorkersByEndDate && (
                    <>
                      <label>
                        {farmAutomation.harvestWorkersByWorkPoints
                          ? 'Work Points desejados por dia'
                          : `Funcionários durante ${building.type === 'farm_cattle' ? 'o abate' : 'a colheita'} (0 a ${definition.maxWorkers})`}
                        <input
                          type="number"
                          min={0}
                          max={farmAutomation.harvestWorkersByWorkPoints
                            ? 1_000_000_000
                            : definition.maxWorkers}
                          step={1}
                          value={farmAutomation.harvestWorkersByWorkPoints
                            ? farmAutomation.harvestWorkPointsPerDay
                            : farmAutomation.harvestWorkers}
                          disabled={isSaving}
                          onChange={(event) =>
                            setFarmAutomation((current) => ({
                              ...current,
                              ...(current.harvestWorkersByWorkPoints
                                ? { harvestWorkPointsPerDay: Number(event.target.value) }
                                : { harvestWorkers: Number(event.target.value) }),
                            }))
                          }
                        />
                      </label>
                      {farmAutomation.harvestWorkersByWorkPoints && (
                        <small>
                          A equipe calculada não ultrapassará o limite de {definition.maxWorkers} funcionários.
                        </small>
                      )}
                    </>
                  )}
                  {farmAutomation.enabled && farmAutomation.plantingMonths.length === 0 && (
                    <p role="alert">Selecione pelo menos um mês para ativar a automação.</p>
                  )}
                  {farmAutomation.harvestWorkersByEndDate &&
                    farmAutomation.harvestDeadlineMonths.length === 0 && (
                      <p role="alert">Selecione pelo menos um mês como data de término.</p>
                    )}
                  <div className="farm-automation-actions">
                    <button
                      type="submit"
                      disabled={
                        isSaving ||
                        (farmAutomation.enabled && farmAutomation.plantingMonths.length === 0) ||
                        (farmAutomation.harvestWorkersByEndDate &&
                          farmAutomation.harvestDeadlineMonths.length === 0)
                      }
                    >
                      {isSaving
                        ? 'Salvando…'
                        : farmAutomation.enabled
                          ? 'Salvar automatização'
                          : 'Salvar configurações'}
                    </button>
                    {building.farmAutomation.enabled && (
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() =>
                          onSaveFarmAutomation({ ...farmAutomation, enabled: false })
                        }
                      >
                        Desativar automatização
                      </button>
                    )}
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      )}
      {building.status === 'completed' && canLinkToWarehouse(building.type) && (
        <div className="warehouse-link">
          <strong>
            {isWarehouseExtension(building.type) ? 'Armazém vinculado' : 'Armazéns e silos ligados'}
          </strong>
          {isWarehouseExtension(building.type) && (
            <p>O Galpão mantém um único vínculo; os materiais armazenados acompanham esse armazém.</p>
          )}
          {linkedWarehouses.length > 0 ? (
            <ul>
              {linkedWarehouses.map((warehouse) => (
                <li key={warehouse.id}>
                  <span>{warehouse.name}</span>
                  {isOwner && !isWarehouseExtension(building.type) && (
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => onUnlink(warehouse.id)}
                    >
                      Desligar
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p>
              {isWarehouseExtension(building.type)
                ? 'O Galpão ainda não está ligado a um armazém.'
                : 'Esta construção não está ligada a nenhum armazém ou silo.'}
            </p>
          )}
          {isOwner && (
            isLinking ? (
              <button type="button" onClick={onCancelLink}>
                Cancelar: clique em{' '}
                {isWarehouseExtension(building.type) ? 'um armazém' : 'um armazém ou silo'} no mapa…
              </button>
            ) : (
              <button
                type="button"
                data-tutorial-target="warehouse-link-button"
                disabled={isSaving}
                onClick={onStartLink}
              >
                {isWarehouseExtension(building.type)
                  ? 'Trocar armazém vinculado'
                  : 'Ligar a outro armazém ou silo'}
              </button>
            )
          )}
        </div>
      )}
      {(building.status === 'under_construction' ||
        (isFarm && !isWarehouseExtension(building.type)) ||
        isSchool) && (
        <form className="work-settings" onSubmit={submit}>
          {isSchool ? (
            <>
              <label>
                Professores desejados (0 a {maxDesiredWorkers})
                <input
                  type="number"
                  min={0}
                  max={maxDesiredWorkers}
                  step={1}
                  value={desired}
                  disabled={!isOwner || isSaving || building.schoolCycleActive}
                  onChange={(event) => setDesired(event.target.value)}
                />
              </label>
              <label>
                Salário ofertado (C$ por dia de trabalho)
                <input
                  type="number"
                  min={Math.max(MIN_CITY_MINIMUM_WAGE, cityMinimumWage)}
                  max={MAX_WAGE}
                  step={0.01}
                  value={wage}
                  disabled={!isOwner || isSaving}
                  onChange={(event) => setWage(event.target.value)}
                />
              </label>
              <small>Salário mínimo da cidade: {formatMoney(cityMinimumWage)} por dia.</small>
              {building.schoolCycleActive && (
                <small>
                  Durante o ciclo, o número desejado de professores e o tamanho das turmas ficam
                  bloqueados; salário, diária e qualificação mínima dos alunos podem ser alterados.
                </small>
              )}
              <small>Carga horária por dia: 8 horas.</small>
              {isOwner && (
                <>
                  <button
                    type="button"
                    disabled={isSaving || isSimulatingHiring}
                    onClick={() => {
                      setIsSimulatingHiring(true);
                      setHiringSimulationMessage('');
                      void onSimulateHiring({
                        wage: Number(wage),
                        wageByTechnique: false,
                        wagePerTechniqueRate: Number(wagePerTechniqueRate),
                        workHoursPerDay: 8,
                        desiredWorkers: Number(desired),
                        desiredWorkersByWorkPoints: false,
                        desiredWorkPointsPerDay: 0,
                        minimumWorkerTechnique: MIN_WORKER_TECHNIQUE,
                      })
                        .then((hired) => {
                          setHiringSimulationMessage(
                            `Estimativa: ${number.format(hired)} professor(es) contratado(s).`,
                          );
                        })
                        .catch((error: unknown) => {
                          setHiringSimulationMessage(
                            error instanceof Error
                              ? error.message
                              : 'Não foi possível simular a contratação.',
                          );
                        })
                        .finally(() => setIsSimulatingHiring(false));
                    }}
                  >
                    {isSimulatingHiring ? 'Simulando…' : 'Simular contratação de professores'}
                  </button>
                  {hiringSimulationMessage && <small role="status">{hiringSimulationMessage}</small>}
                </>
              )}
            </>
          ) : (
            <>
              {maxWorkPointsMode !== null && building.status === 'completed' && (
                <label className="farm-automation-toggle">
                  <input
                    type="checkbox"
                    checked={maxWorkPointsEnabled}
                    disabled={!isOwner || isSaving}
                    onChange={(event) => setMaxWorkPointsEnabled(event.target.checked)}
                  />
                  Máximo de Work Points
                </label>
              )}
              {maxWorkPointsEnabled ? (
                <small>
                  Meta automática atual: {number.format(building.maxWorkPointsTarget)} Work Points/dia.
                  {maxWorkPointsMode === 'warehouse'
                    ? ' Calculada pelo maior valor entre a demanda do dia mais recente registrado e a média dos últimos 30 dias, com 10% de margem e mínimo de 100.'
                    : ' Calculada conforme os insumos disponíveis e o espaço livre no estoque de saída; sem insumos para um lote ou com estoque cheio, a meta será zero.'}
                </small>
              ) : (
                <>
                  <label className="farm-automation-toggle">
                    <input
                      type="checkbox"
                      checked={desiredByWorkPoints}
                      disabled={!isOwner || isSaving || (cropRule !== undefined && building.farmAutomation.enabled)}
                      onChange={(event) => setDesiredByWorkPoints(event.target.checked)}
                    />
                    Definir funcionários desejados por Work Points?
                  </label>
                  <label>
                    {desiredByWorkPoints
                      ? 'Work Points desejados por dia'
                      : `Funcionários desejados (0 a ${maxDesiredWorkers})`}
                    <input
                      type="number"
                      data-tutorial-target="building-workers-input"
                      min={0}
                      max={desiredByWorkPoints ? 1_000_000_000 : maxDesiredWorkers}
                      step={1}
                      value={desiredByWorkPoints ? desiredWorkPoints : desired}
                      disabled={
                        !isOwner ||
                        isSaving ||
                        (cropRule !== undefined && building.farmAutomation.enabled)
                      }
                      onChange={(event) =>
                        desiredByWorkPoints
                          ? setDesiredWorkPoints(event.target.value)
                          : setDesired(event.target.value)
                      }
                    />
                  </label>
                </>
              )}
              {!maxWorkPointsEnabled && desiredByWorkPoints && (
                <small>
                  Meta estimada atualmente: {number.format(building.desiredWorkers)} funcionário(s).
                  O limite desta construção é {number.format(maxDesiredWorkers)}.
                </small>
              )}
              {cropRule && building.farmAutomation.enabled && (
                <small>A quantidade de funcionários é controlada pelas configurações avançadas durante cada fase.</small>
              )}
              <label className="farm-automation-toggle">
                <input
                  type="checkbox"
                  checked={wageByTechnique}
                  disabled={!isOwner || isSaving}
                  onChange={(event) => setWageByTechnique(event.target.checked)}
                />
                Calcular salário ofertado por ponto de técnica?
              </label>
              <label>
                {wageByTechnique
                  ? 'Salário ofertado (C$ por ponto de técnica)'
                  : 'Salário ofertado (C$ por dia de trabalho)'}
                <input
                  type="number"
                  min={wageByTechnique ? 0 : Math.max(MIN_CITY_MINIMUM_WAGE, cityMinimumWage)}
                  max={wageByTechnique ? MAX_WAGE_PER_TECHNIQUE_RATE : MAX_WAGE}
                  step={0.01}
                  value={wageByTechnique ? wagePerTechniqueRate : wage}
                  disabled={!isOwner || isSaving}
                  onChange={(event) =>
                    wageByTechnique
                      ? setWagePerTechniqueRate(event.target.value)
                      : setWage(event.target.value)
                  }
                />
              </label>
              <small>
                {wageByTechnique
                  ? `Salário efetivo atual: ${formatMoney(building.wage)} por dia; técnica atual ${building.averageWorkerTechnique === null ? 'estimada pela cidade' : number.format(building.averageWorkerTechnique)}.`
                  : `Salário mínimo da cidade: ${formatMoney(cityMinimumWage)} por dia.`}
              </small>
              <label>
                Técnica mínima necessária
                <input
                  type="number"
                  min={MIN_WORKER_TECHNIQUE}
                  max={MAX_WORKER_TECHNIQUE}
                  step={1}
                  value={minimumWorkerTechnique}
                  disabled={!isOwner || isSaving}
                  onChange={(event) => setMinimumWorkerTechnique(event.target.value)}
                />
              </label>
              {isOwner && (
                <>
                  <button
                    type="button"
                    disabled={isSaving || isSimulatingHiring}
                    onClick={() => {
                      setIsSimulatingHiring(true);
                      setHiringSimulationMessage('');
                      void onSimulateHiring({
                        wage: Number(wage),
                        wageByTechnique,
                        wagePerTechniqueRate: Number(wagePerTechniqueRate),
                        workHoursPerDay: Number(hours),
                        desiredWorkers: Number(desired),
                        desiredWorkersByWorkPoints: maxWorkPointsEnabled || desiredByWorkPoints,
                        desiredWorkPointsPerDay: maxWorkPointsEnabled
                          ? building.maxWorkPointsTarget
                          : Number(desiredWorkPoints),
                        minimumWorkerTechnique: Number(minimumWorkerTechnique),
                      })
                        .then((hired) => {
                          setHiringSimulationMessage(
                            `Estimativa: ${number.format(hired)} pessoa(s) empregada(s).`,
                          );
                        })
                        .catch((error: unknown) => {
                          setHiringSimulationMessage(
                            error instanceof Error
                              ? error.message
                              : 'Não foi possível simular a contratação.',
                          );
                        })
                        .finally(() => setIsSimulatingHiring(false));
                    }}
                  >
                    {isSimulatingHiring ? 'Simulando…' : 'Simular contratação'}
                  </button>
                  {hiringSimulationMessage && <small role="status">{hiringSimulationMessage}</small>}
                </>
              )}
              <label>
                Carga horária por dia (horas)
                <input
                  type="number"
                  min={MIN_WORK_HOURS}
                  max={MAX_WORK_HOURS}
                  step={1}
                  value={hours}
                  disabled={!isOwner || isSaving}
                  onChange={(event) => setHours(event.target.value)}
                />
              </label>
            </>
          )}
          {isOwner ? (
            <button
              type="submit"
              data-tutorial-target="building-work-settings-save"
              disabled={isSaving}
            >
              {isSaving ? 'Salvando…' : 'Salvar'}
            </button>
          ) : (
            <small>Somente o dono da construção pode editar.</small>
          )}
          {error && <p role="alert">{error}</p>}
        </form>
      )}
      {definition.kind === 'shop' && (
        <form
          className="work-settings"
          onSubmit={(event) => {
            event.preventDefault();
            onSavePrice(Number(price));
          }}
        >
          <label>
            Preço do {definition.stockProduct?.toLocaleLowerCase('pt-BR') ?? 'produto'} (C$ por {definition.stockProductId === 'milk' ? 'litro' : 'unidade'})
            <input
              type="number"
              min={0.01}
              max={100000}
              step={0.01}
              value={price}
              disabled={!isOwner || isSaving}
              onChange={(event) => setPrice(event.target.value)}
            />
          </label>
          {isOwner && building.status === 'completed' && (
            <div className="shop-price-optimization-options">
              <div
                className="dynamic-pricing-setting"
                onMouseEnter={() => {
                  setIsDynamicPriceTooltipOpen(true);
                  void refreshDynamicPricePreview();
                }}
                onMouseLeave={() => setIsDynamicPriceTooltipOpen(false)}
                onFocus={() => {
                  setIsDynamicPriceTooltipOpen(true);
                  void refreshDynamicPricePreview();
                }}
                onBlur={() => setIsDynamicPriceTooltipOpen(false)}
              >
                <label className="dynamic-pricing-option">
                  <input
                    type="checkbox"
                    checked={building.dynamicPriceEnabled ?? false}
                    disabled={isSaving}
                    onChange={(event) => onSaveDynamicPrice(event.target.checked)}
                  />
                  <span>Preço dinâmico</span>
                </label>
                {isDynamicPriceTooltipOpen && (
                  <span className="dynamic-price-tooltip" role="tooltip" aria-live="polite">
                    {isLoadingDynamicPricePreview
                      ? 'Calculando o próximo preço…'
                      : dynamicPricePreviewError
                        ? dynamicPricePreviewError
                        : dynamicPricePreview?.nextPrice !== null &&
                            dynamicPricePreview?.nextPrice !== undefined
                          ? `Próximo preço estimado: ${formatMoney(dynamicPricePreview.nextPrice)}. Será recalculado às 23:30 do horário do jogo com os dados disponíveis nesse momento.`
                          : dynamicPricePreview?.reason === 'unit_cost_unavailable'
                            ? 'Sem custo estimado em Contábil → Produto; o preço dinâmico não pode ser calculado.'
                            : 'Passe o mouse para calcular o próximo preço.'}
                  </span>
                )}
              </div>
              <div
                className="dynamic-pricing-setting"
                onMouseEnter={() => {
                  setIsAvailabilityPriceTooltipOpen(true);
                  void refreshAvailabilityPricePreview();
                }}
                onMouseLeave={() => setIsAvailabilityPriceTooltipOpen(false)}
                onFocus={() => {
                  setIsAvailabilityPriceTooltipOpen(true);
                  void refreshAvailabilityPricePreview();
                }}
                onBlur={() => setIsAvailabilityPriceTooltipOpen(false)}
              >
                <label className="dynamic-pricing-option">
                  <input
                    type="checkbox"
                    checked={building.dynamicAvailabilityEnabled ?? false}
                    disabled={isSaving}
                    onChange={(event) => onSaveAvailabilityPrice(event.target.checked)}
                  />
                  <span>Maximizar disponibilidade</span>
                </label>
                {isAvailabilityPriceTooltipOpen && (
                  <span
                    className="dynamic-price-tooltip availability-price-tooltip"
                    role="tooltip"
                    aria-live="polite"
                  >
                    {isLoadingAvailabilityPricePreview
                      ? 'Calculando o próximo preço…'
                      : availabilityPricePreviewError
                        ? availabilityPricePreviewError
                        : availabilityPricePreview
                          ? `Próximo preço estimado: ${formatMoney(availabilityPricePreview.nextPrice)}. Será recalculado às 23:30 do horário do jogo com os dados disponíveis nesse momento.`
                          : 'Passe o mouse para calcular o próximo preço.'}
                  </span>
                )}
              </div>
            </div>
          )}
          {isOwner && (
            <>
              <button
                type="button"
                disabled={isSaving || isSimulatingSale}
                onClick={async () => {
                  const requestId = ++saleSimulationRequestId.current;
                  setIsSimulatingSale(true);
                  setSaleSimulationMessage('');
                  try {
                    const result = await onSimulateSale({
                      price: Number(price),
                      wage: Number(wage),
                      wageByTechnique,
                      wagePerTechniqueRate: Number(wagePerTechniqueRate),
                      workHoursPerDay: Number(hours),
                    });
                    if (requestId !== saleSimulationRequestId.current) return;
                    const outcome =
                      result.profitLoss < 0
                        ? 'prejuízo estimado'
                        : result.profitLoss > 0
                          ? 'lucro estimado'
                          : 'resultado equilibrado';
                    setSaleSimulationMessage(
                      `Estimativa: ${number.format(result.unitsSold)} unidade(s) vendida(s); ${outcome}: ${formatMoney(Math.abs(result.profitLoss))}.`,
                    );
                  } catch (error) {
                    if (requestId !== saleSimulationRequestId.current) return;
                    setSaleSimulationMessage(
                      error instanceof Error
                        ? error.message
                        : 'Não foi possível simular as vendas com os dados atuais.',
                    );
                  } finally {
                    if (requestId === saleSimulationRequestId.current) {
                      setIsSimulatingSale(false);
                    }
                  }
                }}
              >
                {isSimulatingSale ? 'Simulando…' : 'Simular venda'}
              </button>
              {saleSimulationMessage && <small role="status">{saleSimulationMessage}</small>}
            </>
          )}
          {isOwner ? (
            <button type="submit" disabled={isSaving}>
              {isSaving ? 'Salvando…' : 'Salvar preço'}
            </button>
          ) : (
            <small>Somente o dono da loja pode editar.</small>
          )}
        </form>
      )}
      {isSchool && (
        <>
          {building.status === 'completed' && (
            <div className="work-settings">
              <button
                type="button"
                disabled={isLoadingSchoolSummary}
                onClick={() => void refreshSchoolSummary()}
              >
                {isLoadingSchoolSummary ? 'Atualizando frequência…' : 'Atualizar frequência'}
              </button>
              {schoolSummaryError && <p role="alert">{schoolSummaryError}</p>}
            </div>
          )}
          <form
            className="work-settings"
            onSubmit={(event) => {
              event.preventDefault();
              onSavePrice(Number(price));
            }}
          >
            <label>
              Custo da Diária (C$ cobrado por aluno)
              <input
                type="number"
                min={0.01}
                max={100000}
                step={0.01}
                value={price}
                disabled={!isOwner || isSaving}
                onChange={(event) => {
                  setPrice(event.target.value);
                  setSchoolEnrollmentSimulation(null);
                }}
              />
            </label>
            {isOwner && (
              <button type="submit" disabled={isSaving}>
                {isSaving ? 'Salvando…' : 'Salvar diária'}
              </button>
            )}
          </form>
          {isOwner && building.status === 'completed' && (
            <div className="work-settings">
              <button
                type="button"
                disabled={isSaving || isSimulatingSchoolEnrollment}
                onClick={() => {
                  setIsSimulatingSchoolEnrollment(true);
                  setSchoolEnrollmentSimulation(null);
                  setSchoolEnrollmentSimulationError('');
                  void onSimulateSchoolEnrollment(building.id, {
                    classSize: Number(schoolClassSize),
                    minimumStudentQualification: Number(schoolMinimumStudentQualification),
                    price: Number(price),
                  })
                    .then(setSchoolEnrollmentSimulation)
                    .catch((simulationError: unknown) => {
                      setSchoolEnrollmentSimulationError(
                        simulationError instanceof Error
                          ? simulationError.message
                          : 'Não foi possível simular o número de alunos.',
                      );
                    })
                    .finally(() => setIsSimulatingSchoolEnrollment(false));
                }}
              >
                {isSimulatingSchoolEnrollment ? 'Simulando alunos…' : 'Simular número de alunos'}
              </button>
              <small>
                A prévia considera os professores atualmente contratados e as escolas com ciclo
                ativo na cidade.
              </small>
              {schoolEnrollmentSimulation && (
                <small role="status">
                  Estimativa: {number.format(schoolEnrollmentSimulation.students)} aluno(s) para{' '}
                  {number.format(schoolEnrollmentSimulation.capacity)} vaga(s)
                  {schoolEnrollmentSimulation.capacity > 0
                    ? ` (${percentNumber.format(
                        (schoolEnrollmentSimulation.students /
                          schoolEnrollmentSimulation.capacity) *
                          100,
                      )}% de ocupação). ${
                        schoolEnrollmentSimulation.students >=
                        schoolEnrollmentSimulation.capacity
                          ? 'As turmas devem lotar.'
                          : 'As turmas não devem lotar.'
                      }`
                    : '. Nenhuma turma tem professor contratado.'}
                </small>
              )}
              {schoolEnrollmentSimulationError && (
                <p role="alert">{schoolEnrollmentSimulationError}</p>
              )}
            </div>
          )}
          <form
            className="work-settings"
            onSubmit={(event) => {
              event.preventDefault();
              onSaveSchoolSettings({
                classSize: Number(schoolClassSize),
                minimumStudentQualification: Number(schoolMinimumStudentQualification),
                minimumTeacherQualification: Number(schoolMinimumTeacherQualification),
              });
            }}
          >
            <label>
              Tamanho das turmas (1 a 80 alunos)
              <input
                type="number"
                min={1}
                max={80}
                step={1}
                value={schoolClassSize}
                disabled={!isOwner || isSaving || building.schoolCycleActive}
                onChange={(event) => {
                  setSchoolClassSize(event.target.value);
                  setSchoolEnrollmentSimulation(null);
                }}
              />
            </label>
            <label>
              Qualificação mínima dos alunos
              <input
                type="number"
                min={0}
                step={0.01}
                value={schoolMinimumStudentQualification}
                disabled={!isOwner || isSaving}
                onChange={(event) => {
                  setSchoolMinimumStudentQualification(event.target.value);
                  setSchoolEnrollmentSimulation(null);
                }}
              />
            </label>
            <label>
              Qualificação mínima necessária para professor
              <input
                type="number"
                min={0}
                step={0.01}
                value={schoolMinimumTeacherQualification}
                disabled={!isOwner || isSaving}
                onChange={(event) => setSchoolMinimumTeacherQualification(event.target.value)}
              />
            </label>
            {isOwner ? (
              <button type="submit" disabled={isSaving}>
                {isSaving ? 'Salvando…' : 'Salvar configurações da escola'}
              </button>
            ) : (
              <small>Somente o dono da construção pode editar.</small>
            )}
            {error && <p role="alert">{error}</p>}
          </form>
          {building.status === 'completed' && (
            <div className="work-settings">
              {isOwner && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => {
                    if (
                      building.schoolCycleActive &&
                      !window.confirm(
                        'Interromper o ciclo apagará o progresso atual das turmas. Deseja continuar?',
                      )
                    ) return;
                    onChangeSchoolCycle(building.schoolCycleActive ? 'stop' : 'start');
                  }}
                >
                  {building.schoolCycleActive
                    ? 'Interromper ciclo de ensino'
                    : 'Iniciar ciclo de ensino'}
                </button>
              )}
              <button type="button" onClick={() => void openSchoolClasses()}>
                Ver turmas
              </button>
            </div>
          )}
        </>
      )}
      {isSchoolClassesOpen && createPortal(
        <div
          className="school-classes-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsSchoolClassesOpen(false);
          }}
        >
          <section
            className="warehouse-panel school-classes-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="school-classes-title"
          >
            <div className="panel-title">
              <div className="eyebrow">ENSINO · {definition.name.toLocaleUpperCase('pt-BR')}</div>
              <h1 id="school-classes-title">Turmas</h1>
              <button
                type="button"
                className="panel-close"
                aria-label="Fechar turmas"
                onClick={() => setIsSchoolClassesOpen(false)}
              >
                ×
              </button>
            </div>
            <p className="warehouse-summary">
              Professor, alunos, meses desde o início, QA já adquirida e tamanho médio da turma durante o ciclo.
            </p>
            {schoolTeacherProfileError && <p role="alert">{schoolTeacherProfileError}</p>}
            {isLoadingSchoolClasses ? (
              <p>Carregando turmas…</p>
            ) : schoolClassesError ? (
              <p role="alert">{schoolClassesError}</p>
            ) : schoolClasses.length === 0 ? (
              <p>
                {building.schoolCycleActive
                  ? 'O ciclo está ativo, mas nenhuma turma foi registrada ainda. O primeiro registro ocorre após o processamento diário matricular alunos com um professor.'
                  : 'Nenhuma turma registrada. Inicie o ciclo de ensino para começar.'}
              </p>
            ) : (
              <div className="school-classes-table-wrap">
                <table className="school-classes-table">
                  <thead>
                    <tr>
                      <th>Turma</th>
                      <th>Professor (QA)</th>
                      <th>Alunos</th>
                      <th title="Meses completos desde que a turma teve professor e aluno pela primeira vez.">
                        Meses decorridos
                      </th>
                      <th>QA média dos alunos</th>
                      <th>QA já adquirida</th>
                      <th>Tamanho médio da turma</th>
                      <th>QA final esperada</th>
                    </tr>
                  </thead>
                  <tbody>
                    {schoolClasses.map((schoolClass) => (
                      <tr key={schoolClass.classNumber}>
                        <th scope="row">{schoolClass.classNumber}</th>
                        <td>
                          {schoolClass.teacherQualification === null ? (
                            'Sem professor'
                          ) : schoolClass.extraordinaryTeacher ? (
                            <>
                              <button
                                type="button"
                                className="accounting-view-button"
                                aria-label={`Ver dados de ${schoolClass.extraordinaryTeacher.name}`}
                                onClick={() => {
                                  const teacher = schoolClass.extraordinaryTeacher;
                                  if (
                                    teacher &&
                                    !openExtraordinaryResidentWindow(teacher, teacher.cityName)
                                  ) {
                                    setSchoolTeacherProfileError(
                                      'Permita pop-ups para abrir os dados do professor.',
                                    );
                                  }
                                }}
                              >
                                {schoolClass.extraordinaryTeacher.name}
                              </button>
                              {' · '}
                              {wellbeingNumber.format(schoolClass.teacherQualification)}
                            </>
                          ) : (
                            wellbeingNumber.format(schoolClass.teacherQualification)
                          )}
                        </td>
                        <td>{number.format(schoolClass.students)}</td>
                        <td>
                          {monthNumber.format(schoolClass.progressMonths)} / {number.format(schoolClass.cycleMonths)}
                        </td>
                        <td>{wellbeingNumber.format(schoolClass.averageStudentQualification)}</td>
                        <td>{wellbeingNumber.format(schoolClass.qaAcquired)}</td>
                        <td>{classSizeNumber.format(schoolClass.averageClassSize)}</td>
                        <td title="QA média atual + QA já adquirida + ganho previsto até o fim do ciclo, mantendo professor, QA média dos alunos e tamanho da turma constantes.">
                          {schoolClass.expectedFinalQualification === null
                            ? '—'
                            : wellbeingNumber.format(schoolClass.expectedFinalQualification)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>,
        document.body,
      )}
      {definition.selectableInputProductIds && (
        <form
          className="work-settings"
          onSubmit={(event) => {
            event.preventDefault();
            if (inputProductId) onSaveInputProduct(inputProductId);
          }}
        >
          <label>
            Matéria-prima do moinho
            <select
              value={inputProductId}
              disabled={!isOwner || isSaving || building.status !== 'completed'}
              onChange={(event) => setInputProductId(event.target.value)}
            >
              {definition.selectableInputProductIds.map((productId) => (
                <option key={productId} value={productId}>
                  {PRODUCTS.find((product) => product.id === productId)?.name ?? productId}
                </option>
              ))}
            </select>
          </label>
          {inputProductId !== building.selectedInputProductId &&
            (building.inputStocks[building.selectedInputProductId ?? ''] ?? 0) > 0 && (
              <small>
                Ao salvar, as{' '}
                {number.format(building.inputStocks[building.selectedInputProductId ?? ''] ?? 0)} unidades
                restantes da matéria-prima atual serão descartadas.
              </small>
            )}
          {isOwner ? (
            <button
              type="submit"
              disabled={
                isSaving ||
                building.status !== 'completed' ||
                inputProductId === building.selectedInputProductId
              }
            >
              {isSaving ? 'Salvando…' : 'Salvar matéria-prima'}
            </button>
          ) : (
            <small>Somente o dono do moinho pode alterar a matéria-prima.</small>
          )}
        </form>
      )}
      {definition.selectableOutputProducts && (
        <form
          className="work-settings"
          data-tutorial-target="building-output-product-section"
          onSubmit={(event) => {
            event.preventDefault();
            if (outputProductId) onSaveOutputProduct(outputProductId);
          }}
        >
          <label>
            Produto produzido
            <select
              data-tutorial-target="building-output-product"
              value={outputProductId}
              disabled={!isOwner || isSaving || building.status !== 'completed'}
              onChange={(event) => {
                const productId = event.target.value;
                setOutputProductId(productId);
                onDraftOutputProduct(productId);
              }}
            >
              {Object.keys(definition.selectableOutputProducts).map((productId) => (
                <option key={productId} value={productId}>
                  {PRODUCTS.find((product) => product.id === productId)?.name ?? productId}
                </option>
              ))}
            </select>
          </label>
          {outputProductId !== building.selectedOutputProductId && building.stock > 0 && (
            <small>
              Ao salvar, as {number.format(building.stock)} unidades em estoque serão descartadas.
            </small>
          )}
          {isOwner ? (
            <button
              type="submit"
              data-tutorial-target="building-output-product-save"
              disabled={
                isSaving ||
                building.status !== 'completed' ||
                outputProductId === building.selectedOutputProductId
              }
            >
              {isSaving ? 'Salvando…' : 'Salvar produto'}
            </button>
          ) : (
            <small>Somente o dono desta construção pode alterar o produto.</small>
          )}
        </form>
      )}
      {isResidence && (
      definition.chargesRent !== false && (
      <form className="work-settings" onSubmit={submitRent}>
        <label>
          Aluguel (C$ por pessoa, cobrado às 00:00)
          <input
            type="number"
            min={MIN_RENT}
            max={maximumRent}
            step={0.01}
            value={rent}
            disabled={!isOwner || isSaving}
            onChange={(event) => {
              rentSimulationRequestId.current += 1;
              setRent(event.target.value);
              setSimulatedResidenceBenefit(null);
              setRentSimulationMessage('');
              setIsSimulatingRent(false);
            }}
          />
        </label>
        {cityPopulation !== null && (
          <small>
            Limite da cidade ({number.format(cityPopulation)} habitantes):{' '}
            {cityPopulation > 6_000
              ? `sem teto populacional (limite geral: ${formatMoney(maximumRent)})`
              : formatMoney(maximumRent)}.
          </small>
        )}
        {cityPopulation !== null && cityPopulation <= 6_000 && (
          <small>
            Aluguéis acima do limite são reduzidos automaticamente quando a população cai de faixa.
          </small>
        )}
        {isOwner && isResidence && building.status === 'completed' && (
          <>
            <button
              type="button"
              disabled={isSaving || isSimulatingRent}
              onClick={async () => {
                const requestId = ++rentSimulationRequestId.current;
                setIsSimulatingRent(true);
                setSimulatedResidenceBenefit(null);
                setRentSimulationMessage('');
                try {
                  const calculation = await onSimulateRent(Number(rent));
                  if (requestId === rentSimulationRequestId.current) {
                    setSimulatedResidenceBenefit(calculation);
                  }
                } catch (error) {
                  if (requestId === rentSimulationRequestId.current) {
                    setRentSimulationMessage(
                      error instanceof Error
                        ? error.message
                        : 'Não foi possível simular o benefício com esse aluguel.',
                    );
                  }
                } finally {
                  if (requestId === rentSimulationRequestId.current) {
                    setIsSimulatingRent(false);
                  }
                }
              }}
            >
              {isSimulatingRent ? 'Simulando…' : 'Simular valor do aluguel'}
            </button>
            {simulatedResidenceBenefit && (
              <small role="status">
                Benefício associado simulado:{' '}
                {benefitNumber.format(simulatedResidenceBenefit.associatedBenefit)}
              </small>
            )}
            {rentSimulationMessage && <small role="alert">{rentSimulationMessage}</small>}
          </>
        )}
        {isOwner ? (
          <button type="submit" disabled={isSaving}>
            {isSaving ? 'Salvando…' : 'Salvar aluguel'}
          </button>
        ) : (
          <small>Somente o dono da residência pode editar.</small>
        )}
        {isResidence && building.status === 'completed' && residenceBenefit && (
          <div
            className="residence-benefit"
            title={[
              `Cb: ${formatMoney(residenceBenefit.monthlyCost)}`,
              `Benefício erro: ${benefitNumber.format(residenceBenefit.errorBenefit)}`,
              `Benefício ideal: ${benefitNumber.format(residenceBenefit.idealBenefit)}`,
              `Apreço da empregabilidade: ${benefitNumber.format(residenceBenefit.employabilityAppeal)}`,
              `Apreço da região: ${benefitNumber.format(residenceBenefit.regionalAppeal)}`,
              `Apreço da construção: ${benefitNumber.format(residenceBenefit.constructionAppeal)}`,
              `Apreço interno: ${benefitNumber.format(residenceBenefit.internalAppeal)}`,
              ...residenceBenefit.productContributions.map(({ productId, contribution }) =>
                `${PRODUCTS.find((product) => product.id === productId)?.name ?? productId}: ${benefitNumber.format(contribution)}`,
              ),
            ].join('\n')}
          >
            <label>
              Benefício associado
              <input
                type="text"
                value={benefitNumber.format(residenceBenefit.associatedBenefit)}
                readOnly
                aria-label="Benefício associado"
              />
            </label>
            <div className="residence-appeals">
              <label>
                Apreço da empregabilidade
                <input
                  type="text"
                  value={benefitNumber.format(residenceBenefit.employabilityAppeal)}
                  readOnly
                  aria-label="Apreço da empregabilidade"
                />
              </label>
              <label>
                Apreço da região
                <input
                  type="text"
                  value={benefitNumber.format(residenceBenefit.regionalAppeal)}
                  readOnly
                  aria-label="Apreço da região"
                />
              </label>
              <label>
                Apreço da construção
                <input
                  type="text"
                  value={benefitNumber.format(residenceBenefit.constructionAppeal)}
                  readOnly
                  aria-label="Apreço da construção"
                />
              </label>
              <label>
                Apreço interno
                <input
                  type="text"
                  value={benefitNumber.format(residenceBenefit.internalAppeal)}
                  readOnly
                  aria-label="Apreço interno"
                />
              </label>
            </div>
          </div>
        )}
        {building.status === 'completed' && error && <p role="alert">{error}</p>}
      </form>
      )
      )}
    </aside>
  );
}
