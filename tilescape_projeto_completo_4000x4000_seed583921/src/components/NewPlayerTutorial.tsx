import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Pause,
  X,
} from 'lucide-react';
import type { ConstructionCategory } from '../types/city';
import type {
  ResidentialBuildingStatus,
  ResidenceType,
} from '../types/residence';
import {
  getRequiredConstructionWorkPoints,
  getSelectedOutputProductId,
  RESIDENCES,
  SHOP_TYPES,
} from '../types/residence';
import { PRODUCTS } from '../types/product';

type TutorialCondition =
  | { kind: 'always' }
  | { kind: 'city-selected' }
  | { kind: 'city-zones-visible' }
  | { kind: 'city-zones-hidden' }
  | { kind: 'road-ready' }
  | { kind: 'placement'; type: ResidenceType }
  | { kind: 'building'; type: ResidenceType; count: number }
  | { kind: 'completed-building'; type: ResidenceType; count: number }
  | { kind: 'warehouse-open' }
  | { kind: 'warehouse-selected' }
  | { kind: 'warehouse-influence-visible' }
  | { kind: 'home-selected' }
  | { kind: 'home-workers-configured' }
  | { kind: 'home-worker-hired' }
  | { kind: 'tutorial-chacara-selected' }
  | { kind: 'tutorial-chacara-product-saved' }
  | { kind: 'tutorial-first-casa-rural-selected' }
  | { kind: 'tutorial-second-casa-rural-selected' }
  | { kind: 'tutorial-second-casa-rural-stone-saved' }
  | { kind: 'tutorial-chacara-linked' }
  | { kind: 'tutorial-shop-selected' }
  | { kind: 'tutorial-shop-linked' };

type TutorialFocus =
  | { kind: 'none' }
  | { kind: 'map' }
  | { kind: 'selection'; category: ConstructionCategory; cardTarget: string }
  | { kind: 'selection-scroll'; category: ConstructionCategory }
  | { kind: 'warehouse' }
  | { kind: 'building-panel' }
  | { kind: 'warehouse-link' }
  | { kind: 'fixed'; target: string };

type TutorialStep = {
  id: string;
  title: string;
  dialogue: string;
  hint?: string;
  focus: TutorialFocus;
  condition: TutorialCondition;
  pose: 'explain' | 'point' | 'celebrate';
  autoAdvance?: boolean;
  allowSkip?: boolean;
};

export interface NewPlayerTutorialProgress {
  activeCategory: ConstructionCategory | null;
  placementType: ResidenceType | null;
  selectedBuildingType: ResidenceType | null;
  selectedBuildingStatus: ResidentialBuildingStatus | null;
  selectedBuildingId: string | null;
  selectedBuildingIsOwned: boolean;
  selectedBuildingOutputProductId: string | null;
  tutorialOutputProductDraft: { buildingId: string; productId: string } | null;
  selectedBuildingDesiredWorkers: number;
  selectedBuildingEmployed: number;
  isBuildingPanelOpen: boolean;
  isConstructionDrawerOpen: boolean;
  isWarehouseOpen: boolean;
  isInfluenceVisible: boolean;
  isLinkingWarehouse: boolean;
  isPlacingRoads: boolean;
  hasRoadNextToAssembly: boolean;
  ownedBuildingCounts: Partial<Record<ResidenceType, number>>;
  ownedCompletedBuildingCounts: Partial<Record<ResidenceType, number>>;
  tutorialChacaraId: string | null;
  tutorialChacaraProductId: string | null;
  tutorialShopType: ResidenceType;
  tutorialShopId: string | null;
  tutorialShopRequiredWorkPoints: number;
  tutorialFirstCasaRuralId: string | null;
  tutorialSecondCasaRuralId: string | null;
  hasLinkedTutorialChacara: boolean;
  hasLinkedTutorialShop: boolean;
  isCitySelected: boolean;
  areCityZonesVisible: boolean;
  worldTime: string | null;
  deferredWorkforceExplanationAt: string | null;
  tutorialPlacementFocusRect: {
    left: number;
    top: number;
    width: number;
    height: number;
  } | null;
}

interface NewPlayerTutorialProps {
  stepIndex: number;
  progress: NewPlayerTutorialProgress;
  onStepChange: (stepIndex: number) => void;
  onDeferWorkforceExplanation: (stepIndex: number, targetTime: string) => void;
  onResolveDeferredWorkforceExplanation: () => void;
  onPause: () => void;
  onDismiss: () => void;
  onComplete: () => void;
}

const steps: TutorialStep[] = [
  {
    id: 'welcome',
    title: 'Bem-vindo a Valdora',
    dialogue:
      'Olá! Eu sou o Téo, cartógrafo e aprendiz de construtor. Vou acompanhar seus primeiros passos. Você escolhe cada lugar; eu mostro onde olhar e explico o que acontece.',
    hint: 'Este passeio pode ser pausado, retomado ou encerrado quando quiser.',
    focus: { kind: 'none' },
    condition: { kind: 'always' },
    pose: 'explain',
  },
  {
    id: 'city',
    title: 'Conheça a cidade',
    dialogue:
      'A Assembleia é o ponto de referência da cidade. A cidade se divide em zonas urbanas e rurais. Clique na Assembleia para que possamos conhecê-las!',
    focus: { kind: 'map' },
    condition: { kind: 'city-selected' },
    pose: 'point',
    autoAdvance: true,
  },
  {
    id: 'city-zones-button',
    title: 'Vamos olhar o mapa',
    dialogue:
      'Muito bem! No painel da Assembleia, clique em Zonas. Vou mostrar a cidade por inteiro para enxergarmos como ela está organizada.',
    hint:
      'Esse botão só mostra as áreas no mapa; para desenhar ou alterar zonas, é preciso ter permissão de gestão da cidade.',
    focus: { kind: 'fixed', target: 'city-zones-button' },
    condition: { kind: 'city-zones-visible' },
    pose: 'point',
    autoAdvance: true,
  },
  {
    id: 'city-zones-explained',
    title: 'Zonas urbanas e rurais',
    dialogue:
      'Quando definidas, as áreas azuis são urbanas: é onde ficam as moradias e lojas. As amarelas são rurais: é onde construímos Chácaras, Casas Rurais e outras produções. Se alguma cor não aparece, esta cidade ainda não tem aquela zona configurada.',
    hint:
      'As zonas são configuradas pelo prefeito. Você pode construir em uma cidade sem ser prefeito, desde que ela já tenha a zona necessária.',
    focus: { kind: 'map' },
    condition: { kind: 'city-zones-visible' },
    pose: 'explain',
  },
  {
    id: 'city-zones-close',
    title: 'Voltar à Assembleia',
    dialogue:
      'Quando terminar de observar, clique em Fechar mapa. As zonas vão desaparecer e a câmera voltará para a Assembleia.',
    focus: { kind: 'fixed', target: 'close-zones-map' },
    condition: { kind: 'city-zones-hidden' },
    pose: 'point',
    autoAdvance: true,
  },
  {
    id: 'roads',
    title: 'A estrada liga tudo',
    dialogue:
      'As construções precisam ficar ao lado de uma estrada conectada à Assembleia. Se já houver uma estrada válida perto das duas zonas, ótimo; se não, vamos traçar um pequeno caminho.',
    hint:
      'Estradas novas precisam se ligar ortogonalmente à Assembleia ou a uma estrada já conectada. Para jogadores comuns, os primeiros tiles custam C$ 100 cada.',
    focus: { kind: 'selection', category: 'prefeitura', cardTarget: 'road-card' },
    condition: { kind: 'road-ready' },
    pose: 'point',
    autoAdvance: true,
  },
  {
    id: 'warehouse-choice',
    title: 'Escolha o Armazém',
    dialogue:
      'O Armazém será nosso ponto de partida. Ele guarda materiais e produtos. Escolha Indústrias e depois Armazém.',
    hint:
      'O Armazém mede 4 x 4 tiles, ocupa zona rural e precisa ficar ao lado de uma estrada.',
    focus: { kind: 'selection', category: 'industrias', cardTarget: 'building-warehouse' },
    condition: { kind: 'placement', type: 'warehouse' },
    pose: 'point',
    autoAdvance: true,
  },
  {
    id: 'warehouse-place',
    title: 'Posicione o Armazém',
    dialogue:
      'Procure um terreno rural livre, junto à estrada e perto da divisa com a área urbana. Deixe as próximas construções a até 60 tiles dele.',
    hint:
      'A prévia verde indica um local válido. O primeiro Armazém é gratuito, fica pronto imediatamente e começa com 200 Madeiras e 100 Pedras.',
    focus: { kind: 'map' },
    condition: { kind: 'building', type: 'warehouse', count: 1 },
    pose: 'point',
  },
  {
    id: 'warehouse-stock',
    title: 'Confira os materiais',
    dialogue:
      'Clique no seu Armazém e abra Produtos e estoque. Construções regulares retiram os materiais necessários dos seus depósitos próximos.',
    hint:
      'O plano do passeio usa exatamente as 200 Madeiras e 100 Pedras iniciais: uma casa simples, duas Chácaras, duas Casas Rurais e uma loja compatível com o produto escolhido.',
    focus: { kind: 'warehouse' },
    condition: { kind: 'warehouse-open' },
    pose: 'point',
  },
  {
    id: 'simple-home-choice',
    title: 'Abra espaço para moradores',
    dialogue:
      'Vamos começar com uma Residência simples 1. Ela fica na zona urbana. Escolha Residências e o cartão Residência simples 1.',
    hint: 'Ela mede 2 x 2 tiles, acomoda até 4 pessoas e custa 60 Madeiras e 10 Pedras.',
    focus: { kind: 'selection', category: 'residencias', cardTarget: 'building-house_poor1' },
    condition: { kind: 'placement', type: 'house_poor1' },
    pose: 'point',
    autoAdvance: true,
  },
  {
    id: 'simple-home-place',
    title: 'Posicione a casa',
    dialogue:
      'Encontre um espaço inteiramente azul, em terra, sem sobrepor estrada ou prédio e com um lado junto à estrada. Mantenha-o perto do Armazém.',
    hint:
      'Depois de posicionar a residência, vamos abrir o painel, configurar funcionários e verificar se alguém é contratado na hora. Se ninguém entrar, seguimos conforme o horário da distribuição diária das 12:00.',
    focus: { kind: 'map' },
    condition: { kind: 'building', type: 'house_poor1', count: 1 },
    pose: 'point',
  },
  {
    id: 'chacara-choice',
    title: 'Escolha uma Chácara',
    dialogue:
      'A Chácara aparece em Residências, mas ocupa a zona rural. Ela acomoda até 4 moradores, que trabalham nela, e não cobra aluguel. Além disso, pode produzir qualquer alimento básico sem custos de insumos.',
    hint:
      'Cada Chácara custa 30 Madeiras, 20 Pedras e 1.000 Work Points. Sua produção pode variar de um dia para outro.',
    focus: { kind: 'selection-scroll', category: 'residencias' },
    condition: { kind: 'placement', type: 'chacara' },
    pose: 'point',
    autoAdvance: true,
  },
  {
    id: 'chacara-first',
    title: 'Plante a primeira ideia',
    dialogue:
      'Posicione a primeira Chácara em uma área amarela válida, perto da estrada e do Armazém. Mais adiante, vamos escolher o que produzir e qual loja combina com essa escolha.',
    hint:
      'A Chácara começa configurada para produzir arroz. Quando estiver concluída, você pode conferir ou mudar o produto no painel; mudar de produto descarta o estoque atual.',
    focus: { kind: 'map' },
    condition: { kind: 'building', type: 'chacara', count: 1 },
    pose: 'point',
  },
  {
    id: 'chacara-second',
    title: 'Experimente outra produção',
    dialogue:
      'Vamos colocar uma segunda Chácara. Ela pode produzir Trigo ou outro produto disponível no painel. Não precisa produzir tudo de uma vez.',
    hint:
      'Arroz, Trigo, Cevada, Milho e Batata usam 280 Work Points por unidade; a produção é probabilística.',
    focus: { kind: 'map' },
    condition: { kind: 'building', type: 'chacara', count: 2 },
    pose: 'point',
    allowSkip: false,
  },
  {
    id: 'casa-rural-choice',
    title: 'Conheça a Casa Rural',
    dialogue:
      'A Casa Rural também fica na zona amarela e abriga até 4 moradores. Ela pode produzir Madeira ou Pedra; seus moradores ajudam na produção.',
    hint: 'Cada Casa Rural custa 30 Madeiras, 20 Pedras e 1.000 Work Points.',
    focus: { kind: 'selection', category: 'residencias', cardTarget: 'building-casa_rural' },
    condition: { kind: 'placement', type: 'casa_rural' },
    pose: 'point',
    autoAdvance: true,
  },
  {
    id: 'casa-rural-first',
    title: 'Produza Madeira',
    dialogue:
      'Posicione uma Casa Rural em terreno rural livre, junto à estrada. Depois, clique nela para conferir o produto que será produzido.',
    hint:
      'O estoque próprio comporta até 5 unidades. A produção pode ser transportada ao Armazém quando há vínculo.',
    focus: { kind: 'map' },
    condition: { kind: 'building', type: 'casa_rural', count: 1 },
    pose: 'point',
  },
  {
    id: 'casa-rural-second',
    title: 'Produza Pedra',
    dialogue:
      'Vamos colocar outra Casa Rural e experimentar Pedra. Alterar o produto descarta o estoque que já estiver guardado nela.',
    hint: 'Pedra exige mais Work Points por unidade do que Madeira.',
    focus: { kind: 'map' },
    condition: { kind: 'completed-building', type: 'casa_rural', count: 2 },
    pose: 'point',
    allowSkip: false,
  },
  {
    id: 'link-chacara',
    title: 'Ligue a produção ao Armazém',
    dialogue:
      'Clique na Chácara que você configurou. No painel, escolha Ligar a outro armazém ou silo e clique no seu Armazém concluído.',
    hint:
      'O transporte acontece nas rotinas do jogo e depende do estoque, do espaço disponível e dos Work Points do Armazém.',
    focus: { kind: 'warehouse-link' },
    condition: { kind: 'tutorial-chacara-linked' },
    pose: 'point',
    autoAdvance: true,
  },
  {
    id: 'shop-choice',
    title: 'Escolha uma loja',
    dialogue:
      'Agora vamos abrir um ponto de venda compatível com a produção escolhida. Escolha a loja indicada em Comerciais.',
    hint:
      'O nome, o tamanho, o custo e os Work Points dependem da loja compatível com o produto salvo.',
    focus: { kind: 'selection', category: 'comerciais', cardTarget: 'building-shop_rice' },
    condition: { kind: 'placement', type: 'shop_rice' },
    pose: 'point',
    autoAdvance: true,
  },
  {
    id: 'shop-place',
    title: 'Posicione a loja escolhida',
    dialogue:
      'Escolha um espaço azul livre, ao lado da estrada e a até 60 tiles do Armazém. A loja começa sem estoque; isso é normal.',
    hint:
      'O Armazém poderá abastecê-la quando houver arroz disponível e capacidade e Work Points para o transporte.',
    focus: { kind: 'map' },
    condition: { kind: 'building', type: 'shop_rice', count: 1 },
    pose: 'point',
  },
  {
    id: 'link-shop',
    title: 'Ligue a loja ao Armazém',
    dialogue:
      'Abra o painel da loja escolhida e selecione Ligar a outro armazém ou silo. Depois clique no seu Armazém.',
    hint:
      'A ligação não cria arroz por si só: primeiro a Chácara precisa produzir e o transporte precisa acontecer.',
    focus: { kind: 'warehouse-link' },
    condition: { kind: 'tutorial-shop-linked' },
    pose: 'point',
    autoAdvance: true,
  },
  {
    id: 'shop-observe',
    title: 'Observe estoque e preço',
    dialogue:
      'Confira no painel quanto do produto escolhido chegou e qual preço está anunciado. O preço inicial pode usar referências locais; você decide se quer ajustá-lo.',
    hint:
      'Moradores empregados da mesma cidade podem comprar em lojas próximas. Vendas dependem de estoque, capacidade, funcionários e regras de consumo.',
    focus: { kind: 'building-panel' },
    condition: { kind: 'always' },
    pose: 'explain',
  },
  {
    id: 'work-progress',
    title: 'As obras levam tempo',
    dialogue:
      'Enquanto estão em construção, os prédios recebem Work Points em quatro momentos do dia: 00:00, 06:00, 12:00 e 18:00. Cada checkpoint acrescenta 25% do ritmo diário da equipe. Abra uma obra para acompanhar o progresso, as vagas e os empregados.',
    hint:
      'Ao iniciar uma obra ou ajustar as vagas e o salário, alguns trabalhadores podem ser contratados imediatamente. As vagas restantes ainda podem ser preenchidas na distribuição regular das 12:00. Se uma obra ficar parada, confira equipe e oferta salarial.',
    focus: { kind: 'map' },
    condition: { kind: 'always' },
    pose: 'explain',
  },
  {
    id: 'review',
    title: 'Seu primeiro bairro',
    dialogue:
      'Você já conhece as zonas, as estradas, as moradias, a produção, o Armazém e uma loja. Agora pode expandir com calma e observar o que a cidade precisa.',
    hint:
      'O plano completo usa 200 Madeiras e 100 Pedras iniciais. Se você já tinha construções ou escolheu outro caminho, seu estoque será diferente.',
    focus: { kind: 'map' },
    condition: { kind: 'always' },
    pose: 'celebrate',
  },
];

function isConditionComplete(
  condition: TutorialCondition,
  progress: NewPlayerTutorialProgress,
): boolean {
  switch (condition.kind) {
    case 'always':
      return true;
    case 'city-selected':
      return progress.isCitySelected;
    case 'city-zones-visible':
      return progress.areCityZonesVisible;
    case 'city-zones-hidden':
      return !progress.areCityZonesVisible;
    case 'road-ready':
      return progress.isPlacingRoads && progress.hasRoadNextToAssembly;
    case 'placement':
      return progress.placementType === condition.type;
    case 'building':
      return (progress.ownedBuildingCounts[condition.type] ?? 0) >= condition.count;
    case 'completed-building':
      return (
        (progress.ownedCompletedBuildingCounts[condition.type] ?? 0) >=
        condition.count
      );
    case 'warehouse-open':
      return progress.isWarehouseOpen;
    case 'warehouse-selected':
      return (
        progress.isBuildingPanelOpen &&
        progress.selectedBuildingType === 'warehouse' &&
        progress.selectedBuildingIsOwned
      );
    case 'warehouse-influence-visible':
      return (
        progress.selectedBuildingType === 'warehouse' &&
        progress.selectedBuildingIsOwned &&
        progress.isInfluenceVisible
      );
    case 'home-selected':
      return (
        progress.isBuildingPanelOpen &&
        progress.selectedBuildingType === 'house_poor1' &&
        progress.selectedBuildingIsOwned
      );
    case 'home-workers-configured':
      return (
        progress.selectedBuildingType === 'house_poor1' &&
        progress.selectedBuildingStatus === 'under_construction' &&
        progress.selectedBuildingIsOwned &&
        progress.selectedBuildingDesiredWorkers > 0
      );
    case 'home-worker-hired':
      return (
        progress.selectedBuildingType === 'house_poor1' &&
        progress.selectedBuildingStatus === 'under_construction' &&
        progress.selectedBuildingIsOwned &&
        progress.selectedBuildingEmployed > 0
      );
    case 'tutorial-chacara-selected':
      return isTutorialBuildingSelected(
        progress,
        progress.tutorialChacaraId,
        'chacara',
      );
    case 'tutorial-chacara-product-saved': {
      const selected = isTutorialBuildingSelected(
        progress,
        progress.tutorialChacaraId,
        'chacara',
      );
      const draft = progress.tutorialOutputProductDraft;
      return Boolean(
        selected &&
          progress.tutorialChacaraProductId &&
          progress.tutorialChacaraProductId !== DEFAULT_TUTORIAL_CHACARA_PRODUCT_ID &&
          (!draft ||
            draft.buildingId !== progress.tutorialChacaraId ||
            draft.productId === progress.tutorialChacaraProductId),
      );
    }
    case 'tutorial-first-casa-rural-selected':
      return isTutorialBuildingSelected(
        progress,
        progress.tutorialFirstCasaRuralId,
        'casa_rural',
      );
    case 'tutorial-second-casa-rural-selected':
      return isTutorialBuildingSelected(
        progress,
        progress.tutorialSecondCasaRuralId,
        'casa_rural',
      );
    case 'tutorial-second-casa-rural-stone-saved': {
      const selected = isTutorialBuildingSelected(
        progress,
        progress.tutorialSecondCasaRuralId,
        'casa_rural',
      );
      const draft = progress.tutorialOutputProductDraft;
      return Boolean(
        selected &&
          progress.selectedBuildingOutputProductId === 'stone' &&
          (!draft ||
            draft.buildingId !== progress.tutorialSecondCasaRuralId ||
            draft.productId === 'stone'),
      );
    }
    case 'tutorial-chacara-linked':
      return progress.hasLinkedTutorialChacara;
    case 'tutorial-shop-selected':
      return isTutorialBuildingSelected(
        progress,
        progress.tutorialShopId,
        progress.tutorialShopType,
      );
    case 'tutorial-shop-linked':
      return progress.hasLinkedTutorialShop;
  }
}

export function getNextHiringNoon(worldTime: string | null): string | null {
  if (!worldTime) return null;
  const current = new Date(worldTime);
  if (!Number.isFinite(current.getTime())) return null;
  const nextNoon = new Date(current);
  nextNoon.setUTCHours(12, 0, 0, 0);
  if (nextNoon.getTime() <= current.getTime()) {
    nextNoon.setUTCDate(nextNoon.getUTCDate() + 1);
  }
  return nextNoon.toISOString();
}

const deferredWorkforceExplanationStep: TutorialStep = {
  id: 'deferred-workforce-explanation',
  title: 'Contratação ao meio-dia',
  dialogue:
    'Chegou a rodada regular de contratação! Às 12:00, trabalhadores disponíveis podem preencher vagas que continuaram abertas. Ao serem contratados, eles geram Work Points para a obra.',
  hint:
    'A obra recebe 25% dos Work Points diários às 00:00, 06:00, 12:00 e 18:00. Se ninguém for contratado, confira o salário, as vagas e a mão de obra da região.',
  focus: { kind: 'fixed', target: 'game-clock' },
  condition: { kind: 'always' },
  pose: 'explain',
};

const DEFAULT_TUTORIAL_CHACARA_PRODUCT_ID =
  getSelectedOutputProductId('chacara', null) ?? 'rice';
const tutorialNumber = new Intl.NumberFormat('pt-BR');

export function getTutorialShopTypeForProduct(
  productId: string | null,
): ResidenceType | null {
  if (!productId) return null;
  return SHOP_TYPES.find(
    (shopType) => RESIDENCES[shopType].stockProductId === productId,
  ) ?? null;
}

export function getTutorialInitialDesiredWorkers(
  stageId: string,
  type: ResidenceType,
  existingBuildingCount: number,
  tutorialShopType: ResidenceType,
): number | null {
  if (!Number.isSafeInteger(existingBuildingCount) || existingBuildingCount < 0) {
    throw new RangeError('A quantidade de construções do tutorial é inválida.');
  }
  if (
    (stageId === 'chacara-first' && type === 'chacara' && existingBuildingCount === 0) ||
    (stageId === 'chacara-second-place' && type === 'chacara' && existingBuildingCount === 1) ||
    (stageId === 'casa-rural-first' && type === 'casa_rural' && existingBuildingCount === 0) ||
    (stageId === 'casa-rural-second-place' &&
      type === 'casa_rural' &&
      existingBuildingCount === 1) ||
    (stageId === 'shop-place' &&
      type === tutorialShopType &&
      existingBuildingCount === 0)
  ) {
    return 40;
  }
  return null;
}

function getTutorialProductName(productId: string | null): string {
  if (!productId) return 'produto escolhido';
  return PRODUCTS.find((product) => product.id === productId)?.name ?? productId;
}

function isTutorialBuildingSelected(
  progress: NewPlayerTutorialProgress,
  buildingId: string | null,
  buildingType: ResidenceType,
): boolean {
  return Boolean(
    buildingId &&
      progress.isBuildingPanelOpen &&
      progress.selectedBuildingId === buildingId &&
      progress.selectedBuildingType === buildingType &&
      progress.selectedBuildingIsOwned,
  );
}

function getCurrentStep(
  step: TutorialStep,
  progress: NewPlayerTutorialProgress,
): TutorialStep {
  if (
    step.id === 'warehouse-place' &&
    (progress.ownedBuildingCounts.warehouse ?? 0) > 0
  ) {
    if (!isConditionComplete({ kind: 'warehouse-selected' }, progress)) {
      return {
        ...step,
        id: 'warehouse-influence-select',
        title: 'Veja o alcance do Armazém',
        dialogue:
          'O Armazém está pronto. Clique nele para abrir o painel de informações; vamos conferir até onde ele consegue transportar insumos.',
        hint: 'O painel de construções será fechado para mostrar as informações do Armazém.',
        focus: { kind: 'map' },
        condition: { kind: 'warehouse-selected' },
        pose: 'point',
      };
    }

    if (!progress.isInfluenceVisible) {
      return {
        ...step,
        id: 'warehouse-influence-button',
        title: 'Mostrar a zona de influência',
        dialogue:
          'Clique em Ver Influência para verificar em qual região o Armazém poderá transportar insumos.',
        focus: { kind: 'fixed', target: 'warehouse-influence-button' },
        condition: { kind: 'warehouse-influence-visible' },
        pose: 'point',
      };
    }

    return {
      ...step,
      id: 'warehouse-influence-explained',
      title: 'Entenda o alcance do Armazém',
      dialogue:
        'A área dourada mostra a zona de influência do Armazém. Construções dentro dela podem participar do transporte, conforme o estoque disponível e os Work Points.',
      hint: 'Quando terminar, continue para conferir os materiais iniciais.',
      focus: { kind: 'none' },
      condition: { kind: 'always' },
      pose: 'explain',
    };
  }

  if (step.id === 'chacara-second') {
    const chacaraCount = progress.ownedBuildingCounts.chacara ?? 0;
    const completedChacaraCount =
      progress.ownedCompletedBuildingCounts.chacara ?? 0;
    if (completedChacaraCount === 0) {
      return {
        ...step,
        id: 'chacara-first-wait',
        title: 'Aguarde a primeira Chácara',
        dialogue:
          'Vamos esperar a primeira Chácara terminar a obra antes de iniciar outra. Você pode acompanhar o progresso no mapa.',
        hint: 'A produção também depende de funcionários e Work Points.',
        focus: { kind: 'map' },
        condition: { kind: 'completed-building', type: 'chacara', count: 1 },
        allowSkip: false,
        pose: 'explain',
      };
    }
    if (chacaraCount < 2 && progress.placementType !== 'chacara') {
      return {
        ...step,
        id: 'chacara-second-choice',
        title: 'Escolha a segunda Chácara',
        dialogue:
          'A primeira Chácara está concluída. Escolha Residências e selecione outra Chácara para experimentar uma segunda produção.',
        focus: { kind: 'selection-scroll', category: 'residencias' },
        condition: { kind: 'placement', type: 'chacara' },
        allowSkip: false,
        pose: 'point',
      };
    }
    if (chacaraCount < 2) {
      return {
        ...step,
        id: 'chacara-second-place',
        title: 'Posicione a segunda Chácara',
        dialogue:
          'Escolha um espaço rural livre, dentro da zona amarela e ao lado de uma estrada. Mantemos a Chácara perto do Armazém.',
        focus: { kind: 'map' },
        condition: { kind: 'building', type: 'chacara', count: 2 },
        allowSkip: false,
        pose: 'point',
      };
    }
    if (completedChacaraCount < 2) {
      return {
        ...step,
        id: 'chacara-second-wait',
        title: 'Aguarde as duas Chácaras',
        dialogue:
          'As duas Chácaras já estão no mapa. Vamos esperar ambas concluírem antes de abrir o painel e mostrar como trocar o produto produzido.',
        hint: 'O progresso depende dos funcionários e dos Work Points de cada obra.',
        focus: { kind: 'map' },
        condition: { kind: 'completed-building', type: 'chacara', count: 2 },
        allowSkip: false,
        pose: 'explain',
      };
    }
    const hasSelectedChacara = isConditionComplete(
      { kind: 'tutorial-chacara-selected' },
      progress,
    );
    if (!hasSelectedChacara) {
      return {
        ...step,
        id: 'chacara-production-select',
        title: 'Abra a Chácara',
        dialogue:
          'Agora que as duas Chácaras estão prontas, clique na primeira Chácara para abrir o painel e configurar a produção que abastecerá a loja.',
        focus: { kind: 'map' },
        condition: { kind: 'tutorial-chacara-selected' },
        allowSkip: false,
        pose: 'point',
      };
    }
    const draft = progress.tutorialOutputProductDraft;
    const hasUnsavedProduct =
      draft?.buildingId === progress.tutorialChacaraId &&
      draft.productId !== progress.tutorialChacaraProductId;
    const productSaved = isConditionComplete(
      { kind: 'tutorial-chacara-product-saved' },
      progress,
    );
    if (hasUnsavedProduct || productSaved) {
      const productId = hasUnsavedProduct
        ? draft.productId
        : progress.tutorialChacaraProductId;
      const productName = getTutorialProductName(productId);
      return {
        ...step,
        id: 'chacara-production-save',
        title: 'Salve o produto escolhido',
        dialogue:
          `Você escolheu ${productName}. Clique em Salvar produto para confirmar; só então vamos seguir para a Casa Rural.`,
        hint:
          'Trocar o produto descarta o estoque guardado na Chácara.',
        focus: { kind: 'fixed', target: 'building-output-product-save' },
        condition: { kind: 'tutorial-chacara-product-saved' },
        autoAdvance: true,
        allowSkip: false,
        pose: 'point',
      };
    }
    return {
      ...step,
      id: 'chacara-production-change',
      title: 'Como trocar a produção',
      dialogue:
        'Aqui você escolhe o produto produzido pela Chácara. Selecione algo diferente do produto atual; depois vamos salvar a escolha.',
      hint:
        'Trocar o produto descarta o estoque guardado na Chácara.',
      focus: { kind: 'fixed', target: 'building-output-product' },
      condition: { kind: 'tutorial-chacara-product-saved' },
      allowSkip: false,
      pose: 'point',
    };
  }

  if (step.id === 'casa-rural-first') {
    const casaRuralCount = progress.ownedBuildingCounts.casa_rural ?? 0;
    if (
      casaRuralCount > 0 &&
      !isConditionComplete(
        { kind: 'tutorial-first-casa-rural-selected' },
        progress,
      )
    ) {
      return {
        ...step,
        id: 'casa-rural-first-select',
        title: 'Abra a Casa Rural',
        dialogue:
          'A Casa Rural já está no mapa. Clique nela para abrir seu painel e ver o campo Produto produzido.',
        focus: { kind: 'map' },
        condition: { kind: 'tutorial-first-casa-rural-selected' },
        allowSkip: false,
        pose: 'point',
      };
    }
    if (casaRuralCount > 0) {
      const productName = getTutorialProductName(
        progress.selectedBuildingOutputProductId,
      );
      return {
        ...step,
        id: 'casa-rural-first-product',
        title: 'Veja o produto produzido',
        dialogue:
          `Esta Casa Rural está configurada para produzir ${productName}. Acompanhe esse campo no painel; se a obra ainda estiver em andamento, a troca ficará disponível quando ela terminar.`,
        hint:
          'A Casa Rural pode produzir Madeira ou Pedra. A produção pode ser transportada ao Armazém quando há vínculo.',
        focus: { kind: 'fixed', target: 'building-output-product-section' },
        condition: { kind: 'always' },
        allowSkip: false,
        pose: 'explain',
      };
    }
  }

  if (step.id === 'shop-choice' || step.id === 'shop-place') {
    const shopType = progress.tutorialShopType;
    const shopDefinition = RESIDENCES[shopType];
    const shopName = shopDefinition.name;
    const productName = getTutorialProductName(progress.tutorialChacaraProductId);
    if (step.id === 'shop-choice') {
      const cost = shopDefinition.cost;
      return {
        ...step,
        dialogue:
          `Escolha Comerciais e depois ${shopName}, a loja compatível com ${productName}.`,
        hint:
          `Ela mede ${shopDefinition.width} x ${shopDefinition.height} tiles, custa ${tutorialNumber.format(cost.wood ?? 0)} Madeiras e ${tutorialNumber.format(cost.stone ?? 0)} Pedras, exige ${tutorialNumber.format(progress.tutorialShopRequiredWorkPoints)} Work Points e pode ter ${shopDefinition.maxWorkers} funcionário(s).`,
        focus: {
          kind: 'selection',
          category: 'comerciais',
          cardTarget: `building-${shopType}`,
        },
        condition: { kind: 'placement', type: shopType },
        pose: 'point',
        autoAdvance: true,
      };
    }
    return {
      ...step,
      title: `Posicione ${shopName}`,
      dialogue:
        `Escolha um espaço azul livre, ao lado da estrada e a até 60 tiles do Armazém. A loja começa sem estoque; isso é normal.`,
      hint:
        `O Armazém poderá abastecê-la quando houver ${productName} disponível e capacidade e Work Points para o transporte.`,
      condition: { kind: 'building', type: shopType, count: 1 },
      allowSkip: false,
      pose: 'point',
    };
  }

  if (step.id === 'link-shop') {
    const shopType = progress.tutorialShopType;
    const shopName = RESIDENCES[shopType].name;
    const productName = getTutorialProductName(progress.tutorialChacaraProductId);
    const shopCount = progress.ownedBuildingCounts[shopType] ?? 0;
    const completedShopCount =
      progress.ownedCompletedBuildingCounts[shopType] ?? 0;
    if (shopCount === 0) {
      return {
        ...step,
        id: 'shop-await-placement',
        title: `Construa ${shopName}`,
        dialogue:
          `Antes de ligarmos a loja, precisamos posicionar ${shopName}, compatível com ${productName}.`,
        focus: { kind: 'map' },
        condition: { kind: 'building', type: shopType, count: 1 },
        allowSkip: false,
        pose: 'point',
      };
    }
    if (completedShopCount === 0) {
      return {
        ...step,
        id: 'shop-wait-for-completion',
        title: 'Aguarde a Loja ficar pronta',
        dialogue:
          `${shopName} está em construção. Este passo só continua quando a obra terminar.`,
        hint: 'Acompanhe o timer e os Work Points da construção.',
        focus: { kind: 'map' },
        condition: { kind: 'completed-building', type: shopType, count: 1 },
        allowSkip: false,
        pose: 'explain',
      };
    }
    if (
      !isConditionComplete({ kind: 'tutorial-shop-selected' }, progress)
    ) {
      return {
        ...step,
        id: 'shop-link-select',
        title: `Abra ${shopName}`,
        dialogue:
          `Clique em ${shopName} para abrir o painel e ligar a loja que venderá ${productName}.`,
        focus: { kind: 'map' },
        condition: { kind: 'tutorial-shop-selected' },
        allowSkip: false,
        pose: 'point',
      };
    }
    return {
      ...step,
      title: `Ligue ${shopName} ao Armazém`,
      dialogue:
        `No painel de ${shopName}, clique em Ligar a outro armazém ou silo. Depois clique no seu Armazém.`,
      hint:
        `A ligação não cria ${productName}: primeiro a Chácara precisa produzir e o transporte precisa acontecer.`,
      condition: { kind: 'tutorial-shop-linked' },
      autoAdvance: true,
      allowSkip: false,
    };
  }

  if (step.id === 'link-chacara') {
    if (
      !isConditionComplete({ kind: 'tutorial-chacara-selected' }, progress)
    ) {
      return {
        ...step,
        id: 'link-chacara-select',
        title: 'Selecione a Chácara configurada',
        dialogue:
          `Clique na Chácara que você configurou para produzir ${getTutorialProductName(progress.tutorialChacaraProductId)}.`,
        focus: { kind: 'map' },
        condition: { kind: 'tutorial-chacara-selected' },
        allowSkip: false,
        pose: 'point',
      };
    }
    return {
      ...step,
      title: 'Ligue a produção ao Armazém',
      dialogue:
        `A Chácara está configurada para produzir ${getTutorialProductName(progress.tutorialChacaraProductId)}. No painel, clique em Ligar a outro armazém ou silo; depois escolha seu Armazém.`,
      condition: { kind: 'tutorial-chacara-linked' },
      allowSkip: false,
    };
  }

  if (step.id === 'shop-observe') {
    const shopName = RESIDENCES[progress.tutorialShopType].name;
    const productName = getTutorialProductName(progress.tutorialChacaraProductId);
    return {
      ...step,
      dialogue:
        `Confira no painel da ${shopName} quanto de ${productName} chegou e qual preço está anunciado. O preço inicial pode usar referências locais; você decide se quer ajustá-lo.`,
    };
  }

  if (step.id === 'casa-rural-second') {
    const casaRuralCount = progress.ownedBuildingCounts.casa_rural ?? 0;
    const completedCasaRuralCount =
      progress.ownedCompletedBuildingCounts.casa_rural ?? 0;
    if (casaRuralCount < 2 && progress.placementType !== 'casa_rural') {
      return {
        ...step,
        id: 'casa-rural-second-choice',
        title: 'Escolha a segunda Casa Rural',
        dialogue:
          'Escolha Residências e selecione Casa Rural para começar a segunda construção.',
        focus: { kind: 'selection', category: 'residencias', cardTarget: 'building-casa_rural' },
        condition: { kind: 'placement', type: 'casa_rural' },
        allowSkip: false,
        pose: 'point',
      };
    }
    if (casaRuralCount < 2) {
      return {
        ...step,
        id: 'casa-rural-second-place',
        title: 'Posicione a segunda Casa Rural',
        dialogue:
          'Centralizamos em um espaço rural livre. Posicione a casa inteira dentro da zona amarela e ao lado de uma estrada.',
        focus: { kind: 'map' },
        condition: { kind: 'building', type: 'casa_rural', count: 2 },
        allowSkip: false,
        pose: 'point',
      };
    }
    if (completedCasaRuralCount < 2) {
      return {
        ...step,
        id: 'casa-rural-second-wait',
        title: 'Aguarde a segunda Casa Rural',
        dialogue:
          'A segunda Casa Rural já está no mapa. O passo seguinte só será liberado quando esta obra terminar.',
        hint:
          'Acompanhe o timer acima da construção; ele muda conforme os Work Points gerados. Uma dica: você pode terminar uma obra mais rápido aumentando o número de trabalhadores desejados.',
        focus: { kind: 'map' },
        condition: { kind: 'completed-building', type: 'casa_rural', count: 2 },
        allowSkip: false,
        pose: 'explain',
      };
    }
    if (
      !isConditionComplete(
        { kind: 'tutorial-second-casa-rural-selected' },
        progress,
      )
    ) {
      return {
        ...step,
        id: 'casa-rural-second-select',
        title: 'Abra a segunda Casa Rural',
        dialogue:
          'A obra terminou. Clique na segunda Casa Rural para abrir o painel e escolher o produto que ela vai produzir.',
        focus: { kind: 'map' },
        condition: { kind: 'tutorial-second-casa-rural-selected' },
        allowSkip: false,
        pose: 'point',
      };
    }
    const stoneSaved = isConditionComplete(
      { kind: 'tutorial-second-casa-rural-stone-saved' },
      progress,
    );
    const draft = progress.tutorialOutputProductDraft;
    const hasUnsavedStone =
      draft?.buildingId === progress.tutorialSecondCasaRuralId &&
      draft.productId === 'stone' &&
      draft.productId !== progress.selectedBuildingOutputProductId;
    if (hasUnsavedStone || stoneSaved) {
      return {
        ...step,
        id: 'casa-rural-second-save-product',
        title: 'Salve a produção de Pedra',
        dialogue:
          'Pedra foi escolhida. Clique em Salvar produto para confirmar e continuaremos automaticamente.',
        hint:
          'Alterar o produto descarta o estoque que já estiver guardado nessa Casa Rural.',
        focus: { kind: 'fixed', target: 'building-output-product-save' },
        condition: { kind: 'tutorial-second-casa-rural-stone-saved' },
        autoAdvance: true,
        allowSkip: false,
        pose: 'point',
      };
    }
    return {
      ...step,
      id: 'casa-rural-second-change-product',
      title: 'Escolha Pedra',
      dialogue:
        'No campo Produto produzido, escolha Pedra. Depois de selecionar, o foco vai para Salvar produto.',
      hint:
        'Alterar o produto descarta o estoque que já estiver guardado nessa Casa Rural.',
      focus: { kind: 'fixed', target: 'building-output-product-section' },
      condition: { kind: 'tutorial-second-casa-rural-stone-saved' },
      allowSkip: false,
      pose: 'point',
    };
  }

  if (
    step.id !== 'simple-home-place' ||
    (progress.ownedBuildingCounts.house_poor1 ?? 0) === 0
  ) {
    return step;
  }

  const hasSelectedHome =
    progress.isBuildingPanelOpen &&
    progress.selectedBuildingType === 'house_poor1' &&
    progress.selectedBuildingIsOwned;
  if (!hasSelectedHome) {
    return {
      ...step,
      id: 'simple-home-open-panel',
      title: 'Abra o painel da residência',
      dialogue:
        'A residência já está no mapa. Clique nela para abrir o painel e acompanhar a obra.',
      hint:
        'O painel de construções será fechado durante o posicionamento para deixar o mapa livre.',
      focus: { kind: 'map' },
      condition: { kind: 'home-selected' },
    };
  }

  if (
    progress.selectedBuildingStatus === 'under_construction' &&
    progress.selectedBuildingDesiredWorkers === 0
  ) {
    return {
      ...step,
      id: 'simple-home-workers',
      title: 'Work Points e contratação',
      dialogue:
        'Esta primeira Residência simples precisa de 1.000 Work Points. Os funcionários geram esses pontos de acordo com jornada, saúde e técnica. No painel, peça 1 funcionário, confira o salário e a jornada e clique em Salvar.',
      hint:
        'Salvar abre as vagas. Alguns moradores ativos desempregados em até 60 tiles podem ser contratados imediatamente; o salário em relação às ofertas regionais influencia quantos. Se você já tem construções nesta cidade e seu patrimônio total está abaixo de C$ 500.000, também pode receber temporários disponíveis para toda a cidade; consulte a Assembleia. Eles não ocupam residências nem consomem produtos. A cota é diária: só uma proposta que eleve o limite pode liberar um complemento; repetir ou reduzir a oferta não reinicia as contratações. Se ninguém entrar, a distribuição regular acontece às 12:00.',
      focus: { kind: 'fixed', target: 'building-workers-input' },
      condition: { kind: 'home-workers-configured' },
    };
  }

  if (
    progress.selectedBuildingStatus === 'under_construction' &&
    progress.selectedBuildingEmployed === 0
  ) {
    const worldTime = progress.worldTime ? new Date(progress.worldTime) : null;
    const worldHour = worldTime && Number.isFinite(worldTime.getTime())
      ? worldTime.getUTCHours()
      : null;
    const isAfterNoon =
      worldTime !== null &&
      worldHour === 12 &&
      (worldTime.getUTCMinutes() > 0 ||
        worldTime.getUTCSeconds() > 0 ||
        worldTime.getUTCMilliseconds() > 0);
    const outsideHiringWaitWindow =
      worldHour !== null &&
      (worldHour < 10 ||
        worldHour > 12 ||
        isAfterNoon);
    if (outsideHiringWaitWindow) {
      const alreadyPastNoon =
        worldHour !== null && (worldHour > 12 || isAfterNoon);
      return {
        ...step,
        id: 'simple-home-hiring-deferred',
        title: 'Continue por enquanto',
        dialogue: alreadyPastNoon
          ? 'Ninguém foi contratado imediatamente e a rodada regular das 12:00 já passou. Vamos seguir para a Chácara; no próximo meio-dia, volto brevemente para explicar a distribuição.'
          : 'Ainda não houve contratação imediata. Vamos seguir para a Chácara; na rodada regular das 12:00, trabalhadores disponíveis podem preencher vagas, e volto brevemente para explicar.',
        hint:
          'Você poderá continuar sem esperar. A explicação da rodada regular aparecerá no próximo meio-dia do jogo.',
        focus: { kind: 'fixed', target: 'game-clock' },
        condition: { kind: 'always' },
        pose: 'explain',
      };
    }

    return {
      ...step,
      id: 'simple-home-hiring',
      title: 'Aguarde a contratação',
      dialogue:
        'Ainda não houve contratação imediata. Aguarde até às 12:00, quando acontece a distribuição regular de moradores e trabalhadores temporários elegíveis para as vagas.',
      hint:
        'Acompanhe o relógio no alto do mapa. Se ninguém estiver disponível, confira o salário e as vagas; a obra só avança quando tiver funcionários.',
      focus: { kind: 'fixed', target: 'game-clock' },
      condition: { kind: 'home-worker-hired' },
      pose: 'explain',
    };
  }

  return {
    ...step,
    id: 'simple-home-timer',
    title: 'Acompanhe o timer da obra',
    dialogue:
      'Com funcionários, aparece um timer acima da residência. Ele estima a conclusão com base nos Work Points da equipe e nos próximos checkpoints: 00:00, 06:00, 12:00 e 18:00. O prazo pode mudar.',
    hint:
      'Se o timer indicar que não há produção, confira funcionários, jornada e estado da construção no painel.',
    focus: { kind: 'map' },
    condition: { kind: 'always' },
    pose: 'explain',
  };
}

export function getTutorialStepState(
  stepIndex: number,
  progress: NewPlayerTutorialProgress,
): { id: string; isComplete: boolean; autoAdvance: boolean } {
  const step = getCurrentStep(
    steps[Math.max(0, Math.min(stepIndex, steps.length - 1))],
    progress,
  );
  return {
    id: step.id,
    isComplete: isConditionComplete(step.condition, progress),
    autoAdvance: step.autoAdvance === true,
  };
}

function getFocusTarget(
  focus: TutorialFocus,
  progress: NewPlayerTutorialProgress,
): string | null {
  switch (focus.kind) {
    case 'none':
      return null;
    case 'map':
      return progress.placementType ? 'placement-footprint' : 'map-center';
    case 'selection':
      return progress.activeCategory === focus.category &&
        progress.isConstructionDrawerOpen
        ? focus.cardTarget
        : `bar-${focus.category}`;
    case 'selection-scroll':
      return progress.activeCategory === focus.category &&
        progress.isConstructionDrawerOpen
        ? 'construction-drawer'
        : `bar-${focus.category}`;
    case 'warehouse':
      if (progress.selectedBuildingType !== 'warehouse') return 'map-center';
      if (progress.isConstructionDrawerOpen) return 'building-panel';
      return progress.isWarehouseOpen ? 'warehouse-panel' : 'warehouse-open';
    case 'building-panel':
      return progress.isBuildingPanelOpen ? 'building-panel' : 'map-center';
    case 'warehouse-link':
      if (progress.isLinkingWarehouse) return 'map-center';
      return (
        isTutorialBuildingSelected(
          progress,
          progress.tutorialChacaraId,
          'chacara',
        ) ||
        isTutorialBuildingSelected(
          progress,
          progress.tutorialShopId,
          progress.tutorialShopType,
        )
      )
        ? 'warehouse-link-button'
        : 'map-center';
    case 'fixed':
      return focus.target;
  }
}

function measureFocus(
  target: string | null,
  progress: NewPlayerTutorialProgress,
): DOMRect | null {
  if (!target) return null;
  if (target === 'placement-footprint') {
    const footprint = progress.tutorialPlacementFocusRect;
    return footprint
      ? new DOMRect(footprint.left, footprint.top, footprint.width, footprint.height)
      : null;
  }
  if (target === 'map-center') {
    const map = document.querySelector<HTMLElement>('[data-tutorial-map]');
    if (!map) return null;
    const bounds = map.getBoundingClientRect();
    const width = Math.max(160, Math.min(390, bounds.width * 0.52, bounds.width - 24));
    const height = Math.max(130, Math.min(250, bounds.height * 0.48, bounds.height - 24));
    return new DOMRect(
      bounds.left + (bounds.width - width) / 2,
      bounds.top + (bounds.height - height) / 2,
      width,
      height,
    );
  }
  const element = document.querySelector<HTMLElement>(
    `[data-tutorial-target="${target}"]`,
  );
  if (!element) return null;
  const bounds = element.getBoundingClientRect();
  if (bounds.width === 0 || bounds.height === 0) return null;
  return new DOMRect(
    bounds.left - 7,
    bounds.top - 7,
    bounds.width + 14,
    bounds.height + 14,
  );
}

export default function NewPlayerTutorial({
  stepIndex,
  progress,
  onStepChange,
  onDeferWorkforceExplanation,
  onResolveDeferredWorkforceExplanation,
  onPause,
  onDismiss,
  onComplete,
}: NewPlayerTutorialProps) {
  const [focusRect, setFocusRect] = useState<DOMRect | null>(null);
  const [viewport, setViewport] = useState({
    width: window.innerWidth,
    height: window.innerHeight,
  });
  const previousStepConditionsRef = useRef(new Map<string, boolean>());
  const currentStep = getCurrentStep(
    steps[Math.max(0, Math.min(stepIndex, steps.length - 1))],
    progress,
  );
  const deferredWorkforceExplanationReady =
    progress.deferredWorkforceExplanationAt !== null &&
    progress.worldTime !== null &&
    Date.parse(progress.worldTime) >=
      Date.parse(progress.deferredWorkforceExplanationAt);
  const step = deferredWorkforceExplanationReady
    ? deferredWorkforceExplanationStep
    : currentStep;
  const focusTarget = getFocusTarget(step.focus, progress);
  const shouldRenderFocusOverlay =
    step.id !== 'warehouse-influence-explained';
  const isComplete = isConditionComplete(step.condition, progress);
  const isLastStep = !deferredWorkforceExplanationReady && stepIndex >= steps.length - 1;
  const stepNumber = Math.min(stepIndex + 1, steps.length);
  const showScrollCue =
    step.id === 'chacara-choice' &&
    progress.activeCategory === 'residencias' &&
    focusRect !== null;
  const imageName = useMemo(() => {
    if (step.pose === 'celebrate') return 'teo_comemorar';
    if (step.pose === 'explain' || !focusRect) return 'teo_explicar';
    const focusCenter = focusRect.left + focusRect.width / 2;
    return focusCenter >= window.innerWidth / 2 ? 'teo_direita' : 'teo_esquerda';
  }, [focusRect, step.pose]);

  useEffect(() => {
    let frame = 0;
    const updateFocus = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        setViewport({ width: window.innerWidth, height: window.innerHeight });
        setFocusRect(measureFocus(focusTarget, progress));
      });
    };

    updateFocus();
    window.addEventListener('resize', updateFocus);
    window.addEventListener('scroll', updateFocus, true);
    const observer = new MutationObserver(updateFocus);
    observer.observe(document.querySelector('.realm-shell') ?? document.body, {
      attributes: true,
      childList: true,
      subtree: true,
      attributeFilter: ['class', 'data-tutorial-target'],
    });

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', updateFocus);
      window.removeEventListener('scroll', updateFocus, true);
      observer.disconnect();
    };
  }, [focusTarget, progress.tutorialPlacementFocusRect]);

  useEffect(() => {
    if (
      step.id !== 'simple-home-workers' &&
      step.id !== 'warehouse-influence-button' &&
      step.id !== 'chacara-production-change'
    ) {
      return;
    }
    document
      .querySelector<HTMLElement>(
        `[data-tutorial-target="${focusTarget}"]`,
      )
      ?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
  }, [focusTarget, step.id]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onPause();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onPause]);

  const advance = () => {
    if (deferredWorkforceExplanationReady) {
      onResolveDeferredWorkforceExplanation();
      return;
    }
    if (step.id === 'simple-home-hiring-deferred') {
      const targetTime = getNextHiringNoon(progress.worldTime);
      if (targetTime) {
        onDeferWorkforceExplanation(stepIndex + 1, targetTime);
        return;
      }
    }
    if (isLastStep) {
      onComplete();
    } else {
      onStepChange(stepIndex + 1);
    }
  };

  useEffect(() => {
    const wasComplete = previousStepConditionsRef.current.get(step.id) ?? false;
    previousStepConditionsRef.current.set(step.id, isComplete);
    if (step.autoAdvance && isComplete && !wasComplete) advance();
  }, [isComplete, onComplete, onStepChange, step.autoAdvance, stepIndex]);

  const back = () => {
    if (deferredWorkforceExplanationReady) return;
    onStepChange(Math.max(0, stepIndex - 1));
  };
  const showRight = focusRect !== null && focusRect.left + focusRect.width / 2 < viewport.width / 2;

  return createPortal(
    <div className="new-player-tutorial" data-testid="new-player-tutorial">
      {progress.placementType === null && shouldRenderFocusOverlay && (
        <svg
          className="tutorial-shade"
          viewBox={`0 0 ${viewport.width} ${viewport.height}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <mask id="new-player-tutorial-mask">
              <rect width={viewport.width} height={viewport.height} fill="white" />
              {focusRect && (
                <rect
                  x={focusRect.left}
                  y={focusRect.top}
                  width={focusRect.width}
                  height={focusRect.height}
                  rx="14"
                  fill="black"
                />
              )}
            </mask>
          </defs>
          <rect
            width={viewport.width}
            height={viewport.height}
            fill="rgba(5, 9, 7, .78)"
            mask="url(#new-player-tutorial-mask)"
          />
        </svg>
      )}
      {focusRect && (
        <div
          className="tutorial-focus-ring"
          style={{
            left: `${focusRect.left}px`,
            top: `${focusRect.top}px`,
            width: `${focusRect.width}px`,
            height: `${focusRect.height}px`,
          }}
          aria-hidden="true"
        />
      )}
      {showScrollCue && focusRect && (
        <div
          className="tutorial-scroll-cue"
          style={{
            left: `${focusRect.left + focusRect.width / 2}px`,
            top: `${Math.min(
              focusRect.top + focusRect.height * 0.62,
              viewport.height - 64,
            )}px`,
          }}
          aria-hidden="true"
        >
          <ChevronDown size={17} /> Role para baixo para encontrar a Chácara
        </div>
      )}
      <section
        className={[
          'tutorial-dialog',
          step.id === 'welcome' ? 'tutorial-dialog-centered' : '',
          showRight ? 'tutorial-dialog-right' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        aria-label={`Tutorial: ${step.title}`}
        aria-live="polite"
      >
        <header className="tutorial-dialog-header">
          <span><BookOpen size={14} /> GUIA DE VALDORA</span>
          <button type="button" aria-label="Pausar tutorial" onClick={onPause}>
            <Pause size={15} />
          </button>
          <button type="button" aria-label="Sair do tutorial" onClick={onDismiss}>
            <X size={17} />
          </button>
        </header>
        <div className="tutorial-dialog-content">
          <img
            className="tutorial-character"
            src={`/tutorial/${imageName}.jxl`}
            alt={imageName === 'teo_comemorar' ? 'Téo comemorando' : 'Téo, seu guia'}
          />
          <div className="tutorial-copy">
            <div className="tutorial-progress-label">
              {deferredWorkforceExplanationReady
                ? 'LEMBRETE · PASSO 11'
                : `PASSO ${stepNumber} DE ${steps.length}`}
            </div>
            <h2>{step.title}</h2>
            <p>{step.dialogue}</p>
            {step.hint && (
              <details className="tutorial-hint">
                <summary>Uma dica</summary>
                <p>{step.hint}</p>
              </details>
            )}
            <div className={`tutorial-action-status${isComplete ? ' is-complete' : ''}`} role="status">
              {isComplete ? (
                <><Check size={14} /> Etapa pronta</>
              ) : (
                'Faça a ação destacada ou deixe para depois.'
              )}
            </div>
          </div>
        </div>
        <footer className="tutorial-dialog-actions">
          <button
            className="tutorial-secondary"
            type="button"
            onClick={back}
            disabled={stepIndex === 0 || deferredWorkforceExplanationReady}
          >
            <ChevronLeft size={16} /> Voltar
          </button>
          {!isComplete && step.allowSkip !== false && (
            <button className="tutorial-secondary tutorial-skip" type="button" onClick={advance}>
              Fazer depois
            </button>
          )}
          <button
            className="tutorial-primary"
            type="button"
            onClick={advance}
            disabled={!isComplete}
          >
            {deferredWorkforceExplanationReady
              ? 'Entendi'
              : isLastStep
                ? 'Concluir'
                : 'Continuar'}{' '}
            <ChevronRight size={16} />
          </button>
        </footer>
        <div className="tutorial-progress-track" aria-hidden="true">
          <span style={{ width: `${(stepNumber / steps.length) * 100}%` }} />
        </div>
      </section>
    </div>,
    document.body,
  );
}
