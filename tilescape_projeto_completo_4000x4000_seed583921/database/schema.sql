CREATE TABLE IF NOT EXISTS world_state (
  id SMALLINT PRIMARY KEY CHECK (id = 1),
  world_time TIMESTAMPTZ NOT NULL,
  last_real_at TIMESTAMPTZ NOT NULL,
  last_residence_relocation_day DATE
);

ALTER TABLE world_state
  ADD COLUMN IF NOT EXISTS last_residence_relocation_day DATE;
ALTER TABLE world_state
  ADD COLUMN IF NOT EXISTS last_population_change_day DATE;
ALTER TABLE world_state
  ADD COLUMN IF NOT EXISTS last_annual_tax_year INTEGER;
ALTER TABLE world_state
  ADD COLUMN IF NOT EXISTS last_resident_qualification_year INTEGER;
ALTER TABLE world_state
  ADD COLUMN IF NOT EXISTS last_road_connectivity_year INTEGER;

CREATE TABLE IF NOT EXISTS player_wallets (
  user_id TEXT PRIMARY KEY,
  balance NUMERIC(20, 2) NOT NULL,
  immigrants_received INTEGER NOT NULL DEFAULT 0
    CHECK (immigrants_received BETWEEN 0 AND 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

ALTER TABLE player_wallets
  ADD COLUMN IF NOT EXISTS immigrants_received INTEGER NOT NULL DEFAULT 0;
ALTER TABLE player_wallets
  DROP CONSTRAINT IF EXISTS player_wallets_immigrants_received_check;
ALTER TABLE player_wallets
  ADD CONSTRAINT player_wallets_immigrants_received_check
  CHECK (immigrants_received BETWEEN 0 AND 100);
ALTER TABLE player_wallets
  ALTER COLUMN balance TYPE NUMERIC(20, 2) USING balance::numeric(20, 2);
ALTER TABLE player_wallets
  DROP CONSTRAINT IF EXISTS player_wallets_balance_check;

CREATE TABLE IF NOT EXISTS city_assemblies (
  id UUID PRIMARY KEY,
  name VARCHAR(80) NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
  center_x INTEGER NOT NULL CHECK (center_x BETWEEN 151 AND 3848),
  center_y INTEGER NOT NULL CHECK (center_y BETWEEN 151 AND 3848),
  minimum_wage NUMERIC(12, 2) NOT NULL DEFAULT 1 CHECK (minimum_wage BETWEEN 1 AND 100000),
  population INTEGER NOT NULL DEFAULT 0 CHECK (population >= 0),
  population_change_last_month INTEGER NOT NULL DEFAULT 0,
  wellbeing INTEGER NOT NULL DEFAULT 0 CHECK (wellbeing BETWEEN 0 AND 100),
  economy INTEGER NOT NULL DEFAULT 0 CHECK (economy >= 0),
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

ALTER TABLE player_wallets
  ADD COLUMN IF NOT EXISTS preferred_city_id UUID
  REFERENCES city_assemblies (id) ON DELETE SET NULL;
ALTER TABLE player_wallets
  ADD COLUMN IF NOT EXISTS preferred_city_updated_year INTEGER;

ALTER TABLE city_assemblies
  ADD COLUMN IF NOT EXISTS minimum_wage NUMERIC(12, 2) NOT NULL DEFAULT 1
  CHECK (minimum_wage BETWEEN 1 AND 100000);
ALTER TABLE city_assemblies
  ADD COLUMN IF NOT EXISTS population_change_last_month INTEGER NOT NULL DEFAULT 0;
ALTER TABLE city_assemblies
  DROP CONSTRAINT IF EXISTS city_assemblies_wellbeing_check,
  ADD CONSTRAINT city_assemblies_wellbeing_check CHECK (wellbeing BETWEEN 0 AND 200);
ALTER TABLE city_assemblies
  ADD COLUMN IF NOT EXISTS treasury_balance NUMERIC(20, 2) NOT NULL DEFAULT 0
    CHECK (treasury_balance >= 0);
ALTER TABLE city_assemblies
  ADD COLUMN IF NOT EXISTS initial_extraordinary_created BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE city_assemblies
  ADD COLUMN IF NOT EXISTS municipal_laws JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE city_assemblies
  ADD COLUMN IF NOT EXISTS import_export_tariffs JSONB NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(import_export_tariffs) = 'object');

CREATE TABLE IF NOT EXISTS municipality_accounts (
  city_id UUID PRIMARY KEY REFERENCES city_assemblies (id) ON DELETE CASCADE,
  account_id TEXT NOT NULL UNIQUE,
  mayor_user_id TEXT NOT NULL,
  mandate_start_year INTEGER NOT NULL
    CHECK (mandate_start_year >= 1100 AND (mandate_start_year - 1100) % 4 = 0),
  created_game_year INTEGER NOT NULL CHECK (created_game_year >= 1100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE IF NOT EXISTS municipal_law_finance_history (
  city_id UUID NOT NULL REFERENCES city_assemblies (id) ON DELETE CASCADE,
  day DATE NOT NULL,
  salary_tax_income NUMERIC(20, 2) NOT NULL DEFAULT 0 CHECK (salary_tax_income >= 0),
  production_incentive_expense NUMERIC(20, 2) NOT NULL DEFAULT 0
    CHECK (production_incentive_expense >= 0),
  food_restriction_expense NUMERIC(20, 2) NOT NULL DEFAULT 0
    CHECK (food_restriction_expense >= 0),
  income_supplement_expense NUMERIC(20, 2) NOT NULL DEFAULT 0
    CHECK (income_supplement_expense >= 0),
  study_incentive_expense NUMERIC(20, 2) NOT NULL DEFAULT 0
    CHECK (study_incentive_expense >= 0),
  subsidized_books_expense NUMERIC(20, 2) NOT NULL DEFAULT 0
    CHECK (subsidized_books_expense >= 0),
  law_proposal_expense NUMERIC(20, 2) NOT NULL DEFAULT 0
    CHECK (law_proposal_expense >= 0),
  PRIMARY KEY (city_id, day)
);

ALTER TABLE municipal_law_finance_history
  ADD COLUMN IF NOT EXISTS study_incentive_expense NUMERIC(20, 2) NOT NULL DEFAULT 0
    CHECK (study_incentive_expense >= 0);
ALTER TABLE municipal_law_finance_history
  ADD COLUMN IF NOT EXISTS subsidized_books_expense NUMERIC(20, 2) NOT NULL DEFAULT 0
    CHECK (subsidized_books_expense >= 0);
ALTER TABLE municipal_law_finance_history
  ADD COLUMN IF NOT EXISTS law_proposal_expense NUMERIC(20, 2) NOT NULL DEFAULT 0
    CHECK (law_proposal_expense >= 0);

CREATE TABLE IF NOT EXISTS municipal_candidates (
  id UUID PRIMARY KEY,
  registered_order BIGINT GENERATED ALWAYS AS IDENTITY UNIQUE,
  city_id UUID NOT NULL REFERENCES municipality_accounts (city_id) ON DELETE CASCADE,
  mandate_start_year INTEGER NOT NULL
    CHECK (mandate_start_year >= 1100 AND (mandate_start_year - 1100) % 4 = 0),
  candidate_user_id TEXT NOT NULL,
  registered_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (city_id, mandate_start_year, candidate_user_id),
  UNIQUE (city_id, mandate_start_year, id)
);

CREATE TABLE IF NOT EXISTS municipal_votes (
  city_id UUID NOT NULL,
  mandate_start_year INTEGER NOT NULL,
  voter_user_id TEXT NOT NULL,
  candidate_id UUID NOT NULL,
  voted_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (city_id, mandate_start_year, voter_user_id),
  FOREIGN KEY (city_id, mandate_start_year, candidate_id)
    REFERENCES municipal_candidates (city_id, mandate_start_year, id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS municipal_candidates_election_order_idx
  ON municipal_candidates (city_id, mandate_start_year, registered_order);
CREATE INDEX IF NOT EXISTS municipal_votes_candidate_idx
  ON municipal_votes (city_id, mandate_start_year, candidate_id);

CREATE TABLE IF NOT EXISTS municipal_law_proposals (
  id UUID PRIMARY KEY,
  city_id UUID NOT NULL REFERENCES municipality_accounts (city_id) ON DELETE CASCADE,
  proposed_laws JSONB NOT NULL,
  start_year INTEGER NOT NULL CHECK (start_year >= 1100),
  end_year INTEGER NOT NULL CHECK (end_year > start_year),
  local_festival_activation BOOLEAN NOT NULL DEFAULT false,
  proposal_cost NUMERIC(20, 2) NOT NULL DEFAULT 0 CHECK (proposal_cost >= 0),
  status TEXT NOT NULL DEFAULT 'voting'
    CHECK (status IN ('voting', 'approved', 'rejected')),
  approved BOOLEAN,
  resolved_year INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  resolved_at TIMESTAMPTZ
);

ALTER TABLE municipal_law_proposals
  ADD COLUMN IF NOT EXISTS local_festival_activation BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE municipal_law_proposals
  ADD COLUMN IF NOT EXISTS proposal_cost NUMERIC(20, 2) NOT NULL DEFAULT 0
    CHECK (proposal_cost >= 0);

CREATE UNIQUE INDEX IF NOT EXISTS municipal_law_one_active_idx
  ON municipal_law_proposals (city_id)
  WHERE status = 'voting';
CREATE INDEX IF NOT EXISTS municipal_law_proposals_city_status_idx
  ON municipal_law_proposals (city_id, status, end_year);

CREATE TABLE IF NOT EXISTS municipal_law_votes (
  proposal_id UUID NOT NULL REFERENCES municipal_law_proposals (id) ON DELETE CASCADE,
  voter_user_id TEXT NOT NULL,
  position TEXT NOT NULL CHECK (position IN ('favor', 'oppose')),
  vote_weight SMALLINT NOT NULL CHECK (vote_weight IN (1, 2)),
  voted_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (proposal_id, voter_user_id)
);

CREATE INDEX IF NOT EXISTS municipal_law_votes_proposal_idx
  ON municipal_law_votes (proposal_id, position);

CREATE TABLE IF NOT EXISTS annual_tax_settlements (
  user_id TEXT NOT NULL,
  tax_year INTEGER NOT NULL,
  taxable_capital NUMERIC(20, 2) NOT NULL,
  owned_tiles INTEGER NOT NULL CHECK (owned_tiles >= 0),
  previous_year_profit NUMERIC(20, 2) NOT NULL,
  capital_tax NUMERIC(20, 2) NOT NULL CHECK (capital_tax >= 0),
  territory_tax NUMERIC(20, 2) NOT NULL CHECK (territory_tax >= 0),
  profit_tax NUMERIC(20, 2) NOT NULL CHECK (profit_tax >= 0),
  profit_tax_rate NUMERIC(5, 4) NOT NULL CHECK (profit_tax_rate BETWEEN 0 AND 1),
  total_tax NUMERIC(20, 2) NOT NULL CHECK (total_tax >= 0),
  settled_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (user_id, tax_year)
);

CREATE TABLE IF NOT EXISTS city_annual_tax_payments (
  user_id TEXT NOT NULL,
  tax_year INTEGER NOT NULL,
  city_id UUID NOT NULL,
  city_name TEXT NOT NULL,
  patrimony NUMERIC(20, 2) NOT NULL,
  allocation_share NUMERIC(9, 8) NOT NULL CHECK (allocation_share BETWEEN 0 AND 1),
  capital_tax NUMERIC(20, 2) NOT NULL CHECK (capital_tax >= 0),
  territory_tax NUMERIC(20, 2) NOT NULL CHECK (territory_tax >= 0),
  profit_tax NUMERIC(20, 2) NOT NULL CHECK (profit_tax >= 0),
  total_tax NUMERIC(20, 2) NOT NULL CHECK (total_tax >= 0),
  PRIMARY KEY (user_id, tax_year, city_id)
);

CREATE INDEX IF NOT EXISTS city_annual_tax_payments_city_year_idx
  ON city_annual_tax_payments (city_id, tax_year DESC);

DO $$
BEGIN
  IF to_regclass('public.all_buildings') IS NULL
     AND to_regclass('public.residential_buildings') IS NOT NULL THEN
    ALTER TABLE public.residential_buildings RENAME TO all_buildings;
  ELSIF to_regclass('public.all_buildings') IS NOT NULL
        AND to_regclass('public.residential_buildings') IS NOT NULL THEN
    RAISE EXCEPTION 'Both all_buildings and residential_buildings exist; refusing to leave building data split.';
  END IF;
END $$;

DO $$
BEGIN
  IF to_regclass('public.residential_buildings_owner_type_number_idx') IS NOT NULL
     AND to_regclass('public.all_buildings_owner_type_number_idx') IS NULL THEN
    ALTER INDEX public.residential_buildings_owner_type_number_idx
      RENAME TO all_buildings_owner_type_number_idx;
  END IF;
  IF to_regclass('public.residential_buildings_city_id_idx') IS NOT NULL
     AND to_regclass('public.all_buildings_city_id_idx') IS NULL THEN
    ALTER INDEX public.residential_buildings_city_id_idx
      RENAME TO all_buildings_city_id_idx;
  END IF;
  IF to_regclass('public.residential_buildings_owner_warehouse_idx') IS NOT NULL
     AND to_regclass('public.all_buildings_owner_warehouse_idx') IS NULL THEN
    ALTER INDEX public.residential_buildings_owner_warehouse_idx
      RENAME TO all_buildings_owner_warehouse_idx;
  END IF;
  IF to_regclass('public.residential_warehouse_position_idx') IS NOT NULL
     AND to_regclass('public.all_buildings_warehouse_position_idx') IS NULL THEN
    ALTER INDEX public.residential_warehouse_position_idx
      RENAME TO all_buildings_warehouse_position_idx;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS city_zones (
  id UUID PRIMARY KEY,
  city_id UUID NOT NULL REFERENCES city_assemblies (id) ON DELETE CASCADE,
  zone_type TEXT NOT NULL CHECK (zone_type IN ('urban', 'rural')),
  min_x INTEGER NOT NULL,
  min_y INTEGER NOT NULL,
  max_x INTEGER NOT NULL,
  max_y INTEGER NOT NULL,
  CHECK (min_x <= max_x),
  CHECK (min_y <= max_y),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS city_zones_city_id_idx ON city_zones (city_id);

CREATE TABLE IF NOT EXISTS all_buildings (
  id UUID PRIMARY KEY,
  building_type TEXT NOT NULL,
  building_number INTEGER,
  tile_x INTEGER NOT NULL CHECK (tile_x BETWEEN 0 AND 3999),
  tile_y INTEGER NOT NULL CHECK (tile_y BETWEEN 0 AND 3999),
  city_id UUID NOT NULL REFERENCES city_assemblies (id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('under_construction', 'completed')),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  road_connected BOOLEAN NOT NULL DEFAULT TRUE,
  created_by TEXT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  completed_at TIMESTAMPTZ,
  CHECK (
    (status = 'under_construction' AND completed_at IS NULL) OR
    (status = 'completed' AND completed_at IS NOT NULL)
  )
);

ALTER TABLE all_buildings
  ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE all_buildings
  ADD COLUMN IF NOT EXISTS road_connected BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE all_buildings
  ADD COLUMN IF NOT EXISTS building_number INTEGER;

WITH numbered_buildings AS (
  SELECT id,
         ROW_NUMBER() OVER (
           PARTITION BY created_by, building_type
           ORDER BY started_at, id
         )::integer AS building_number
  FROM all_buildings
)
UPDATE all_buildings building
SET building_number = numbered_buildings.building_number
FROM numbered_buildings
WHERE building.id = numbered_buildings.id
  AND building.building_number IS NULL;

ALTER TABLE all_buildings
  ALTER COLUMN building_number SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS all_buildings_owner_type_number_idx
  ON all_buildings (created_by, building_type, building_number);

CREATE TABLE IF NOT EXISTS player_building_counters (
  user_id TEXT NOT NULL,
  building_type TEXT NOT NULL,
  last_number INTEGER NOT NULL CHECK (last_number > 0),
  PRIMARY KEY (user_id, building_type)
);

INSERT INTO player_building_counters (user_id, building_type, last_number)
SELECT created_by, building_type, MAX(building_number)
FROM all_buildings
GROUP BY created_by, building_type
ON CONFLICT (user_id, building_type) DO NOTHING;

CREATE TABLE IF NOT EXISTS player_warehouse_claims (
  user_id TEXT PRIMARY KEY,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

INSERT INTO player_warehouse_claims (user_id)
SELECT DISTINCT created_by
FROM all_buildings
WHERE building_type = 'warehouse'
ON CONFLICT (user_id) DO NOTHING;

ALTER TABLE all_buildings
  ADD COLUMN IF NOT EXISTS wage NUMERIC(12, 2) NOT NULL DEFAULT 10 CHECK (wage BETWEEN 0 AND 100000);
ALTER TABLE all_buildings
  ADD COLUMN IF NOT EXISTS wage_by_technique BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS wage_per_technique_rate NUMERIC(12, 2) NOT NULL DEFAULT 1
    CHECK (wage_per_technique_rate BETWEEN 0 AND 1250);
UPDATE all_buildings AS building
SET wage = city.minimum_wage
FROM city_assemblies AS city
WHERE building.city_id = city.id
  AND building.wage < city.minimum_wage;
ALTER TABLE all_buildings
  ADD COLUMN IF NOT EXISTS work_hours_per_day SMALLINT NOT NULL DEFAULT 8
  CHECK (work_hours_per_day BETWEEN 1 AND 24);

ALTER TABLE all_buildings
  ADD COLUMN IF NOT EXISTS rent NUMERIC(12, 2) NOT NULL DEFAULT 10 CHECK (rent BETWEEN 0.01 AND 100000);
ALTER TABLE all_buildings
  DROP CONSTRAINT IF EXISTS all_buildings_wage_check,
  DROP CONSTRAINT IF EXISTS residential_buildings_wage_check,
  DROP CONSTRAINT IF EXISTS all_buildings_rent_check,
  DROP CONSTRAINT IF EXISTS residential_buildings_rent_check,
  ALTER COLUMN wage TYPE NUMERIC(12, 2) USING wage::numeric(12, 2),
  ALTER COLUMN rent TYPE NUMERIC(12, 2) USING rent::numeric(12, 2),
  ADD CONSTRAINT all_buildings_wage_check CHECK (wage BETWEEN 0 AND 100000),
  ADD CONSTRAINT all_buildings_rent_check CHECK (rent BETWEEN 0 AND 100000);
ALTER TABLE all_buildings
  ADD COLUMN IF NOT EXISTS occupants INTEGER NOT NULL DEFAULT 0 CHECK (occupants >= 0);
ALTER TABLE all_buildings
  ADD COLUMN IF NOT EXISTS wellbeing DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE all_buildings
  ADD COLUMN IF NOT EXISTS wellbeing_breakdown JSONB;
ALTER TABLE all_buildings
  DROP CONSTRAINT IF EXISTS all_buildings_wellbeing_check,
  DROP CONSTRAINT IF EXISTS residential_buildings_wellbeing_check,
  ADD CONSTRAINT all_buildings_wellbeing_check CHECK (wellbeing BETWEEN 0 AND 200);
ALTER TABLE world_state
  ADD COLUMN IF NOT EXISTS last_immigration_day DATE;
ALTER TABLE world_state
  ADD COLUMN IF NOT EXISTS last_job_allocation_day DATE;
ALTER TABLE world_state
  ADD COLUMN IF NOT EXISTS last_payroll_day DATE;
ALTER TABLE world_state
  ADD COLUMN IF NOT EXISTS last_dynamic_pricing_day DATE;
ALTER TABLE world_state
  ADD COLUMN IF NOT EXISTS last_construction_work_period TIMESTAMPTZ;
ALTER TABLE world_state
  ADD COLUMN IF NOT EXISTS last_warehouse_trade_slot TEXT;
ALTER TABLE world_state
  ADD COLUMN IF NOT EXISTS last_spoilage_day DATE;
ALTER TABLE world_state
  ADD COLUMN IF NOT EXISTS last_full_world_sync_day DATE;
ALTER TABLE world_state
  ADD COLUMN IF NOT EXISTS time_scale DOUBLE PRECISION NOT NULL DEFAULT 15 CHECK (time_scale > 0);

ALTER TABLE all_buildings
  ADD COLUMN IF NOT EXISTS desired_workers INTEGER NOT NULL DEFAULT 0 CHECK (desired_workers >= 0);
ALTER TABLE all_buildings
  ADD COLUMN IF NOT EXISTS fixed_desired_workers INTEGER,
  ADD COLUMN IF NOT EXISTS desired_workers_by_work_points BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS desired_work_points_per_day INTEGER NOT NULL DEFAULT 0
    CHECK (desired_work_points_per_day BETWEEN 0 AND 1000000000);
ALTER TABLE all_buildings
  ADD COLUMN IF NOT EXISTS max_work_points_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS max_work_points_target INTEGER NOT NULL DEFAULT 0
    CHECK (max_work_points_target BETWEEN 0 AND 1000000000);
UPDATE all_buildings
SET fixed_desired_workers = desired_workers
WHERE fixed_desired_workers IS NULL;
ALTER TABLE all_buildings
  ALTER COLUMN fixed_desired_workers SET DEFAULT 0,
  ALTER COLUMN fixed_desired_workers SET NOT NULL;
ALTER TABLE all_buildings
  DROP CONSTRAINT IF EXISTS all_buildings_fixed_desired_workers_check,
  ADD CONSTRAINT all_buildings_fixed_desired_workers_check CHECK (fixed_desired_workers >= 0);

ALTER TABLE all_buildings
  ADD COLUMN IF NOT EXISTS minimum_worker_technique SMALLINT NOT NULL DEFAULT 10;
ALTER TABLE all_buildings
  DROP CONSTRAINT IF EXISTS all_buildings_minimum_worker_technique_check,
  DROP CONSTRAINT IF EXISTS residential_buildings_minimum_worker_technique_check,
  ADD CONSTRAINT all_buildings_minimum_worker_technique_check
    CHECK (minimum_worker_technique BETWEEN 10 AND 90);

ALTER TABLE all_buildings
  ADD COLUMN IF NOT EXISTS work_points_done DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (work_points_done >= 0);
ALTER TABLE all_buildings
  ADD COLUMN IF NOT EXISTS construction_started_world_time TIMESTAMPTZ;
ALTER TABLE all_buildings
  ADD COLUMN IF NOT EXISTS intermittent_hires_today INTEGER NOT NULL DEFAULT 0
    CHECK (intermittent_hires_today >= 0),
  ADD COLUMN IF NOT EXISTS intermittent_unemployed_pool_today INTEGER NOT NULL DEFAULT 0
    CHECK (intermittent_unemployed_pool_today >= 0),
  ADD COLUMN IF NOT EXISTS intermittent_temporary_pool_today INTEGER NOT NULL DEFAULT 0
    CHECK (intermittent_temporary_pool_today >= 0),
  ADD COLUMN IF NOT EXISTS intermittent_temporary_pool_initialized BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS intermittent_unemployed_pool_initialized BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS intermittent_hiring_day DATE;

ALTER TABLE all_buildings
  ADD COLUMN IF NOT EXISTS price NUMERIC(12, 2) NOT NULL DEFAULT 10 CHECK (price BETWEEN 0.01 AND 100000);
ALTER TABLE all_buildings
  ADD COLUMN IF NOT EXISTS dynamic_price_enabled BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE all_buildings
  ADD COLUMN IF NOT EXISTS dynamic_availability_enabled BOOLEAN NOT NULL DEFAULT FALSE;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'all_buildings'::regclass
      AND conname = 'all_buildings_pricing_modes_exclusive'
  ) THEN
    ALTER TABLE all_buildings
      ADD CONSTRAINT all_buildings_pricing_modes_exclusive
      CHECK (NOT (dynamic_price_enabled AND dynamic_availability_enabled));
  END IF;
END;
$$;
ALTER TABLE all_buildings
  ADD COLUMN IF NOT EXISTS school_class_size SMALLINT NOT NULL DEFAULT 40
    CHECK (school_class_size BETWEEN 1 AND 80),
  ADD COLUMN IF NOT EXISTS school_min_student_qa DOUBLE PRECISION NOT NULL DEFAULT 0
    CHECK (school_min_student_qa >= 0),
  ADD COLUMN IF NOT EXISTS school_min_teacher_qa DOUBLE PRECISION NOT NULL DEFAULT 0
    CHECK (school_min_teacher_qa >= 0),
  ADD COLUMN IF NOT EXISTS school_cycle_active BOOLEAN NOT NULL DEFAULT false;

UPDATE all_buildings
SET work_hours_per_day = 8
WHERE building_type IN ('school_i', 'school_ii', 'school_iii', 'school_iv')
  AND work_hours_per_day <> 8;

ALTER TABLE all_buildings
  DROP CONSTRAINT IF EXISTS all_buildings_price_check,
  DROP CONSTRAINT IF EXISTS residential_buildings_price_check,
  ALTER COLUMN price TYPE NUMERIC(12, 2) USING price::numeric(12, 2);
ALTER TABLE all_buildings
  ADD CONSTRAINT all_buildings_price_check CHECK (price BETWEEN 0.01 AND 100000);
ALTER TABLE all_buildings
  ADD COLUMN IF NOT EXISTS stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0);
ALTER TABLE all_buildings
  ADD COLUMN IF NOT EXISTS stock_levels JSONB NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(stock_levels) = 'object');
ALTER TABLE all_buildings
  ADD COLUMN IF NOT EXISTS warehouse_id UUID REFERENCES all_buildings (id) ON DELETE SET NULL;
ALTER TABLE all_buildings
  ADD COLUMN IF NOT EXISTS galpao_collect_active BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE all_buildings
  ADD COLUMN IF NOT EXISTS galpao_equalization_active BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS building_warehouse_links (
  building_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  warehouse_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  PRIMARY KEY (building_id, warehouse_id),
  CHECK (building_id <> warehouse_id)
);

CREATE INDEX IF NOT EXISTS building_warehouse_links_warehouse_idx
  ON building_warehouse_links (warehouse_id, building_id);

INSERT INTO building_warehouse_links (building_id, warehouse_id)
SELECT id, warehouse_id
FROM all_buildings
WHERE warehouse_id IS NOT NULL
ON CONFLICT DO NOTHING;
ALTER TABLE all_buildings
  ADD COLUMN IF NOT EXISTS crop_phase TEXT CHECK (crop_phase IN ('growing', 'harvesting')),
  ADD COLUMN IF NOT EXISTS crop_planted_day DATE,
  ADD COLUMN IF NOT EXISTS crop_ratio_sum DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS crop_days INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS crop_yield INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS crop_harvested INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS farm_auto_planting_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS farm_auto_planting_months SMALLINT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS farm_planting_workers INTEGER NOT NULL DEFAULT 0 CHECK (farm_planting_workers >= 0),
  ADD COLUMN IF NOT EXISTS farm_planting_workers_by_work_points BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS farm_planting_work_points_per_day INTEGER NOT NULL DEFAULT 0
    CHECK (farm_planting_work_points_per_day BETWEEN 0 AND 1000000000),
  ADD COLUMN IF NOT EXISTS farm_harvest_workers INTEGER NOT NULL DEFAULT 0 CHECK (farm_harvest_workers >= 0),
  ADD COLUMN IF NOT EXISTS farm_harvest_workers_by_work_points BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS farm_harvest_work_points_per_day INTEGER NOT NULL DEFAULT 0
    CHECK (farm_harvest_work_points_per_day BETWEEN 0 AND 1000000000),
  ADD COLUMN IF NOT EXISTS farm_harvest_workers_by_end_date BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS farm_harvest_deadline_months SMALLINT[] NOT NULL DEFAULT '{}';

ALTER TABLE all_buildings
  DROP CONSTRAINT IF EXISTS all_buildings_farm_auto_planting_months_check,
  DROP CONSTRAINT IF EXISTS residential_buildings_farm_auto_planting_months_check,
  DROP CONSTRAINT IF EXISTS all_buildings_farm_harvest_deadline_months_check,
  DROP CONSTRAINT IF EXISTS all_buildings_farm_harvest_mode_check,
  ADD CONSTRAINT all_buildings_farm_auto_planting_months_check
    CHECK (farm_auto_planting_months <@ ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::SMALLINT[]),
  ADD CONSTRAINT all_buildings_farm_harvest_deadline_months_check
    CHECK (
      farm_harvest_deadline_months <@ ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::SMALLINT[] AND
      (NOT farm_harvest_workers_by_end_date OR cardinality(farm_harvest_deadline_months) > 0)
    ),
  ADD CONSTRAINT all_buildings_farm_harvest_mode_check
    CHECK (NOT (farm_harvest_workers_by_end_date AND farm_harvest_workers_by_work_points));

ALTER TABLE all_buildings
  ADD COLUMN IF NOT EXISTS tool_stock INTEGER NOT NULL DEFAULT 0 CHECK (tool_stock >= 0),
  ADD COLUMN IF NOT EXISTS efficiency_penalty INTEGER NOT NULL DEFAULT 0 CHECK (efficiency_penalty BETWEEN 0 AND 90),
  ADD COLUMN IF NOT EXISTS production_progress DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (production_progress >= 0),
  ADD COLUMN IF NOT EXISTS wood_stock INTEGER NOT NULL DEFAULT 0 CHECK (wood_stock >= 0),
  ADD COLUMN IF NOT EXISTS iron_stock INTEGER NOT NULL DEFAULT 0 CHECK (iron_stock >= 0),
  ADD COLUMN IF NOT EXISTS charcoal_stock INTEGER NOT NULL DEFAULT 0 CHECK (charcoal_stock >= 0),
  ADD COLUMN IF NOT EXISTS sugarcane_stock INTEGER NOT NULL DEFAULT 0 CHECK (sugarcane_stock >= 0),
  ADD COLUMN IF NOT EXISTS selected_input_product_id TEXT,
  ADD COLUMN IF NOT EXISTS selected_stock_product_id TEXT;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'all_buildings'
      AND column_name = 'chacara_daily_income'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'all_buildings'
      AND column_name = 'residence_production_daily_income'
  ) THEN
    ALTER TABLE all_buildings
      RENAME COLUMN chacara_daily_income TO residence_production_daily_income;
  END IF;
END $$;

ALTER TABLE all_buildings
  ADD COLUMN IF NOT EXISTS residence_production_daily_income NUMERIC(20, 2) NOT NULL DEFAULT 0
    CHECK (residence_production_daily_income >= 0);

CREATE TABLE IF NOT EXISTS building_input_stock (
  building_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  PRIMARY KEY (building_id, product_id)
);

-- O caixa dos jogadores pode ficar negativo por folha de pagamento e impostos.

ALTER TABLE all_buildings
  DROP CONSTRAINT IF EXISTS all_buildings_building_type_check,
  DROP CONSTRAINT IF EXISTS residential_buildings_building_type_check,
  ADD CONSTRAINT all_buildings_building_type_check
    CHECK (building_type IN (
      'house_poor1', 'house_poor2', 'house_poor3',
      'house_middle', 'house_middle2', 'house_middle3',
      'house_high', 'house_high2', 'house_high3',
      'chacara', 'casa_rural', 'carvoaria_rural', 'ferramentaria_rural',
      'farm_rice', 'farm_potato', 'farm_wheat', 'farm_barley', 'farm_corn',
      'farm_cattle', 'farm_dairy', 'farm_cane', 'farm_spices', 'farm_vegetables',
      'farm_fruit', 'farm_cocoa', 'farm_sheep', 'farm_cotton',
      'farm_olive', 'farm_tobacco', 'farm_grape',
      'shop_rice', 'shop_potato', 'shop_corn', 'shop_barley', 'shop_wheat',
      'shop_butcher', 'shop_milk', 'shop_sugar', 'shop_vegetables', 'shop_salt',
      'shop_spices', 'shop_bread', 'shop_cheese', 'shop_chocolate', 'shop_fruit',
      'shop_fish', 'shop_clothing', 'shop_furniture', 'shop_utilities', 'shop_glass',
      'shop_olive_oil', 'shop_tobacco', 'shop_alcohol', 'shop_wine',
      'shop_tincture', 'shop_carpet', 'shop_porcelain', 'shop_artwork',
      'shop_jewelry', 'shop_rarities',
      'warehouse', 'silo', 'galpao', 'fishery', 'salt_gatherer', 'lumber_mill', 'quarry',
      'iron_mine', 'gold_mine', 'silver_mine', 'toolmaker', 'sugar_mill',
      'charcoal_works', 'flour_mill',
      'bread_factory', 'cheese_factory', 'chocolate_factory', 'steelworks',
      'thread_factory', 'textile_factory', 'furniture_factory', 'utilities_factory',
      'glass_factory', 'sand_pit', 'tincture_factory', 'carpet_factory',
      'porcelain_factory', 'olive_oil_factory', 'tobacco_factory',
      'alcohol_distillery', 'wine_factory', 'artist_workshop',
      'jeweler_workshop', 'craftsman_workshop',
      'school_i', 'school_ii', 'school_iii', 'school_iv',
      'export_import_center'
    ));

CREATE UNIQUE INDEX IF NOT EXISTS all_buildings_one_export_import_center_per_owner_city
  ON all_buildings (created_by, city_id)
  WHERE building_type = 'export_import_center' AND city_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS export_import_offers (
  id UUID PRIMARY KEY,
  seller_center_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price > 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  remaining_quantity INTEGER NOT NULL CHECK (remaining_quantity >= 0),
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'cancelled', 'filled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  expires_world_time TIMESTAMPTZ NOT NULL,
  CHECK (remaining_quantity <= quantity)
);
ALTER TABLE export_import_offers
  ADD COLUMN IF NOT EXISTS expires_world_time TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS export_import_offers_open_by_product
  ON export_import_offers (product_id, created_at)
  WHERE status = 'open' AND remaining_quantity > 0;
CREATE INDEX IF NOT EXISTS export_import_offers_open_by_expiry
  ON export_import_offers (expires_world_time)
  WHERE status = 'open';

CREATE TABLE IF NOT EXISTS export_import_buy_offers (
  id UUID PRIMARY KEY,
  buyer_center_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  remaining_quantity INTEGER NOT NULL CHECK (remaining_quantity >= 0),
  max_unit_price_including_taxes NUMERIC(12, 2) NOT NULL
    CHECK (max_unit_price_including_taxes > 0),
  max_buyer_work_points_per_unit NUMERIC(20, 4) NOT NULL
    CHECK (max_buyer_work_points_per_unit >= 0),
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'cancelled', 'filled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  expires_world_time TIMESTAMPTZ NOT NULL,
  CHECK (remaining_quantity <= quantity)
);

CREATE INDEX IF NOT EXISTS export_import_buy_offers_open_by_product
  ON export_import_buy_offers (product_id, created_at)
  WHERE status = 'open' AND remaining_quantity > 0;
CREATE INDEX IF NOT EXISTS export_import_buy_offers_open_by_buyer
  ON export_import_buy_offers (buyer_center_id, created_at)
  WHERE status = 'open';
CREATE INDEX IF NOT EXISTS export_import_buy_offers_open_by_expiry
  ON export_import_buy_offers (expires_world_time)
  WHERE status = 'open';

CREATE TABLE IF NOT EXISTS export_import_offer_reservations (
  offer_id UUID NOT NULL REFERENCES export_import_offers (id) ON DELETE CASCADE,
  source_building_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (offer_id, source_building_id)
);

CREATE INDEX IF NOT EXISTS export_import_reservations_by_source
  ON export_import_offer_reservations (source_building_id);

CREATE TABLE IF NOT EXISTS export_import_center_work_points (
  center_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  day DATE NOT NULL,
  spent NUMERIC(20, 4) NOT NULL DEFAULT 0 CHECK (spent >= 0),
  PRIMARY KEY (center_id, day)
);

CREATE TABLE IF NOT EXISTS export_import_trades (
  id UUID PRIMARY KEY,
  offer_id UUID REFERENCES export_import_offers (id) ON DELETE SET NULL,
  buy_offer_id UUID REFERENCES export_import_buy_offers (id) ON DELETE SET NULL,
  seller_center_id UUID REFERENCES all_buildings (id) ON DELETE SET NULL,
  buyer_center_id UUID REFERENCES all_buildings (id) ON DELETE SET NULL,
  seller_city_id UUID REFERENCES city_assemblies (id) ON DELETE SET NULL,
  buyer_city_id UUID REFERENCES city_assemblies (id) ON DELETE SET NULL,
  destination_building_id UUID REFERENCES all_buildings (id) ON DELETE SET NULL,
  product_id TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price > 0),
  export_tariff NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (export_tariff >= 0),
  import_tariff NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (import_tariff >= 0),
  seller_transport_work_points NUMERIC(20, 4) NOT NULL CHECK (seller_transport_work_points >= 0),
  buyer_transport_work_points NUMERIC(20, 4) NOT NULL CHECK (buyer_transport_work_points >= 0),
  game_day DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE export_import_trades
  ADD COLUMN IF NOT EXISTS buy_offer_id UUID
    REFERENCES export_import_buy_offers (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS seller_city_id UUID
    REFERENCES city_assemblies (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS buyer_city_id UUID
    REFERENCES city_assemblies (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS game_day DATE;

CREATE INDEX IF NOT EXISTS export_import_trades_by_offer
  ON export_import_trades (offer_id, created_at);
CREATE INDEX IF NOT EXISTS export_import_trades_by_buy_offer
  ON export_import_trades (buy_offer_id, created_at);
CREATE INDEX IF NOT EXISTS export_import_trades_by_seller_city_day
  ON export_import_trades (seller_city_id, game_day)
  WHERE export_tariff > 0;
CREATE INDEX IF NOT EXISTS export_import_trades_by_buyer_city_day
  ON export_import_trades (buyer_city_id, game_day)
  WHERE import_tariff > 0;

CREATE TABLE IF NOT EXISTS export_import_automatic_orders (
  id UUID PRIMARY KEY,
  order_type TEXT NOT NULL CHECK (order_type IN ('sale_offer', 'buy_offer')),
  offer_id UUID REFERENCES export_import_offers (id) ON DELETE CASCADE,
  buy_offer_id UUID REFERENCES export_import_buy_offers (id) ON DELETE CASCADE,
  initiating_center_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  seller_center_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  buyer_center_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price > 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  remaining_quantity INTEGER NOT NULL CHECK (remaining_quantity >= 0),
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'filled', 'cancelled', 'expired')),
  started_day DATE NOT NULL,
  expires_day DATE NOT NULL,
  last_attempt_day DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CHECK (remaining_quantity <= quantity),
  CHECK (
    (order_type = 'sale_offer' AND offer_id IS NOT NULL AND buy_offer_id IS NULL)
    OR (order_type = 'buy_offer' AND buy_offer_id IS NOT NULL AND offer_id IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS export_import_automatic_orders_open_by_day
  ON export_import_automatic_orders (last_attempt_day, created_at)
  WHERE status = 'open' AND remaining_quantity > 0;
CREATE INDEX IF NOT EXISTS export_import_automatic_orders_by_initiating_center
  ON export_import_automatic_orders (initiating_center_id, created_at)
  WHERE status = 'open';
CREATE INDEX IF NOT EXISTS export_import_automatic_orders_by_seller_center
  ON export_import_automatic_orders (seller_center_id, last_attempt_day)
  WHERE status = 'open' AND remaining_quantity > 0;
CREATE INDEX IF NOT EXISTS export_import_automatic_orders_by_buyer_center
  ON export_import_automatic_orders (buyer_center_id, last_attempt_day)
  WHERE status = 'open' AND remaining_quantity > 0;

CREATE TABLE IF NOT EXISTS building_footprint_catalog (
  building_type TEXT PRIMARY KEY,
  tile_count SMALLINT NOT NULL CHECK (tile_count > 0)
);

CREATE TABLE IF NOT EXISTS school_student_progress (
  id UUID PRIMARY KEY,
  source_key TEXT NOT NULL,
  residence_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  school_id UUID REFERENCES all_buildings (id) ON DELETE SET NULL,
  education_level SMALLINT NOT NULL CHECK (education_level BETWEEN 0 AND 3),
  students INTEGER NOT NULL CHECK (students > 0),
  average_qualification DOUBLE PRECISION NOT NULL CHECK (average_qualification >= 0),
  class_index SMALLINT NOT NULL DEFAULT 0 CHECK (class_index BETWEEN 0 AND 24),
  teacher_qualification DOUBLE PRECISION
    CHECK (teacher_qualification IS NULL OR teacher_qualification >= 0),
  progress_months INTEGER NOT NULL DEFAULT 0 CHECK (progress_months >= 0),
  last_studied_month DATE
);
ALTER TABLE school_student_progress
  ADD COLUMN IF NOT EXISTS class_index SMALLINT NOT NULL DEFAULT 0
    CHECK (class_index BETWEEN 0 AND 24),
  ADD COLUMN IF NOT EXISTS teacher_qualification DOUBLE PRECISION
    CHECK (teacher_qualification IS NULL OR teacher_qualification >= 0);

UPDATE all_buildings school
SET school_cycle_active = true
WHERE school.building_type IN ('school_i', 'school_ii', 'school_iii', 'school_iv')
  AND school.school_cycle_active = false
  AND EXISTS (
    SELECT 1
    FROM school_student_progress progress
    WHERE progress.school_id = school.id
  );

CREATE INDEX IF NOT EXISTS school_student_progress_source_idx
  ON school_student_progress (source_key, progress_months DESC, id);
CREATE INDEX IF NOT EXISTS school_student_progress_school_idx
  ON school_student_progress (school_id, education_level);

CREATE TABLE IF NOT EXISTS school_cycle_teachers (
  school_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  class_index SMALLINT NOT NULL CHECK (class_index BETWEEN 0 AND 24),
  qualification DOUBLE PRECISION NOT NULL CHECK (qualification >= 0),
  PRIMARY KEY (school_id, class_index)
);

DROP TABLE IF EXISTS school_cycle_class_efficiency;

CREATE TABLE IF NOT EXISTS school_cycle_class_progress (
  school_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  class_index SMALLINT NOT NULL CHECK (class_index BETWEEN 0 AND 24),
  cycle_started_at DATE NOT NULL,
  progress_months INTEGER NOT NULL DEFAULT 0 CHECK (progress_months >= 0),
  elapsed_days INTEGER NOT NULL DEFAULT 0 CHECK (elapsed_days >= 0),
  student_days BIGINT NOT NULL DEFAULT 0 CHECK (student_days >= 0),
  accumulated_person_qa DOUBLE PRECISION NOT NULL DEFAULT 0
    CHECK (accumulated_person_qa >= 0),
  last_processed_day DATE NOT NULL,
  PRIMARY KEY (school_id, class_index)
);

CREATE TABLE IF NOT EXISTS school_daily_history (
  school_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  day DATE NOT NULL,
  students INTEGER NOT NULL CHECK (students >= 0),
  fee_revenue NUMERIC(20, 2) NOT NULL CHECK (fee_revenue >= 0),
  teacher_count INTEGER NOT NULL CHECK (teacher_count >= 0),
  PRIMARY KEY (school_id, day)
);

CREATE TABLE IF NOT EXISTS player_rank_metrics (
  user_id TEXT PRIMARY KEY,
  building_tiles INTEGER NOT NULL DEFAULT 0 CHECK (building_tiles >= 0)
);

CREATE OR REPLACE FUNCTION update_player_building_tiles()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  footprint_tiles INTEGER;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT tile_count INTO footprint_tiles
    FROM building_footprint_catalog
    WHERE building_type = NEW.building_type;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Missing footprint for building type %', NEW.building_type;
    END IF;
    INSERT INTO player_rank_metrics (user_id, building_tiles)
    VALUES (NEW.created_by, footprint_tiles)
    ON CONFLICT (user_id) DO UPDATE
    SET building_tiles = player_rank_metrics.building_tiles + EXCLUDED.building_tiles;
    RETURN NEW;
  END IF;

  SELECT tile_count INTO footprint_tiles
  FROM building_footprint_catalog
  WHERE building_type = OLD.building_type;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Missing footprint for building type %', OLD.building_type;
  END IF;
  UPDATE player_rank_metrics
  SET building_tiles = building_tiles - footprint_tiles
  WHERE user_id = OLD.created_by AND building_tiles >= footprint_tiles;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Building tile total is inconsistent for player %', OLD.created_by;
  END IF;
  RETURN OLD;
END;
$$;

CREATE TABLE IF NOT EXISTS player_investment_history (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL,
  day DATE NOT NULL,
  amount NUMERIC(14, 2) NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('construction', 'stock_upgrade'))
);

ALTER TABLE player_investment_history
  DROP CONSTRAINT IF EXISTS player_investment_history_amount_check;

CREATE TABLE IF NOT EXISTS leaderboard_history_metadata (
  id SMALLINT PRIMARY KEY CHECK (id = 1),
  investment_tracking_from_day DATE NOT NULL
);

CREATE INDEX IF NOT EXISTS player_investment_history_day_idx
  ON player_investment_history (day, user_id);

CREATE TABLE IF NOT EXISTS warehouse_product_settings (
  building_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  minimum_stock INTEGER NOT NULL DEFAULT 0 CHECK (minimum_stock BETWEEN 0 AND 1000000),
  maximum_stock INTEGER CHECK (maximum_stock BETWEEN 0 AND 1000000),
  price NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (price BETWEEN 0 AND 1000000),
  mode TEXT NOT NULL DEFAULT 'sell' CHECK (mode IN ('sell', 'buy')),
  PRIMARY KEY (building_id, product_id)
);

CREATE TABLE IF NOT EXISTS warehouse_automation_settings (
  building_id UUID PRIMARY KEY REFERENCES all_buildings (id) ON DELETE CASCADE,
  collector_active BOOLEAN NOT NULL DEFAULT FALSE,
  supplier_active BOOLEAN NOT NULL DEFAULT FALSE,
  equalization_active BOOLEAN NOT NULL DEFAULT FALSE
);

ALTER TABLE warehouse_automation_settings
  ADD COLUMN IF NOT EXISTS equalization_active BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE warehouse_product_settings
  ALTER COLUMN price TYPE NUMERIC(12, 2) USING price::numeric(12, 2);

DO $$
DECLARE
  has_minimum_stock BOOLEAN;
  has_maximum_stock BOOLEAN;
  has_legacy_desired_stock BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'warehouse_product_settings'
      AND column_name = 'minimum_stock'
  ) INTO has_minimum_stock;
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'warehouse_product_settings'
      AND column_name = 'maximum_stock'
  ) INTO has_maximum_stock;
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'warehouse_product_settings'
      AND column_name = 'desired_stock'
  ) INTO has_legacy_desired_stock;

  IF NOT has_minimum_stock THEN
    ALTER TABLE warehouse_product_settings
      ADD COLUMN minimum_stock INTEGER NOT NULL DEFAULT 0
      CHECK (minimum_stock BETWEEN 0 AND 1000000);
    IF has_legacy_desired_stock THEN
      EXECUTE 'UPDATE warehouse_product_settings SET minimum_stock = desired_stock';
    END IF;
  END IF;

  IF NOT has_maximum_stock THEN
    ALTER TABLE warehouse_product_settings
      ADD COLUMN maximum_stock INTEGER
      CHECK (maximum_stock BETWEEN 0 AND 1000000);
    IF has_legacy_desired_stock THEN
      EXECUTE 'UPDATE warehouse_product_settings SET maximum_stock = NULLIF(desired_stock, 0)';
    END IF;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'warehouse_product_settings'::regclass
      AND conname = 'warehouse_product_settings_stock_range_check'
  ) THEN
    ALTER TABLE warehouse_product_settings
      ADD CONSTRAINT warehouse_product_settings_stock_range_check
      CHECK (maximum_stock IS NULL OR minimum_stock <= maximum_stock);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS job_assignments (
  id BIGSERIAL PRIMARY KEY,
  workplace_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  residence_id UUID REFERENCES all_buildings (id) ON DELETE CASCADE,
  temporary_city_id UUID REFERENCES city_assemblies (id) ON DELETE CASCADE,
  temporary_worker_technique DOUBLE PRECISION,
  temporary_worker_qualification DOUBLE PRECISION,
  count INTEGER NOT NULL CHECK (count > 0),
  CONSTRAINT job_assignments_source_check CHECK (
    (residence_id IS NOT NULL AND temporary_city_id IS NULL
      AND temporary_worker_technique IS NULL
      AND temporary_worker_qualification IS NULL)
    OR
    (residence_id IS NULL AND temporary_city_id IS NOT NULL
      AND temporary_worker_technique BETWEEN 10 AND 90
      AND temporary_worker_qualification >= 0)
  )
);

ALTER TABLE job_assignments
  ADD COLUMN IF NOT EXISTS id BIGSERIAL,
  ADD COLUMN IF NOT EXISTS temporary_city_id UUID REFERENCES city_assemblies (id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS temporary_worker_technique DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS temporary_worker_qualification DOUBLE PRECISION;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint constraint_row
    JOIN pg_attribute column_row
      ON column_row.attrelid = constraint_row.conrelid
     AND column_row.attnum = ANY(constraint_row.conkey)
    WHERE constraint_row.conrelid = 'job_assignments'::regclass
      AND constraint_row.contype = 'p'
      AND column_row.attname = 'id'
      AND array_length(constraint_row.conkey, 1) = 1
  ) THEN
    ALTER TABLE job_assignments DROP CONSTRAINT IF EXISTS job_assignments_pkey;
    ALTER TABLE job_assignments ADD CONSTRAINT job_assignments_pkey PRIMARY KEY (id);
  END IF;
END $$;

ALTER TABLE job_assignments ALTER COLUMN residence_id DROP NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'job_assignments'::regclass
      AND conname = 'job_assignments_source_check'
  ) THEN
    ALTER TABLE job_assignments
      ADD CONSTRAINT job_assignments_source_check CHECK (
        (residence_id IS NOT NULL AND temporary_city_id IS NULL
          AND temporary_worker_technique IS NULL
          AND temporary_worker_qualification IS NULL)
        OR
        (residence_id IS NULL AND temporary_city_id IS NOT NULL
          AND temporary_worker_technique BETWEEN 10 AND 90
          AND temporary_worker_qualification >= 0)
      );
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS job_assignments_workplace_residence_unique_idx
  ON job_assignments (workplace_id, residence_id)
  WHERE residence_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS job_assignments_workplace_temporary_city_unique_idx
  ON job_assignments (workplace_id, temporary_city_id)
  WHERE temporary_city_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS job_assignments_residence_id_idx ON job_assignments (residence_id);
CREATE INDEX IF NOT EXISTS job_assignments_temporary_city_id_idx
  ON job_assignments (temporary_city_id)
  WHERE temporary_city_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS resident_population_groups (
  residence_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('active', 'dependent')),
  education_level SMALLINT NOT NULL CHECK (education_level BETWEEN 0 AND 4),
  people INTEGER NOT NULL CHECK (people > 0),
  average_qualification DOUBLE PRECISION NOT NULL CHECK (average_qualification >= 0),
  PRIMARY KEY (residence_id, status, education_level)
);

CREATE TABLE IF NOT EXISTS extraordinary_residents (
  id UUID PRIMARY KEY,
  city_id UUID NOT NULL REFERENCES city_assemblies (id) ON DELETE CASCADE,
  residence_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  age SMALLINT NOT NULL CHECK (age >= 0),
  status TEXT NOT NULL CHECK (status IN ('active', 'dependent')),
  education_level SMALLINT NOT NULL CHECK (education_level BETWEEN 0 AND 4),
  qualification DOUBLE PRECISION NOT NULL CHECK (qualification >= 0),
  workplace_id UUID REFERENCES all_buildings (id) ON DELETE SET NULL,
  is_founder BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS extraordinary_residents_city_status_idx
  ON extraordinary_residents (city_id, status, education_level);
CREATE INDEX IF NOT EXISTS extraordinary_residents_residence_id_idx
  ON extraordinary_residents (residence_id);

ALTER TABLE school_cycle_teachers
  ADD COLUMN IF NOT EXISTS extraordinary_resident_id UUID
    REFERENCES extraordinary_residents (id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS warehouse_stock (
  building_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  PRIMARY KEY (building_id, product_id)
);

CREATE TABLE IF NOT EXISTS warehouse_demand (
  building_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  day DATE NOT NULL,
  demand DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (demand >= 0),
  PRIMARY KEY (building_id, day)
);

CREATE TABLE IF NOT EXISTS production_history (
  building_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  day DATE NOT NULL,
  product_id TEXT,
  work_points DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (work_points >= 0),
  produced DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (produced >= 0),
  produced_total DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (produced_total >= 0),
  transported DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (transported >= 0),
  efficiency DOUBLE PRECISION NOT NULL DEFAULT 100 CHECK (efficiency >= 0),
  work_points_per_unit DOUBLE PRECISION CHECK (
    work_points_per_unit IS NULL OR work_points_per_unit >= 0
  ),
  PRIMARY KEY (building_id, day)
);

ALTER TABLE production_history
  ADD COLUMN IF NOT EXISTS product_id TEXT;

ALTER TABLE production_history
  ADD COLUMN IF NOT EXISTS produced_total DOUBLE PRECISION
  CHECK (produced_total IS NULL OR produced_total >= 0);

UPDATE production_history
SET produced_total = produced
WHERE produced_total IS NULL;

ALTER TABLE production_history
  ALTER COLUMN produced_total SET DEFAULT 0,
  ALTER COLUMN produced_total SET NOT NULL;

ALTER TABLE production_history
  ADD COLUMN IF NOT EXISTS work_points_per_unit DOUBLE PRECISION
  CHECK (work_points_per_unit IS NULL OR work_points_per_unit >= 0);

CREATE INDEX IF NOT EXISTS production_history_day_idx
  ON production_history (day, building_id);

CREATE TABLE IF NOT EXISTS production_input_history (
  building_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  day DATE NOT NULL,
  quantity DOUBLE PRECISION NOT NULL CHECK (quantity >= 0),
  PRIMARY KEY (building_id, product_id, day)
);

CREATE INDEX IF NOT EXISTS production_input_history_day_idx
  ON production_input_history (day, building_id);

CREATE TABLE IF NOT EXISTS product_cost_history (
  user_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  day DATE NOT NULL,
  unit_cost NUMERIC(14, 6) NOT NULL CHECK (unit_cost >= 0),
  source_quantity DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (source_quantity >= 0),
  opening_stock_quantity DOUBLE PRECISION CHECK (
    opening_stock_quantity IS NULL OR opening_stock_quantity >= 0
  ),
  PRIMARY KEY (user_id, product_id, day)
);

ALTER TABLE product_cost_history
  ADD COLUMN IF NOT EXISTS opening_stock_quantity DOUBLE PRECISION
  CHECK (opening_stock_quantity IS NULL OR opening_stock_quantity >= 0);

CREATE INDEX IF NOT EXISTS product_cost_history_user_day_idx
  ON product_cost_history (user_id, day DESC);

CREATE TABLE IF NOT EXISTS player_product_costs (
  user_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  unit_cost NUMERIC(14, 6) NOT NULL CHECK (unit_cost >= 0),
  updated_day DATE NOT NULL,
  PRIMARY KEY (user_id, product_id)
);

CREATE TABLE IF NOT EXISTS commerce_history (
  building_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  day DATE NOT NULL,
  employee_expense NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (employee_expense >= 0),
  product_expense NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (product_expense >= 0),
  units_sold INTEGER NOT NULL DEFAULT 0 CHECK (units_sold >= 0),
  units_lost INTEGER NOT NULL DEFAULT 0 CHECK (units_lost >= 0),
  average_unit_cost NUMERIC(14, 6) CHECK (average_unit_cost >= 0),
  sale_price NUMERIC(12, 2) NOT NULL CHECK (sale_price >= 0.01),
  PRIMARY KEY (building_id, day)
);

CREATE INDEX IF NOT EXISTS commerce_history_day_idx
  ON commerce_history (day, building_id);

CREATE TABLE IF NOT EXISTS inventory_spoilage_history (
  building_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  day DATE NOT NULL,
  units_lost INTEGER NOT NULL CHECK (units_lost > 0),
  PRIMARY KEY (building_id, product_id, day)
);

CREATE INDEX IF NOT EXISTS inventory_spoilage_history_day_idx
  ON inventory_spoilage_history (day, building_id);

ALTER TABLE commerce_history
  DROP CONSTRAINT IF EXISTS commerce_history_sale_price_check,
  ADD COLUMN IF NOT EXISTS units_lost INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS average_unit_cost NUMERIC(14, 6),
  ALTER COLUMN employee_expense TYPE NUMERIC(14, 2) USING employee_expense::numeric(14, 2),
  ALTER COLUMN product_expense TYPE NUMERIC(14, 2) USING product_expense::numeric(14, 2),
  ALTER COLUMN sale_price TYPE NUMERIC(12, 2) USING sale_price::numeric(12, 2),
  ADD CONSTRAINT commerce_history_sale_price_check CHECK (sale_price >= 0.01),
  DROP CONSTRAINT IF EXISTS commerce_history_units_lost_check,
  ADD CONSTRAINT commerce_history_units_lost_check CHECK (units_lost >= 0),
  DROP CONSTRAINT IF EXISTS commerce_history_average_unit_cost_check,
  ADD CONSTRAINT commerce_history_average_unit_cost_check CHECK (average_unit_cost >= 0);

ALTER TABLE commerce_history DROP COLUMN IF EXISTS diagnostics;

CREATE TABLE IF NOT EXISTS warehouse_payroll_history (
  building_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  day DATE NOT NULL,
  employee_expense NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (employee_expense >= 0),
  PRIMARY KEY (building_id, day)
);

ALTER TABLE warehouse_payroll_history
  ALTER COLUMN employee_expense TYPE NUMERIC(14, 2) USING employee_expense::numeric(14, 2);

CREATE TABLE IF NOT EXISTS building_payroll_history (
  building_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  day DATE NOT NULL,
  employee_expense NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (employee_expense >= 0),
  PRIMARY KEY (building_id, day)
);

CREATE INDEX IF NOT EXISTS building_payroll_history_day_idx
  ON building_payroll_history (day, building_id);

INSERT INTO building_payroll_history (building_id, day, employee_expense)
SELECT building_id, day, employee_expense FROM commerce_history
UNION ALL
SELECT building_id, day, employee_expense FROM warehouse_payroll_history
ON CONFLICT (building_id, day) DO NOTHING;

CREATE TABLE IF NOT EXISTS residence_rent_history (
  building_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  day DATE NOT NULL,
  occupants INTEGER NOT NULL CHECK (occupants >= 0),
  rent_per_person NUMERIC(12, 2) NOT NULL CHECK (rent_per_person >= 0.01),
  rent_revenue NUMERIC(14, 2) NOT NULL CHECK (rent_revenue >= 0),
  PRIMARY KEY (building_id, day)
);

CREATE INDEX IF NOT EXISTS residence_rent_history_day_idx
  ON residence_rent_history (day, building_id);

CREATE TABLE IF NOT EXISTS warehouse_trade_history (
  id BIGSERIAL PRIMARY KEY,
  day DATE NOT NULL,
  buyer_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  seller_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0)
);

CREATE INDEX IF NOT EXISTS warehouse_trade_history_day_idx
  ON warehouse_trade_history (day);

ALTER TABLE warehouse_trade_history
  ALTER COLUMN unit_price TYPE NUMERIC(12, 2) USING unit_price::numeric(12, 2);

CREATE INDEX IF NOT EXISTS warehouse_trade_history_buyer_day_idx
  ON warehouse_trade_history (buyer_id, day DESC);
CREATE INDEX IF NOT EXISTS warehouse_trade_history_seller_day_idx
  ON warehouse_trade_history (seller_id, day DESC);

CREATE TABLE IF NOT EXISTS warehouse_transport_log (
  id BIGSERIAL PRIMARY KEY,
  warehouse_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  day DATE NOT NULL,
  linked_id UUID NOT NULL,
  linked_type TEXT NOT NULL,
  product_id TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('in', 'out')),
  wanted INTEGER NOT NULL CHECK (wanted >= 0),
  moved INTEGER NOT NULL CHECK (moved >= 0),
  work_points DOUBLE PRECISION CHECK (work_points IS NULL OR work_points >= 0),
  phase TEXT,
  source_id UUID,
  source_type TEXT,
  destination_id UUID,
  destination_type TEXT,
  source_stock_before INTEGER,
  source_stock_after INTEGER,
  destination_stock_before INTEGER,
  destination_stock_after INTEGER,
  reason TEXT,
  error_detail TEXT
);

ALTER TABLE warehouse_transport_log
  ADD COLUMN IF NOT EXISTS error_detail TEXT,
  ADD COLUMN IF NOT EXISTS work_points DOUBLE PRECISION
    CHECK (work_points IS NULL OR work_points >= 0),
  ADD COLUMN IF NOT EXISTS phase TEXT,
  ADD COLUMN IF NOT EXISTS source_id UUID,
  ADD COLUMN IF NOT EXISTS source_type TEXT,
  ADD COLUMN IF NOT EXISTS destination_id UUID,
  ADD COLUMN IF NOT EXISTS destination_type TEXT,
  ADD COLUMN IF NOT EXISTS source_stock_before INTEGER,
  ADD COLUMN IF NOT EXISTS source_stock_after INTEGER,
  ADD COLUMN IF NOT EXISTS destination_stock_before INTEGER,
  ADD COLUMN IF NOT EXISTS destination_stock_after INTEGER;

CREATE INDEX IF NOT EXISTS warehouse_transport_log_idx ON warehouse_transport_log (warehouse_id, day DESC);
CREATE INDEX IF NOT EXISTS warehouse_transport_log_linked_day_idx
  ON warehouse_transport_log (linked_id, day DESC);

CREATE TABLE IF NOT EXISTS residence_consumption (
  building_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  day DATE NOT NULL,
  quantity DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  desired_quantity DOUBLE PRECISION CHECK (desired_quantity >= 0),
  spent NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (spent >= 0),
  occupants INTEGER NOT NULL DEFAULT 0 CHECK (occupants >= 0),
  consumers INTEGER DEFAULT 0 CHECK (consumers >= 0),
  PRIMARY KEY (building_id, product_id, day)
);

ALTER TABLE residence_consumption
  ADD COLUMN IF NOT EXISTS consumers INTEGER;
ALTER TABLE residence_consumption
  ADD COLUMN IF NOT EXISTS desired_quantity DOUBLE PRECISION;
ALTER TABLE residence_consumption
  ALTER COLUMN consumers SET DEFAULT 0;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.residence_consumption'::regclass
      AND conname = 'residence_consumption_consumers_check'
  ) THEN
    ALTER TABLE residence_consumption
      ADD CONSTRAINT residence_consumption_consumers_check CHECK (consumers >= 0);
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.residence_consumption'::regclass
      AND conname = 'residence_consumption_desired_quantity_check'
  ) THEN
    ALTER TABLE residence_consumption
      ADD CONSTRAINT residence_consumption_desired_quantity_check
      CHECK (desired_quantity >= 0);
  END IF;
END $$;
ALTER TABLE residence_consumption
  ALTER COLUMN spent TYPE NUMERIC(14, 2) USING spent::numeric(14, 2);

CREATE INDEX IF NOT EXISTS residence_consumption_day_building_idx
  ON residence_consumption (day, building_id);

CREATE TABLE IF NOT EXISTS residence_relocation_log (
  id BIGSERIAL PRIMARY KEY,
  day DATE NOT NULL,
  source_residence_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  destination_residence_id UUID NOT NULL REFERENCES all_buildings (id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  associated_source DOUBLE PRECISION NOT NULL CHECK (associated_source >= 0),
  associated_destination DOUBLE PRECISION NOT NULL CHECK (associated_destination >= 0)
);

CREATE INDEX IF NOT EXISTS residence_relocation_log_source_day_idx
  ON residence_relocation_log (source_residence_id, day DESC);
CREATE INDEX IF NOT EXISTS residence_relocation_log_destination_day_idx
  ON residence_relocation_log (destination_residence_id, day DESC);

CREATE INDEX IF NOT EXISTS all_buildings_city_id_idx
  ON all_buildings (city_id);
CREATE INDEX IF NOT EXISTS all_buildings_owner_warehouse_idx
  ON all_buildings (created_by, building_type, status, tile_x, tile_y);
CREATE INDEX IF NOT EXISTS all_buildings_warehouse_position_idx
  ON all_buildings (building_type, status, tile_x, tile_y);

CREATE TABLE IF NOT EXISTS road_tiles (
  tile_x INTEGER NOT NULL CHECK (tile_x BETWEEN 0 AND 3999),
  tile_y INTEGER NOT NULL CHECK (tile_y BETWEEN 0 AND 3999),
  city_id UUID NOT NULL REFERENCES city_assemblies (id) ON DELETE CASCADE,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (tile_x, tile_y)
);

CREATE INDEX IF NOT EXISTS road_tiles_city_id_idx ON road_tiles (city_id);
CREATE INDEX IF NOT EXISTS road_tiles_created_by_idx ON road_tiles (created_by);

CREATE TABLE IF NOT EXISTS road_city_revisions (
  city_id UUID PRIMARY KEY REFERENCES city_assemblies (id) ON DELETE CASCADE,
  revision BIGINT NOT NULL DEFAULT 0 CHECK (revision >= 0)
);

INSERT INTO road_city_revisions (city_id, revision)
SELECT id, 0 FROM city_assemblies
ON CONFLICT (city_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS road_tile_changes (
  city_id UUID NOT NULL REFERENCES city_assemblies (id) ON DELETE CASCADE,
  revision BIGINT NOT NULL CHECK (revision > 0),
  tile_x INTEGER NOT NULL CHECK (tile_x BETWEEN 0 AND 3999),
  tile_y INTEGER NOT NULL CHECK (tile_y BETWEEN 0 AND 3999),
  operation TEXT NOT NULL CHECK (operation IN ('upsert', 'remove')),
  PRIMARY KEY (city_id, revision, tile_x, tile_y)
);

CREATE INDEX IF NOT EXISTS road_tile_changes_city_revision_idx
  ON road_tile_changes (city_id, revision DESC);
