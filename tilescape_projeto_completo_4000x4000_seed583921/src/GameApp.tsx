import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock3,
  Compass,
  Map as MapIcon,
  Radio,
  Activity,
  Trophy,
} from 'lucide-react';
import CityAssemblyModal from './components/CityAssemblyModal';
import MunicipalLawsPanel, {
  type MunicipalLawsPanelData,
} from './components/MunicipalLawsPanel';
import ConstructionBar, { ConstructionCategory } from './components/ConstructionBar';
import NewPlayerTutorial, {
  getNextHiringNoon,
  getTutorialStepState,
  getTutorialInitialDesiredWorkers,
  getTutorialShopTypeForProduct,
  type NewPlayerTutorialProgress,
} from './components/NewPlayerTutorial';
import AccountingPanel from './components/AccountingPanel';
import RankingPanel from './components/RankingPanel';
import CityZoneEditor from './components/CityZoneEditor';
import ProductCatalog from './components/ProductCatalog';
import ResidencePanel from './components/ResidencePanel';
import MasterPanel, { type OnlinePlayer } from './components/MasterPanel';
import WarehousePanel from './components/WarehousePanel';
import WarehouseTransferPanel from './components/WarehouseTransferPanel';
import ExportImportPanel, {
  type ExportImportMarketData,
} from './components/ExportImportPanel';
import type { MarketPurchaseQuote } from './types/exportImportMarket';
import DemolitionPanel, {
  type DemolitionItem,
  type DemolitionItemId,
} from './components/DemolitionPanel';
import ConsumptionPanel, { type ProductConsumption } from './components/ConsumptionPanel';
import LocalDemandPanel from './components/LocalDemandPanel';
import ShopCompetitionPanel from './components/ShopCompetitionPanel';
import ProductionHistoryPanel, { type ProductionDay } from './components/ProductionHistoryPanel';
import CommerceHistoryPanel, { type CommerceDay } from './components/CommerceHistoryPanel';
import WarehouseLogPanel, { type WarehouseLogDay, type WarehouseLogEvent } from './components/WarehouseLogPanel';
import PerformanceLogPanel from './components/PerformanceLogPanel';
import BuildingSummaryPanel from './components/BuildingSummaryPanel';
import {
  DEFAULT_WAREHOUSE_AUTOMATION_SETTINGS,
  type WarehouseAutomationSettings,
  type WarehouseDemand,
  type WarehouseProductSetting,
} from './types/warehouse';
import { GameMap } from './game/GameMap';
import type { BasketType } from './types/commerce';
import type { ResidenceResidentDetails } from './types/resident-qualification';
import { getAccessToken } from './auth/authClient';
import type { LocalDemandSummary } from './types/localDemand';
import type {
  ResidenceProductWellbeingContribution,
  ResidenceWellbeingBreakdown,
} from './types/wellbeing';
import { connectToWorld, WorldSnapshot } from './game/worldClient';
import {
  ASSEMBLY_SIZE,
  CityAssembly,
  CityPlacementError,
  CityZoneBounds,
  CityZoneType,
  getCityAtPosition,
  getCityZoneOverlay,
  getCityZonePlacementError,
  MAX_CITY_ZONES,
  MUNICIPAL_AREA_SIZE,
} from './types/city';
import {
  DEFAULT_SHOP_PRICE,
  type ShopCompetitionSummary,
  type ShopSalesSimulation,
} from './types/commerce';
import { LINK_RADIUS } from './types/logistics';
import type { ImportExportTariffs } from './types/exportImportMarket';
import {
  type AccountingBuildingPosition,
  type AccountingPeriodDays,
  type AccountingWeekOffset,
  type AccountingSummary,
} from './types/accounting';
import type {
  LeaderboardPeriodDays,
  LeaderboardSummary,
} from './types/leaderboard';
import type { FarmAutomationSettings } from './types/farming';
import {
  MAX_WAGE,
  MAX_WORK_HOURS,
  MIN_WORK_HOURS,
  DEFAULT_RENT,
  DEFAULT_WAGE,
  DEFAULT_WAGE_PER_TECHNIQUE_RATE,
  DEFAULT_WORK_HOURS,
  RESIDENCES,
  SHOP_TYPES,
  getRequiredConstructionWorkPoints,
  getSelectedOutputProductId,
  getConstructionMenuDefinitions,
  getResidentialBuildingName,
  isStorageBuilding,
  isWarehouseExtension,
  KIND_CATEGORY,
  ResidentialBuilding,
  isResidentialBuildingSummary,
  ResidencePlacementError,
  ResidenceType,
  WorldBuilding,
} from './types/residence';
import type { RoadPlacementError, RoadPosition, RoadTile } from './types/road';
import { TileInfo } from './types/map';
import { formatMoney, RESET_BALANCE, STARTING_BALANCE } from './types/wallet';
import { hasRoadConnectedToAssembly } from './types/road';
import type {
  StockCapacityKey,
  StockCapacityUpgradeQuote,
} from './types/stockCapacity';
import { PRODUCTS } from './types/product';
import type {
  DatabaseQueryTrafficSnapshot,
  PerformanceLogRecord,
} from './types/performanceLog';
import type { WebSocketTrafficSnapshot } from './types/websocketTraffic';
import type { ResidenceBenefitCalculation } from './types/residence-relocation';
import type {
  SchoolClassSummary,
  SchoolEnrollmentSimulation,
  SchoolEnrollmentSimulationSettings,
  SchoolSummary,
} from './types/schools';
import { clearLegacyCommerceDiagnostics } from './utils/commerceDiagnosticsStorage';
import { applyEntityDelta, applyWorldBuildingDelta } from './types/worldSync';
import { createMapGenerator } from './utils/mapGenerator';
import type {
  MunicipalGovernance,
  MunicipalResidentDetails,
} from './types/municipality';
import type { MunicipalLaws } from './types/municipalLaws';
import { DEFAULT_TILE_LIST } from './utils/tileAssets';
import { findTutorialPlacementPosition } from './utils/tutorialPlacement';
import { WORLD_CONFIG } from './utils/worldConfig';

const SPAWN = { x: 2000, y: 2000 };
const BASE_TILE_SIZE = 24;
const DEMOLITION_DRAWER_WIDTH = 320;
const TUTORIAL_PROGRESS_VERSION = 'v2';
const generator = createMapGenerator(WORLD_CONFIG, DEFAULT_TILE_LIST);
const LAND_TILE_IDS = new Set(
  DEFAULT_TILE_LIST.filter((tile) => tile.category === 'land').map((tile) => tile.id),
);
const formatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: 'long',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  timeZone: 'UTC',
});
const CATEGORY_LABELS: Record<ConstructionCategory, string> = {
  artesanais: 'Construções Artesanais',
  comerciais: 'Comerciais',
  fazendas: 'Fazendas',
  residencias: 'Residências',
  recursos: 'Recursos',
  industrias: 'Indústrias',
  prefeitura: 'Prefeitura',
};
const TUTORIAL_PLACEMENT_TYPE_BY_STEP: Partial<Record<number, ResidenceType>> = {
  7: 'warehouse',
  10: 'house_poor1',
  12: 'chacara',
  13: 'chacara',
  15: 'casa_rural',
  16: 'casa_rural',
};
const getTutorialPlacementTypeByStep = (
  stepIndex: number,
  progress: NewPlayerTutorialProgress,
): ResidenceType | null =>
  stepIndex === 19
    ? progress.tutorialShopType
    : TUTORIAL_PLACEMENT_TYPE_BY_STEP[stepIndex] ?? null;
type TutorialCameraRecord = {
  stepIndex: number;
  stageId: string;
  x: number;
  y: number;
  zoom: number;
};
type TutorialProgressRecord = {
  status: 'in-progress' | 'paused' | 'dismissed' | 'completed';
  stepIndex: number;
  deferredWorkforceExplanationAt: string | null;
  camera: TutorialCameraRecord | null;
  dismissedStageId: string | null;
  dismissedStageComplete: boolean;
  autoOpenAt: string | null;
};

function getTutorialProgressKey(email: string): string {
  return `valdora:new-player-tutorial:${TUTORIAL_PROGRESS_VERSION}:${email.trim().toLocaleLowerCase('en-US')}`;
}

function readTutorialProgress(key: string): TutorialProgressRecord | null {
  try {
    let stored = window.localStorage.getItem(key);
    let migratedFromPreviousVersion = false;
    if (!stored) {
      stored = window.localStorage.getItem(
        key.replace(`:${TUTORIAL_PROGRESS_VERSION}:`, ':v1:'),
      );
      migratedFromPreviousVersion = stored !== null;
    }
    if (!stored) return null;
    const parsed: unknown = JSON.parse(stored);
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      !('status' in parsed) ||
      !['in-progress', 'paused', 'dismissed', 'completed'].includes(String(parsed.status)) ||
      !('stepIndex' in parsed) ||
      !Number.isInteger(parsed.stepIndex) ||
      Number(parsed.stepIndex) < 0
    ) {
      return null;
    }
    let deferredWorkforceExplanationAt: string | null = null;
    if ('deferredWorkforceExplanationAt' in parsed) {
      if (typeof parsed.deferredWorkforceExplanationAt === 'string') {
        const deferredTime = Date.parse(parsed.deferredWorkforceExplanationAt);
        if (!Number.isFinite(deferredTime)) return null;
        deferredWorkforceExplanationAt = new Date(deferredTime).toISOString();
      } else if (parsed.deferredWorkforceExplanationAt !== null) {
        return null;
      }
    }

    let camera: TutorialCameraRecord | null = null;
    if ('camera' in parsed && parsed.camera !== null) {
      const savedCamera = parsed.camera;
      if (
        typeof savedCamera !== 'object' ||
        savedCamera === null ||
        !('stepIndex' in savedCamera) ||
        !Number.isInteger(savedCamera.stepIndex) ||
        Number(savedCamera.stepIndex) < 0 ||
        !('stageId' in savedCamera) ||
        typeof savedCamera.stageId !== 'string' ||
        !savedCamera.stageId ||
        !('x' in savedCamera) ||
        typeof savedCamera.x !== 'number' ||
        !Number.isFinite(savedCamera.x) ||
        !('y' in savedCamera) ||
        typeof savedCamera.y !== 'number' ||
        !Number.isFinite(savedCamera.y) ||
        !('zoom' in savedCamera) ||
        typeof savedCamera.zoom !== 'number' ||
        !Number.isFinite(savedCamera.zoom) ||
        savedCamera.zoom <= 0
      ) {
        return null;
      }
      camera = {
        stepIndex: Number(savedCamera.stepIndex),
        stageId: savedCamera.stageId,
        x: savedCamera.x,
        y: savedCamera.y,
        zoom: savedCamera.zoom,
      };
    }
    let dismissedStageId: string | null = null;
    if ('dismissedStageId' in parsed) {
      if (typeof parsed.dismissedStageId === 'string') {
        dismissedStageId = parsed.dismissedStageId;
      } else if (parsed.dismissedStageId !== null) {
        return null;
      }
    }
    const dismissedStageComplete =
      'dismissedStageComplete' in parsed
        ? parsed.dismissedStageComplete
        : false;
    if (typeof dismissedStageComplete !== 'boolean') return null;
    let autoOpenAt: string | null = null;
    if ('autoOpenAt' in parsed) {
      if (typeof parsed.autoOpenAt === 'string') {
        const autoOpenTime = Date.parse(parsed.autoOpenAt);
        if (!Number.isFinite(autoOpenTime)) return null;
        autoOpenAt = new Date(autoOpenTime).toISOString();
      } else if (parsed.autoOpenAt !== null) {
        return null;
      }
    }
    const progress = {
      status: parsed.status as TutorialProgressRecord['status'],
      stepIndex:
        Number(parsed.stepIndex) > 1 && migratedFromPreviousVersion
          ? Number(parsed.stepIndex) + 3
          : Number(parsed.stepIndex),
      deferredWorkforceExplanationAt,
      camera,
      dismissedStageId,
      dismissedStageComplete,
      autoOpenAt,
    };
    if (migratedFromPreviousVersion) {
      try {
        window.localStorage.setItem(key, JSON.stringify(progress));
      } catch (error) {
        console.error('Não foi possível migrar o progresso do tutorial:', error);
      }
    }
    return progress;
  } catch (error) {
    console.error('Não foi possível carregar o progresso do tutorial:', error);
    return null;
  }
}

function getTutorialCameraForStage(
  progress: TutorialProgressRecord | null,
  stepIndex: number,
  stageId: string,
): { x: number; y: number; zoom: number } | null {
  const camera = progress?.camera;
  if (
    !camera ||
    camera.stepIndex !== stepIndex ||
    camera.stageId !== stageId
  ) {
    return null;
  }
  return { x: camera.x, y: camera.y, zoom: camera.zoom };
}

interface WarehouseTransferFlow {
  sourceId: string;
  productId: string;
  destination: ResidentialBuilding | null;
  quote: {
    maxQuantity: number;
    workPoints: number;
    destinationStock: number;
    destinationCapacity: number | null;
  } | null;
  isLoadingQuote: boolean;
  isSubmitting: boolean;
  error: string;
}

type PlayerPreferredCity = Pick<CityAssembly, 'id' | 'name' | 'centerX' | 'centerY'>;

interface GameAppProps {
  user: {
    email: string;
    name: string;
    isMaster: boolean;
  };
  onSignOut: () => Promise<void>;
  signOutError: string;
}

function isCityErrorResponse(body: unknown): body is { error: string; [key: string]: unknown } {
  return (
    typeof body === 'object' &&
    body !== null &&
    !Array.isArray(body) &&
    'error' in body &&
    typeof body.error === 'string'
  );
}

let activeMunicipalityContext: string | null = null;

function getActiveMunicipalityStorageKey(email: string): string {
  return `valdora-active-municipality:${email.trim().toLowerCase()}`;
}

async function cityRequest<T>(
  path: string,
  init?: RequestInit,
  useActiveMunicipality = true,
): Promise<T> {
  const token = await getAccessToken();
  const headers = new Headers(init?.headers);
  headers.set('authorization', `Bearer ${token}`);
  if (useActiveMunicipality && activeMunicipalityContext) {
    headers.set('x-active-municipality', activeMunicipalityContext);
  }
  if (init?.body) headers.set('content-type', 'application/json');

  const response = await fetch(path, { ...init, headers });
  if (!response.ok) {
    let error = path.startsWith('/api/rankings')
      ? 'Não foi possível carregar o ranking do mundo.'
      : 'Não foi possível concluir a operação da cidade.';
    let errorCode = '';
    try {
      const body: unknown = await response.json();
      if (isCityErrorResponse(body)) {
        errorCode = body.error;
        if (body.error === 'map_bounds') {
          error = path.startsWith('/api/residential-buildings')
            ? 'A residência precisa caber inteira dentro do mapa.'
            : 'A área municipal precisa caber inteira dentro do mapa.';
        } else if (body.error === 'water') {
          error = 'A construção só pode ser colocada em terra.';
        } else if (body.error === 'not_on_water') {
          error = 'O Pesqueiro precisa ter pelo menos um tile sobre a água.';
        } else if (body.error === 'not_adjacent_to_water') {
          error = 'A Coleta de Sal precisa ficar ao lado de um tile de água.';
        } else if (body.error === 'building_overlap') {
          error = 'Esse local já está ocupado por outra construção.';
        } else if (body.error === 'municipal_area_overlap') {
          error = 'A área municipal sobrepõe outra cidade.';
        } else if (body.error === 'outside_municipality') {
          error = path.startsWith('/api/residential-buildings')
            ? 'A residência precisa ficar dentro da área municipal.'
            : 'A estrada só pode ser construída dentro de uma área municipal.';
        } else if (body.error === 'wrong_municipality') {
          error = 'A conta da prefeitura só pode construir dentro da própria cidade.';
        } else if (body.error === 'mayor_required') {
          error = 'Seu mandato como prefeito nesta cidade não está ativo.';
        } else if (body.error === 'candidate_patrimony_required') {
          error = 'Para se candidatar, mantenha pelo menos 25% do seu patrimônio nesta cidade.';
        } else if (body.error === 'voter_patrimony_required') {
          error = 'Para votar, mantenha pelo menos 10% do seu patrimônio nesta cidade.';
        } else if (body.error === 'candidacy_closed') {
          error = 'O período de candidaturas está encerrado.';
        } else if (body.error === 'voting_closed') {
          error = 'O período de votação está encerrado.';
        } else if (body.error === 'already_a_candidate') {
          error = 'Você já se candidatou neste mandato.';
        } else if (body.error === 'already_voted') {
          error = 'Você já votou nesta eleição.';
        } else if (body.error === 'path_too_long') {
          error = 'O trajeto pode ter no máximo 600 tiles. Faça estradas menores.';
        } else if (body.error === 'not_connected_to_city') {
          error = 'A estrada precisa se conectar à Assembleia ou a uma estrada ligada a ela.';
        } else if (body.error === 'invalid_road') {
          error = 'O trajeto enviado não é válido.';
        } else if (body.error === 'master_required') {
          error = 'Somente a conta master pode gerenciar estruturas da prefeitura.';
        } else if (body.error === 'master_cannot_reset_account') {
          error = 'A conta Master deve usar a opção de resetar o servidor.';
        } else if (body.error === 'reset_confirmation_required') {
          error = 'Confirme o reset antes de continuar.';
        } else if (body.error === 'server_reset_unavailable') {
          error = 'Não foi possível resetar o servidor. Nenhum dado foi alterado.';
        } else if (body.error === 'account_reset_unavailable') {
          error = 'Não foi possível resetar sua conta. Nenhum dado foi alterado.';
        } else if (body.error === 'residents_need_housing') {
          error = 'Sua conta possui residências ocupadas. Libere vagas em outras casas para realocar os moradores antes de resetar.';
        } else if (body.error === 'residence_occupied') {
          error = 'Não há vagas suficientes em outras residências da cidade para realocar os moradores.';
        } else if (body.error === 'city_population_remains') {
          error = 'A cidade ainda tem moradores. Ela só pode ser removida quando estiver vazia.';
        } else if (body.error === 'city_residents_unavailable') {
          error = 'Não foi possível carregar os moradores da cidade.';
        } else if (body.error === 'reset_applied_sync_failed') {
          error = 'O reset foi aplicado, mas a atualização do mundo falhou. Recarregue a página.';
        } else if (body.error === 'city_not_owned') {
          error = 'Você só pode demolir construções que criou.';
        } else if (body.error === 'city_not_found') {
          error = 'Essa cidade não existe mais.';
        } else if (body.error === 'invalid_city') {
          error = 'Essa cidade é inválida.';
        } else if (body.error === 'invalid_minimum_wage') {
          error = 'O salário mínimo deve ficar entre C$ 1 e C$ 100.000, com até 2 casas decimais.';
        } else if (body.error === 'invalid_municipal_laws') {
          error = 'Confira os valores das leis e mantenha os limites alimentares na demanda-base ou acima dela.';
        } else if (body.error === 'municipal_laws_unavailable') {
          error = 'Não foi possível carregar as leis municipais.';
        } else if (body.error === 'municipal_laws_save_unavailable') {
          error = 'Não foi possível salvar as leis municipais.';
        } else if (body.error === 'minimum_wage_update_unavailable') {
          error = 'Não foi possível atualizar o salário mínimo da cidade.';
        } else if (body.error === 'wage_below_minimum') {
          error = 'O salário ofertado não pode ser menor que o salário mínimo da cidade.';
        } else if (body.error === 'school_cycle_active') {
          error = 'Interrompa o ciclo escolar para alterar o tamanho das turmas ou o número desejado de professores.';
        } else if (body.error === 'invalid_zones') {
          error = 'As regiões enviadas são inválidas.';
        } else if (body.error === 'zone_outside_municipality') {
          error = 'As regiões precisam ficar dentro da área municipal.';
        } else if (body.error === 'zone_overlap') {
          error = 'Áreas urbanas e rurais não podem se sobrepor.';
        } else if (body.error === 'road_not_owned') {
          error = 'Você só pode demolir estradas que construiu.';
        } else if (body.error === 'road_not_found') {
          error = 'Essa estrada não existe mais.';
        } else if (body.error === 'residence_not_owned') {
          error = 'Essa residência não pertence a você.';
        } else if (body.error === 'residence_not_found') {
          error = 'Essa residência não existe mais.';
        } else if (body.error === 'warehouse_has_extension') {
          error = 'Transfira o Galpão para outro armazém antes de demolir este armazém.';
        } else if (body.error === 'city_has_linked_warehouse_extension') {
          error = 'A cidade contém um armazém ou Galpão ligado a uma construção fora dela. Troque o vínculo antes de removê-la.';
        } else if (body.error === 'stock_upgrade_price_unavailable') {
          error = 'Não há preços de Madeira, Pedra, Ferro ou Aço nos armazéns para calcular o custo do upgrade.';
        } else if (body.error === 'stock_upgrade_level_limit') {
          error = 'O estoque só pode variar entre os níveis 1 e 4.';
        } else if (body.error === 'stock_downgrade_requires_emptying') {
          error = 'Reduza o estoque armazenado até caber na capacidade do nível inferior.';
        } else if (body.error === 'insufficient_funds') {
          error = 'Saldo insuficiente para realizar o upgrade do estoque.';
        } else if (body.error === 'insufficient_road_funds') {
          error = 'Saldo insuficiente para construir esse trajeto de estrada.';
        } else if (body.error === 'road_cost_exceeds_limit') {
          error = 'O custo desse trajeto excede o limite monetário permitido.';
        } else if (body.error === 'city_tile_limit') {
          error = 'Você atingiu o limite de 15.000 tiles próprios nesta cidade.';
        } else if (body.error === 'world_tile_limit') {
          error = 'Você atingiu o limite de 850.000 tiles próprios no mundo.';
        } else if (body.error === 'building_not_completed') {
          error = 'Só é possível alterar o nível de estoque de uma construção concluída.';
        } else if (body.error === 'stock_upgrade_unavailable') {
          error = 'Não foi possível consultar ou atualizar o nível do estoque.';
        } else if (body.error === 'outside_urban_zone') {
          error = 'Cada tile da construção precisa estar coberto por uma ou mais áreas urbanas.';
        } else if (body.error === 'outside_rural_zone') {
          error = 'Cada tile da construção precisa estar coberto por uma ou mais áreas rurais.';
        } else if (body.error === 'residence_outside_municipality') {
          error = 'A construção precisa ficar dentro da área municipal.';
        } else if (body.error === 'not_adjacent_to_road') {
          error = 'A construção precisa ficar ao lado de uma estrada.';
        } else if (body.error === 'road_overlap') {
          error = 'A construção não pode ocupar o espaço de uma estrada.';
        } else if (body.error === 'invalid_residence') {
          error = 'A construção ou o local escolhido é inválido.';
        } else if (body.error === 'insufficient_materials') {
          error = `Estoque próximo insuficiente de Madeira, Pedra, Ferro e/ou Aço. Os materiais devem estar em armazéns concluídos a até ${LINK_RADIUS} tiles da construção.`;
        } else if (body.error === 'warehouse_required') {
          error = `O Galpão precisa ficar a até ${LINK_RADIUS} tiles de um armazém próprio concluído.`;
        } else if (body.error === 'export_import_stock_reserved') {
          error = 'Cancele ou venda as ofertas que reservam o estoque antes de mover ou demolir este depósito.';
        } else if (body.error === 'export_import_center_has_open_offers') {
          error = 'Cancele ou venda as ofertas abertas antes de mover este Centro.';
        } else if (body.error === 'export_import_center_limit') {
          error = 'Você já possui um Centro de Exportação e Importação nesta cidade.';
        } else if (body.error === 'export_import_stock_insufficient') {
          error = 'Não há estoque vendável suficiente nos depósitos desta cidade; o mínimo desejável é preservado.';
        } else if (body.error === 'invalid_export_import_offer') {
          error = 'Informe um produto, uma quantidade inteira disponível e um preço válido, de C$ 0,01 a C$ 1.000.000.';
        } else if (body.error === 'invalid_export_import_buy_offer') {
          error = 'Informe produto, quantidade, preço máximo com impostos e limite válido de Work Points por unidade.';
        } else if (body.error === 'invalid_export_import_buy_offer_fulfillment') {
          error = 'Informe uma quantidade e um preço por unidade válidos para atender a ordem.';
        } else if (body.error === 'export_import_buy_offer_limit') {
          error = 'Este Centro já possui quatro ofertas de compra abertas.';
        } else if (body.error === 'export_import_buy_offer_price_limit') {
          error = 'O preço total, incluindo a tarifa de importação atual, ultrapassa o limite da oferta.';
        } else if (body.error === 'export_import_buy_offer_work_points_limit') {
          error = 'O transporte do comprador ultrapassa o limite de Work Points por unidade desta oferta.';
        } else if (
          body.error === 'export_import_buy_offer_not_found' ||
          body.error === 'export_import_buy_offer_not_open'
        ) {
          error = 'Esta oferta de compra não está mais disponível.';
        } else if (body.error === 'export_import_offer_not_open') {
          error = 'Esta oferta não está mais disponível.';
        } else if (body.error === 'export_import_quantity_exceeded') {
          error = 'A quantidade solicitada excede o que resta na oferta.';
        } else if (body.error === 'export_import_self_trade') {
          error = 'Você só pode comprar sua própria oferta usando um Centro de outra cidade.';
        } else if (body.error === 'export_import_destination_capacity') {
          error = 'Nenhum depósito concluído da cidade tem espaço para receber toda a compra.';
        } else if (body.error === 'export_import_work_points_insufficient') {
          error = 'O Centro vendedor ou comprador não tem Work Points disponíveis suficientes hoje.';
        } else if (body.error === 'export_import_reserved_stock_unavailable') {
          error = 'O estoque reservado mudou ou se deteriorou; atualize o mercado e tente novamente.';
        } else if (body.error === 'export_import_sellable_stock_unavailable') {
          error = 'Não há estoque vendável suficiente na cidade do Centro para atender esta oferta.';
        } else if (body.error === 'invalid_import_export_tariffs') {
          error = 'As tarifas por produto devem ficar entre 0% e 30%.';
        } else if (
          body.error === 'import_export_tariffs_unavailable' ||
          body.error === 'export_import_market_unavailable' ||
          body.error === 'export_import_offer_unavailable' ||
          body.error === 'export_import_purchase_unavailable' ||
          body.error === 'export_import_buy_offer_unavailable'
        ) {
          error = 'Não foi possível concluir a operação de comércio internacional. Tente novamente.';
        } else if (body.error === 'invalid_work_settings') {
          error = `Informe funcionários desejados (até o máximo da construção), salário (C$ 0 a C$ ${MAX_WAGE.toLocaleString('pt-BR')}, com até 2 casas decimais) e carga horária de ${MIN_WORK_HOURS} a ${MAX_WORK_HOURS} horas.`;
        } else if (body.error === 'harvest_in_progress') {
          error = 'A colheita está em andamento; só é possível plantar de novo ao terminar.';
        } else if (body.error === 'cannot_plant') {
          error = 'Somente fazendas agrícolas concluídas podem plantar.';
        } else if (body.error === 'invalid_farm_automation') {
          error = 'Confira os meses selecionados e mantenha os funcionários entre zero e o limite da fazenda.';
        } else if (body.error === 'invalid_warehouse_link') {
          error = 'Essa construção não pode ser ligada a esse destino.';
        } else if (body.error === 'warehouse_out_of_range') {
          error = `O armazém precisa estar a até ${LINK_RADIUS} tiles da construção.`;
        } else if (body.error === 'warehouse_not_owned') {
          error = 'Você só pode ligar a armazéns que construiu.';
        } else if (body.error === 'invalid_price') {
          error = 'O preço deve ser de C$ 0,01 a C$ 100.000, com até 2 casas decimais.';
        } else if (body.error === 'dynamic_price_unit_cost_unavailable') {
          error = 'Para ativar o preço dinâmico, é necessário ter um custo estimado para o produto em Contábil → Produto.';
        } else if (body.error === 'invalid_dynamic_price_setting') {
          error = 'As opções de otimização de preço só estão disponíveis para lojas.';
        } else if (body.error === 'invalid_sale_simulation_settings') {
          error = 'Informe um preço, salário e carga horária válidos para simular as vendas.';
        } else if (body.error === 'shop_not_owned') {
          error = 'Você só pode simular as vendas de lojas que possui.';
        } else if (body.error === 'shop_not_found') {
          error = 'Essa loja não existe mais.';
        } else if (body.error === 'not_a_completed_shop') {
          error = 'A simulação só está disponível para lojas concluídas.';
        } else if (body.error === 'sale_simulation_unavailable') {
          error = 'Não foi possível carregar os dados atuais para a simulação de vendas.';
        } else if (body.error === 'invalid_rent') {
          error = 'Informe um aluguel válido, com até 2 casas decimais.';
        } else if (body.error === 'rent_exceeds_city_limit') {
          error = 'O aluguel ultrapassa o limite permitido para essa cidade.';
        } else if (body.error === 'rent_increase_step_limit') {
          error = 'Quando o aluguel atual está na média ou acima dela, aumentos podem no máximo dobrar o valor por alteração.';
        } else if (body.error === 'invalid_warehouse_setting') {
          error = 'Informe estoques desejáveis inteiros (0 a 1.000.000), valor entre C$ 0 e C$ 1.000.000 com até 2 casas decimais e o tipo venda/compra.';
        } else if (body.error === 'not_a_warehouse') {
          error = 'Essa construção não é um armazém concluído.';
        } else if (body.error === 'invalid_transfer_request') {
          error = 'Os dados da transferência são inválidos.';
        } else if (body.error === 'transfer_building_not_found') {
          error = 'A construção de origem ou destino não existe mais.';
        } else if (body.error === 'transfer_building_not_owned') {
          error = 'A origem e o destino da transferência precisam pertencer a você.';
        } else if (body.error === 'transfer_source_not_warehouse') {
          error = 'A construção de origem precisa ser um armazém concluído.';
        } else if (body.error === 'transfer_destination_not_completed') {
          error = 'A construção de destino precisa estar concluída.';
        } else if (body.error === 'transfer_source_inactive') {
          error = 'O armazém de origem está desativado.';
        } else if (body.error === 'transfer_destination_inactive') {
          error = 'A construção de destino está desativada.';
        } else if (body.error === 'transfer_out_of_range') {
          error = `O destino precisa estar a até ${LINK_RADIUS} tiles do armazém.`;
        } else if (body.error === 'transfer_product_not_storable') {
          error = 'Essa construção não armazena esse produto.';
        } else if (body.error === 'transfer_limit_exceeded') {
          error = 'O limite mudou. Confira o estoque, o espaço e os Work Points disponíveis.';
        } else if (body.error === 'transfer_destination_full') {
          error = 'Não há espaço suficiente no estoque do destino.';
        } else if (body.error === 'transfer_stock_changed') {
          error = 'O estoque de origem mudou antes da transferência.';
        } else if (body.error === 'transfer_unavailable') {
          if (
            typeof body.reason === 'string' ||
            typeof body.failureStage === 'string' ||
            typeof body.failureReference === 'string'
          ) {
            const failureReasons: Record<string, string> = {
              concurrent_change: 'Outra operação alterou os dados ao mesmo tempo; atualize os estoques e tente novamente.',
              database_constraint: 'O banco de dados recusou uma gravação por uma regra de integridade.',
              database_unavailable: 'O banco de dados ficou indisponível durante a operação.',
              unexpected_failure: 'Ocorreu uma falha inesperada no servidor.',
            };
            const failureStages: Record<string, string> = {
              connecting_to_database: 'conectar ao banco de dados',
              beginning_transaction: 'iniciar a operação',
              acquiring_world_lock: 'reservar o estado do mundo',
              rechecking_transfer_limits: 'validar novamente os limites',
              removing_product_from_source: 'retirar o produto da origem',
              adding_product_to_destination: 'adicionar o produto ao destino',
              recording_transfer_history: 'registrar o histórico da transferência',
              registering_transport_work_points: 'registrar o custo de transporte',
              committing_transaction: 'confirmar as alterações',
            };
            const reason =
              typeof body.reason === 'string'
                ? failureReasons[body.reason] ?? failureReasons.unexpected_failure
                : failureReasons.unexpected_failure;
            const stage =
              typeof body.failureStage === 'string'
                ? failureStages[body.failureStage] ?? 'uma etapa não identificada'
                : 'uma etapa não identificada';
            const reference =
              typeof body.failureReference === 'string' ? body.failureReference : null;
            error = `${reason} Etapa: ${stage}.${reference ? ` Código de diagnóstico: ${reference}.` : ''}`;
          } else {
            error = 'Não foi possível processar a transferência agora. Tente novamente.';
          }
        } else if (body.error === 'building_already_complete') {
          error = 'Essa construção já foi concluída.';
        } else if (body.error === 'building_not_found') {
          error = 'Essa construção não existe mais.';
        }
      }
    } catch (parseError) {
      console.error('Não foi possível ler a resposta da cidade:', parseError);
    }
    throw new CityRequestError(error, errorCode);
  }
  return (await response.json()) as T;
}

async function loadMunicipalLaws(cityId: string): Promise<MunicipalLawsPanelData> {
  return cityRequest<MunicipalLawsPanelData>(`/api/cities/${cityId}/laws`);
}

async function saveMunicipalLaws(
  cityId: string,
  laws: MunicipalLaws,
): Promise<MunicipalLawsPanelData> {
  return cityRequest<MunicipalLawsPanelData>(`/api/cities/${cityId}/laws`, {
    method: 'PUT',
    body: JSON.stringify({ laws }),
  });
}

async function loadImportExportTariffs(cityId: string): Promise<ImportExportTariffs> {
  const result = await cityRequest<{ tariffs: ImportExportTariffs }>(
    `/api/cities/${cityId}/import-export-tariffs`,
  );
  return result.tariffs;
}

async function saveImportExportTariffs(
  cityId: string,
  tariffs: ImportExportTariffs,
): Promise<ImportExportTariffs> {
  const result = await cityRequest<{ tariffs: ImportExportTariffs }>(
    `/api/cities/${cityId}/import-export-tariffs`,
    { method: 'PUT', body: JSON.stringify({ tariffs }) },
  );
  return result.tariffs;
}

async function submitMunicipalLawVote(
  cityId: string,
  position: 'favor' | 'oppose',
): Promise<MunicipalLawsPanelData> {
  await cityRequest<{ voted: boolean }>(`/api/cities/${cityId}/law-vote`, {
    method: 'POST',
    body: JSON.stringify({ position }),
  });
  return cityRequest<MunicipalLawsPanelData>(`/api/cities/${cityId}/laws`);
}

async function loadResidenceWellbeingBreakdown(
  buildingId: string,
): Promise<ResidenceWellbeingBreakdown | null> {
  const result = await cityRequest<{
    wellbeingBreakdown: ResidenceWellbeingBreakdown | null;
  }>(`/api/residential-buildings/${buildingId}/consumption`);
  return result.wellbeingBreakdown;
}

class CityRequestError extends Error {
  constructor(message: string, readonly code: string) {
    super(message);
    this.name = 'CityRequestError';
  }
}

interface OwnedRoadCitySummary {
  cityId: string;
  count: number;
  firstRoad: RoadPosition;
}

function useWorldClock(snapshot: WorldSnapshot | null) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);
  if (!snapshot) return null;
  const elapsed = Math.max(0, now - Date.parse(snapshot.serverTime));
  return new Date(Date.parse(snapshot.worldTime) + elapsed * snapshot.timeScale);
}

export default function GameApp({ user, onSignOut, signOutError }: GameAppProps) {
  const tutorialProgressKey = getTutorialProgressKey(user.email);
  const [savedTutorialProgress, setSavedTutorialProgress] =
    useState<TutorialProgressRecord | null>(() =>
      readTutorialProgress(tutorialProgressKey),
    );
  useEffect(() => {
    try {
      clearLegacyCommerceDiagnostics(window.localStorage);
    } catch (error) {
      console.error('Não foi possível limpar o cache antigo do histórico comercial:', error);
    }
  }, []);
  const [isTutorialOpen, setIsTutorialOpen] = useState(false);
  const [tutorialStepIndex, setTutorialStepIndex] = useState(0);
  const [hasLoadedCityBuildings, setHasLoadedCityBuildings] = useState(false);
  const tutorialAutoStartRef = useRef(false);
  const persistTutorialProgress = useCallback(
    (progress: TutorialProgressRecord) => {
      setSavedTutorialProgress(progress);
      try {
        window.localStorage.setItem(tutorialProgressKey, JSON.stringify(progress));
      } catch (error) {
        console.error('Não foi possível salvar o progresso do tutorial:', error);
      }
    },
    [tutorialProgressKey],
  );
  const [activeMunicipalityId, setActiveMunicipalityId] = useState<string | null>(() => {
    const stored = window.sessionStorage.getItem(getActiveMunicipalityStorageKey(user.email));
    return stored && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(stored)
      ? stored
      : null;
  });
  activeMunicipalityContext = activeMunicipalityId;
  const canUseMasterTools = user.isMaster && activeMunicipalityId === null;
  const [snapshot, setSnapshot] = useState<WorldSnapshot | null>(null);
  const [isOnline, setIsOnline] = useState(false);
  const [cities, setCities] = useState<CityAssembly[]>([]);
  const synchronizedCitiesRef = useRef<CityAssembly[]>([]);
  const focusedMunicipalityIdRef = useRef<string | null>(null);
  const preferredCityFocusedRef = useRef(false);
  const tutorialCityFocusRef = useRef<string | null>(null);
  const tutorialPlacementFocusKeyRef = useRef<string | null>(null);
  const tutorialWorldFocusRef = useRef<string | null>(null);
  const tutorialInfluenceFocusRef = useRef<string | null>(null);
  const tutorialCameraRestoredStepRef = useRef<number | null>(null);
  const lastRoadViewCityIdRef = useRef<string | null | undefined>(undefined);
  const worldConnectionRef = useRef<ReturnType<typeof connectToWorld> | null>(null);
  const currentRoadViewRef = useRef<{ cityId: string; x: number; y: number } | null>(null);
  const [roads, setRoads] = useState<RoadTile[]>([]);
  const [roadViewCityId, setRoadViewCityId] = useState<string | null>(null);
  const [ownedRoadPositions, setOwnedRoadPositions] = useState<RoadPosition[]>([]);
  const [ownedRoadCities, setOwnedRoadCities] = useState<OwnedRoadCitySummary[]>([]);
  const [isLoadingOwnedRoads, setIsLoadingOwnedRoads] = useState(false);
  const [demolitionPanelMessage, setDemolitionPanelMessage] = useState('');
  const [selectedDemolitionItem, setSelectedDemolitionItem] =
    useState<DemolitionItemId | null>(null);
  const [residentialBuildings, setResidentialBuildings] = useState<WorldBuilding[]>([]);
  const [pendingResidentialBuildings, setPendingResidentialBuildings] = useState<ResidentialBuilding[]>([]);
  const [pendingResidentialDemolitionIds, setPendingResidentialDemolitionIds] = useState<string[]>([]);
  const [pendingCities, setPendingCities] = useState<CityAssembly[]>([]);
  const [pendingRoads, setPendingRoads] = useState<RoadTile[]>([]);
  const [pendingRoadDemolitionKeys, setPendingRoadDemolitionKeys] = useState<string[]>([]);
  const [activeCategory, setActiveCategory] = useState<ConstructionCategory | null>(null);
  const [isProductCatalogOpen, setIsProductCatalogOpen] = useState(false);
  const [isDemolitionMode, setIsDemolitionMode] = useState(false);
  const [demolitionMessage, setDemolitionMessage] = useState('');
  const [isCityModalOpen, setIsCityModalOpen] = useState(false);
  const [isCreatingCity, setIsCreatingCity] = useState(false);
  const [selectedCity, setSelectedCity] = useState<CityAssembly | null>(null);
  const [municipalGovernance, setMunicipalGovernance] = useState<MunicipalGovernance | null>(null);
  const [isMunicipalGovernanceLoading, setIsMunicipalGovernanceLoading] = useState(false);
  const [municipalGovernanceError, setMunicipalGovernanceError] = useState('');
  const municipalGovernanceRequestRef = useRef(0);
  const demolitionSummaryRequestRef = useRef(0);
  const ownedRoadsRequestRef = useRef(0);
  const [cityName, setCityName] = useState('');
  const [cityError, setCityError] = useState('');
  const [isCitySaving, setIsCitySaving] = useState(false);
  const [zoneEditorCityId, setZoneEditorCityId] = useState<string | null>(null);
  const [zoneViewCityId, setZoneViewCityId] = useState<string | null>(null);
  const [zoneDrawingType, setZoneDrawingType] = useState<CityZoneType | null>(null);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [zoneEditorError, setZoneEditorError] = useState('');
  const [isSavingZones, setIsSavingZones] = useState(false);
  const [isPlacingCity, setIsPlacingCity] = useState(false);
  const [residencePlacementType, setResidencePlacementType] = useState<ResidenceType | null>(null);
  const [tutorialPlacementFocus, setTutorialPlacementFocus] = useState<{
    position: RoadPosition;
    type: ResidenceType;
  } | null>(null);
  const [tutorialOutputProductDraft, setTutorialOutputProductDraft] = useState<{
    buildingId: string;
    productId: string;
  } | null>(null);
  const [residencePlacementMessage, setResidencePlacementMessage] = useState('');
  const [constructionMessage, setConstructionMessage] = useState('');
  const [cityPlacementMessage, setCityPlacementMessage] = useState('');
  const [isPlacingRoads, setIsPlacingRoads] = useState(false);
  const [roadPlacementMessage, setRoadPlacementMessage] = useState('');
  const [camera, setCamera] = useState(() => {
    const zoom = 0.14;
    const mapViewportWidth = Math.max(320, window.innerWidth);
    return {
      x: mapViewportWidth / 2 - SPAWN.x * BASE_TILE_SIZE * zoom,
      y: window.innerHeight / 2 - SPAWN.y * BASE_TILE_SIZE * zoom,
      zoom,
    };
  });
  const [viewport, setViewport] = useState({ width: window.innerWidth, height: window.innerHeight });
  const worldStageRef = useRef<HTMLElement | null>(null);
  const focusLocationOnMap = useCallback(
    (
      centerX: number,
      centerY: number,
      widthInTiles: number,
      tutorialStageId?: string,
    ) => {
      const stage = worldStageRef.current;
      const width = Math.max(1, stage?.clientWidth ?? viewport.width);
      const height = Math.max(1, stage?.clientHeight ?? viewport.height);
      const zoom = Math.min(
        0.75,
        width / (widthInTiles * BASE_TILE_SIZE),
        height / (widthInTiles * BASE_TILE_SIZE),
      );
      const tilePixels = BASE_TILE_SIZE * zoom;
      const nextCamera = {
        x: width / 2 - centerX * tilePixels,
        y: height / 2 - centerY * tilePixels,
        zoom,
      };
      setCamera(nextCamera);
      if (tutorialStageId && isTutorialOpen) {
        persistTutorialProgress({
          status: 'in-progress',
          stepIndex: tutorialStepIndex,
          deferredWorkforceExplanationAt:
            savedTutorialProgress?.deferredWorkforceExplanationAt ?? null,
          camera: {
            stepIndex: tutorialStepIndex,
            stageId: tutorialStageId,
            ...nextCamera,
          },
          dismissedStageId: null,
          dismissedStageComplete: false,
          autoOpenAt: null,
        });
      }
    },
    [
      isTutorialOpen,
      persistTutorialProgress,
      savedTutorialProgress?.deferredWorkforceExplanationAt,
      tutorialStepIndex,
      viewport.height,
      viewport.width,
    ],
  );
  const focusCityOnMap = useCallback(
    (
      city: Pick<CityAssembly, 'centerX' | 'centerY'>,
      widthInTiles: number,
      tutorialStageId?: string,
    ) => {
      focusLocationOnMap(
        city.centerX + 0.5,
        city.centerY + 0.5,
        widthInTiles,
        tutorialStageId,
      );
    },
    [focusLocationOnMap],
  );
  const localResourceRequestRef = useRef(0);
  const consumptionRequestRef = useRef(0);
  const localDemandRequestRef = useRef(0);
  const competitionRequestRef = useRef(0);
  const warehouseSelectionRequestRef = useRef(0);
  const exportImportRequestRef = useRef(0);
  const [hoveredTile, setHoveredTile] = useState<TileInfo | null>(null);
  const [selectedTile, setSelectedTile] = useState<TileInfo | null>(null);
  const [selectedResidenceId, setSelectedResidenceId] = useState<string | null>(null);
  const [residenceBenefit, setResidenceBenefit] = useState<ResidenceBenefitCalculation | null>(null);
  const [isResidenceOwner, setIsResidenceOwner] = useState(false);
  const [stockUpgradeQuotes, setStockUpgradeQuotes] = useState<StockCapacityUpgradeQuote[]>([]);
  const [isSavingWorkSettings, setIsSavingWorkSettings] = useState(false);
  const [workSettingsError, setWorkSettingsError] = useState('');
  const [isWarehouseOpen, setIsWarehouseOpen] = useState(false);
  const [warehouseSettings, setWarehouseSettings] = useState<Map<string, WarehouseProductSetting>>(new Map());
  const [warehouseAutomation, setWarehouseAutomation] = useState<WarehouseAutomationSettings>(
    DEFAULT_WAREHOUSE_AUTOMATION_SETTINGS,
  );
  const [warehouseAutomationLoaded, setWarehouseAutomationLoaded] = useState(false);
  const [warehouseError, setWarehouseError] = useState('');
  const [warehouseStock, setWarehouseStock] = useState<Map<string, number>>(new Map());
  const [warehouseGalpaoStock, setWarehouseGalpaoStock] = useState<Map<string, number>>(new Map());
  const [warehouseLinkedGalpaoCount, setWarehouseLinkedGalpaoCount] = useState(0);
  const [warehouseAveragePrices, setWarehouseAveragePrices] = useState<Map<string, number>>(new Map());
  const [warehouseEstimatedUnitCosts, setWarehouseEstimatedUnitCosts] =
    useState<Map<string, number | null>>(new Map());
  const [warehouseStockLoaded, setWarehouseStockLoaded] = useState(false);
  const [warehouseDemand, setWarehouseDemand] = useState<WarehouseDemand | null>(null);
  const [isSearchingSuppliers, setIsSearchingSuppliers] = useState(false);
  const [warehouseSupplierMessage, setWarehouseSupplierMessage] = useState('');
  const [warehouseTransfer, setWarehouseTransfer] = useState<WarehouseTransferFlow | null>(null);
  const [isExportImportOpen, setIsExportImportOpen] = useState(false);
  const [exportImportData, setExportImportData] = useState<ExportImportMarketData | null>(null);
  const [exportImportProductId, setExportImportProductId] = useState('');
  const [exportImportLoading, setExportImportLoading] = useState(false);
  const [exportImportBusy, setExportImportBusy] = useState(false);
  const [exportImportError, setExportImportError] = useState('');
  const [exportImportMessage, setExportImportMessage] = useState('');
  const [localResources, setLocalResources] = useState<{
    wood: number;
    stone: number;
    iron: number;
    steel: number;
  } | null>(null);
  const [isConsumptionOpen, setIsConsumptionOpen] = useState(false);
  const [isLocalDemandOpen, setIsLocalDemandOpen] = useState(false);
  const [isLocalDemandLoading, setIsLocalDemandLoading] = useState(false);
  const [localDemandError, setLocalDemandError] = useState('');
  const [localDemandSummary, setLocalDemandSummary] = useState<LocalDemandSummary | null>(null);
  const [isCompetitionOpen, setIsCompetitionOpen] = useState(false);
  const [isCompetitionLoading, setIsCompetitionLoading] = useState(false);
  const [competitionError, setCompetitionError] = useState('');
  const [competitionSummary, setCompetitionSummary] = useState<ShopCompetitionSummary | null>(null);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [historyDays, setHistoryDays] = useState<ProductionDay[]>([]);
  const [isCommerceHistoryOpen, setIsCommerceHistoryOpen] = useState(false);
  const [isCommerceHistoryLoading, setIsCommerceHistoryLoading] = useState(false);
  const [commerceHistoryError, setCommerceHistoryError] = useState('');
  const [commerceHistoryDays, setCommerceHistoryDays] = useState<CommerceDay[]>([]);
  const [isWarehouseLogOpen, setIsWarehouseLogOpen] = useState(false);
  const [isWarehouseLogLoading, setIsWarehouseLogLoading] = useState(false);
  const [warehouseLogError, setWarehouseLogError] = useState('');
  const [warehouseLogDays, setWarehouseLogDays] = useState<WarehouseLogDay[]>([]);
  const [warehouseLogEvents, setWarehouseLogEvents] = useState<WarehouseLogEvent[]>([]);
  const [isAccountingOpen, setIsAccountingOpen] = useState(false);
  const [isAccountingLoading, setIsAccountingLoading] = useState(false);
  const [accountingError, setAccountingError] = useState('');
  const [accountingSummary, setAccountingSummary] = useState<AccountingSummary | null>(null);
  const [accountingPeriodDays, setAccountingPeriodDays] = useState<AccountingPeriodDays>(30);
  const [accountingWeekOffset, setAccountingWeekOffset] = useState<AccountingWeekOffset>(0);
  const [accountingCityId, setAccountingCityId] = useState<string | null>(null);
  const [isRankingOpen, setIsRankingOpen] = useState(false);
  const [isRankingLoading, setIsRankingLoading] = useState(false);
  const [rankingError, setRankingError] = useState('');
  const [rankingSummary, setRankingSummary] = useState<LeaderboardSummary | null>(null);
  const [rankingPeriodDays, setRankingPeriodDays] = useState<LeaderboardPeriodDays>(30);
  const [isPerformanceLogOpen, setIsPerformanceLogOpen] = useState(false);
  const [isPerformanceLogLoading, setIsPerformanceLogLoading] = useState(false);
  const [performanceLogError, setPerformanceLogError] = useState('');
  const [performanceLogs, setPerformanceLogs] = useState<PerformanceLogRecord[]>([]);
  const [databaseQueryTraffic, setDatabaseQueryTraffic] =
    useState<DatabaseQueryTrafficSnapshot | null>(null);
  const [websocketTraffic, setWebsocketTraffic] = useState<WebSocketTrafficSnapshot | null>(null);
  const [isConsumptionLoading, setIsConsumptionLoading] = useState(false);
  const [consumptionError, setConsumptionError] = useState('');
  const [consumption, setConsumption] = useState<Map<string, ProductConsumption>>(new Map());
  const [commerceBasketCosts, setCommerceBasketCosts] =
    useState<Record<BasketType, number> | null>(null);
  const [baseConsumptionByProduct, setBaseConsumptionByProduct] = useState<Record<string, number>>({});
  const [wellbeingContributionByProduct, setWellbeingContributionByProduct] = useState<
    Record<string, number>
  >({});
  const [wellbeingContributionDetailsByProduct, setWellbeingContributionDetailsByProduct] =
    useState<Record<string, Omit<ResidenceProductWellbeingContribution, 'totalContribution'>>>({});
  const [consumptionScope, setConsumptionScope] = useState<'RESIDÊNCIA' | 'CIDADE'>('RESIDÊNCIA');
  const [consumptionTitle, setConsumptionTitle] = useState('Consumo da casa');
  const [returnToCityAfterConsumption, setReturnToCityAfterConsumption] = useState(false);
  const [linkingFromId, setLinkingFromId] = useState<string | null>(null);
  const [showInfluence, setShowInfluence] = useState(false);
  const [balance, setBalance] = useState<number | null>(null);
  const [preferredCity, setPreferredCity] = useState<PlayerPreferredCity | null>(null);
  const [hasLoadedPreferredCity, setHasLoadedPreferredCity] = useState(false);
  const gameTime = useWorldClock(snapshot);
  const [isMasterPanelOpen, setIsMasterPanelOpen] = useState(false);
  const [onlinePlayers, setOnlinePlayers] = useState<OnlinePlayer[]>([]);
  const [isLoadingPlayers, setIsLoadingPlayers] = useState(false);
  const [isMasterBusy, setIsMasterBusy] = useState(false);
  const [masterError, setMasterError] = useState('');
  const [masterMessage, setMasterMessage] = useState('');
  const [isResetting, setIsResetting] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetMessage, setResetMessage] = useState('');
  const [isMunicipalActionBusy, setIsMunicipalActionBusy] = useState(false);

  const changeMunicipalityAccess = (cityId: string | null) => {
    const storageKey = getActiveMunicipalityStorageKey(user.email);
    if (cityId) window.sessionStorage.setItem(storageKey, cityId);
    else window.sessionStorage.removeItem(storageKey);
    activeMunicipalityContext = cityId;
    setActiveMunicipalityId(cityId);
    window.location.reload();
  };

  const refreshMunicipalGovernance = useCallback(async (cityId: string) => {
    const requestId = ++municipalGovernanceRequestRef.current;
    setIsMunicipalGovernanceLoading(true);
    setMunicipalGovernanceError('');
    try {
      const governance = await cityRequest<MunicipalGovernance>(
        `/api/cities/${cityId}/governance`,
        undefined,
        false,
      );
      if (requestId === municipalGovernanceRequestRef.current) {
        setMunicipalGovernance(governance);
      }
    } catch (error: unknown) {
      if (requestId === municipalGovernanceRequestRef.current) {
        setMunicipalGovernanceError(
          error instanceof Error ? error.message : 'Não foi possível consultar a prefeitura.',
        );
        setMunicipalGovernance(null);
      }
    } finally {
      if (requestId === municipalGovernanceRequestRef.current) {
        setIsMunicipalGovernanceLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!isCityModalOpen || !selectedCity) {
      municipalGovernanceRequestRef.current += 1;
      setMunicipalGovernance(null);
      setMunicipalGovernanceError('');
      setIsMunicipalGovernanceLoading(false);
      return;
    }
    void refreshMunicipalGovernance(selectedCity.id);
  }, [isCityModalOpen, refreshMunicipalGovernance, selectedCity]);

  const applyForMayor = async () => {
    if (!selectedCity) return;
    setIsMunicipalActionBusy(true);
    try {
      await cityRequest(
        `/api/cities/${selectedCity.id}/candidates`,
        { method: 'POST' },
        false,
      );
      await refreshMunicipalGovernance(selectedCity.id);
    } catch (error: unknown) {
      setMunicipalGovernanceError(
        error instanceof Error ? error.message : 'Não foi possível registrar a candidatura.',
      );
    } finally {
      setIsMunicipalActionBusy(false);
    }
  };

  const voteMunicipalLaw = async (
    cityId: string,
    position: 'favor' | 'oppose',
  ): Promise<MunicipalLawsPanelData> => {
    setIsMunicipalActionBusy(true);
    try {
      const result = await submitMunicipalLawVote(cityId, position);
      await refreshMunicipalGovernance(cityId);
      return result;
    } finally {
      setIsMunicipalActionBusy(false);
    }
  };

  const voteForMayor = async (candidateId: string) => {
    if (!selectedCity) return;
    setIsMunicipalActionBusy(true);
    try {
      await cityRequest(
        `/api/cities/${selectedCity.id}/votes`,
        { method: 'POST', body: JSON.stringify({ candidateId }) },
        false,
      );
      await refreshMunicipalGovernance(selectedCity.id);
    } catch (error: unknown) {
      setMunicipalGovernanceError(
        error instanceof Error ? error.message : 'Não foi possível registrar o voto.',
      );
    } finally {
      setIsMunicipalActionBusy(false);
    }
  };

  const refreshOnlinePlayers = () => {
    setIsLoadingPlayers(true);
    cityRequest<{ players: OnlinePlayer[] }>('/api/master/online-players')
      .then((result) => setOnlinePlayers(result.players))
      .catch((error: unknown) => setMasterError(error instanceof Error ? error.message : 'Falha ao listar jogadores.'))
      .finally(() => setIsLoadingPlayers(false));
  };

  const runMasterCommand = async (action: () => Promise<string>) => {
    setIsMasterBusy(true);
    setMasterError('');
    setMasterMessage('');
    try {
      setMasterMessage(await action());
    } catch (error: unknown) {
      setMasterError(error instanceof Error ? error.message : 'Não foi possível executar o comando.');
    } finally {
      setIsMasterBusy(false);
    }
  };

  const changeTimeScale = (timeScale: number) =>
    void runMasterCommand(async () => {
      await cityRequest<{ timeScale: number }>('/api/master/time-scale', {
        method: 'POST',
        body: JSON.stringify({ timeScale }),
      });
      return `Velocidade alterada para 1:${timeScale}.`;
    });

  const grantMoney = (amount: number) =>
    void runMasterCommand(async () => {
      const wallet = await cityRequest<{ balance: number }>('/api/master/grant-money', {
        method: 'POST',
        body: JSON.stringify({ amount }),
      });
      setBalance(wallet.balance);
      return `${formatMoney(amount)} adicionados à sua conta.`;
    });

  const resetGame = () => {
    if (activeMunicipalityId) return;
    const confirmation = canUseMasterTools
      ? `Você deseja realmente resetar? Isso apagará o mundo, todas as construções, estradas e históricos, redefinirá o relógio e colocará o saldo de todos os jogadores em ${formatMoney(RESET_BALANCE)}. As contas e os perfis de login serão mantidos.`
      : `Você deseja realmente resetar? Isso apagará todas as suas construções, estradas e históricos, e redefinirá seu saldo para ${formatMoney(STARTING_BALANCE)}. Sua conta e seu perfil de login serão mantidos. O tutorial também voltará ao início.`;
    if (!window.confirm(confirmation)) return;

    setIsResetting(true);
    setResetError('');
    setResetMessage('');
    void cityRequest<{ balance: number }>(
      canUseMasterTools ? '/api/master/reset' : '/api/account/reset',
      {
        method: 'POST',
        body: JSON.stringify({ confirmReset: true }),
      },
      canUseMasterTools,
    )
      .then(({ balance: nextBalance }) => {
        setBalance(nextBalance);
        setSelectedResidenceId(null);
        if (!canUseMasterTools) {
          setTutorialStepIndex(0);
          setIsTutorialOpen(true);
          persistTutorialProgress({
            status: 'in-progress',
            stepIndex: 0,
            deferredWorkforceExplanationAt: null,
            camera: null,
            dismissedStageId: null,
            dismissedStageComplete: false,
            autoOpenAt: null,
          });
        }
        setResetMessage(
          canUseMasterTools
            ? `Servidor resetado. Todos os jogadores receberam ${formatMoney(nextBalance)}.`
            : `Conta resetada. Seu saldo agora é ${formatMoney(nextBalance)}. O tutorial voltou ao início.`,
        );
      })
      .catch((error: unknown) => {
        setResetError(error instanceof Error ? error.message : 'Não foi possível concluir o reset.');
      })
      .finally(() => setIsResetting(false));
  };

  useEffect(() => {
    let cancelled = false;
    const loadBalance = () =>
      cityRequest<{ balance: number; preferredCity: PlayerPreferredCity | null }>('/api/wallet')
        .then((wallet) => {
          if (!cancelled) {
            if (Number.isFinite(wallet.balance)) setBalance(wallet.balance);
            setPreferredCity(wallet.preferredCity);
          }
        })
        .catch((error: unknown) => console.error('Não foi possível carregar o dinheiro:', error))
        .finally(() => {
          if (!cancelled) setHasLoadedPreferredCity(true);
        });
    void loadBalance();
    const timer = window.setInterval(() => void loadBalance(), 30000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  const refreshLocalResources = useCallback(async () => {
    const requestId = ++localResourceRequestRef.current;
    const stage = worldStageRef.current;
    const width = stage?.clientWidth ?? viewport.width;
    const height = stage?.clientHeight ?? viewport.height;
    const scale = BASE_TILE_SIZE * camera.zoom;
    const x = Math.max(0, Math.min(WORLD_CONFIG.width - 1, Math.floor((width / 2 - camera.x) / scale)));
    const y = Math.max(0, Math.min(WORLD_CONFIG.height - 1, Math.floor((height / 2 - camera.y) / scale)));
    try {
      const resources = await cityRequest<{
        wood: number;
        stone: number;
        iron: number;
        steel: number;
      }>(
        `/api/player/resources?${new URLSearchParams({ x: String(x), y: String(y) })}`,
      );
      if (requestId === localResourceRequestRef.current) setLocalResources(resources);
    } catch (error) {
      console.error('Não foi possível carregar materiais de construção próximos:', error);
    }
  }, [camera, viewport]);

  useEffect(() => {
    const debounce = window.setTimeout(() => void refreshLocalResources(), 300);
    const interval = window.setInterval(() => void refreshLocalResources(), 30000);
    return () => {
      window.clearTimeout(debounce);
      window.clearInterval(interval);
    };
  }, [refreshLocalResources]);

  useEffect(() => {
    const resize = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  useEffect(() => {
    const connection = connectToWorld(
      setSnapshot,
      setIsOnline,
      (nextCities) => {
        const normalized = nextCities.map((city) => ({
          ...city,
          zones: city.zones ?? [],
        }));
        const nextCityIds = new Set(normalized.map((city) => city.id));
        const removedCityIds = new Set(
          synchronizedCitiesRef.current
            .filter((city) => !nextCityIds.has(city.id))
            .map((city) => city.id),
        );
        synchronizedCitiesRef.current = normalized;
        if (removedCityIds.size > 0) {
          setRoads((current) => current.filter((road) => !removedCityIds.has(road.cityId)));
        }
        setCities(normalized);
      },
      setRoads,
      (buildings) => {
        setResidentialBuildings(buildings);
        setHasLoadedCityBuildings(true);
      },
      (delta) => {
        const cityDelta = delta.cities;
        if (cityDelta) {
          const nextCities = applyEntityDelta(
            synchronizedCitiesRef.current,
            {
              ...cityDelta,
              upsert: cityDelta.upsert.map((city) => ({
                ...city,
                zones: city.zones ?? [],
              })),
            },
            (city) => city.id,
            (cityId) => cityId,
          );
          synchronizedCitiesRef.current = nextCities;
          const removedCityIds = new Set(cityDelta.removed);
          if (removedCityIds.size > 0) {
            setRoads((current) => current.filter((road) => !removedCityIds.has(road.cityId)));
          }
          setCities(nextCities);
        }
        const roadDelta = delta.roads;
        if (roadDelta) {
          setRoads((current) =>
            applyEntityDelta(
              current,
              roadDelta,
              (road) => `${road.x},${road.y}`,
              ({ x, y }) => `${x},${y}`,
            ),
          );
        }
        const buildingDelta = delta.buildings;
        if (buildingDelta) {
          setResidentialBuildings((current) =>
            applyWorldBuildingDelta(current, buildingDelta),
          );
        }
      },
      (update) => {
        if (update.full) {
          setRoads((current) => [
            ...current.filter((road) => road.cityId !== update.cityId),
            ...update.roads,
          ]);
          return;
        }
        setRoads((current) =>
          applyEntityDelta(
            current,
            { upsert: update.upsert, removed: update.removed },
            (road) => `${road.x},${road.y}`,
            ({ x, y }) => `${x},${y}`,
          ),
        );
      },
      (update) => {
        if (update.full) {
          setResidentialBuildings(update.buildings);
          setHasLoadedCityBuildings(true);
          return;
        }
        setResidentialBuildings((current) =>
          applyWorldBuildingDelta(current, {
            upsert: update.upsert,
            removed: update.removed,
          }),
        );
      },
      () => {
        setResidentialBuildings([]);
        setHasLoadedCityBuildings(false);
      },
      activeMunicipalityId,
    );
    worldConnectionRef.current = connection;
    connection.setRoadView(currentRoadViewRef.current);
    return () => {
      if (worldConnectionRef.current === connection) worldConnectionRef.current = null;
      connection.close();
    };
  }, [activeMunicipalityId, user.email]);

  useEffect(() => {
    if (
      !isOnline ||
      !hasLoadedCityBuildings ||
      activeMunicipalityId !== null ||
      tutorialAutoStartRef.current
    ) {
      return;
    }

    tutorialAutoStartRef.current = true;
    if (savedTutorialProgress) return;

    const hasOwnedBuildings = residentialBuildings.some(
      (building) =>
        building.isOwnedByCurrentUser && !building.id.startsWith('pending-'),
    );
    if (hasOwnedBuildings) return;

    setTutorialStepIndex(0);
    setIsTutorialOpen(true);
    persistTutorialProgress({
      status: 'in-progress',
      stepIndex: 0,
      deferredWorkforceExplanationAt: null,
      camera: null,
      dismissedStageId: null,
      dismissedStageComplete: false,
      autoOpenAt: null,
    });
  }, [
    activeMunicipalityId,
    hasLoadedCityBuildings,
    isOnline,
    persistTutorialProgress,
    residentialBuildings,
    savedTutorialProgress,
  ]);

  useEffect(() => {
    if (
      tutorialCameraRestoredStepRef.current !== null &&
      tutorialCameraRestoredStepRef.current !== tutorialStepIndex
    ) {
      tutorialCameraRestoredStepRef.current = null;
    }
  }, [tutorialStepIndex]);

  useEffect(() => {
    if (!isTutorialOpen || tutorialStepIndex !== 1) {
      tutorialCityFocusRef.current = null;
      return;
    }
    if (!selectedCity && !activeMunicipalityId && !hasLoadedPreferredCity) return;
    if (tutorialCityFocusRef.current) return;

    const mostPopulatedCity = cities
      .filter((city) => !city.id.startsWith('pending-'))
      .reduce<CityAssembly | null>(
        (current, city) =>
          current === null ||
          city.population > current.population ||
          (city.population === current.population &&
            city.id.localeCompare(current.id) < 0)
            ? city
            : current,
        null,
      );
    const city =
      cities.find((item) => item.id === selectedCity?.id) ??
      cities.find((item) => item.id === activeMunicipalityId) ??
      cities.find((item) => item.id === preferredCity?.id) ??
      mostPopulatedCity;
    if (!city) return;

    tutorialCityFocusRef.current = city.id;
    if (tutorialCameraRestoredStepRef.current === tutorialStepIndex) return;
    focusCityOnMap(city, ASSEMBLY_SIZE * 1.35, 'city');
  }, [
    activeMunicipalityId,
    cities,
    focusCityOnMap,
    hasLoadedPreferredCity,
    isTutorialOpen,
    preferredCity?.id,
    selectedCity?.id,
    tutorialStepIndex,
  ]);

  useEffect(() => {
    if (
      !activeMunicipalityId ||
      focusedMunicipalityIdRef.current === activeMunicipalityId
    ) {
      return;
    }

    const city = cities.find((item) => item.id === activeMunicipalityId);
    const stage = worldStageRef.current;
    if (!city || !stage) return;

    focusedMunicipalityIdRef.current = activeMunicipalityId;
    const width = Math.max(1, stage.clientWidth);
    const height = Math.max(1, stage.clientHeight);
    const zoom = Math.min(
      0.75,
      width / (ASSEMBLY_SIZE * BASE_TILE_SIZE * 1.35),
      height / (ASSEMBLY_SIZE * BASE_TILE_SIZE * 1.35),
    );
    const tilePixels = BASE_TILE_SIZE * zoom;
    setCamera({
      x: width / 2 - (city.centerX + 0.5) * tilePixels,
      y: height / 2 - (city.centerY + 0.5) * tilePixels,
      zoom,
    });
  }, [activeMunicipalityId, cities]);

  useEffect(() => {
    if (
      activeMunicipalityId ||
      !preferredCity ||
      preferredCityFocusedRef.current
    ) {
      return;
    }

    const stage = worldStageRef.current;
    const width = Math.max(1, stage?.clientWidth ?? viewport.width);
    const height = Math.max(1, stage?.clientHeight ?? viewport.height);
    preferredCityFocusedRef.current = true;
    const zoom = Math.min(
      0.75,
      width / (ASSEMBLY_SIZE * BASE_TILE_SIZE * 1.35),
      height / (ASSEMBLY_SIZE * BASE_TILE_SIZE * 1.35),
    );
    const tilePixels = BASE_TILE_SIZE * zoom;
    setCamera({
      x: width / 2 - (preferredCity.centerX + 0.5) * tilePixels,
      y: height / 2 - (preferredCity.centerY + 0.5) * tilePixels,
      zoom,
    });
  }, [activeMunicipalityId, preferredCity, viewport]);

  useEffect(() => {
    const stage = worldStageRef.current;
    const width = stage?.clientWidth ?? viewport.width;
    const height = stage?.clientHeight ?? viewport.height;
    const scale = BASE_TILE_SIZE * camera.zoom;
    const panelWidth = isDemolitionMode
      ? Math.min(DEMOLITION_DRAWER_WIDTH, width * 0.72)
      : 0;
    const visibleCenterX = Math.max(0, (width - panelWidth - (panelWidth ? 12 : 0)) / 2);
    const position = {
      x: Math.max(0, Math.min(WORLD_CONFIG.width - 1, Math.floor((visibleCenterX - camera.x) / scale))),
      y: Math.max(0, Math.min(WORLD_CONFIG.height - 1, Math.floor((height / 2 - camera.y) / scale))),
    };
    const city = getCityAtPosition(cities, position);
    const cityId = city?.id ?? null;
    currentRoadViewRef.current = city ? { ...position, cityId: city.id } : null;
    setRoadViewCityId((current) => current === cityId ? current : cityId);
    if (lastRoadViewCityIdRef.current === cityId) return;
    lastRoadViewCityIdRef.current = cityId;
    worldConnectionRef.current?.setRoadView(currentRoadViewRef.current);
  }, [camera, cities, isDemolitionMode, viewport]);

  const visibleCities = useMemo(() => {
    const byPosition = new Map(
      pendingCities.map((city) => [`${city.centerX},${city.centerY}`, city]),
    );
    for (const city of cities) {
      byPosition.set(`${city.centerX},${city.centerY}`, city);
    }
    return [...byPosition.values()];
  }, [cities, pendingCities]);
  useEffect(() => {
    if (!selectedCity) return;
    const updatedCity = cities.find((city) => city.id === selectedCity.id);
    if (updatedCity) setSelectedCity(updatedCity);
  }, [cities, selectedCity?.id]);
  const cityZoneEditorCity = zoneEditorCityId
    ? visibleCities.find((city) => city.id === zoneEditorCityId) ?? null
    : null;
  const zoneViewCity = zoneViewCityId
    ? visibleCities.find((city) => city.id === zoneViewCityId) ?? null
    : null;
  const hasUrbanZone = zoneViewCity?.zones.some((zone) => zone.type === 'urban') ?? false;
  const hasRuralZone = zoneViewCity?.zones.some((zone) => zone.type === 'rural') ?? false;
  const zoneOverlay: CityZoneType | 'all' | null = getCityZoneOverlay(
    zoneEditorCityId !== null || zoneViewCityId !== null,
    isPlacingRoads,
    residencePlacementType ? RESIDENCES[residencePlacementType].requiredZone : null,
    activeCategory,
  );
  const activeZoneCount = zoneOverlay
    ? visibleCities.reduce(
        (count, city) =>
          count +
          city.zones.filter((zone) => zoneOverlay === 'all' || zone.type === zoneOverlay).length,
        0,
      )
    : 0;
  const visibleRoads = useMemo(() => {
    const byPosition = new Map(roads.map((road) => [`${road.x},${road.y}`, road]));
    for (const road of pendingRoads) {
      const key = `${road.x},${road.y}`;
      if (!byPosition.has(key)) byPosition.set(key, road);
    }
    const pendingDemolitions = new Set(pendingRoadDemolitionKeys);
    return [...byPosition.values()].filter(
      (road) => !pendingDemolitions.has(`${road.x},${road.y}`),
    );
  }, [pendingRoadDemolitionKeys, pendingRoads, roads]);
  const visibleResidentialBuildings = useMemo(() => {
    const byId = new Map(residentialBuildings.map((building) => [building.id, building]));
    for (const building of pendingResidentialBuildings) {
      if (!byId.has(building.id)) byId.set(building.id, building);
    }
    const pendingDemolitions = new Set(pendingResidentialDemolitionIds);
    return [...byId.values()].filter((building) => !pendingDemolitions.has(building.id));
  }, [pendingResidentialBuildings, pendingResidentialDemolitionIds, residentialBuildings]);
  const demolitionItems = useMemo(() => {
    const buildingCounts = new Map<ResidenceType, number>();
    for (const building of visibleResidentialBuildings) {
      if (!building.isOwnedByCurrentUser || building.id.startsWith('pending-')) continue;
      buildingCounts.set(building.type, (buildingCounts.get(building.type) ?? 0) + 1);
    }

    const items: DemolitionItem[] = [...buildingCounts].map(([type, count]) => ({
      id: type,
      name: RESIDENCES[type].name,
      asset: RESIDENCES[type].asset,
      count,
      countLabel: count === 1 ? 'construção' : 'construções',
    }));
    const roadCount = ownedRoadCities.reduce((total, city) => total + city.count, 0);
    if (roadCount > 0) {
      items.push({
        id: 'road',
        name: 'Estrada de Terra',
        asset: '/buildings/roads/grass_dirt1.jxl?v=12',
        count: roadCount,
        countLabel: roadCount === 1 ? 'tile de estrada' : 'tiles de estrada',
      });
    }
    return items.sort((first, second) => first.name.localeCompare(second.name, 'pt-BR'));
  }, [ownedRoadCities, visibleResidentialBuildings]);
  const refreshOwnedRoadCities = useCallback(async () => {
    const requestId = ++demolitionSummaryRequestRef.current;
    setIsLoadingOwnedRoads(true);
    setDemolitionPanelMessage('');
    try {
      const result = await cityRequest<{ cities: OwnedRoadCitySummary[] }>('/api/roads/owned');
      if (requestId === demolitionSummaryRequestRef.current) {
        setOwnedRoadCities(result.cities);
      }
    } catch (error) {
      if (requestId === demolitionSummaryRequestRef.current) {
        setDemolitionPanelMessage(
          error instanceof Error ? error.message : 'Não foi possível carregar suas estradas.',
        );
        setOwnedRoadCities([]);
      }
    } finally {
      if (requestId === demolitionSummaryRequestRef.current) {
        setIsLoadingOwnedRoads(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!isDemolitionMode) {
      demolitionSummaryRequestRef.current += 1;
      setOwnedRoadCities([]);
      setOwnedRoadPositions([]);
      setIsLoadingOwnedRoads(false);
      setDemolitionPanelMessage('');
      return;
    }
    void refreshOwnedRoadCities();
    return () => {
      demolitionSummaryRequestRef.current += 1;
    };
  }, [isDemolitionMode, refreshOwnedRoadCities]);

  useEffect(() => {
    const requestId = ++ownedRoadsRequestRef.current;
    if (!isDemolitionMode || selectedDemolitionItem !== 'road' || !roadViewCityId) {
      setOwnedRoadPositions([]);
      return;
    }

    void cityRequest<{ roads: RoadPosition[] }>(
      `/api/roads/owned?cityId=${encodeURIComponent(roadViewCityId)}`,
    )
      .then((result) => {
        if (requestId === ownedRoadsRequestRef.current) setOwnedRoadPositions(result.roads);
      })
      .catch((error: unknown) => {
        if (requestId === ownedRoadsRequestRef.current) {
          setOwnedRoadPositions([]);
          setDemolitionPanelMessage(
            error instanceof Error ? error.message : 'Não foi possível localizar suas estradas.',
          );
        }
      });

    return () => {
      if (requestId === ownedRoadsRequestRef.current) ownedRoadsRequestRef.current += 1;
    };
  }, [isDemolitionMode, roadViewCityId, selectedDemolitionItem]);

  const mapPosition = useMemo(() => selectedTile ?? hoveredTile, [selectedTile, hoveredTile]);
  const selectedWorldBuilding = selectedResidenceId
    ? visibleResidentialBuildings.find((building) => building.id === selectedResidenceId) ?? null
    : null;
  const selectedResidence =
    selectedWorldBuilding && !isResidentialBuildingSummary(selectedWorldBuilding)
      ? selectedWorldBuilding
      : null;
  const selectedBuildingSummary =
    selectedWorldBuilding && isResidentialBuildingSummary(selectedWorldBuilding)
      ? selectedWorldBuilding
      : null;
  const selectedResidenceCity = selectedResidence
    ? cities.find((city) => city.id === selectedResidence.cityId) ?? null
    : null;
  const selectedResidenceMinimumWage = selectedResidenceCity?.minimumWage ?? 1;
  const selectedResidenceCityPopulation = selectedResidenceCity?.population ?? null;
  const selectedResidenceKey = selectedResidence && !selectedResidence.id.startsWith('pending-')
    ? selectedResidence.id
    : null;
  const tutorialOwnedBuildings = useMemo(
    () =>
      visibleResidentialBuildings.filter(
        (building) =>
          building.isOwnedByCurrentUser && !building.id.startsWith('pending-'),
      ),
    [visibleResidentialBuildings],
  );
  const tutorialOwnedFullBuildings = useMemo(
    () =>
      tutorialOwnedBuildings.filter(
        (building): building is ResidentialBuilding =>
          !isResidentialBuildingSummary(building),
      ),
    [tutorialOwnedBuildings],
  );
  const tutorialProgress = useMemo<NewPlayerTutorialProgress>(() => {
    const availableCities = visibleCities.filter(
      (city) => !city.id.startsWith('pending-'),
    );
    const tutorialCity =
      availableCities.find((city) => city.id === selectedCity?.id) ??
      availableCities.find((city) => city.id === activeMunicipalityId) ??
      availableCities.find((city) => city.id === preferredCity?.id) ??
      availableCities.reduce<CityAssembly | null>(
        (current, city) =>
          current === null ||
          city.population > current.population ||
          (city.population === current.population &&
            city.id.localeCompare(current.id) < 0)
            ? city
            : current,
        null,
      );
    const cityOwnedBuildings = tutorialCity
      ? tutorialOwnedBuildings.filter(
          (building) => building.cityId === tutorialCity.id,
        )
      : tutorialOwnedBuildings;
    const cityOwnedFullBuildings = cityOwnedBuildings.filter(
      (building): building is ResidentialBuilding =>
        !isResidentialBuildingSummary(building),
    );
    const ownedBuildingCounts = tutorialOwnedBuildings.reduce<
      Partial<Record<ResidenceType, number>>
    >((counts, building) => {
      if (tutorialCity && building.cityId !== tutorialCity.id) return counts;
      counts[building.type] = (counts[building.type] ?? 0) + 1;
      return counts;
    }, {});
    const ownedWarehouseIds = new Set(
      cityOwnedFullBuildings
        .filter((building) => building.type === 'warehouse')
        .map((building) => building.id),
    );
    const ownedCompletedBuildingCounts = cityOwnedFullBuildings.reduce<
      Partial<Record<ResidenceType, number>>
    >((counts, building) => {
      if (building.status === 'completed') {
        counts[building.type] = (counts[building.type] ?? 0) + 1;
      }
      return counts;
    }, {});
    const byBuildingNumber = (
      first: ResidentialBuilding,
      second: ResidentialBuilding,
    ) =>
      (first.buildingNumber ?? 0) - (second.buildingNumber ?? 0) ||
      first.id.localeCompare(second.id);
    const tutorialChacara = cityOwnedFullBuildings
      .filter((building) => building.type === 'chacara')
      .sort(byBuildingNumber)[0];
    const tutorialChacaraProductId = getSelectedOutputProductId(
      'chacara',
      tutorialChacara?.selectedOutputProductId,
    );
    const tutorialShopType = getTutorialShopTypeForProduct(
      tutorialChacaraProductId,
    );
    if (!tutorialShopType) {
      throw new Error(
        `Não há loja compatível com o produto da Chácara: ${tutorialChacaraProductId ?? 'indefinido'}.`,
      );
    }
    const tutorialShop = cityOwnedFullBuildings
      .filter((building) => building.type === tutorialShopType)
      .sort(byBuildingNumber)
      .at(-1);
    const tutorialFirstCasaRural = cityOwnedFullBuildings
      .filter((building) => building.type === 'casa_rural')
      .sort(byBuildingNumber)[0];
    const tutorialSecondCasaRural = cityOwnedFullBuildings
      .filter((building) => building.type === 'casa_rural')
      .sort(byBuildingNumber)
      .at(-1);
    const isLinkedToOwnedWarehouse = (
      building: ResidentialBuilding | undefined,
    ) =>
      Boolean(
        building?.warehouseIds.some((warehouseId) =>
          ownedWarehouseIds.has(warehouseId),
        ),
      );
    const tutorialShopCount = tutorialOwnedBuildings.filter(
      (building) => building.type === tutorialShopType,
    ).length;
    const stage = worldStageRef.current;
    const tilePixels = BASE_TILE_SIZE * camera.zoom;
    const definition = tutorialPlacementFocus
      ? RESIDENCES[tutorialPlacementFocus.type]
      : null;
    const tutorialPlacementFocusRect =
      stage && tutorialPlacementFocus && definition
        ? (() => {
            const bounds = stage.getBoundingClientRect();
            return {
              left:
                bounds.left +
                camera.x +
                tutorialPlacementFocus.position.x * tilePixels,
              top:
                bounds.top +
                camera.y +
                tutorialPlacementFocus.position.y * tilePixels,
              width: definition.width * tilePixels,
              height: definition.height * tilePixels,
            };
          })()
        : null;

    return {
      activeCategory,
      placementType: residencePlacementType,
      selectedBuildingType: selectedResidence?.type ?? null,
      selectedBuildingStatus: selectedResidence?.status ?? null,
      selectedBuildingId: selectedResidence?.id ?? null,
      selectedBuildingIsOwned: selectedResidence?.isOwnedByCurrentUser ?? false,
      selectedBuildingOutputProductId: selectedResidence
        ? getSelectedOutputProductId(
            selectedResidence.type,
            selectedResidence.selectedOutputProductId,
          )
        : null,
      tutorialOutputProductDraft,
      selectedBuildingDesiredWorkers: selectedResidence?.desiredWorkers ?? 0,
      selectedBuildingEmployed: selectedResidence?.employed ?? 0,
      isBuildingPanelOpen: selectedResidence !== null,
      isConstructionDrawerOpen: activeCategory !== null,
      isWarehouseOpen,
      isInfluenceVisible: showInfluence,
      isLinkingWarehouse: linkingFromId !== null,
      isPlacingRoads,
      hasRoadNextToAssembly:
        isPlacingRoads &&
        (tutorialCity ? hasRoadConnectedToAssembly(tutorialCity, visibleRoads) : false),
      ownedBuildingCounts,
      ownedCompletedBuildingCounts,
      tutorialChacaraId: tutorialChacara?.id ?? null,
      tutorialChacaraProductId,
      tutorialShopType,
      tutorialShopId: tutorialShop?.id ?? null,
      tutorialShopRequiredWorkPoints: getRequiredConstructionWorkPoints(
        tutorialShopType,
        tutorialShopCount + 1,
      ),
      tutorialFirstCasaRuralId: tutorialFirstCasaRural?.id ?? null,
      tutorialSecondCasaRuralId: tutorialSecondCasaRural?.id ?? null,
      hasLinkedTutorialChacara: isLinkedToOwnedWarehouse(tutorialChacara),
      hasLinkedTutorialShop: isLinkedToOwnedWarehouse(tutorialShop),
      isCitySelected: isCityModalOpen && selectedCity !== null,
      areCityZonesVisible: zoneViewCityId !== null,
      worldTime: gameTime?.toISOString() ?? null,
      deferredWorkforceExplanationAt:
        savedTutorialProgress?.deferredWorkforceExplanationAt ?? null,
      tutorialPlacementFocusRect,
    };
  }, [
    activeCategory,
    activeMunicipalityId,
    camera,
    gameTime,
    isCityModalOpen,
    isPlacingRoads,
    isWarehouseOpen,
    linkingFromId,
    preferredCity?.id,
    residencePlacementType,
    savedTutorialProgress?.deferredWorkforceExplanationAt,
    selectedCity?.id,
    showInfluence,
    tutorialPlacementFocus,
    selectedResidence?.employed,
    selectedResidence?.id,
    selectedResidence?.isOwnedByCurrentUser,
    selectedResidence?.desiredWorkers,
    selectedResidence?.status,
    selectedResidence?.type,
    selectedResidence?.selectedOutputProductId,
    tutorialOwnedBuildings,
    tutorialOwnedFullBuildings,
    tutorialOutputProductDraft,
    visibleCities,
    visibleRoads,
    zoneViewCityId,
  ]);

  useEffect(() => {
    const saved = savedTutorialProgress;
    if (isTutorialOpen || !saved || saved.status !== 'dismissed') return;

    const stage = getTutorialStepState(saved.stepIndex, tutorialProgress);
    if (!saved.dismissedStageId) {
      const isHiringWait =
        stage.id === 'simple-home-hiring' ||
        stage.id === 'simple-home-hiring-deferred';
      const deferredWorkforceExplanationAt =
        saved.deferredWorkforceExplanationAt ??
        (isHiringWait
          ? saved.autoOpenAt ??
            getNextHiringNoon(tutorialProgress.worldTime)
          : null);
      persistTutorialProgress({
        ...saved,
        deferredWorkforceExplanationAt,
        dismissedStageId: stage.id,
        dismissedStageComplete: stage.isComplete,
        autoOpenAt: saved.autoOpenAt ?? deferredWorkforceExplanationAt,
      });
      return;
    }

    const reachedAutoOpenAt =
      saved.autoOpenAt !== null &&
      tutorialProgress.worldTime !== null &&
      Date.parse(tutorialProgress.worldTime) >= Date.parse(saved.autoOpenAt);
    const taskCompleted =
      stage.id !== saved.dismissedStageId ||
      (!saved.dismissedStageComplete && stage.isComplete);
    if (!reachedAutoOpenAt && !taskCompleted) return;

    const restoredCamera = getTutorialCameraForStage(
      saved,
      saved.stepIndex,
      stage.id,
    );
    setTutorialStepIndex(saved.stepIndex);
    setIsTutorialOpen(true);
    tutorialCameraRestoredStepRef.current = restoredCamera
      ? saved.stepIndex
      : null;
    if (restoredCamera) setCamera(restoredCamera);
    persistTutorialProgress({
      ...saved,
      status: 'in-progress',
      deferredWorkforceExplanationAt: reachedAutoOpenAt
        ? saved.deferredWorkforceExplanationAt
        : null,
      dismissedStageId: null,
      dismissedStageComplete: false,
      autoOpenAt: null,
      camera: restoredCamera ? saved.camera : null,
    });
  }, [
    isTutorialOpen,
    persistTutorialProgress,
    savedTutorialProgress,
    tutorialProgress,
  ]);

  useEffect(() => {
    const type = getTutorialPlacementTypeByStep(
      tutorialStepIndex,
      tutorialProgress,
    );
    if (
      !isTutorialOpen ||
      !type ||
      residencePlacementType !== type
    ) {
      tutorialPlacementFocusKeyRef.current = null;
      setTutorialPlacementFocus((current) => (current ? null : current));
      return;
    }

    if (!selectedCity && !activeMunicipalityId && !hasLoadedPreferredCity) return;

    const availableCities = visibleCities.filter(
      (city) => !city.id.startsWith('pending-'),
    );
    const mostPopulatedCity = availableCities.reduce<CityAssembly | null>(
      (current, city) =>
        current === null ||
        city.population > current.population ||
        (city.population === current.population &&
          city.id.localeCompare(current.id) < 0)
          ? city
          : current,
      null,
    );
    const city =
      availableCities.find((item) => item.id === selectedCity?.id) ??
      availableCities.find((item) => item.id === activeMunicipalityId) ??
      availableCities.find((item) => item.id === preferredCity?.id) ??
      mostPopulatedCity;
    if (!city) return;
    const focusKey = `${tutorialStepIndex}:${type}:${city.id}`;
    if (tutorialPlacementFocusKeyRef.current === focusKey) return;

    let anchor = { x: city.centerX, y: city.centerY };
    const anchorType =
      type === 'house_poor1' ||
      (type === 'chacara' && tutorialStepIndex === 12) ||
      (type === 'casa_rural' && tutorialStepIndex === 15) ||
      SHOP_TYPES.some((shopType) => shopType === type)
        ? 'warehouse'
        : type === 'chacara' || type === 'casa_rural'
          ? type
          : null;
    if (anchorType) {
      const anchorBuilding = tutorialOwnedFullBuildings
        .filter(
          (building) =>
            building.type === anchorType && building.cityId === city.id,
        )
        .sort(
          (first, second) =>
            Math.hypot(
              first.x + RESIDENCES[first.type].width / 2 - city.centerX,
              first.y + RESIDENCES[first.type].height / 2 - city.centerY,
            ) -
            Math.hypot(
              second.x + RESIDENCES[second.type].width / 2 - city.centerX,
              second.y + RESIDENCES[second.type].height / 2 - city.centerY,
            ),
        )[0];
      if (anchorBuilding) {
        anchor = {
          x: anchorBuilding.x + RESIDENCES[anchorType].width / 2,
          y: anchorBuilding.y + RESIDENCES[anchorType].height / 2,
        };
      }
    }

    const position = findTutorialPlacementPosition(
      type,
      city,
      visibleCities,
      visibleResidentialBuildings,
      visibleRoads,
      (x, y) => LAND_TILE_IDS.has(generator.getTileAt(x, y).tileId),
      generator.config,
      anchor,
    );
    if (!position) {
      setTutorialPlacementFocus((current) => (current ? null : current));
      return;
    }

    const definition = RESIDENCES[type];
    setTutorialPlacementFocus({ position, type });
    if (tutorialCameraRestoredStepRef.current !== tutorialStepIndex) {
      const stageId = getTutorialStepState(tutorialStepIndex, tutorialProgress).id;
      focusLocationOnMap(
        position.x + definition.width / 2,
        position.y + definition.height / 2,
        Math.max(definition.width, definition.height) * 3 + 6,
        stageId,
      );
    }
    tutorialPlacementFocusKeyRef.current = focusKey;
  }, [
    activeMunicipalityId,
    focusLocationOnMap,
    hasLoadedPreferredCity,
    isTutorialOpen,
    preferredCity?.id,
    residencePlacementType,
    selectedCity?.id,
    tutorialOwnedFullBuildings,
    tutorialStepIndex,
    tutorialProgress,
    visibleCities,
    visibleResidentialBuildings,
    visibleRoads,
  ]);

  useEffect(() => {
    if (!isTutorialOpen) {
      tutorialWorldFocusRef.current = null;
      return;
    }

    const stage = getTutorialStepState(tutorialStepIndex, tutorialProgress);
    const availableCities = visibleCities.filter(
      (city) => !city.id.startsWith('pending-'),
    );
    const city =
      availableCities.find((item) => item.id === selectedCity?.id) ??
      availableCities.find((item) => item.id === activeMunicipalityId) ??
      availableCities.find((item) => item.id === preferredCity?.id) ??
      availableCities.reduce<CityAssembly | null>(
        (current, item) =>
          current === null ||
          item.population > current.population ||
          (item.population === current.population &&
            item.id.localeCompare(current.id) < 0)
            ? item
            : current,
        null,
      );
    if (!city) return;

    const cityBuildings = tutorialOwnedFullBuildings.filter(
      (building) => building.cityId === city.id,
    );
    const getBuildingById = (id: string | null) =>
      cityBuildings.find((building) => building.id === id);
    const getBuildingByNumber = (type: ResidenceType, first: boolean) => {
      const buildings = cityBuildings
        .filter((building) => building.type === type)
        .sort(
          (firstBuilding, secondBuilding) =>
            (firstBuilding.buildingNumber ?? 0) -
              (secondBuilding.buildingNumber ?? 0) ||
            firstBuilding.id.localeCompare(secondBuilding.id),
        );
      return first ? buildings[0] : buildings[buildings.length - 1];
    };
    const getNearestWarehouse = (building: ResidentialBuilding | undefined) =>
      cityBuildings
        .filter((candidate) => candidate.type === 'warehouse')
        .sort((first, second) => {
          const targetX = building
            ? building.x + RESIDENCES[building.type].width / 2
            : city.centerX;
          const targetY = building
            ? building.y + RESIDENCES[building.type].height / 2
            : city.centerY;
          return (
            Math.hypot(
              first.x + RESIDENCES.warehouse.width / 2 - targetX,
              first.y + RESIDENCES.warehouse.height / 2 - targetY,
            ) -
            Math.hypot(
              second.x + RESIDENCES.warehouse.width / 2 - targetX,
              second.y + RESIDENCES.warehouse.height / 2 - targetY,
            )
          );
        })[0];
    let target: ResidentialBuilding | undefined;
    if (
      tutorialStepIndex === 13 &&
      (stage.id === 'chacara-production-select' ||
        stage.id === 'chacara-production-change' ||
        stage.id === 'chacara-production-save')
    ) {
      target =
        getBuildingById(tutorialProgress.tutorialChacaraId) ??
        getBuildingByNumber('chacara', true);
    } else if (
      tutorialStepIndex === 15 &&
      (stage.id === 'casa-rural-first-select' ||
        stage.id === 'casa-rural-first-product')
    ) {
      target =
        getBuildingById(tutorialProgress.tutorialFirstCasaRuralId) ??
        getBuildingByNumber('casa_rural', true);
    } else if (
      tutorialStepIndex === 16 &&
      (stage.id === 'casa-rural-second-wait' ||
        stage.id === 'casa-rural-second' ||
        stage.id === 'casa-rural-second-select' ||
        stage.id === 'casa-rural-second-change-product' ||
        stage.id === 'casa-rural-second-save-product')
    ) {
      target =
        getBuildingById(tutorialProgress.tutorialSecondCasaRuralId) ??
        getBuildingByNumber('casa_rural', false);
    } else if (
      tutorialStepIndex === 17 &&
      (stage.id === 'link-chacara-select' || stage.id === 'link-chacara')
    ) {
      const chacara =
        getBuildingById(tutorialProgress.tutorialChacaraId) ??
        getBuildingByNumber('chacara', true);
      target =
        stage.id === 'link-chacara' && tutorialProgress.isLinkingWarehouse
          ? getNearestWarehouse(chacara)
          : chacara;
    } else if (
      tutorialStepIndex === 20 &&
      (stage.id === 'shop-wait-for-completion' ||
        stage.id === 'shop-link-select' ||
        stage.id === 'link-shop')
    ) {
      const shop =
        getBuildingById(tutorialProgress.tutorialShopId) ??
        getBuildingByNumber(tutorialProgress.tutorialShopType, false);
      target =
        stage.id === 'link-shop' && tutorialProgress.isLinkingWarehouse
          ? getNearestWarehouse(shop)
          : shop;
    }

    if (!target) {
      tutorialWorldFocusRef.current = null;
      return;
    }
    const focusKey = `${tutorialStepIndex}:${stage.id}:${target.id}`;
    if (tutorialWorldFocusRef.current === focusKey) return;
    tutorialWorldFocusRef.current = focusKey;
    if (tutorialCameraRestoredStepRef.current === tutorialStepIndex) return;

    const definition = RESIDENCES[target.type];
    focusLocationOnMap(
      target.x + definition.width / 2,
      target.y + definition.height / 2,
      Math.max(definition.width, definition.height) * 3 + 6,
      stage.id,
    );
  }, [
    activeMunicipalityId,
    focusLocationOnMap,
    isTutorialOpen,
    preferredCity?.id,
    selectedCity?.id,
    tutorialOwnedFullBuildings,
    tutorialProgress,
    tutorialStepIndex,
    visibleCities,
  ]);

  useEffect(() => {
    if (
      !isTutorialOpen ||
      tutorialStepIndex !== 7 ||
      !showInfluence ||
      selectedResidence?.type !== 'warehouse'
    ) {
      tutorialInfluenceFocusRef.current = null;
      return;
    }
    if (tutorialInfluenceFocusRef.current === selectedResidence.id) return;
    tutorialInfluenceFocusRef.current = selectedResidence.id;
    if (tutorialCameraRestoredStepRef.current === tutorialStepIndex) return;

    const definition = RESIDENCES.warehouse;
    focusLocationOnMap(
      selectedResidence.x + definition.width / 2,
      selectedResidence.y + definition.height / 2,
      LINK_RADIUS * 2 + 20,
      getTutorialStepState(tutorialStepIndex, tutorialProgress).id,
    );
  }, [
    focusLocationOnMap,
    isTutorialOpen,
    selectedResidence?.id,
    selectedResidence?.type,
    selectedResidence?.x,
    selectedResidence?.y,
    showInfluence,
    tutorialProgress,
    tutorialStepIndex,
  ]);

  useEffect(() => {
    if (
      isTutorialOpen &&
      tutorialStepIndex === 8 &&
      selectedResidence?.type === 'warehouse' &&
      activeCategory !== null
    ) {
      setActiveCategory(null);
    }
  }, [
    activeCategory,
    isTutorialOpen,
    selectedResidence?.type,
    tutorialStepIndex,
  ]);

  useEffect(() => {
    setResidenceBenefit(null);
    if (!selectedResidenceKey || selectedResidence?.status !== 'completed' ||
        RESIDENCES[selectedResidence.type].kind !== 'residence') return;
    let cancelled = false;
    cityRequest<ResidenceBenefitCalculation>(
      `/api/residential-buildings/${selectedResidenceKey}/residence-benefit`,
    )
      .then((calculation) => {
        if (!cancelled) setResidenceBenefit(calculation);
      })
      .catch((error: unknown) => {
        console.error('Não foi possível consultar o benefício da residência:', error);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedResidence?.status, selectedResidence?.type, selectedResidence?.rent, selectedResidenceKey]);

  useEffect(() => {
    setIsResidenceOwner(false);
    setWorkSettingsError('');
    if (!selectedResidenceKey) return;
    let cancelled = false;
    cityRequest<{ isOwner: boolean }>(`/api/residential-buildings/${selectedResidenceKey}/ownership`)
      .then((result) => {
        if (!cancelled) setIsResidenceOwner(result.isOwner);
      })
      .catch((error: unknown) => {
        console.error('Não foi possível consultar o dono da construção:', error);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedResidenceKey]);

  useEffect(() => {
    setStockUpgradeQuotes([]);
    if (
      !selectedResidenceKey ||
      !isResidenceOwner ||
      selectedResidence?.status !== 'completed'
    ) return;
    let cancelled = false;
    cityRequest<{ quotes: StockCapacityUpgradeQuote[] }>(
      `/api/residential-buildings/${selectedResidenceKey}/stock-upgrades`,
    )
      .then(({ quotes }) => {
        if (!cancelled) setStockUpgradeQuotes(quotes);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setWorkSettingsError(
            error instanceof Error ? error.message : 'Não foi possível consultar os upgrades de estoque.',
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selectedResidenceKey, selectedResidence?.status, isResidenceOwner]);

  useEffect(() => {
    warehouseSelectionRequestRef.current += 1;
    setIsWarehouseOpen(false);
    setWarehouseError('');
    setWarehouseSettings(new Map());
    setWarehouseAutomation(DEFAULT_WAREHOUSE_AUTOMATION_SETTINGS);
    setWarehouseAutomationLoaded(false);
    setWarehouseStock(new Map());
    setWarehouseGalpaoStock(new Map());
    setWarehouseLinkedGalpaoCount(0);
    setWarehouseAveragePrices(new Map());
    setWarehouseEstimatedUnitCosts(new Map());
    setWarehouseStockLoaded(false);
    setWarehouseDemand(null);
    setWarehouseSupplierMessage('');
    setIsExportImportOpen(false);
    setExportImportData(null);
    setExportImportProductId('');
    setExportImportError('');
    setExportImportMessage('');
    exportImportRequestRef.current += 1;
    setIsConsumptionOpen(false);
    setConsumptionError('');
    setConsumption(new Map());
    setIsHistoryOpen(false);
    setHistoryError('');
    setHistoryDays([]);
    setIsCommerceHistoryOpen(false);
    setCommerceHistoryError('');
    setCommerceHistoryDays([]);
    setIsWarehouseLogOpen(false);
    setWarehouseLogError('');
    setWarehouseLogDays([]);
    setWarehouseLogEvents([]);
  }, [selectedResidenceKey]);

  const openWarehouseLog = async (buildingId: string) => {
    setIsWarehouseLogOpen(true);
    setIsWarehouseLogLoading(true);
    setWarehouseLogError('');
    try {
      const result = await cityRequest<{ days: WarehouseLogDay[]; events: WarehouseLogEvent[] }>(
        `/api/residential-buildings/${buildingId}/warehouse-log`,
      );
      setWarehouseLogDays(result.days);
      setWarehouseLogEvents(result.events);
    } catch (error) {
      setWarehouseLogError(error instanceof Error ? error.message : 'Não foi possível carregar o histórico.');
    } finally {
      setIsWarehouseLogLoading(false);
    }
  };

  const openProductionHistory = async (buildingId: string) => {
    setIsHistoryOpen(true);
    setIsHistoryLoading(true);
    setHistoryError('');
    try {
      const result = await cityRequest<{ days: ProductionDay[] }>(
        `/api/residential-buildings/${buildingId}/production-history`,
      );
      setHistoryDays(result.days);
    } catch (error) {
      setHistoryError(error instanceof Error ? error.message : 'Não foi possível carregar o histórico.');
    } finally {
      setIsHistoryLoading(false);
    }
  };

  const openCommerceHistory = async (buildingId: string) => {
    setIsCommerceHistoryOpen(true);
    setIsCommerceHistoryLoading(true);
    setCommerceHistoryError('');
    try {
      const result = await cityRequest<{ days: CommerceDay[] }>(
        `/api/residential-buildings/${buildingId}/commerce-history`,
      );
      setCommerceHistoryDays(result.days);
    } catch (error) {
      setCommerceHistoryError(error instanceof Error ? error.message : 'Não foi possível carregar o histórico.');
    } finally {
      setIsCommerceHistoryLoading(false);
    }
  };

  const loadAccounting = async (
    periodDays: AccountingPeriodDays = accountingPeriodDays,
    weekOffset: AccountingWeekOffset = accountingWeekOffset,
    cityId: string | null = accountingCityId,
  ) => {
    setIsAccountingOpen(true);
    setIsAccountingLoading(true);
    setAccountingError('');
    setAccountingSummary(null);
    try {
      setAccountingSummary(
        await cityRequest<AccountingSummary>(
          `/api/accounting?days=${periodDays}&week=${weekOffset}${
            cityId ? `&city=${encodeURIComponent(cityId)}` : ''
          }`,
        ),
      );
    } catch (error) {
      setAccountingError(error instanceof Error ? error.message : 'Não foi possível carregar o painel contábil.');
    } finally {
      setIsAccountingLoading(false);
    }
  };

  const loadRankings = async (
    periodDays: LeaderboardPeriodDays = rankingPeriodDays,
  ) => {
    setIsRankingOpen(true);
    setIsRankingLoading(true);
    setRankingError('');
    setRankingSummary(null);
    try {
      setRankingSummary(
        await cityRequest<LeaderboardSummary>(`/api/rankings?days=${periodDays}`),
      );
    } catch (error) {
      setRankingError(error instanceof Error ? error.message : 'Não foi possível carregar o ranking.');
    } finally {
      setIsRankingLoading(false);
    }
  };

  const loadPerformanceLogs = async () => {
    setIsPerformanceLogLoading(true);
    setPerformanceLogError('');
    try {
      const result = await cityRequest<{
        logs: PerformanceLogRecord[];
        websocketTraffic: WebSocketTrafficSnapshot;
        databaseQueryTraffic: DatabaseQueryTrafficSnapshot;
      }>('/api/performance-logs');
      setPerformanceLogs(result.logs);
      setWebsocketTraffic(result.websocketTraffic);
      setDatabaseQueryTraffic(result.databaseQueryTraffic);
    } catch (error) {
      setPerformanceLogError(error instanceof Error ? error.message : 'Não foi possível carregar os logs.');
    } finally {
      setIsPerformanceLogLoading(false);
    }
  };

  const togglePerformanceLogs = () => {
    const shouldOpen = !isPerformanceLogOpen;
    setIsAccountingOpen(false);
    setIsRankingOpen(false);
    setIsMasterPanelOpen(false);
    setIsPerformanceLogOpen(shouldOpen);
    if (shouldOpen) void loadPerformanceLogs();
  };

  const toggleAccounting = () => {
    closeCityZoneEditor();
    setActiveCategory(null);
    setIsProductCatalogOpen(false);
    setIsDemolitionMode(false);
    setDemolitionMessage('');
    setIsPlacingCity(false);
    setIsPlacingRoads(false);
    setResidencePlacementType(null);
    setResidencePlacementMessage('');
    setRoadPlacementMessage('');
    setIsRankingOpen(false);
    setIsPerformanceLogOpen(false);
    if (isAccountingOpen) {
      setIsAccountingOpen(false);
    } else {
      void loadAccounting();
    }
  };

  const toggleRankings = () => {
    if (isRankingOpen) {
      setIsRankingOpen(false);
      return;
    }
    closeCityZoneEditor();
    setActiveCategory(null);
    setIsProductCatalogOpen(false);
    setIsDemolitionMode(false);
    setDemolitionMessage('');
    setIsPlacingCity(false);
    setIsPlacingRoads(false);
    setResidencePlacementType(null);
    setResidencePlacementMessage('');
    setRoadPlacementMessage('');
    setIsAccountingOpen(false);
    setIsPerformanceLogOpen(false);
    setIsMasterPanelOpen(false);
    void loadRankings();
  };

  const viewAccountingBuilding = (position: AccountingBuildingPosition) => {
    const building = visibleResidentialBuildings.find((item) => item.id === position.id);
    if (!building) {
      setAccountingError('Essa construção não está disponível no mapa. Atualize a página e tente novamente.');
      return;
    }
    const stage = worldStageRef.current;
    if (stage) {
      const { width, height } = RESIDENCES[building.type];
      const tilePixels = BASE_TILE_SIZE * camera.zoom;
      setCamera({
        x: stage.clientWidth / 2 - (building.x + width / 2) * tilePixels,
        y: stage.clientHeight / 2 - (building.y + height / 2) * tilePixels,
        zoom: camera.zoom,
      });
    }
    setSelectedTile(null);
    setHoveredTile(null);
    setSelectedResidenceId(building.id);
    setIsAccountingOpen(false);
  };

  const focusDemolitionTarget = (
    x: number,
    y: number,
    width: number,
    height: number,
  ) => {
    const stage = worldStageRef.current;
    if (!stage) return;
    const panelWidth = Math.min(DEMOLITION_DRAWER_WIDTH, stage.clientWidth * 0.72);
    const visibleWidth = Math.max(1, stage.clientWidth - panelWidth - 12);
    const visibleHeight = Math.max(1, stage.clientHeight - 80);
    const zoom = Math.min(
      0.75,
      visibleWidth / (width * BASE_TILE_SIZE * 1.35),
      visibleHeight / (height * BASE_TILE_SIZE * 1.35),
    );
    const tilePixels = BASE_TILE_SIZE * zoom;
    setCamera({
      x: visibleWidth / 2 - (x + width / 2) * tilePixels,
      y: stage.clientHeight / 2 - (y + height / 2) * tilePixels,
      zoom,
    });
    setSelectedTile(null);
    setHoveredTile(null);
    setSelectedResidenceId(null);
  };

  const selectDemolitionItem = (itemId: DemolitionItemId) => {
    setSelectedDemolitionItem(itemId);
    setDemolitionPanelMessage('');
    setDemolitionMessage('');
    if (itemId === 'road') {
      const city = ownedRoadCities[0];
      if (!city) return;
      focusDemolitionTarget(city.firstRoad.x, city.firstRoad.y, 1, 1);
      return;
    }

    const building = visibleResidentialBuildings
      .filter(
        (candidate) =>
          candidate.type === itemId &&
          candidate.isOwnedByCurrentUser &&
          !candidate.id.startsWith('pending-'),
      )
      .sort((first, second) =>
        first.y - second.y ||
        first.x - second.x ||
        first.id.localeCompare(second.id),
      )[0];
    if (!building) {
      setDemolitionPanelMessage('Não foi possível localizar uma construção desse tipo.');
      return;
    }
    const definition = RESIDENCES[building.type];
    focusDemolitionTarget(building.x, building.y, definition.width, definition.height);
  };

  const openConsumption = async (buildingId: string) => {
    localDemandRequestRef.current += 1;
    setIsLocalDemandOpen(false);
    setIsLocalDemandLoading(false);
    const requestId = ++consumptionRequestRef.current;
    setReturnToCityAfterConsumption(false);
    setConsumptionScope('RESIDÊNCIA');
    setConsumptionTitle('Consumo da casa');
    setIsConsumptionOpen(true);
    setIsConsumptionLoading(true);
    setConsumptionError('');
    setConsumption(new Map());
    setCommerceBasketCosts(null);
    setBaseConsumptionByProduct({});
    setWellbeingContributionByProduct({});
    setWellbeingContributionDetailsByProduct({});
    try {
      const result = await cityRequest<{
        products: ProductConsumption[];
        wellbeingContributionByProduct: Record<string, number>;
        wellbeingContributionDetailsByProduct: Record<
          string,
          Omit<ResidenceProductWellbeingContribution, 'totalContribution'>
        >;
        commerceBasketCosts: Record<BasketType, number> | null;
      }>(
        `/api/residential-buildings/${buildingId}/consumption`,
      );
      if (consumptionRequestRef.current === requestId) {
        setConsumption(new Map(result.products.map((item) => [item.productId, item])));
        setCommerceBasketCosts(result.commerceBasketCosts);
        setWellbeingContributionByProduct(result.wellbeingContributionByProduct);
        setWellbeingContributionDetailsByProduct(result.wellbeingContributionDetailsByProduct);
      }
    } catch (error) {
      if (consumptionRequestRef.current === requestId) {
        setConsumptionError(error instanceof Error ? error.message : 'Não foi possível carregar o consumo.');
      }
    } finally {
      if (consumptionRequestRef.current === requestId) setIsConsumptionLoading(false);
    }
  };

  const openCityConsumption = async (city: CityAssembly) => {
    localDemandRequestRef.current += 1;
    setIsLocalDemandOpen(false);
    setIsLocalDemandLoading(false);
    const requestId = ++consumptionRequestRef.current;
    setIsCityModalOpen(false);
    setReturnToCityAfterConsumption(true);
    setConsumptionScope('CIDADE');
    setConsumptionTitle(`Consumo médio: ${city.name}`);
    setIsConsumptionOpen(true);
    setIsConsumptionLoading(true);
    setConsumptionError('');
    setConsumption(new Map());
    setCommerceBasketCosts(null);
    setBaseConsumptionByProduct({});
    setWellbeingContributionByProduct({});
    setWellbeingContributionDetailsByProduct({});
    try {
      const result = await cityRequest<{
        products: ProductConsumption[];
        baseConsumptionByProduct: Record<string, number>;
      }>(
        `/api/cities/${city.id}/consumption`,
      );
      if (consumptionRequestRef.current === requestId) {
        setConsumption(new Map(result.products.map((item) => [item.productId, item])));
        setBaseConsumptionByProduct(result.baseConsumptionByProduct);
      }
    } catch (error) {
      if (consumptionRequestRef.current === requestId) {
        setConsumptionError(error instanceof Error ? error.message : 'Não foi possível carregar o consumo da cidade.');
      }
    } finally {
      if (consumptionRequestRef.current === requestId) setIsConsumptionLoading(false);
    }
  };

  const closeConsumption = () => {
    consumptionRequestRef.current += 1;
    setIsConsumptionOpen(false);
    setIsConsumptionLoading(false);
    if (returnToCityAfterConsumption) {
      setIsCityModalOpen(true);
      setReturnToCityAfterConsumption(false);
    }
  };

  const openLocalDemand = async (buildingId: string) => {
    consumptionRequestRef.current += 1;
    setIsConsumptionOpen(false);
    setIsConsumptionLoading(false);
    setReturnToCityAfterConsumption(false);
    const requestId = ++localDemandRequestRef.current;
    setIsLocalDemandOpen(true);
    setIsLocalDemandLoading(true);
    setLocalDemandError('');
    setLocalDemandSummary(null);
    try {
      const result = await cityRequest<LocalDemandSummary>(
        `/api/residential-buildings/${buildingId}/local-demand`,
      );
      if (localDemandRequestRef.current === requestId) {
        setLocalDemandSummary(result);
      }
    } catch (error) {
      if (localDemandRequestRef.current === requestId) {
        setLocalDemandError(
          error instanceof Error ? error.message : 'Não foi possível carregar a demanda local.',
        );
      }
    } finally {
      if (localDemandRequestRef.current === requestId) setIsLocalDemandLoading(false);
    }
  };

  const closeLocalDemand = () => {
    localDemandRequestRef.current += 1;
    setIsLocalDemandOpen(false);
    setIsLocalDemandLoading(false);
  };

  const openShopCompetition = async (buildingId: string) => {
    consumptionRequestRef.current += 1;
    localDemandRequestRef.current += 1;
    setIsConsumptionOpen(false);
    setIsConsumptionLoading(false);
    setIsLocalDemandOpen(false);
    setIsLocalDemandLoading(false);
    const requestId = ++competitionRequestRef.current;
    setIsCompetitionOpen(true);
    setIsCompetitionLoading(true);
    setCompetitionError('');
    setCompetitionSummary(null);
    try {
      const result = await cityRequest<ShopCompetitionSummary>(
        `/api/residential-buildings/${buildingId}/competition`,
      );
      if (competitionRequestRef.current === requestId) setCompetitionSummary(result);
    } catch (error) {
      if (competitionRequestRef.current === requestId) {
        setCompetitionError(
          error instanceof Error ? error.message : 'Não foi possível carregar a concorrência.',
        );
      }
    } finally {
      if (competitionRequestRef.current === requestId) setIsCompetitionLoading(false);
    }
  };

  const closeShopCompetition = () => {
    competitionRequestRef.current += 1;
    setIsCompetitionOpen(false);
    setIsCompetitionLoading(false);
  };

  const loadDynamicPricePreview = async (buildingId: string) => {
    const result = await cityRequest<ShopCompetitionSummary>(
      `/api/residential-buildings/${buildingId}/competition?dynamicPricePreview=1`,
    );
    if (!result.dynamicPricePreview) {
      throw new Error('Não foi possível calcular o próximo preço dinâmico.');
    }
    return result.dynamicPricePreview;
  };
  const loadAvailabilityPricePreview = async (buildingId: string) => {
    const result = await cityRequest<ShopCompetitionSummary>(
      `/api/residential-buildings/${buildingId}/competition?availabilityPricePreview=1`,
    );
    if (!result.availabilityPricePreview) {
      throw new Error('Não foi possível calcular o próximo preço de disponibilidade.');
    }
    return result.availabilityPricePreview;
  };

  const viewCompetitionBuilding = (buildingId: string) => {
    const building = visibleResidentialBuildings.find((item) => item.id === buildingId);
    if (!building) {
      setCompetitionError('Essa loja não está disponível no mapa. Atualize a página e tente novamente.');
      return;
    }
    const stage = worldStageRef.current;
    if (stage) {
      const { width, height } = RESIDENCES[building.type];
      const tilePixels = BASE_TILE_SIZE * camera.zoom;
      setCamera({
        x: stage.clientWidth / 2 - (building.x + width / 2) * tilePixels,
        y: stage.clientHeight / 2 - (building.y + height / 2) * tilePixels,
        zoom: camera.zoom,
      });
    }
    closeShopCompetition();
    setSelectedTile(null);
    setHoveredTile(null);
    setSelectedResidenceId(building.id);
  };

  const refreshWarehouse = async (buildingId: string, includeSettings = false): Promise<boolean> => {
    const requestVersion = warehouseSelectionRequestRef.current;
    try {
      const result = await cityRequest<{
        settings: WarehouseProductSetting[];
        automation: WarehouseAutomationSettings;
        stock: { productId: string; quantity: number }[];
        galpaoStock: { productId: string; quantity: number }[];
        linkedGalpaoCount: number;
        averagePrices: { productId: string; averagePrice: number }[];
        estimatedUnitCosts: { productId: string; unitCost: number | null }[];
        demand: WarehouseDemand;
      }>(`/api/residential-buildings/${buildingId}/warehouse`);
      if (requestVersion !== warehouseSelectionRequestRef.current) return false;
      setWarehouseDemand(result.demand);
      setWarehouseAutomation(result.automation);
      setWarehouseAutomationLoaded(true);
      if (includeSettings) {
        setWarehouseSettings(new Map(result.settings.map((setting) => [setting.productId, setting])));
      }
      setWarehouseStock(new Map(result.stock.map((item) => [item.productId, item.quantity])));
      setWarehouseGalpaoStock(
        new Map(result.galpaoStock.map((item) => [item.productId, item.quantity])),
      );
      setWarehouseLinkedGalpaoCount(result.linkedGalpaoCount);
      setWarehouseAveragePrices(
        new Map(result.averagePrices.map((item) => [item.productId, item.averagePrice])),
      );
      setWarehouseEstimatedUnitCosts(
        new Map(result.estimatedUnitCosts.map((item) => [item.productId, item.unitCost])),
      );
      setWarehouseStockLoaded(true);
      setWarehouseError('');
      return true;
    } catch (error) {
      setWarehouseError(error instanceof Error ? error.message : 'Não foi possível carregar o armazém.');
      return false;
    }
  };

  const searchWarehouseSuppliers = async (buildingId: string) => {
    setIsSearchingSuppliers(true);
    setWarehouseError('');
    setWarehouseSupplierMessage('');
    try {
      const result = await cityRequest<{
        trades: { productId: string; quantity: number }[];
      }>(`/api/residential-buildings/${buildingId}/warehouse/suppliers`, { method: 'POST' });
      setWarehouseSupplierMessage(
        result.trades.length
          ? `${result.trades.length} compra(s) realizada(s); estoque atualizado.`
          : 'Nenhum fornecedor elegível ou nenhuma necessidade de compra no momento.',
      );
      const refreshed = await refreshWarehouse(buildingId);
      if (!refreshed) {
        setWarehouseSupplierMessage('Compra processada; não foi possível atualizar o estoque exibido.');
      }
      await refreshLocalResources();
      try {
        const wallet = await cityRequest<{ balance: number }>('/api/wallet');
        setBalance(wallet.balance);
      } catch (error) {
        console.error('A compra foi concluída, mas não foi possível atualizar o saldo exibido:', error);
      }
    } catch (error) {
      setWarehouseError(error instanceof Error ? error.message : 'Não foi possível procurar fornecedores.');
    } finally {
      setIsSearchingSuppliers(false);
    }
  };

  const refreshWarehouseRef = useRef(refreshWarehouse);
  useEffect(() => {
    refreshWarehouseRef.current = refreshWarehouse;
  }, [refreshWarehouse]);

  useEffect(() => {
    if (selectedResidenceKey && selectedResidence && isStorageBuilding(selectedResidence.type)) {
      void refreshWarehouseRef.current(selectedResidenceKey);
    }
  }, [selectedResidenceKey, selectedResidence?.type]);

  useEffect(() => {
    if (
      !selectedResidenceKey ||
      !selectedResidence ||
      !isStorageBuilding(selectedResidence.type) ||
      !warehouseStockLoaded
    ) return;
    const timer = window.setInterval(() => {
      void refreshWarehouseRef.current(selectedResidenceKey);
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [selectedResidenceKey, selectedResidence?.type, warehouseStockLoaded]);

  const openWarehouse = async (buildingId: string) => {
    setIsWarehouseOpen(true);
    setWarehouseError('');
    setWarehouseSupplierMessage('');
    await refreshWarehouse(buildingId, true);
  };

  const refreshExportImportMarket = useCallback(
    async (buildingId: string, productId: string, showLoading = true) => {
      const requestId = ++exportImportRequestRef.current;
      if (showLoading) setExportImportLoading(true);
      setExportImportError('');
      const query = productId ? `?productId=${encodeURIComponent(productId)}` : '';
      try {
        const result = await cityRequest<ExportImportMarketData>(
          `/api/residential-buildings/${buildingId}/export-import${query}`,
        );
        if (requestId === exportImportRequestRef.current) setExportImportData(result);
      } catch (error) {
        if (requestId === exportImportRequestRef.current) {
          setExportImportError(
            error instanceof Error ? error.message : 'Não foi possível carregar o mercado.',
          );
        }
      } finally {
        if (requestId === exportImportRequestRef.current && showLoading) {
          setExportImportLoading(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    if (isExportImportOpen && selectedResidenceKey && selectedResidence?.type === 'export_import_center') {
      void refreshExportImportMarket(selectedResidenceKey, exportImportProductId);
    }
  }, [
    exportImportProductId,
    isExportImportOpen,
    refreshExportImportMarket,
    selectedResidence?.type,
    selectedResidenceKey,
  ]);

  useEffect(() => {
    if (!isExportImportOpen || !selectedResidenceKey) return;
    const timer = window.setInterval(() => {
      void refreshExportImportMarket(selectedResidenceKey, exportImportProductId, false);
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [
    exportImportProductId,
    isExportImportOpen,
    refreshExportImportMarket,
    selectedResidenceKey,
  ]);

  const createExportImportOffer = async (offer: {
    productId: string;
    quantity: number;
    unitPrice: number;
  }) => {
    if (!selectedResidenceKey) return;
    setExportImportBusy(true);
    setExportImportError('');
    setExportImportMessage('');
    try {
      await cityRequest(`/api/residential-buildings/${selectedResidenceKey}/export-import/offers`, {
        method: 'POST',
        body: JSON.stringify(offer),
      });
      setExportImportMessage('Oferta publicada e estoque reservado.');
      await refreshExportImportMarket(selectedResidenceKey, exportImportProductId);
      await refreshLocalResources();
    } catch (error) {
      setExportImportError(error instanceof Error ? error.message : 'Não foi possível publicar a oferta.');
    } finally {
      setExportImportBusy(false);
    }
  };

  const createExportImportBuyOffer = async (offer: {
    productId: string;
    quantity: number;
    maxUnitPriceIncludingTaxes: number;
    maxBuyerWorkPointsPerUnit: number;
  }) => {
    if (!selectedResidenceKey) return;
    setExportImportBusy(true);
    setExportImportError('');
    setExportImportMessage('');
    try {
      await cityRequest(
        `/api/residential-buildings/${selectedResidenceKey}/export-import/buy-offers`,
        { method: 'POST', body: JSON.stringify(offer) },
      );
      setExportImportMessage('Oferta de compra publicada; o pagamento ocorre somente quando ela for atendida.');
      await refreshExportImportMarket(selectedResidenceKey, exportImportProductId);
    } catch (error) {
      setExportImportError(
        error instanceof Error ? error.message : 'Não foi possível publicar a oferta de compra.',
      );
    } finally {
      setExportImportBusy(false);
    }
  };

  const cancelExportImportOffer = async (sellerCenterId: string, offerId: string) => {
    if (!selectedResidenceKey) return;
    setExportImportBusy(true);
    setExportImportError('');
    setExportImportMessage('');
    try {
      await cityRequest(
        `/api/residential-buildings/${sellerCenterId}/export-import/offers/${offerId}`,
        { method: 'DELETE' },
      );
      setExportImportMessage('Oferta cancelada e estoque liberado.');
      await refreshExportImportMarket(selectedResidenceKey, exportImportProductId);
      await refreshLocalResources();
    } catch (error) {
      setExportImportError(error instanceof Error ? error.message : 'Não foi possível cancelar a oferta.');
    } finally {
      setExportImportBusy(false);
    }
  };

  const cancelExportImportBuyOffer = async (buyerCenterId: string, offerId: string) => {
    if (!selectedResidenceKey) return;
    setExportImportBusy(true);
    setExportImportError('');
    setExportImportMessage('');
    try {
      await cityRequest(
        `/api/residential-buildings/${buyerCenterId}/export-import/buy-offers/${offerId}`,
        { method: 'DELETE' },
      );
      setExportImportMessage('Oferta de compra cancelada.');
      await refreshExportImportMarket(selectedResidenceKey, exportImportProductId);
    } catch (error) {
      setExportImportError(
        error instanceof Error ? error.message : 'Não foi possível cancelar a oferta de compra.',
      );
    } finally {
      setExportImportBusy(false);
    }
  };

  const quoteExportImportOffer = useCallback(
    async (offerId: string, quantity: number): Promise<MarketPurchaseQuote> => {
      if (!selectedResidenceKey) throw new Error('Nenhum Centro de Exportação e Importação está selecionado.');
      return cityRequest<MarketPurchaseQuote>(
        `/api/residential-buildings/${selectedResidenceKey}/export-import/offers/${offerId}/quote`,
        { method: 'POST', body: JSON.stringify({ quantity }) },
      );
    },
    [selectedResidenceKey],
  );

  const quoteExportImportBuyOffer = useCallback(
    async (
      offerId: string,
      quantity: number,
      unitPrice: number,
    ): Promise<MarketPurchaseQuote> => {
      if (!selectedResidenceKey) {
        throw new Error('Nenhum Centro de Exportação e Importação está selecionado.');
      }
      return cityRequest<MarketPurchaseQuote>(
        `/api/residential-buildings/${selectedResidenceKey}/export-import/buy-offers/${offerId}/quote`,
        { method: 'POST', body: JSON.stringify({ quantity, unitPrice }) },
      );
    },
    [selectedResidenceKey],
  );

  const buyExportImportOffer = async (offerId: string, quantity: number) => {
    if (!selectedResidenceKey) return;
    setExportImportBusy(true);
    setExportImportError('');
    setExportImportMessage('');
    try {
      const result = await cityRequest<{
        id: string;
        quantity: number;
        remainingQuantity: number;
        status: string;
        expiresDay: string;
      }>(`/api/residential-buildings/${selectedResidenceKey}/export-import/offers/${offerId}/buy`, {
        method: 'POST',
        body: JSON.stringify({ quantity }),
      });
      setExportImportMessage(
        result.status === 'filled'
          ? `Compra concluída imediatamente: ${result.quantity} unidade(s).`
          : result.status === 'open'
            ? `Ordem automática iniciada: ${result.quantity - result.remainingQuantity} de ${result.quantity} unidade(s) adquiridas; o restante será tentado diariamente até ${result.expiresDay}.`
            : 'A oferta deixou de estar disponível antes do início da ordem automática.',
      );
      await refreshExportImportMarket(selectedResidenceKey, exportImportProductId);
      await refreshLocalResources();
      const wallet = await cityRequest<{ balance: number }>('/api/wallet');
      setBalance(wallet.balance);
    } catch (error) {
      setExportImportError(error instanceof Error ? error.message : 'Não foi possível concluir a compra.');
    } finally {
      setExportImportBusy(false);
    }
  };

  const fulfillExportImportBuyOffer = async (
    offerId: string,
    quantity: number,
    unitPrice: number,
  ) => {
    if (!selectedResidenceKey) return;
    setExportImportBusy(true);
    setExportImportError('');
    setExportImportMessage('');
    try {
      const result = await cityRequest<{
        id: string;
        quantity: number;
        remainingQuantity: number;
        status: string;
        expiresDay: string;
      }>(
        `/api/residential-buildings/${selectedResidenceKey}/export-import/buy-offers/${offerId}/fulfill`,
        { method: 'POST', body: JSON.stringify({ quantity, unitPrice }) },
      );
      setExportImportMessage(
        result.status === 'filled'
          ? `Venda concluída imediatamente: ${result.quantity} unidade(s).`
          : result.status === 'open'
            ? `Ordem automática de venda iniciada: ${result.quantity - result.remainingQuantity} de ${result.quantity} unidade(s) vendidas; o restante será tentado diariamente até ${result.expiresDay}.`
            : 'A oferta de compra deixou de estar disponível antes do início da ordem automática.',
      );
      await refreshExportImportMarket(selectedResidenceKey, exportImportProductId);
      await refreshLocalResources();
      const wallet = await cityRequest<{ balance: number }>('/api/wallet');
      setBalance(wallet.balance);
    } catch (error) {
      setExportImportError(
        error instanceof Error ? error.message : 'Não foi possível atender a oferta de compra.',
      );
    } finally {
      setExportImportBusy(false);
    }
  };

  const cancelExportImportAutomaticOrder = async (orderId: string) => {
    if (!selectedResidenceKey) return;
    setExportImportBusy(true);
    setExportImportError('');
    setExportImportMessage('');
    try {
      await cityRequest(
        `/api/residential-buildings/${selectedResidenceKey}/export-import/automatic-orders/${orderId}`,
        { method: 'DELETE' },
      );
      setExportImportMessage('Ordem automática cancelada.');
      await refreshExportImportMarket(selectedResidenceKey, exportImportProductId);
    } catch (error) {
      setExportImportError(
        error instanceof Error ? error.message : 'Não foi possível cancelar a ordem automática.',
      );
    } finally {
      setExportImportBusy(false);
    }
  };

  const saveWarehouseSetting = async (buildingId: string, setting: WarehouseProductSetting) => {
    setIsSavingWorkSettings(true);
    setWarehouseError('');
    try {
      const saved = await cityRequest<WarehouseProductSetting>(
        `/api/residential-buildings/${buildingId}/warehouse`,
        { method: 'PUT', body: JSON.stringify(setting) },
      );
      setWarehouseSettings((current) => new Map(current).set(saved.productId, saved));
    } catch (error) {
      setWarehouseError(error instanceof Error ? error.message : 'Não foi possível salvar o produto.');
    } finally {
      setIsSavingWorkSettings(false);
    }
  };

  const saveWarehouseAutomation = async (
    buildingId: string,
    automation: WarehouseAutomationSettings,
  ) => {
    const requestVersion = warehouseSelectionRequestRef.current;
    setIsSavingWorkSettings(true);
    setWarehouseError('');
    try {
      const saved = await cityRequest<WarehouseAutomationSettings>(
        `/api/residential-buildings/${buildingId}/warehouse/automation`,
        { method: 'PUT', body: JSON.stringify(automation) },
      );
      if (requestVersion === warehouseSelectionRequestRef.current) {
        setWarehouseAutomation(saved);
      }
    } catch (error) {
      setWarehouseError(
        error instanceof Error ? error.message : 'Não foi possível salvar a automação do armazém.',
      );
    } finally {
      setIsSavingWorkSettings(false);
    }
  };

  const linkWarehouse = async (
    buildingId: string,
    warehouseId: string | null,
    linked = true,
  ) => {
    setIsSavingWorkSettings(true);
    setWorkSettingsError('');
    try {
      await cityRequest<ResidentialBuilding>(`/api/residential-buildings/${buildingId}/warehouse-link`, {
        method: 'PUT',
        body: JSON.stringify({ warehouseId, linked }),
      });
    } catch (error) {
      setWorkSettingsError(error instanceof Error ? error.message : 'Não foi possível atualizar o vínculo.');
    } finally {
      setLinkingFromId(null);
      setIsSavingWorkSettings(false);
    }
  };

  const plantCrop = async (buildingId: string) => {
    setIsSavingWorkSettings(true);
    setWorkSettingsError('');
    try {
      await cityRequest<ResidentialBuilding>(`/api/residential-buildings/${buildingId}/plant`, {
        method: 'POST',
      });
    } catch (error) {
      setWorkSettingsError(error instanceof Error ? error.message : 'Não foi possível plantar.');
    } finally {
      setIsSavingWorkSettings(false);
    }
  };

  const saveFarmAutomation = async (buildingId: string, settings: FarmAutomationSettings) => {
    setIsSavingWorkSettings(true);
    setWorkSettingsError('');
    try {
      await cityRequest<ResidentialBuilding>(
        `/api/residential-buildings/${buildingId}/farm-automation`,
        { method: 'PUT', body: JSON.stringify(settings) },
      );
    } catch (error) {
      setWorkSettingsError(
        error instanceof Error ? error.message : 'Não foi possível salvar a automação da fazenda.',
      );
    } finally {
      setIsSavingWorkSettings(false);
    }
  };

  const saveGalpaoCollection = async (buildingId: string, active: boolean): Promise<boolean> => {
    setIsSavingWorkSettings(true);
    setWorkSettingsError('');
    try {
      const saved = await cityRequest<{ collectActive: boolean }>(
        `/api/residential-buildings/${buildingId}/galpao-automation`,
        { method: 'PUT', body: JSON.stringify({ collectActive: active }) },
      );
      return saved.collectActive;
    } catch (error) {
      setWorkSettingsError(
        error instanceof Error ? error.message : 'Não foi possível salvar a coleta ativa do Galpão.',
      );
      return false;
    } finally {
      setIsSavingWorkSettings(false);
    }
  };

  const saveGalpaoEqualization = async (buildingId: string, active: boolean): Promise<boolean> => {
    setIsSavingWorkSettings(true);
    setWorkSettingsError('');
    try {
      const saved = await cityRequest<{ equalizationActive: boolean }>(
        `/api/residential-buildings/${buildingId}/galpao-automation`,
        { method: 'PUT', body: JSON.stringify({ equalizationActive: active }) },
      );
      return saved.equalizationActive;
    } catch (error) {
      setWorkSettingsError(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar a equalização do estoque entre Galpões.',
      );
      return false;
    } finally {
      setIsSavingWorkSettings(false);
    }
  };

  const beginWarehouseTransfer = (sourceId: string, productId: string) => {
    setIsWarehouseOpen(false);
    setSelectedResidenceId(null);
    setWarehouseTransfer({
      sourceId,
      productId,
      destination: null,
      quote: null,
      isLoadingQuote: false,
      isSubmitting: false,
      error: '',
    });
  };

  const chooseWarehouseTransferDestination = async (
    transfer: WarehouseTransferFlow,
    destination: ResidentialBuilding,
  ) => {
    setSelectedResidenceId(destination.id);
    setWarehouseTransfer((current) =>
      current?.sourceId === transfer.sourceId && current.productId === transfer.productId
        ? { ...current, destination, quote: null, isLoadingQuote: true, error: '' }
        : current,
    );
    try {
      const query = new URLSearchParams({
        destinationId: destination.id,
        productId: transfer.productId,
      });
      const quote = await cityRequest<NonNullable<WarehouseTransferFlow['quote']>>(
        `/api/residential-buildings/${transfer.sourceId}/warehouse-transfer-quote?${query}`,
      );
      setWarehouseTransfer((current) =>
        current?.sourceId === transfer.sourceId &&
        current.productId === transfer.productId &&
        current.destination?.id === destination.id
          ? { ...current, quote, isLoadingQuote: false, error: '' }
          : current,
      );
    } catch (error) {
      setWarehouseTransfer((current) =>
        current?.sourceId === transfer.sourceId && current.productId === transfer.productId
          ? {
              ...current,
              destination: null,
              quote: null,
              isLoadingQuote: false,
              error: error instanceof Error ? error.message : 'Não foi possível verificar esse destino.',
            }
          : current,
      );
    }
  };

  const executeWarehouseTransfer = async (quantity: number) => {
    const destination = warehouseTransfer?.destination;
    if (!warehouseTransfer || !destination) return;
    const transfer = { ...warehouseTransfer, destination };
    setWarehouseTransfer({ ...transfer, isSubmitting: true, error: '' });
    try {
      await cityRequest<{ quantity: number; workPoints: number }>(
        `/api/residential-buildings/${transfer.sourceId}/warehouse-transfer`,
        {
          method: 'POST',
          body: JSON.stringify({
            destinationId: transfer.destination.id,
            productId: transfer.productId,
            quantity,
          }),
        },
      );
      setWarehouseTransfer(null);
      if (isStorageBuilding(transfer.destination.type)) {
        setIsWarehouseOpen(true);
        await refreshWarehouse(transfer.destination.id, true);
      }
    } catch (error) {
      let message = error instanceof Error ? error.message : 'Não foi possível transferir o produto.';
      if (
        error instanceof CityRequestError &&
        (error.code === 'transfer_limit_exceeded' || error.code === 'transfer_stock_changed')
      ) {
        try {
          const query = new URLSearchParams({
            destinationId: transfer.destination.id,
            productId: transfer.productId,
          });
          const quote = await cityRequest<NonNullable<WarehouseTransferFlow['quote']>>(
            `/api/residential-buildings/${transfer.sourceId}/warehouse-transfer-quote?${query}`,
          );
          setWarehouseTransfer({
            ...transfer,
            quote,
            isSubmitting: false,
            error: `${message} O novo limite é ${quote.maxQuantity}.`,
          });
          return;
        } catch (quoteError) {
          message = quoteError instanceof Error ? quoteError.message : message;
        }
      }
      setWarehouseTransfer({ ...transfer, isSubmitting: false, error: message });
    }
  };

  const handleResidenceSelect = (building: WorldBuilding) => {
    if (warehouseTransfer) {
      if (warehouseTransfer.destination) return;
      if (building.id === warehouseTransfer.sourceId) {
        setWarehouseTransfer({
          ...warehouseTransfer,
          error: 'Escolha uma construção de destino diferente do armazém de origem.',
        });
        return;
      }
      if (
        isResidentialBuildingSummary(building) ||
        !building.isOwnedByCurrentUser
      ) {
        setWarehouseTransfer({
          ...warehouseTransfer,
          error: 'O destino precisa ser uma construção sua.',
        });
        return;
      }
      if (building.status !== 'completed') {
        setWarehouseTransfer({
          ...warehouseTransfer,
          error: 'O destino precisa estar concluído.',
        });
        return;
      }
      void chooseWarehouseTransferDestination(warehouseTransfer, building);
      return;
    }
    if (linkingFromId && linkingFromId !== building.id) {
      const linkSource = residentialBuildings.find((item) => item.id === linkingFromId);
      if (
        !isStorageBuilding(building.type) ||
        (linkSource &&
          isWarehouseExtension(linkSource.type) &&
          building.type !== 'warehouse')
      ) {
        setWorkSettingsError(
          linkSource && isWarehouseExtension(linkSource.type)
            ? 'O Galpão só pode ser ligado a um armazém, não a um silo.'
            : 'Escolha um armazém ou silo para criar o vínculo.',
        );
        return;
      }
      void linkWarehouse(linkingFromId, building.id);
      return;
    }
    setLinkingFromId(null);
    setSelectedResidenceId(building.id);
  };

  const moveResidentialBuilding = async (buildingId: string, position: RoadPosition) => {
    setConstructionMessage('');
    try {
      const building = await cityRequest<ResidentialBuilding>(
        `/api/residential-buildings/${buildingId}/position`,
        { method: 'PATCH', body: JSON.stringify(position) },
      );
      setResidentialBuildings((current) =>
        current.map((item) =>
          item.id === building.id
            ? {
                ...building,
                ownerName: building.ownerName ?? item.ownerName,
                isOwnedByCurrentUser: item.isOwnedByCurrentUser,
              }
            : item,
        ),
      );
      setConstructionMessage('Construção reposicionada pela conta Master.');
    } catch (error) {
      setConstructionMessage(
        error instanceof Error ? error.message : 'Não foi possível reposicionar a construção.',
      );
    }
  };

  const toggleBuildingActive = async (buildingId: string, active: boolean) => {
    setIsSavingWorkSettings(true);
    setWorkSettingsError('');
    try {
      const building = await cityRequest<ResidentialBuilding>(
        `/api/residential-buildings/${buildingId}/active`,
        { method: 'PATCH', body: JSON.stringify({ active }) },
      );
      setResidentialBuildings((current) =>
        current.map((item) =>
          item.id === building.id
            ? {
                ...building,
                ownerName: building.ownerName ?? item.ownerName,
                isOwnedByCurrentUser: item.isOwnedByCurrentUser,
              }
            : item,
        ),
      );
    } catch (error) {
      setWorkSettingsError(
        error instanceof Error
          ? error.message
          : 'Não foi possível alterar o estado da construção.',
      );
    } finally {
      setIsSavingWorkSettings(false);
    }
  };

  const saveWorkSettings = async (
    buildingId: string,
    settings: {
      wage: number;
      wageByTechnique: boolean;
      wagePerTechniqueRate: number;
      workHoursPerDay: number;
      desiredWorkers: number;
      desiredWorkersByWorkPoints: boolean;
      desiredWorkPointsPerDay: number;
      maxWorkPointsEnabled: boolean;
      minimumWorkerTechnique: number;
    },
  ) => {
    setIsSavingWorkSettings(true);
    setWorkSettingsError('');
    try {
      const building = await cityRequest<ResidentialBuilding>(
        `/api/residential-buildings/${buildingId}/work-settings`,
        { method: 'PATCH', body: JSON.stringify(settings) },
      );
      setResidentialBuildings((current) =>
        current.map((item) =>
          item.id === building.id
            ? {
                ...building,
                ownerName: building.ownerName ?? item.ownerName,
                isOwnedByCurrentUser: item.isOwnedByCurrentUser,
              }
            : item,
        ),
      );
    } catch (error) {
      setWorkSettingsError(
        error instanceof Error ? error.message : 'Não foi possível salvar as configurações.',
      );
    } finally {
      setIsSavingWorkSettings(false);
    }
  };
  const saveSchoolSettings = async (
    buildingId: string,
    settings: {
      classSize: number;
      minimumStudentQualification: number;
      minimumTeacherQualification: number;
    },
  ) => {
    setIsSavingWorkSettings(true);
    setWorkSettingsError('');
    try {
      const building = await cityRequest<ResidentialBuilding>(
        `/api/residential-buildings/${buildingId}/school-settings`,
        { method: 'PATCH', body: JSON.stringify(settings) },
      );
      setResidentialBuildings((current) =>
        current.map((item) =>
          item.id === building.id
            ? {
                ...building,
                ownerName: building.ownerName ?? item.ownerName,
                isOwnedByCurrentUser: item.isOwnedByCurrentUser,
              }
            : item,
        ),
      );
    } catch (error) {
      setWorkSettingsError(
        error instanceof Error ? error.message : 'Não foi possível salvar as configurações da escola.',
      );
    } finally {
      setIsSavingWorkSettings(false);
    }
  };
  const loadSchoolSummary = useCallback(
    (buildingId: string) =>
      cityRequest<SchoolSummary>(`/api/residential-buildings/${buildingId}/school-summary`),
    [],
  );
  const loadSchoolClasses = useCallback(
    async (buildingId: string) =>
      (await cityRequest<{ classes: SchoolClassSummary[] }>(
        `/api/residential-buildings/${buildingId}/school-classes`,
      )).classes,
    [],
  );
  const simulateSchoolEnrollment = useCallback(
    (buildingId: string, settings: SchoolEnrollmentSimulationSettings) =>
      cityRequest<SchoolEnrollmentSimulation>(
        `/api/residential-buildings/${buildingId}/simulate-school-enrollment`,
        { method: 'POST', body: JSON.stringify(settings) },
      ),
    [],
  );
  const changeSchoolCycle = async (
    buildingId: string,
    action: 'start' | 'stop',
  ) => {
    setIsSavingWorkSettings(true);
    setWorkSettingsError('');
    try {
      const building = await cityRequest<ResidentialBuilding>(
        `/api/residential-buildings/${buildingId}/school-cycle`,
        { method: 'PATCH', body: JSON.stringify({ action }) },
      );
      setResidentialBuildings((current) =>
        current.map((item) =>
          item.id === building.id
            ? {
                ...building,
                ownerName: building.ownerName ?? item.ownerName,
                isOwnedByCurrentUser: item.isOwnedByCurrentUser,
              }
            : item,
        ),
      );
    } catch (error) {
      setWorkSettingsError(
        error instanceof Error ? error.message : 'Não foi possível alterar o ciclo de ensino.',
      );
    } finally {
      setIsSavingWorkSettings(false);
    }
  };
  const saveRent = async (buildingId: string, rent: number) => {
    setIsSavingWorkSettings(true);
    setWorkSettingsError('');
    try {
      const building = await cityRequest<ResidentialBuilding>(
        `/api/residential-buildings/${buildingId}/rent`,
        { method: 'PATCH', body: JSON.stringify({ rent }) },
      );
      setResidentialBuildings((current) =>
        current.map((item) =>
          item.id === building.id
            ? {
                ...building,
                ownerName: building.ownerName ?? item.ownerName,
                isOwnedByCurrentUser: item.isOwnedByCurrentUser,
              }
            : item,
        ),
      );
    } catch (error) {
      setWorkSettingsError(
        error instanceof Error ? error.message : 'Não foi possível salvar o aluguel.',
      );
    } finally {
      setIsSavingWorkSettings(false);
    }
  };
  const savePrice = async (buildingId: string, price: number) => {
    setIsSavingWorkSettings(true);
    setWorkSettingsError('');
    try {
      const building = await cityRequest<ResidentialBuilding>(
        `/api/residential-buildings/${buildingId}/price`,
        { method: 'PATCH', body: JSON.stringify({ price }) },
      );
      setResidentialBuildings((current) =>
        current.map((item) =>
          item.id === building.id
            ? {
                ...building,
                ownerName: building.ownerName ?? item.ownerName,
                isOwnedByCurrentUser: item.isOwnedByCurrentUser,
              }
            : item,
        ),
      );
    } catch (error) {
      setWorkSettingsError(
        error instanceof Error ? error.message : 'Não foi possível salvar o preço.',
      );
    } finally {
      setIsSavingWorkSettings(false);
    }
  };
  const saveDynamicPrice = async (buildingId: string, enabled: boolean) => {
    setIsSavingWorkSettings(true);
    setWorkSettingsError('');
    try {
      const building = await cityRequest<ResidentialBuilding>(
        `/api/residential-buildings/${buildingId}/price`,
        { method: 'PATCH', body: JSON.stringify({ dynamicPriceEnabled: enabled }) },
      );
      setResidentialBuildings((current) =>
        current.map((item) =>
          item.id === building.id
            ? {
                ...building,
                ownerName: building.ownerName ?? item.ownerName,
                isOwnedByCurrentUser: item.isOwnedByCurrentUser,
              }
            : item,
        ),
      );
    } catch (error) {
      setWorkSettingsError(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar a precificação dinâmica.',
      );
    } finally {
      setIsSavingWorkSettings(false);
    }
  };
  const saveAvailabilityPrice = async (buildingId: string, enabled: boolean) => {
    setIsSavingWorkSettings(true);
    setWorkSettingsError('');
    try {
      const building = await cityRequest<ResidentialBuilding>(
        `/api/residential-buildings/${buildingId}/price`,
        { method: 'PATCH', body: JSON.stringify({ dynamicAvailabilityEnabled: enabled }) },
      );
      setResidentialBuildings((current) =>
        current.map((item) =>
          item.id === building.id
            ? {
                ...building,
                ownerName: building.ownerName ?? item.ownerName,
                isOwnedByCurrentUser: item.isOwnedByCurrentUser,
              }
            : item,
        ),
      );
    } catch (error) {
      setWorkSettingsError(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar a maximização de disponibilidade.',
      );
    } finally {
      setIsSavingWorkSettings(false);
    }
  };
  const updateAccountingBuilding = (building: ResidentialBuilding) => {
    setResidentialBuildings((current) =>
      current.map((item) =>
        item.id === building.id
          ? {
              ...building,
              ownerName: building.ownerName ?? item.ownerName,
              isOwnedByCurrentUser: item.isOwnedByCurrentUser,
            }
          : item,
      ),
    );
    setAccountingSummary((current) => current && ({
      ...current,
      shops: current.shops.map((shop) =>
        shop.id === building.id
          ? {
              ...shop,
              status: building.status,
              employed: building.employed,
              desiredWorkers: building.desiredWorkers,
              fixedDesiredWorkers: building.fixedDesiredWorkers,
              desiredWorkersByWorkPoints: building.desiredWorkersByWorkPoints,
              desiredWorkPointsPerDay: building.desiredWorkPointsPerDay,
              maxWorkPointsEnabled: building.maxWorkPointsEnabled,
              maxWorkPointsTarget: building.maxWorkPointsTarget,
              workHoursPerDay: building.workHoursPerDay,
              wage: building.wage,
              wageByTechnique: building.wageByTechnique,
              wagePerTechniqueRate: building.wagePerTechniqueRate,
              averageWorkerTechnique: building.averageWorkerTechnique,
              minimumWorkerTechnique: building.minimumWorkerTechnique,
              price: building.price,
            }
          : shop,
      ),
      production: current.production.map((item) =>
        item.id === building.id
          ? {
              ...item,
              status: building.status,
              employed: building.employed,
              desiredWorkers: building.desiredWorkers,
              fixedDesiredWorkers: building.fixedDesiredWorkers,
              desiredWorkersByWorkPoints: building.desiredWorkersByWorkPoints,
              desiredWorkPointsPerDay: building.desiredWorkPointsPerDay,
              maxWorkPointsEnabled: building.maxWorkPointsEnabled,
              maxWorkPointsTarget: building.maxWorkPointsTarget,
              workHoursPerDay: building.workHoursPerDay,
              wage: building.wage,
              wageByTechnique: building.wageByTechnique,
              wagePerTechniqueRate: building.wagePerTechniqueRate,
              averageWorkerTechnique: building.averageWorkerTechnique,
              minimumWorkerTechnique: building.minimumWorkerTechnique,
            }
          : item,
      ),
      farms: current.farms.map((farm) =>
        farm.id === building.id
          ? {
              ...farm,
              status: building.status,
              employed: building.employed,
              desiredWorkers: building.desiredWorkers,
              fixedDesiredWorkers: building.fixedDesiredWorkers,
              desiredWorkersByWorkPoints: building.desiredWorkersByWorkPoints,
              desiredWorkPointsPerDay: building.desiredWorkPointsPerDay,
              maxWorkPointsEnabled: building.maxWorkPointsEnabled,
              maxWorkPointsTarget: building.maxWorkPointsTarget,
              workHoursPerDay: building.workHoursPerDay,
              wage: building.wage,
              wageByTechnique: building.wageByTechnique,
              wagePerTechniqueRate: building.wagePerTechniqueRate,
              averageWorkerTechnique: building.averageWorkerTechnique,
              minimumWorkerTechnique: building.minimumWorkerTechnique,
            }
          : farm,
      ),
    }));
  };
  const saveAccountingWorkSettings = async (
    buildingId: string,
    settings: {
      wage: number;
      wageByTechnique: boolean;
      wagePerTechniqueRate: number;
      workHoursPerDay: number;
      desiredWorkers: number;
      desiredWorkersByWorkPoints: boolean;
      desiredWorkPointsPerDay: number;
      maxWorkPointsEnabled: boolean;
      minimumWorkerTechnique: number;
    },
  ) => {
    const building = await cityRequest<ResidentialBuilding>(
      `/api/residential-buildings/${buildingId}/work-settings`,
      { method: 'PATCH', body: JSON.stringify(settings) },
    );
    updateAccountingBuilding(building);
  };
  const saveAccountingPrice = async (buildingId: string, price: number) => {
    const building = await cityRequest<ResidentialBuilding>(
      `/api/residential-buildings/${buildingId}/price`,
      { method: 'PATCH', body: JSON.stringify({ price }) },
    );
    updateAccountingBuilding(building);
  };
  const saveAccountingFarmAutomation = async (
    buildingId: string,
    settings: FarmAutomationSettings,
  ) => {
    const building = await cityRequest<ResidentialBuilding>(
      `/api/residential-buildings/${buildingId}/farm-automation`,
      { method: 'PUT', body: JSON.stringify(settings) },
    );
    setResidentialBuildings((current) =>
      current.map((item) =>
        item.id === building.id
          ? {
              ...building,
              ownerName: building.ownerName ?? item.ownerName,
              isOwnedByCurrentUser: item.isOwnedByCurrentUser,
            }
          : item,
      ),
    );
    setAccountingSummary((current) => current && ({
      ...current,
      farms: current.farms.map((farm) =>
        farm.id === building.id
          ? {
              ...farm,
              desiredWorkers: building.desiredWorkers,
              farmAutomation: building.farmAutomation,
            }
          : farm,
      ),
    }));
  };
  const saveInputProduct = async (buildingId: string, productId: string) => {
    if (!window.confirm('Trocar a matéria-prima descartará o estoque atual dela. Deseja continuar?')) {
      return;
    }
    setIsSavingWorkSettings(true);
    setWorkSettingsError('');
    try {
      const building = await cityRequest<ResidentialBuilding>(
        `/api/residential-buildings/${buildingId}/input-product`,
        { method: 'PATCH', body: JSON.stringify({ productId }) },
      );
      setResidentialBuildings((current) =>
        current.map((item) =>
          item.id === building.id
            ? {
                ...building,
                ownerName: building.ownerName ?? item.ownerName,
                isOwnedByCurrentUser: item.isOwnedByCurrentUser,
              }
            : item,
        ),
      );
    } catch (error) {
      setWorkSettingsError(
        error instanceof Error ? error.message : 'Não foi possível trocar a matéria-prima.',
      );
    } finally {
      setIsSavingWorkSettings(false);
    }
  };
  const saveOutputProduct = async (buildingId: string, productId: string) => {
    const currentStock =
      selectedResidence?.id === buildingId ? selectedResidence.stock : 0;
    if (
      currentStock > 0 &&
      !window.confirm(
        `Trocar o produto descartará as ${currentStock} unidades em estoque. Deseja continuar?`,
      )
    ) {
      return;
    }
    setIsSavingWorkSettings(true);
    setWorkSettingsError('');
    try {
      const updatedBuilding = await cityRequest<ResidentialBuilding>(
        `/api/residential-buildings/${buildingId}/output-product`,
        { method: 'PATCH', body: JSON.stringify({ productId }) },
      );
      setResidentialBuildings((current) =>
        current.map((item) =>
          item.id === updatedBuilding.id
            ? {
                ...updatedBuilding,
                ownerName: updatedBuilding.ownerName ?? item.ownerName,
                isOwnedByCurrentUser: item.isOwnedByCurrentUser,
              }
            : item,
        ),
      );
    } catch (error) {
      setWorkSettingsError(
        error instanceof Error ? error.message : 'Não foi possível trocar o produto produzido.',
      );
    } finally {
      setIsSavingWorkSettings(false);
    }
  };
  const changeStockLevel = async (
    buildingId: string,
    stockKey: StockCapacityKey,
    direction: 'upgrade' | 'downgrade',
  ) => {
    setIsSavingWorkSettings(true);
    setWorkSettingsError('');
    try {
      const result = await cityRequest<{
        building: ResidentialBuilding;
        walletBalance: number | null;
      }>(`/api/residential-buildings/${buildingId}/stock-upgrades`, {
        method: 'PATCH',
        body: JSON.stringify({ stockKey, direction }),
      });
      setResidentialBuildings((current) =>
        current.map((item) =>
          item.id === result.building.id
            ? {
                ...result.building,
                ownerName: result.building.ownerName ?? item.ownerName,
                isOwnedByCurrentUser: item.isOwnedByCurrentUser,
              }
            : item,
        ),
      );
      if (result.walletBalance !== null) setBalance(result.walletBalance);
      try {
        const quoteResult = await cityRequest<{ quotes: StockCapacityUpgradeQuote[] }>(
          `/api/residential-buildings/${buildingId}/stock-upgrades`,
        );
        setStockUpgradeQuotes(quoteResult.quotes);
      } catch (error) {
        setStockUpgradeQuotes([]);
        console.error('O nível do estoque foi atualizado, mas não foi possível renovar os preços:', error);
        setWorkSettingsError(
          'O nível foi atualizado, mas não foi possível carregar os próximos custos de upgrade.',
        );
      }
    } catch (error) {
      setWorkSettingsError(
        error instanceof Error ? error.message : 'Não foi possível alterar o nível do estoque.',
      );
    } finally {
      setIsSavingWorkSettings(false);
    }
  };
  const cameraKeys = useRef(new Set<string>());
  useEffect(() => {
    const arrows = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
    const isTyping = (target: EventTarget | null) =>
      target instanceof HTMLElement &&
      (target.isContentEditable || ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName));
    const onKeyDown = (event: KeyboardEvent) => {
      if (!arrows.includes(event.key) || isTyping(event.target)) return;
      event.preventDefault();
      cameraKeys.current.add(event.key);
    };
    const onKeyUp = (event: KeyboardEvent) => cameraKeys.current.delete(event.key);
    const onBlur = () => cameraKeys.current.clear();
    let frame = 0;
    let last = performance.now();
    const step = (now: number) => {
      const seconds = Math.min(0.05, (now - last) / 1000);
      last = now;
      const keys = cameraKeys.current;
      const dx = (keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0);
      const dy = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0);
      if (dx !== 0 || dy !== 0) {
        const distance = 700 * seconds;
        setCamera((current) => ({ ...current, x: current.x + dx * distance, y: current.y + dy * distance }));
      }
      frame = requestAnimationFrame(step);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    frame = requestAnimationFrame(step);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      cancelAnimationFrame(frame);
    };
  }, []);

  const openNewAssembly = () => {
    closeCityZoneEditor();
    setResidencePlacementType(null);
    setActiveCategory(null);
    setIsPlacingRoads(false);
    setSelectedCity(null);
    setCityName('Nova cidade');
    setCityError('');
    setCityPlacementMessage('');
    setIsCreatingCity(true);
    setIsCityModalOpen(true);
  };

  const openCityDetails = (city: CityAssembly) => {
    closeCityZoneEditor();
    if (zoneViewCityId) {
      setZoneViewCityId(null);
      focusCityOnMap(city, ASSEMBLY_SIZE * 1.35);
    }
    setSelectedCity(city);
    setCityName(city.name);
    setCityError('');
    setIsCreatingCity(false);
    setIsCityModalOpen(true);
  };

  const chooseCityLocation = () => {
    const trimmedName = cityName.trim();
    if (!trimmedName || trimmedName.length > 80) {
      setCityError('Informe um nome com até 80 caracteres.');
      return;
    }
    setCityName(trimmedName);
    setCityError('');
    setCityPlacementMessage('');
    setIsCityModalOpen(false);
    setIsPlacingCity(true);
  };

  const handleCityPlace = async (center: { x: number; y: number }) => {
    if (!canUseMasterTools) return;
    const pendingCity: CityAssembly = {
      id: `pending-${Date.now()}-${center.x}-${center.y}`,
      name: cityName,
      centerX: center.x,
      centerY: center.y,
      minimumWage: 1,
      population: 0,
      wellbeing: 0,
      economy: 0,
      zones: [],
    };
    setPendingCities((current) => [...current, pendingCity]);
    setIsPlacingCity(false);
    setIsCitySaving(true);
    setCityError('');
    try {
      const city = await cityRequest<CityAssembly>('/api/cities', {
        method: 'POST',
        body: JSON.stringify({ name: cityName, centerX: center.x, centerY: center.y }),
      });
      setCities((current) => [...current.filter((item) => item.id !== city.id), city]);
      setPendingCities((current) => current.filter((item) => item.id !== pendingCity.id));
      setSelectedCity(city);
      setCityName(city.name);
      setIsCreatingCity(false);
      setIsPlacingCity(false);
      setIsCityModalOpen(true);
    } catch (error) {
      setPendingCities((current) => current.filter((item) => item.id !== pendingCity.id));
      if (
        error instanceof CityRequestError &&
        ['map_bounds', 'water', 'building_overlap', 'municipal_area_overlap'].includes(error.code)
      ) {
        setCityPlacementMessage(error.message);
        setIsPlacingCity(true);
      } else {
        setCityError(error instanceof Error ? error.message : 'Não foi possível criar a assembleia.');
        setIsPlacingCity(false);
        setIsCreatingCity(true);
        setIsCityModalOpen(true);
      }
    } finally {
      setIsCitySaving(false);
    }
  };

  const handleInvalidCityPlacement = (reason: CityPlacementError) => {
    const messages: Record<CityPlacementError, string> = {
      map_bounds: 'A área municipal precisa caber inteira dentro do mapa.',
      water: 'A Assembleia só pode ser construída totalmente em terra.',
      building_overlap: 'Esse local já está ocupado por outra construção.',
      municipal_area_overlap: 'A área municipal sobrepõe outra cidade.',
    };
    setCityPlacementMessage(messages[reason]);
  };

  const startRoadPlacement = () => {
    setResidencePlacementType(null);
    setActiveCategory(null);
    setIsPlacingCity(false);
    setRoadPlacementMessage('');
    setIsPlacingRoads(true);
  };

  const handleInvalidRoadPlacement = (reason: RoadPlacementError) => {
    const messages: Record<RoadPlacementError, string> = {
      outside_municipality: 'A estrada só pode ser construída dentro de uma área municipal.',
      water: 'A estrada só pode ser construída em terra.',
      building_overlap: 'A estrada não pode passar sobre outra construção.',
      not_connected_to_city: 'A estrada precisa se conectar à Assembleia ou a uma estrada ligada a ela.',
      path_too_long: 'O trajeto pode ter no máximo 600 tiles. Faça estradas menores.',
    };
    setRoadPlacementMessage(messages[reason]);
  };

  const handleRoadPlace = async (path: RoadPosition[]) => {
    const pendingPath = path.map((position) => ({ ...position, cityId: '' }));
    setPendingRoads((current) => {
      const positions = new Set(current.map((road) => `${road.x},${road.y}`));
      return [...current, ...pendingPath.filter((road) => !positions.has(`${road.x},${road.y}`))];
    });
    try {
      const result = await cityRequest<{
        roads: RoadTile[];
        balance: number | null;
        constructionCost: number;
        roadsBuilt: number;
      }>('/api/roads', {
        method: 'POST',
        body: JSON.stringify({ path }),
      });
      setRoads((current) =>
        applyEntityDelta(
          current,
          { upsert: result.roads, removed: [] },
          (road) => `${road.x},${road.y}`,
          ({ x, y }) => `${x},${y}`,
        ),
      );
      if (result.balance !== null) setBalance(result.balance);
      setPendingRoads((current) =>
        current.filter(
          (road) => !path.some((position) => position.x === road.x && position.y === road.y),
        ),
      );
      setRoadPlacementMessage(
        result.roadsBuilt === 0
          ? 'O trajeto não adicionou novos tiles de estrada.'
          : result.constructionCost === 0
            ? `Estrada construída: ${result.roadsBuilt} tiles, sem custo para a conta Master.`
            : `Estrada construída: ${result.roadsBuilt} tiles por ${formatMoney(result.constructionCost)}.`,
      );
    } catch (error) {
      setPendingRoads((current) =>
        current.filter(
          (road) => !path.some((position) => position.x === road.x && position.y === road.y),
        ),
      );
      setRoadPlacementMessage(
        error instanceof Error ? error.message : 'Não foi possível construir a estrada.',
      );
    }
  };

  const startResidencePlacement = (type: ResidenceType) => {
    closeCityZoneEditor();
    setIsProductCatalogOpen(false);
    setIsDemolitionMode(false);
    setIsPlacingCity(false);
    setIsPlacingRoads(false);
    setSelectedResidenceId(null);
    setIsWarehouseOpen(false);
    setShowInfluence(false);
    setActiveCategory(
      isTutorialOpen ? null : KIND_CATEGORY[RESIDENCES[type].kind],
    );
    setResidencePlacementType(type);
    setResidencePlacementMessage('');
    setConstructionMessage('');
  };

  const handleInvalidResidencePlacement = (reason: ResidencePlacementError) => {
    const messages: Record<ResidencePlacementError, string> = {
      invalid_residence: 'A residência ou o local escolhido é inválido.',
      map_bounds: 'A residência precisa caber inteira dentro do mapa.',
      outside_municipality: 'A residência precisa ficar dentro da área municipal.',
      outside_urban_zone: 'Cada tile da construção precisa estar coberto por uma ou mais áreas urbanas.',
      outside_rural_zone: 'Cada tile da construção precisa estar coberto por uma ou mais áreas rurais.',
      water: 'A residência só pode ser construída em terra.',
      not_on_water: 'O Pesqueiro precisa ter pelo menos um tile sobre a água.',
      not_adjacent_to_water: 'A Coleta de Sal precisa ficar ao lado de um tile de água.',
      warehouse_out_of_range: `O armazém precisa estar a até ${LINK_RADIUS} tiles da construção.`,
      warehouse_required: `O Galpão precisa ficar a até ${LINK_RADIUS} tiles de um armazém próprio concluído.`,
      building_overlap: 'A residência não pode ocupar o espaço de outra construção.',
      road_overlap: 'A residência não pode ocupar o espaço de uma estrada.',
      not_adjacent_to_road: 'A residência precisa ficar ao lado de uma estrada.',
    };
    setResidencePlacementMessage(messages[reason]);
    if (!residencePlacementType) setConstructionMessage(messages[reason]);
  };

  const handleResidencePlace = async (type: ResidenceType, position: RoadPosition) => {
    const tutorialInitialDesiredWorkers = getTutorialInitialDesiredWorkers(
      getTutorialStepState(tutorialStepIndex, tutorialProgress).id,
      type,
      tutorialProgress.ownedBuildingCounts[type] ?? 0,
      tutorialProgress.tutorialShopType,
    );
    const buildingNumber =
      Math.max(
        0,
        ...visibleResidentialBuildings
          .filter((building) => building.type === type && building.isOwnedByCurrentUser)
          .map((building) => building.buildingNumber ?? 0),
      ) + 1;
    const pending: ResidentialBuilding = {
      id: `pending-${Date.now()}-${position.x}-${position.y}`,
      type,
      buildingNumber,
      x: position.x,
      y: position.y,
      cityId: '',
      status: 'under_construction',
      startedAt: new Date().toISOString(),
      completedAt: null,
      wage: DEFAULT_WAGE,
      wageByTechnique: false,
      wagePerTechniqueRate: DEFAULT_WAGE_PER_TECHNIQUE_RATE,
      workHoursPerDay: DEFAULT_WORK_HOURS,
      minimumWorkerTechnique: 10,
      rent: DEFAULT_RENT,
      occupants: 0,
      wellbeing: 0,
      desiredWorkers: tutorialInitialDesiredWorkers ?? 0,
      fixedDesiredWorkers: tutorialInitialDesiredWorkers ?? 0,
      desiredWorkersByWorkPoints: false,
      desiredWorkPointsPerDay: 0,
      maxWorkPointsEnabled: false,
      maxWorkPointsTarget: 0,
      workPointsDone: 0,
      price: DEFAULT_SHOP_PRICE,
      stock: 0,
      stockLevels: {},
      warehouseIds: [],
      toolStock: 0,
      woodStock: 0,
      ironStock: 0,
      charcoalStock: 0,
      sugarcaneStock: 0,
      inputStocks: {},
      selectedInputProductId: RESIDENCES[type].defaultInputProductId ?? null,
      selectedOutputProductId: RESIDENCES[type].defaultOutputProductId ?? null,
      averageIncome: 0,
      averageWorkerTechnique: null,
      efficiencyPenalty: 0,
      farmAutomation: {
        enabled: false,
        plantingMonths: [],
        plantingWorkers: 0,
        plantingWorkersByWorkPoints: false,
        plantingWorkPointsPerDay: 0,
        harvestWorkers: 0,
        harvestWorkersByWorkPoints: false,
        harvestWorkPointsPerDay: 0,
        harvestWorkersByEndDate: false,
        harvestDeadlineMonths: [],
      },
      crop: null,
      employed: 0,
      ownerName: user.name || user.email,
      isOwnedByCurrentUser: true,
    };
    setPendingResidentialBuildings((current) => [...current, pending]);
    setResidencePlacementMessage('');
    setConstructionMessage('');
    try {
      const building = await cityRequest<ResidentialBuilding>('/api/residential-buildings', {
        method: 'POST',
        body: JSON.stringify({
          type,
          ...position,
          ...(tutorialInitialDesiredWorkers === null
            ? {}
            : { desiredWorkers: tutorialInitialDesiredWorkers }),
        }),
      });
      setResidentialBuildings((current) => [
        ...current.filter((item) => item.id !== building.id),
        {
          ...building,
          ownerName: user.name || user.email,
          isOwnedByCurrentUser: true,
        },
      ]);
      setPendingResidentialBuildings((current) =>
        current.filter((item) => item.id !== pending.id),
      );
      void refreshLocalResources();
      if (
        isTutorialOpen &&
        getTutorialPlacementTypeByStep(
          tutorialStepIndex,
          tutorialProgress,
        ) === type
      ) {
        setResidencePlacementType(null);
        setResidencePlacementMessage('');
        setActiveCategory(null);
      }
    } catch (error) {
      setPendingResidentialBuildings((current) =>
        current.filter((item) => item.id !== pending.id),
      );
      setResidencePlacementMessage(
        error instanceof Error ? error.message : 'Não foi possível iniciar a construção.',
      );
    }
  };

  const completeResidence = async (buildingId: string) => {
    if (!canUseMasterTools) return;
    try {
      const building = await cityRequest<ResidentialBuilding>(
        `/api/residential-buildings/${buildingId}/complete`,
        { method: 'POST' },
      );
      setResidentialBuildings((current) =>
        current.map((item) =>
          item.id === building.id
            ? {
                ...building,
                ownerName: building.ownerName ?? item.ownerName,
                isOwnedByCurrentUser: item.isOwnedByCurrentUser,
              }
            : item,
        ),
      );
      setConstructionMessage('Residência concluída instantaneamente pela conta Master.');
    } catch (error) {
      setConstructionMessage(
        error instanceof Error ? error.message : 'Não foi possível concluir a residência.',
      );
    }
  };

  const saveCityName = async () => {
    if (!selectedCity || !canUseMasterTools) return;
    const name = cityName.trim();
    if (!name || name.length > 80) {
      setCityError('Informe um nome com até 80 caracteres.');
      return;
    }
    setIsCitySaving(true);
    setCityError('');
    try {
      const updated = await cityRequest<Pick<CityAssembly, 'id' | 'name'>>(
        `/api/cities/${selectedCity.id}`,
        { method: 'PATCH', body: JSON.stringify({ name }) },
      );
      setCities((current) =>
        current.map((city) => (city.id === updated.id ? { ...city, name: updated.name } : city)),
      );
      setSelectedCity({ ...selectedCity, name: updated.name });
      setCityName(updated.name);
    } catch (error) {
      setCityError(error instanceof Error ? error.message : 'Não foi possível salvar o nome.');
    } finally {
      setIsCitySaving(false);
    }
  };

  const saveCityMinimumWage = async (minimumWage: number) => {
    if (!selectedCity || (!canUseMasterTools && activeMunicipalityId !== selectedCity.id)) return;
    setIsCitySaving(true);
    setCityError('');
    try {
      const updated = await cityRequest<Pick<CityAssembly, 'id' | 'minimumWage'>>(
        `/api/cities/${selectedCity.id}/minimum-wage`,
        { method: 'PATCH', body: JSON.stringify({ minimumWage }) },
      );
      setCities((current) =>
        current.map((city) =>
          city.id === updated.id ? { ...city, minimumWage: updated.minimumWage } : city,
        ),
      );
      setSelectedCity((current) =>
        current?.id === updated.id
          ? { ...current, minimumWage: updated.minimumWage }
          : current,
      );
    } catch (error) {
      setCityError(error instanceof Error ? error.message : 'Não foi possível salvar o salário mínimo.');
    } finally {
      setIsCitySaving(false);
    }
  };

  const saveCityZones = async (
    city: CityAssembly,
    zones: (CityZoneBounds & { type: CityZoneType })[],
  ) => {
    setIsSavingZones(true);
    setSelectedZoneId(null);
    setZoneDrawingType(null);
    setZoneEditorError('');
    try {
      const updated = await cityRequest<CityAssembly>(`/api/cities/${city.id}/zones`, {
        method: 'PUT',
        body: JSON.stringify({ zones }),
      });
      setCities((current) =>
        current.map((item) =>
          item.id === updated.id ? { ...updated, economy: item.economy } : item,
        ),
      );
      setSelectedCity((current) =>
        current?.id === updated.id
          ? { ...updated, economy: current.economy }
          : current,
      );
    } catch (error) {
      setZoneEditorError(error instanceof Error ? error.message : 'Não foi possível salvar as regiões.');
    } finally {
      setIsSavingZones(false);
    }
  };

  const handleCityZoneDraw = (bounds: CityZoneBounds) => {
    if (
      (!canUseMasterTools && activeMunicipalityId !== zoneEditorCityId) ||
      !zoneEditorCityId ||
      !zoneDrawingType
    ) return;
    const city = visibleCities.find((item) => item.id === zoneEditorCityId);
    if (!city) return;
    const existingZones = city.zones;
    const zoneError = getCityZonePlacementError(bounds, zoneDrawingType, city, existingZones);
    if (zoneError) {
      setZoneEditorError(
        zoneError === 'zone_outside_municipality'
          ? 'A região precisa ficar dentro da área municipal.'
          : zoneError === 'zone_overlap'
            ? 'Áreas urbanas e rurais não podem se sobrepor.'
            : 'A região desenhada é inválida.',
      );
      return;
    }
    if (existingZones.length >= MAX_CITY_ZONES) {
      setZoneEditorError(`Cada cidade pode ter até ${MAX_CITY_ZONES} regiões.`);
      return;
    }
    void saveCityZones(city, [
      ...existingZones.map(({ type, minX, minY, maxX, maxY }) => ({ type, minX, minY, maxX, maxY })),
      { ...bounds, type: zoneDrawingType },
    ]);
  };

  const openCityZoneEditor = () => {
    if (!selectedCity || (!canUseMasterTools && activeMunicipalityId !== selectedCity.id)) return;
    setZoneEditorCityId(selectedCity.id);
    setZoneDrawingType(null);
    setSelectedZoneId(null);
    setZoneEditorError('');
    setIsCityModalOpen(false);
    setActiveCategory(null);
    setIsPlacingCity(false);
    setIsPlacingRoads(false);
    setIsDemolitionMode(false);
  };

  const openCityZonesView = (city: CityAssembly) => {
    closeCityZoneEditor();
    setSelectedCity(city);
    setZoneViewCityId(city.id);
    setZoneDrawingType(null);
    setIsCityModalOpen(false);
    setActiveCategory(null);
    setIsPlacingCity(false);
    setIsPlacingRoads(false);
    setIsDemolitionMode(false);
    focusCityOnMap(city, MUNICIPAL_AREA_SIZE * 1.12);
  };

  const closeCityZonesView = () => {
    const city = cities.find((item) => item.id === zoneViewCityId);
    setZoneViewCityId(null);
    if (city) focusCityOnMap(city, ASSEMBLY_SIZE * 1.35);
  };

  const closeCityZoneEditor = () => {
    setZoneEditorCityId(null);
    setZoneDrawingType(null);
    setSelectedZoneId(null);
    setZoneEditorError('');
  };

  const handleCityZoneDelete = (zoneId: string) => {
    if (!zoneEditorCityId || (!canUseMasterTools && activeMunicipalityId !== zoneEditorCityId)) return;
    const city = visibleCities.find((item) => item.id === zoneEditorCityId);
    if (!city) return;
    void saveCityZones(
      city,
      city.zones
        .filter((zone) => zone.id !== zoneId)
        .map(({ type, minX, minY, maxX, maxY }) => ({ type, minX, minY, maxX, maxY })),
    );
  };

  const demolishCity = async (city: CityAssembly) => {
    if (
      !window.confirm(
        `Demolir a Assembleia de "${city.name}"? A área municipal será removida também.`,
      )
    ) {
      return;
    }

    setDemolitionMessage('');
    try {
      await cityRequest<{ id: string }>(`/api/cities/${city.id}`, { method: 'DELETE' });
      setCities((current) => current.filter((item) => item.id !== city.id));
      setSelectedCity((current) => (current?.id === city.id ? null : current));
      setIsCityModalOpen(false);
      setDemolitionMessage(`A Assembleia de "${city.name}" foi demolida.`);
    } catch (error) {
      setDemolitionMessage(
        error instanceof Error ? error.message : 'Não foi possível demolir essa construção.',
      );
    }
  };

  const demolishRoads = async (roadsToDemolish: RoadTile[]) => {
    const keys = roadsToDemolish.map((road) => `${road.x},${road.y}`);
    setPendingRoadDemolitionKeys((current) => [...new Set([...current, ...keys])]);
    setDemolitionMessage('');
    try {
      const { removed } = await cityRequest<{ removed: RoadPosition[] }>(
        '/api/roads',
        {
          method: 'DELETE',
          body: JSON.stringify({
            path: roadsToDemolish.map(({ x, y }) => ({ x, y })),
          }),
        },
      );
      const removedKeys = new Set(removed.map((road) => `${road.x},${road.y}`));
      setRoads((current) =>
        current.filter((road) => !removedKeys.has(`${road.x},${road.y}`)),
      );
      setOwnedRoadPositions((current) =>
        current.filter((road) => !removedKeys.has(`${road.x},${road.y}`)),
      );
      setPendingRoadDemolitionKeys((current) =>
        current.filter((key) => !keys.includes(key)),
      );
      void refreshOwnedRoadCities();
      setDemolitionMessage(
        removed.length === roadsToDemolish.length
          ? `${removed.length === 1 ? 'Estrada demolida.' : `${removed.length} estradas demolidas.`}`
          : `${removed.length} de ${roadsToDemolish.length} estradas demolidas; só é possível demolir as que você construiu.`,
      );
    } catch (error) {
      setPendingRoadDemolitionKeys((current) =>
        current.filter((key) => !keys.includes(key)),
      );
      setDemolitionMessage(
        error instanceof Error ? error.message : 'Não foi possível demolir as estradas.',
      );
    }
  };

  const demolishResidence = async (building: WorldBuilding) => {
    setPendingResidentialDemolitionIds((current) =>
      current.includes(building.id) ? current : [...current, building.id],
    );
    setDemolitionMessage('');
    try {
      await cityRequest<{ id: string }>(
        `/api/residential-buildings/${building.id}`,
        { method: 'DELETE' },
      );
      setResidentialBuildings((current) =>
        current.filter((item) => item.id !== building.id),
      );
      setPendingResidentialDemolitionIds((current) =>
        current.filter((id) => id !== building.id),
      );
      setDemolitionMessage('Residência demolida.');
    } catch (error) {
      setPendingResidentialDemolitionIds((current) =>
        current.filter((id) => id !== building.id),
      );
      setDemolitionMessage(
        error instanceof Error ? error.message : 'Não foi possível demolir essa residência.',
      );
    }
  };

  const startTutorial = () => {
    const shouldResume =
      savedTutorialProgress?.status === 'paused' ||
      savedTutorialProgress?.status === 'in-progress' ||
      savedTutorialProgress?.status === 'dismissed';
    const resumedProgress = shouldResume ? savedTutorialProgress : null;
    const nextStepIndex = resumedProgress ? resumedProgress.stepIndex : 0;
    const deferredWorkforceExplanationAt =
      resumedProgress?.deferredWorkforceExplanationAt ?? null;
    const stage = getTutorialStepState(nextStepIndex, tutorialProgress);
    const restoredCamera = getTutorialCameraForStage(
      resumedProgress,
      nextStepIndex,
      stage.id,
    );
    setTutorialStepIndex(nextStepIndex);
    setIsTutorialOpen(true);
    tutorialCameraRestoredStepRef.current = restoredCamera
      ? nextStepIndex
      : null;
    tutorialWorldFocusRef.current = null;
    tutorialPlacementFocusKeyRef.current = null;
    tutorialInfluenceFocusRef.current = null;
    if (restoredCamera) setCamera(restoredCamera);
    persistTutorialProgress({
      status: 'in-progress',
      stepIndex: nextStepIndex,
      deferredWorkforceExplanationAt,
      camera:
        restoredCamera && resumedProgress ? resumedProgress.camera : null,
      dismissedStageId: null,
      dismissedStageComplete: false,
      autoOpenAt: null,
    });
  };
  const pauseTutorial = () => {
    setIsTutorialOpen(false);
    const stage = getTutorialStepState(tutorialStepIndex, tutorialProgress);
    persistTutorialProgress({
      status: 'paused',
      stepIndex: tutorialStepIndex,
      deferredWorkforceExplanationAt:
        savedTutorialProgress?.deferredWorkforceExplanationAt ?? null,
      camera: { stepIndex: tutorialStepIndex, stageId: stage.id, ...camera },
      dismissedStageId: null,
      dismissedStageComplete: false,
      autoOpenAt: null,
    });
  };
  const dismissTutorial = () => {
    setIsTutorialOpen(false);
    const stage = getTutorialStepState(tutorialStepIndex, tutorialProgress);
    const isHiringWait =
      stage.id === 'simple-home-hiring' ||
      stage.id === 'simple-home-hiring-deferred';
    const deferredWorkforceExplanationAt =
      savedTutorialProgress?.deferredWorkforceExplanationAt ??
      (isHiringWait
        ? getNextHiringNoon(tutorialProgress.worldTime)
        : null);
    persistTutorialProgress({
      status: 'dismissed',
      stepIndex: tutorialStepIndex,
      deferredWorkforceExplanationAt,
      camera: { stepIndex: tutorialStepIndex, stageId: stage.id, ...camera },
      dismissedStageId: stage.id,
      dismissedStageComplete: stage.isComplete,
      autoOpenAt: deferredWorkforceExplanationAt,
    });
  };
  const completeTutorial = () => {
    setIsTutorialOpen(false);
    persistTutorialProgress({
      status: 'completed',
      stepIndex: tutorialStepIndex,
      deferredWorkforceExplanationAt: null,
      camera: null,
      dismissedStageId: null,
      dismissedStageComplete: false,
      autoOpenAt: null,
    });
  };

  return (
    <main className="realm-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="Reinos de Valdora, início">
          <span className="brand-mark"><Compass size={21} strokeWidth={1.7} /></span>
          <span className="brand-copy">
            <strong>VALDORA</strong>
            <small>CRÔNICAS DE UM REINO</small>
          </span>
        </a>
        <div className="topbar-status">
          <span className={`connection-pill ${isOnline ? 'connected' : ''}`}>
            <Radio size={14} />
            {isOnline ? 'MUNDO AO VIVO' : 'CONECTANDO'}
          </span>
          <button
            type="button"
            className="tutorial-launch-button"
            onClick={startTutorial}
            aria-label={
              savedTutorialProgress?.status === 'paused' ||
              savedTutorialProgress?.status === 'in-progress' ||
              savedTutorialProgress?.status === 'dismissed'
                ? 'Retomar tutorial'
                : 'Iniciar tutorial'
            }
          >
            {            savedTutorialProgress?.status === 'paused' ||
            savedTutorialProgress?.status === 'in-progress' ||
            savedTutorialProgress?.status === 'dismissed'
              ? 'Tutorial · Retomar'
              : 'Tutorial'}
          </button>
          <button
            type="button"
            className={`ranking-button${isRankingOpen ? ' active' : ''}`}
            aria-label="Abrir ranking"
            aria-expanded={isRankingOpen}
            title="Ranking dos jogadores"
            onClick={toggleRankings}
          >
            <Trophy size={17} />
          </button>
          <div className="player-money" title="Seu dinheiro">
            {balance === null ? 'C$ —' : formatMoney(balance)}
          </div>
          <div
            className="player-resources"
            aria-label={`Materiais nos armazéns próprios e Galpões ligados a até ${LINK_RADIUS} tiles da área visível: Madeira ${localResources?.wood ?? 'indisponível'}, Pedra ${localResources?.stone ?? 'indisponível'}, Ferro ${localResources?.iron ?? 'indisponível'} e Aço ${localResources?.steel ?? 'indisponível'}`}
          >
            <span title="Madeira nos armazéns e Galpões ligados próximos">
              <img src="/products/madeira.jxl" alt="" />
              {localResources ? localResources.wood.toLocaleString('pt-BR') : '—'}
            </span>
            <span title="Pedra nos armazéns e Galpões ligados próximos">
              <img src="/products/pedra.jxl" alt="" />
              {localResources ? localResources.stone.toLocaleString('pt-BR') : '—'}
            </span>
            <span title="Ferro nos armazéns e Galpões ligados próximos">
              <img src="/products/ferro.jxl" alt="" />
              {localResources ? localResources.iron.toLocaleString('pt-BR') : '—'}
            </span>
            <span title="Aço nos armazéns e Galpões ligados próximos">
              <img src="/products/aco.jxl" alt="" />
              {localResources ? localResources.steel.toLocaleString('pt-BR') : '—'}
            </span>
          </div>
          <div className="player-count"><span className="status-dot" />{snapshot?.onlinePlayers ?? '—'} <span>viajantes</span></div>
          <button
            type="button"
            className={`master-button${isPerformanceLogOpen ? ' active' : ''}`}
            aria-expanded={isPerformanceLogOpen}
            onClick={togglePerformanceLogs}
          >
            <Activity size={14} />
            Log
          </button>
          {canUseMasterTools && (
            <button
              type="button"
              className="master-button"
              aria-expanded={isMasterPanelOpen}
              onClick={() => {
                setIsRankingOpen(false);
                setIsMasterPanelOpen((open) => !open);
              }}
            >
              Master
            </button>
          )}
          <button
            type="button"
            className="master-button reset-button"
            disabled={isResetting || activeMunicipalityId !== null}
            onClick={resetGame}
            title={
              activeMunicipalityId
                ? 'Saia da conta da prefeitura para resetar a conta pessoal'
                : canUseMasterTools
                  ? 'Apagar os dados de jogo de todos os jogadores'
                  : 'Apagar o progresso da sua conta'
            }
          >
            {isResetting ? (
              'Resetando…'
            ) : (
              <>
                <span className="reset-button-label">
                  {canUseMasterTools ? 'Resetar servidor' : 'Resetar conta'}
                </span>
                <span className="reset-button-short-label">Resetar</span>
              </>
            )}
          </button>
          {resetError && <span className="account-error" role="alert">{resetError}</span>}
          {resetMessage && <span className="reset-feedback" role="status">{resetMessage}</span>}
          {signOutError && <span className="account-error" role="alert">{signOutError}</span>}
          {activeMunicipalityId && (
            <div className="municipality-session" role="status">
              <span>
                Conta da prefeitura ·{' '}
                {cities.find((city) => city.id === activeMunicipalityId)?.name ?? 'cidade'}
              </span>
              <button type="button" onClick={() => changeMunicipalityAccess(null)}>
                Sair da prefeitura
              </button>
            </div>
          )}
          <div className="account-menu">
            <div
              className="preferred-city-info"
              aria-label={`Cidade preferencial: ${preferredCity?.name ?? 'não definida'}. Atualizada anualmente conforme o patrimônio em cada cidade.`}
              title={`Cidade preferencial: ${preferredCity?.name ?? 'não definida'} · Atualizada anualmente conforme o patrimônio em cada cidade`}
            >
              <MapIcon size={13} />
              <span>{preferredCity ? `Preferencial: ${preferredCity.name}` : 'Preferencial: —'}</span>
            </div>
            <span title={user.email}>{user.name || user.email}</span>
            <button
              type="button"
              onClick={() => {
                window.sessionStorage.removeItem(getActiveMunicipalityStorageKey(user.email));
                activeMunicipalityContext = null;
                void onSignOut();
              }}
            >
              Sair
            </button>
          </div>
        </div>
      </header>

      <section className="world-stage" ref={worldStageRef}>
        <GameMap
          generator={generator}
          camera={camera}
          worldTime={snapshot?.worldTime ?? null}
          serverTime={snapshot?.serverTime ?? null}
          timeScale={snapshot?.timeScale ?? 15}
          cities={visibleCities}
          roads={visibleRoads}
          placementMode={isPlacingCity}
          placementName={cityName}
          roadMode={isPlacingRoads}
          demolitionMode={isDemolitionMode}
          demolitionSelection={selectedDemolitionItem}
          ownedRoadPositions={ownedRoadPositions}
          zoneOverlay={zoneOverlay}
          zoneViewCityId={zoneViewCityId}
          selectedZoneId={zoneEditorCityId ? selectedZoneId : null}
          influenceBuilding={showInfluence ? selectedResidence : null}
          zoneEditorCityId={zoneEditorCityId}
          zoneDrawingType={isSavingZones ? null : zoneDrawingType}
          residentialBuildings={visibleResidentialBuildings}
          residencePlacementType={residencePlacementType}
          isMaster={canUseMasterTools}
          onCameraChange={setCamera}
          onTileHover={setHoveredTile}
          onTileSelect={(tile) => {
            setSelectedTile(tile);
            setSelectedResidenceId(null);
          }}
          onCitySelect={openCityDetails}
          onCityPlace={(center) => void handleCityPlace(center)}
          onInvalidCityPlacement={handleInvalidCityPlacement}
          onRoadPlace={(path) => void handleRoadPlace(path)}
          onInvalidRoadPlacement={handleInvalidRoadPlacement}
          onRoadDemolish={(roadsToDemolish) => void demolishRoads(roadsToDemolish)}
          onCityDemolish={(city) => void demolishCity(city)}
          onCityZoneSelect={setSelectedZoneId}
          onCityZoneDraw={handleCityZoneDraw}
          onResidencePlace={(type, position) => void handleResidencePlace(type, position)}
          onResidenceDemolish={(building) => void demolishResidence(building)}
          onInvalidResidencePlacement={handleInvalidResidencePlacement}
          onResidenceComplete={(buildingId) => void completeResidence(buildingId)}
          onResidenceSelect={handleResidenceSelect}
          onResidenceMove={(buildingId, position) => void moveResidentialBuilding(buildingId, position)}
        />
        <div className="map-vignette" />

        <div className="map-heading">
          <div className="map-heading-icon"><MapIcon size={17} /></div>
          <div>
            <span>{zoneViewCity ? 'ZONAS DA CIDADE' : 'MAPA DO MUNDO'}</span>
            <strong>{zoneViewCity?.name ?? 'Terras conhecidas'}</strong>
          </div>
        </div>
        <div className="map-scale"><span /><span /><span /> 4.000 × 4.000 tiles</div>
        {zoneViewCity && (!hasUrbanZone || !hasRuralZone) && (
          <div className="city-zones-notice" role="status">
            {!hasUrbanZone && !hasRuralZone
              ? 'Esta cidade ainda não tem zonas urbanas ou rurais definidas.'
              : !hasUrbanZone
                ? 'Esta cidade ainda não tem uma zona urbana definida.'
                : 'Esta cidade ainda não tem uma zona rural definida.'}
          </div>
        )}
        {zoneViewCityId && (
          <button
            className="city-zones-close-map"
            data-tutorial-target="close-zones-map"
            type="button"
            onClick={closeCityZonesView}
          >
            Fechar mapa
          </button>
        )}

        <div className="time-card" data-tutorial-target="game-clock">
          <div className="time-icon"><Clock3 size={17} /></div>
          <div className="time-copy">
            <span>HORA DO REINO <i className={isOnline ? 'live-dot' : ''} /></span>
            <strong>{gameTime ? formatter.format(gameTime).replace(' às ', ' · ') : 'Sincronizando…'}</strong>
            <small>1 minuto real <b>·</b> {snapshot?.timeScale ?? 15} minutos no jogo</small>
          </div>
        </div>

        {selectedBuildingSummary && (
          <BuildingSummaryPanel
            building={selectedBuildingSummary}
            cityName={cities.find((city) => city.id === selectedBuildingSummary.cityId)?.name ?? '—'}
            onOpenConsumption={() => void openConsumption(selectedBuildingSummary.id)}
            onOpenLocalDemand={() => void openLocalDemand(selectedBuildingSummary.id)}
            onOpenCompetition={() => void openShopCompetition(selectedBuildingSummary.id)}
            onClose={() => setSelectedResidenceId(null)}
          />
        )}
        {selectedResidence && (
          <ResidencePanel
            building={selectedResidence}
            cityPopulation={selectedResidenceCityPopulation}
            cityMinimumWage={selectedResidenceMinimumWage}
            isOwner={isResidenceOwner}
            isSaving={isSavingWorkSettings}
            error={workSettingsError}
            onSave={(settings) => void saveWorkSettings(selectedResidence.id, settings)}
            onSaveRent={(rent) => void saveRent(selectedResidence.id, rent)}
            residenceBenefit={residenceBenefit}
            onSimulateRent={(rent) =>
              cityRequest<ResidenceBenefitCalculation>(
                `/api/residential-buildings/${selectedResidence.id}/residence-benefit?rent=${encodeURIComponent(String(rent))}`,
              )
            }
            onSavePrice={(price) => void savePrice(selectedResidence.id, price)}
            onSaveDynamicPrice={(enabled) =>
              void saveDynamicPrice(selectedResidence.id, enabled)
            }
            onLoadDynamicPricePreview={loadDynamicPricePreview}
            onSaveAvailabilityPrice={(enabled) =>
              void saveAvailabilityPrice(selectedResidence.id, enabled)
            }
            onLoadAvailabilityPricePreview={loadAvailabilityPricePreview}
            onSaveSchoolSettings={(settings) =>
              void saveSchoolSettings(selectedResidence.id, settings)
            }
            onLoadSchoolSummary={loadSchoolSummary}
            onLoadSchoolClasses={loadSchoolClasses}
            onSimulateSchoolEnrollment={simulateSchoolEnrollment}
            onChangeSchoolCycle={(action) =>
              void changeSchoolCycle(selectedResidence.id, action)
            }
            onSimulateSale={(settings) =>
              cityRequest<ShopSalesSimulation>(
                `/api/residential-buildings/${selectedResidence.id}/simulate-sales`,
                {
                  method: 'POST',
                  body: JSON.stringify(settings),
                },
              )
            }
            onSimulateHiring={async (settings) => {
              const result = await cityRequest<{ hired: number }>(
                `/api/residential-buildings/${selectedResidence.id}/simulate-hiring`,
                { method: 'POST', body: JSON.stringify(settings) },
              );
              return result.hired;
            }}
            onSaveInputProduct={(productId) =>
              void saveInputProduct(selectedResidence.id, productId)
            }
            onSaveOutputProduct={(productId) =>
              void saveOutputProduct(selectedResidence.id, productId)
            }
            onDraftOutputProduct={(productId) =>
              setTutorialOutputProductDraft({
                buildingId: selectedResidence.id,
                productId,
              })
            }
            onOpenWarehouse={() => void openWarehouse(selectedResidence.id)}
            onOpenExportImport={() => {
              setExportImportProductId('');
              setExportImportMessage('');
              setIsExportImportOpen(true);
            }}
            warehouseStock={warehouseStock}
            warehouseGalpaoStock={warehouseGalpaoStock}
            warehouseStockLoaded={warehouseStockLoaded}
            onOpenConsumption={() => void openConsumption(selectedResidence.id)}
            onLoadWellbeingBreakdown={loadResidenceWellbeingBreakdown}
            onLoadResidents={() =>
              cityRequest<ResidenceResidentDetails>(
                `/api/residential-buildings/${selectedResidence.id}/residents`,
              )
            }
            onOpenLocalDemand={() => void openLocalDemand(selectedResidence.id)}
            onOpenCompetition={() => void openShopCompetition(selectedResidence.id)}
            onOpenProductionHistory={() => void openProductionHistory(selectedResidence.id)}
            onOpenCommerceHistory={() => void openCommerceHistory(selectedResidence.id)}
            onOpenWarehouseLog={() => void openWarehouseLog(selectedResidence.id)}
            linkedWarehouses={residentialBuildings
              .filter(
                (building) =>
                  selectedResidence.warehouseIds.includes(building.id) &&
                  isStorageBuilding(building.type),
              )
              .map((building) => ({
                id: building.id,
                name: getResidentialBuildingName(building.type, building.buildingNumber),
              }))}
            isLinking={linkingFromId === selectedResidence.id}
            onStartLink={() => {
              setWorkSettingsError('');
              setLinkingFromId(selectedResidence.id);
              if (isTutorialOpen) {
                tutorialCameraRestoredStepRef.current = null;
                tutorialWorldFocusRef.current = null;
              }
            }}
            onCancelLink={() => setLinkingFromId(null)}
            onUnlink={(warehouseId) =>
              void linkWarehouse(selectedResidence.id, warehouseId, false)
            }
            onSaveGalpaoCollection={(active) =>
              saveGalpaoCollection(selectedResidence.id, active)
            }
            onSaveGalpaoEqualization={(active) =>
              saveGalpaoEqualization(selectedResidence.id, active)
            }
            onPlant={() => void plantCrop(selectedResidence.id)}
            onSaveFarmAutomation={(settings) =>
              void saveFarmAutomation(selectedResidence.id, settings)
            }
            stockUpgradeQuotes={stockUpgradeQuotes}
            onChangeStockLevel={(stockKey, direction) =>
              void changeStockLevel(selectedResidence.id, stockKey, direction)
            }
            showInfluence={showInfluence}
            onToggleInfluence={() => setShowInfluence((current) => !current)}
            onToggleActive={(active) => void toggleBuildingActive(selectedResidence.id, active)}
            onClose={() => {
              setLinkingFromId(null);
              setSelectedResidenceId(null);
            }}
          />
        )}
        {canUseMasterTools && isMasterPanelOpen && (
          <MasterPanel
            timeScale={snapshot?.timeScale ?? 15}
            players={onlinePlayers}
            isLoadingPlayers={isLoadingPlayers}
            isBusy={isMasterBusy}
            error={masterError}
            message={masterMessage}
            onSetTimeScale={changeTimeScale}
            onGrantMoney={grantMoney}
            onRefreshPlayers={refreshOnlinePlayers}
            onClose={() => setIsMasterPanelOpen(false)}
          />
        )}
        {isPerformanceLogOpen && (
          <PerformanceLogPanel
            logs={performanceLogs}
            websocketTraffic={websocketTraffic}
            databaseQueryTraffic={databaseQueryTraffic}
            isLoading={isPerformanceLogLoading}
            error={performanceLogError}
            onRefresh={() => void loadPerformanceLogs()}
            onClose={() => setIsPerformanceLogOpen(false)}
          />
        )}
        {selectedResidence && isWarehouseLogOpen && (
          <WarehouseLogPanel
            days={warehouseLogDays}
            events={warehouseLogEvents}
            isLoading={isWarehouseLogLoading}
            error={warehouseLogError}
            onClose={() => setIsWarehouseLogOpen(false)}
          />
        )}
        {selectedResidence && isHistoryOpen && (
          <ProductionHistoryPanel
            title={`Produção: ${RESIDENCES[selectedResidence.type].name}`}
            days={historyDays}
            isLoading={isHistoryLoading}
            error={historyError}
            onClose={() => setIsHistoryOpen(false)}
          />
        )}
        {selectedResidence && isCommerceHistoryOpen && (
          <CommerceHistoryPanel
            title={`Histórico: ${RESIDENCES[selectedResidence.type].name}`}
            days={commerceHistoryDays}
            isLoading={isCommerceHistoryLoading}
            error={commerceHistoryError}
            onClose={() => setIsCommerceHistoryOpen(false)}
          />
        )}
        {isConsumptionOpen && (
          <ConsumptionPanel
            consumption={consumption}
            commerceBasketCosts={commerceBasketCosts}
            baseConsumptionByProduct={baseConsumptionByProduct}
            wellbeingContributionByProduct={wellbeingContributionByProduct}
            wellbeingContributionDetailsByProduct={wellbeingContributionDetailsByProduct}
            isLoading={isConsumptionLoading}
            error={consumptionError}
            scope={consumptionScope}
            title={consumptionTitle}
            onClose={closeConsumption}
          />
        )}
        {isLocalDemandOpen && (
          <LocalDemandPanel
            summary={localDemandSummary}
            isLoading={isLocalDemandLoading}
            error={localDemandError}
            onClose={closeLocalDemand}
          />
        )}
        {isCompetitionOpen && (
          <ShopCompetitionPanel
            summary={competitionSummary}
            isLoading={isCompetitionLoading}
            error={competitionError}
            onViewBuilding={viewCompetitionBuilding}
            onClose={closeShopCompetition}
          />
        )}
        {isAccountingOpen && (
          <AccountingPanel
            summary={accountingSummary}
            municipalityCityId={activeMunicipalityId}
            cities={cities}
            selectedCityId={accountingCityId}
            onCityChange={(cityId) => {
              setAccountingCityId(cityId);
              void loadAccounting(accountingPeriodDays, accountingWeekOffset, cityId);
            }}
            isLoading={isAccountingLoading}
            error={accountingError}
            periodDays={accountingPeriodDays}
            onPeriodChange={(days) => {
              setAccountingPeriodDays(days);
              void loadAccounting(days);
            }}
            weekOffset={accountingWeekOffset}
            onWeekChange={(offset) => {
              setAccountingWeekOffset(offset);
              void loadAccounting(accountingPeriodDays, offset);
            }}
            onViewBuilding={viewAccountingBuilding}
            onSaveWorkSettings={saveAccountingWorkSettings}
            onSavePrice={saveAccountingPrice}
            onSaveFarmAutomation={saveAccountingFarmAutomation}
            onClose={() => setIsAccountingOpen(false)}
          />
        )}
        {isRankingOpen && (
          <RankingPanel
            summary={rankingSummary}
            isLoading={isRankingLoading}
            error={rankingError}
            periodDays={rankingPeriodDays}
            onPeriodChange={(days) => {
              setRankingPeriodDays(days);
              void loadRankings(days);
            }}
            onClose={() => setIsRankingOpen(false)}
          />
        )}
        {selectedResidence && selectedResidenceKey && isWarehouseOpen && (
          <WarehousePanel
            building={selectedResidence}
            isOwner={isResidenceOwner}
            automation={warehouseAutomation}
            automationLoaded={warehouseAutomationLoaded}
            settings={warehouseSettings}
            stock={warehouseStock}
            galpaoStock={warehouseGalpaoStock}
            linkedGalpaoCount={warehouseLinkedGalpaoCount}
            averagePrices={warehouseAveragePrices}
            estimatedUnitCosts={warehouseEstimatedUnitCosts}
            demand={warehouseDemand}
            isSaving={isSavingWorkSettings}
            isSearchingSuppliers={isSearchingSuppliers}
            error={warehouseError}
            supplierMessage={warehouseSupplierMessage}
            onSaveAutomation={(automation) =>
              void saveWarehouseAutomation(selectedResidenceKey, automation)
            }
            onSave={(setting) => void saveWarehouseSetting(selectedResidenceKey, setting)}
            onTransfer={(productId) => beginWarehouseTransfer(selectedResidenceKey, productId)}
            onSearchSuppliers={() => void searchWarehouseSuppliers(selectedResidenceKey)}
            onClose={() => setIsWarehouseOpen(false)}
          />
        )}
        {selectedResidence &&
          selectedResidenceKey &&
          selectedResidence.type === 'export_import_center' &&
          isExportImportOpen && (
            <ExportImportPanel
              building={selectedResidence}
              cityName={selectedResidenceCity?.name ?? '—'}
              isOwner={isResidenceOwner}
              data={exportImportData}
              selectedProductId={exportImportProductId}
              isLoading={exportImportLoading}
              isBusy={exportImportBusy}
              error={exportImportError}
              message={exportImportMessage}
              onFilterChange={setExportImportProductId}
              onCreateOffer={(offer) => void createExportImportOffer(offer)}
              onCreateBuyOffer={(offer) => void createExportImportBuyOffer(offer)}
              onQuoteOffer={quoteExportImportOffer}
              onQuoteBuyOffer={quoteExportImportBuyOffer}
              onCancelOffer={(sellerCenterId, offerId) =>
                void cancelExportImportOffer(sellerCenterId, offerId)
              }
              onCancelBuyOffer={(buyerCenterId, offerId) =>
                void cancelExportImportBuyOffer(buyerCenterId, offerId)
              }
              onCancelAutomaticOrder={(orderId) =>
                void cancelExportImportAutomaticOrder(orderId)
              }
              onBuyOffer={(offerId, quantity) => void buyExportImportOffer(offerId, quantity)}
              onFulfillBuyOffer={(offerId, quantity, unitPrice) =>
                void fulfillExportImportBuyOffer(offerId, quantity, unitPrice)
              }
              onClose={() => setIsExportImportOpen(false)}
            />
          )}
        {warehouseTransfer && (!warehouseTransfer.destination || warehouseTransfer.isLoadingQuote) && (
          <div className="placement-banner" role="status">
            {warehouseTransfer.error ||
              (warehouseTransfer.isLoadingQuote
                ? 'Verificando estoque, espaço e Work Points disponíveis…'
                : `Clique em uma construção sua, concluída e a até ${LINK_RADIUS} tiles, para escolher o destino.`)}
            <button type="button" onClick={() => setWarehouseTransfer(null)}>Cancelar</button>
          </div>
        )}
        {warehouseTransfer?.destination && warehouseTransfer.quote && (
          <WarehouseTransferPanel
            productId={warehouseTransfer.productId}
            destination={warehouseTransfer.destination}
            maxQuantity={warehouseTransfer.quote.maxQuantity}
            workPoints={warehouseTransfer.quote.workPoints}
            destinationStock={warehouseTransfer.quote.destinationStock}
            destinationCapacity={warehouseTransfer.quote.destinationCapacity}
            isSubmitting={warehouseTransfer.isSubmitting}
            error={warehouseTransfer.error}
            onSubmit={(quantity) => void executeWarehouseTransfer(quantity)}
            onClose={() => setWarehouseTransfer(null)}
          />
        )}

        <div className="map-coordinates">
          <span className="coordinate-cross">⌖</span>
          {mapPosition ? `X ${mapPosition.x.toLocaleString('pt-BR')}  /  Y ${mapPosition.y.toLocaleString('pt-BR')}` : '4000 × 4000 TILES'}
        </div>
        <div className="map-hint">
          <span className="mouse-icon">⤢</span> ARRASTE PARA EXPLORAR
          {canUseMasterTools && <> <i /> ARRASTE CONSTRUÇÕES PARA MOVÊ-LAS</>}
          <i /> SCROLL PARA ZOOM
        </div>
        <div className="map-credit">UM REINO · UM MUNDO · UMA HISTÓRIA</div>
        {isPlacingCity && (
          <div className="placement-banner" role="status">
            {cityPlacementMessage || 'Mova o mouse para ver a prévia. Verde: local válido; vermelho: local inválido.'}
            <button type="button" onClick={() => {
              setIsPlacingCity(false);
              setCityPlacementMessage('');
            }}>Cancelar</button>
          </div>
        )}
        {residencePlacementType && (
          <div className="placement-banner" role="status">
            {residencePlacementMessage ||
              'Mova o cursor para ver a residência. Verde: local válido; vermelho: local inválido. O tile selecionado será o canto superior esquerdo.'}
            <button type="button" onClick={() => {
              setResidencePlacementType(null);
              setResidencePlacementMessage('');
            }}>Cancelar</button>
          </div>
        )}
        {constructionMessage && !residencePlacementType && (
          <div className="placement-banner" role="status">
            {constructionMessage}
            <button type="button" onClick={() => setConstructionMessage('')}>Fechar</button>
          </div>
        )}
        {isPlacingRoads && (
          <div className="placement-banner" role="status">
            {roadPlacementMessage ||
              `Clique e arraste sobre terra dentro de uma área municipal para traçar até 600 tiles de estrada.${
                canUseMasterTools
                  ? ' Construção gratuita para a conta Master.'
                  : ' Custo: C$ 100 por tile até completar 100 estradas próprias; depois, o valor dobra a cada faixa de 100.'
              } Zonas urbanas (azul) e rurais (amarelo) destacadas no mapa.`}
            <button type="button" onClick={() => {
              setIsPlacingRoads(false);
              setRoadPlacementMessage('');
            }}>Cancelar</button>
          </div>
        )}
        {isDemolitionMode && (
          <div className="placement-banner demolition-banner" role="status">
            {demolitionMessage || (selectedDemolitionItem
              ? selectedDemolitionItem === 'road'
                ? 'Clique em um tile destacado ou arraste ao longo das suas estradas para removê-los.'
                : 'Clique em uma construção do tipo selecionado para demoli-la.'
              : 'Selecione um tipo no painel para localizá-lo ou clique diretamente em uma construção para demoli-la.')}
            <button
              type="button"
              onClick={() => {
                setIsDemolitionMode(false);
                setSelectedDemolitionItem(null);
                setDemolitionMessage('');
              }}
            >
              Cancelar
            </button>
          </div>
        )}
        {cityZoneEditorCity && (
          <CityZoneEditor
            city={cityZoneEditorCity}
            drawingType={zoneDrawingType}
            selectedZoneId={selectedZoneId}
            isSaving={isSavingZones}
            error={zoneEditorError}
            onDraw={setZoneDrawingType}
            onSelect={setSelectedZoneId}
            onDelete={handleCityZoneDelete}
            onClose={closeCityZoneEditor}
          />
        )}
      </section>
      {isDemolitionMode && (
        <DemolitionPanel
          items={demolitionItems}
          selectedItem={selectedDemolitionItem}
          isLoading={isLoadingOwnedRoads}
          message={demolitionPanelMessage}
          onSelect={selectDemolitionItem}
          onClose={() => {
            setIsDemolitionMode(false);
            setSelectedDemolitionItem(null);
            setDemolitionMessage('');
          }}
        />
      )}
      {activeCategory && (
        <section
          className="construction-drawer"
          data-tutorial-target="construction-drawer"
          aria-label={CATEGORY_LABELS[activeCategory]}
        >
          <div className="construction-drawer-heading">
            <h2>{CATEGORY_LABELS[activeCategory]}</h2>
            <button type="button" aria-label="Fechar categoria" onClick={() => setActiveCategory(null)}>
              ×
            </button>
          </div>
          {zoneOverlay && (
            <p className={`zone-category-hint ${zoneOverlay}`}>
              Áreas {zoneOverlay === 'all'
                ? 'urbanas (azul) e rurais (amarelo)'
                : zoneOverlay === 'urban'
                  ? 'urbanas (azul)'
                  : 'rurais (amarelo)'} destacadas no mapa
              {activeZoneCount === 0
                ? ': nenhuma região foi definida.'
                : `: ${activeZoneCount === 1 ? '1 região' : `${activeZoneCount} regiões`}.`}
            </p>
          )}
          {activeCategory === 'prefeitura' ? (
            <>
              {canUseMasterTools && (
                <button className="construction-card" type="button" onClick={openNewAssembly}>
                  <img src="/buildings/assembleia.jxl" alt="" />
                  <span><strong>Assembleia</strong><small>Ocupa 3 × 3 tiles · Área municipal 303 × 303</small></span>
                </button>
              )}
              <button
                className="construction-card"
                data-tutorial-target="road-card"
                type="button"
                onClick={startRoadPlacement}
              >
                <img src="/buildings/roads/grass_dirt1.jxl?v=12" alt="" />
                <span>
                  <strong>Estrada de Terra</strong>
                  <small>Clique e arraste para traçar · Somente em áreas municipais</small>
                  <small>
                    {canUseMasterTools
                      ? 'Gratuita para a conta Master.'
                      : 'C$ 100 por tile na faixa de 0–100 estradas próprias; o custo dobra a cada 100 estradas.'}
                  </small>
                </span>
              </button>
              {getConstructionMenuDefinitions('prefeitura').map((school) => (
                <button
                  className={`construction-card${residencePlacementType === school.type ? ' active' : ''}`}
                  key={school.type}
                  type="button"
                  onClick={() => startResidencePlacement(school.type)}
                >
                  <img src={school.asset} alt="" />
                  <span>
                    <strong>{school.name}</strong>
                    <small>
                      {school.width} × {school.height} tiles · Até {school.maxWorkers} professores
                    </small>
                    <small>
                      Custo: {school.cost.wood.toLocaleString('pt-BR')} madeira ·{' '}
                      {school.cost.stone.toLocaleString('pt-BR')} pedra
                      {school.cost.iron
                        ? ` · ${school.cost.iron.toLocaleString('pt-BR')} ferro`
                        : ''}
                      {school.cost.steel
                        ? ` · ${school.cost.steel.toLocaleString('pt-BR')} aço`
                        : ''}
                    </small>
                    <small>
                      {school.workPoints.toLocaleString('pt-BR')} Work Points · Diária inicial{' '}
                      {formatMoney(school.defaultPrice ?? 10)}
                    </small>
                    {residencePlacementType === school.type && (
                      <small className="construction-selected-hint">
                        Clique no mapa para posicionar
                      </small>
                    )}
                  </span>
                </button>
              ))}
            </>
          ) : activeCategory === 'residencias' ||
            activeCategory === 'artesanais' ||
            activeCategory === 'recursos' ||
            activeCategory === 'fazendas' ||
            activeCategory === 'comerciais' ||
            activeCategory === 'industrias' ? (
            <>
              {getConstructionMenuDefinitions(activeCategory).map((residence) => {
                const nextBuildingNumber =
                  visibleResidentialBuildings.filter(
                    (building) =>
                      building.type === residence.type &&
                      building.isOwnedByCurrentUser &&
                      !building.id.startsWith('pending-'),
                  ).length + 1;
                const requiredWorkPoints = getRequiredConstructionWorkPoints(
                  residence.type,
                  nextBuildingNumber,
                );
                return (
                <button
                  className={`construction-card${residencePlacementType === residence.type ? ' active' : ''}`}
                  data-tutorial-target={`building-${residence.type}`}
                  key={residence.type}
                  type="button"
                  onClick={() => startResidencePlacement(residence.type)}
                >
                  <img src={residence.asset} alt="" />
                  <span>
                    <strong>{residence.name}</strong>
                    <small>
                      {residence.width} × {residence.height} tiles ·{' '}
                      {residence.kind === 'warehouse'
                        ? `Até ${residence.maxWorkers} funcionários · Capacidade ${residence.storageCapacityM3} m³${residence.allowedStorageProductIds ? ` · Recursos: ${residence.allowedStorageProductIds.map((productId) => PRODUCTS.find((product) => product.id === productId)?.name ?? productId).join(', ')}` : ' de qualquer produto'}`
                        : residence.kind !== 'residence'
                        ? `Até ${residence.maxWorkers} funcionários · Estoque máx. ${residence.stockCapacity} ${residence.stockProduct}${Object.entries(residence.inputCapacities ?? {}).map(([productId, capacity]) => {
                            const product = PRODUCTS.find((entry) => entry.id === productId);
                            return ` · ${capacity}${product?.unit === 'liter' ? ' litros de ' : ' '}${product?.name ?? productId}`;
                          }).join('')}${residence.toolCapacity ? ` · ${residence.toolCapacity} Ferramentas` : ''}${residence.woodCapacity ? ` · ${residence.woodCapacity} Madeira` : ''}${residence.ironCapacity ? ` · ${residence.ironCapacity} Ferro` : ''}`
                        : `Capacidade ${residence.capacity} pessoas`}
                    </small>
                    <small>
                      {residence.type === 'warehouse'
                        ? `Primeiro armazém gratuito e instantâneo · seguintes: ${residence.cost.wood} madeira, ${residence.cost.stone} pedra`
                        : `Custo: ${residence.cost.wood} madeira · ${residence.cost.stone} pedra${residence.cost.iron ? ` · ${residence.cost.iron} ferro` : ''}${residence.cost.steel ? ` · ${residence.cost.steel} aço` : ''}`}
                    </small>
                    <small>
                      {residence.type === 'warehouse'
                        ? `Primeiro armazém: sem espera · seguintes: ${residence.workPoints.toLocaleString('pt-BR')} Work Points`
                        : `${residence.kind === 'residence' ? `Apreço da construção ${residence.localAppeal} · ` : ''}${requiredWorkPoints.toLocaleString('pt-BR')} Work Points`}
                    </small>
                    {residencePlacementType === residence.type && (
                      <small className="construction-selected-hint">
                        Clique no mapa para posicionar
                      </small>
                    )}
                  </span>
                </button>
                );
              })}
            </>
          ) : (
            <p className="construction-empty">
              As construções desta categoria serão adicionadas em uma próxima etapa.
            </p>
          )}
        </section>
      )}
      <ConstructionBar
        activeCategory={activeCategory}
        demolitionMode={isDemolitionMode}
        productCatalogOpen={isProductCatalogOpen}
        accountingOpen={isAccountingOpen}
        onSelect={(category) => {
          closeCityZoneEditor();
          setSelectedResidenceId(null);
          setSelectedTile(null);
          setIsAccountingOpen(false);
          setIsProductCatalogOpen(false);
          setIsDemolitionMode(false);
          setDemolitionMessage('');
          setIsPlacingCity(false);
          setIsPlacingRoads(false);
          setResidencePlacementType(null);
          setResidencePlacementMessage('');
          setRoadPlacementMessage('');
          setActiveCategory((current) => (current === category ? null : category));
        }}
        onToggleProductCatalog={() => {
          closeCityZoneEditor();
          setIsAccountingOpen(false);
          setActiveCategory(null);
          setIsDemolitionMode(false);
          setDemolitionMessage('');
          setIsPlacingCity(false);
          setIsPlacingRoads(false);
          setResidencePlacementType(null);
          setResidencePlacementMessage('');
          setRoadPlacementMessage('');
          setIsProductCatalogOpen((current) => !current);
        }}
        onToggleAccounting={toggleAccounting}
        onToggleDemolition={() => {
          closeCityZoneEditor();
          setIsAccountingOpen(false);
          setIsProductCatalogOpen(false);
          setActiveCategory(null);
          setIsPlacingCity(false);
          setIsPlacingRoads(false);
          setResidencePlacementType(null);
          setResidencePlacementMessage('');
          setRoadPlacementMessage('');
          setDemolitionMessage('');
          setIsDemolitionMode((current) => !current);
          setSelectedDemolitionItem(null);
          setDemolitionPanelMessage('');
        }}
      />
      {isProductCatalogOpen && (
        <ProductCatalog onClose={() => setIsProductCatalogOpen(false)} />
      )}
      {isCityModalOpen && (
        <CityAssemblyModal
          city={isCreatingCity ? null : selectedCity}
          name={cityName}
          isMaster={canUseMasterTools}
          canManageCity={
            canUseMasterTools ||
            (selectedCity !== null && activeMunicipalityId === selectedCity.id)
          }
          isCreating={isCreatingCity}
          isBusy={isCitySaving}
          error={cityError}
          governance={municipalGovernance}
          isGovernanceLoading={isMunicipalGovernanceLoading}
          governanceError={municipalGovernanceError}
          isMunicipalityAccountActive={
            selectedCity !== null && activeMunicipalityId === selectedCity.id
          }
          isMunicipalActionBusy={isMunicipalActionBusy}
          onLoadResidents={() => selectedCity
            ? cityRequest<MunicipalResidentDetails>(
                `/api/cities/${selectedCity.id}/residents`,
                undefined,
                false,
              )
            : Promise.reject(new Error('Selecione uma cidade para consultar os moradores.'))}
          onNameChange={setCityName}
          onClose={() => {
            setIsCityModalOpen(false);
            setCityError('');
          }}
          onSave={() => void saveCityName()}
          onSaveMinimumWage={(minimumWage) => void saveCityMinimumWage(minimumWage)}
          onChooseLocation={chooseCityLocation}
          onManageZones={openCityZoneEditor}
          onViewZones={openCityZonesView}
          onOpenConsumption={() => {
            if (selectedCity) void openCityConsumption(selectedCity);
          }}
          onLoadMunicipalLaws={loadMunicipalLaws}
          onSaveMunicipalLaws={saveMunicipalLaws}
          onLoadImportExportTariffs={loadImportExportTariffs}
          onSaveImportExportTariffs={saveImportExportTariffs}
          onVoteMunicipalLaw={voteMunicipalLaw}
          onApplyForMayor={() => void applyForMayor()}
          onVoteForMayor={(candidateId) => void voteForMayor(candidateId)}
          onEnterMunicipality={() => {
            if (selectedCity && municipalGovernance?.canAccessMunicipalityAccount) {
              changeMunicipalityAccess(selectedCity.id);
            }
          }}
        />
      )}
      {isTutorialOpen && (
        <NewPlayerTutorial
          stepIndex={tutorialStepIndex}
          progress={tutorialProgress}
          onStepChange={(stepIndex) => {
            setTutorialStepIndex(stepIndex);
            tutorialCameraRestoredStepRef.current = null;
            persistTutorialProgress({
              status: 'in-progress',
              stepIndex,
              deferredWorkforceExplanationAt:
                savedTutorialProgress?.deferredWorkforceExplanationAt ?? null,
              camera: null,
              dismissedStageId: null,
              dismissedStageComplete: false,
              autoOpenAt: null,
            });
          }}
          onDeferWorkforceExplanation={(stepIndex, targetTime) => {
            setTutorialStepIndex(stepIndex);
            tutorialCameraRestoredStepRef.current = null;
            persistTutorialProgress({
              status: 'in-progress',
              stepIndex,
              deferredWorkforceExplanationAt: targetTime,
              camera: null,
              dismissedStageId: null,
              dismissedStageComplete: false,
              autoOpenAt: null,
            });
          }}
          onResolveDeferredWorkforceExplanation={() => {
            persistTutorialProgress({
              status: 'in-progress',
              stepIndex: tutorialStepIndex,
              deferredWorkforceExplanationAt: null,
              camera: null,
              dismissedStageId: null,
              dismissedStageComplete: false,
              autoOpenAt: null,
            });
          }}
          onPause={pauseTutorial}
          onDismiss={dismissTutorial}
          onComplete={completeTutorial}
        />
      )}
    </main>
  );
}
