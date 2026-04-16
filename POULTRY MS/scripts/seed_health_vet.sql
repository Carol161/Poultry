-- Seed: common symptoms, conditions, symptom-condition links, vaccines/medicines, vaccination programs
-- Run after 004_health_vet.sql. Requires at least one tenant for vaccination programs.
-- Idempotent: safe to run multiple times (uses WHERE NOT EXISTS / ON CONFLICT DO NOTHING).

-- -------------------------
-- Health symptoms (global: tenant_id NULL)
-- -------------------------
INSERT INTO health_symptoms (tenant_id, code, name, species, description, severity)
SELECT NULL, 'RESP_DISTRESS', 'Respiratory distress', 'chicken', 'Laboured breathing, gasping, coughing', 'high'
WHERE NOT EXISTS (SELECT 1 FROM health_symptoms WHERE tenant_id IS NULL AND code = 'RESP_DISTRESS');

INSERT INTO health_symptoms (tenant_id, code, name, species, description, severity)
SELECT NULL, 'LETHARGY', 'Lethargy / depression', 'chicken', 'Reduced activity, huddling, droopy', 'medium'
WHERE NOT EXISTS (SELECT 1 FROM health_symptoms WHERE tenant_id IS NULL AND code = 'LETHARGY');

INSERT INTO health_symptoms (tenant_id, code, name, species, description, severity)
SELECT NULL, 'DIARRHEA', 'Diarrhoea', 'chicken', 'Watery or abnormal droppings', 'medium'
WHERE NOT EXISTS (SELECT 1 FROM health_symptoms WHERE tenant_id IS NULL AND code = 'DIARRHEA');

INSERT INTO health_symptoms (tenant_id, code, name, species, description, severity)
SELECT NULL, 'SWELLING', 'Swelling (face / head / legs)', 'chicken', 'Oedema, swollen wattles or joints', 'high'
WHERE NOT EXISTS (SELECT 1 FROM health_symptoms WHERE tenant_id IS NULL AND code = 'SWELLING');

INSERT INTO health_symptoms (tenant_id, code, name, species, description, severity)
SELECT NULL, 'NERVOUS_SIGNS', 'Nervous signs', 'chicken', 'Tremors, paralysis, twisted neck', 'critical'
WHERE NOT EXISTS (SELECT 1 FROM health_symptoms WHERE tenant_id IS NULL AND code = 'NERVOUS_SIGNS');

INSERT INTO health_symptoms (tenant_id, code, name, species, description, severity)
SELECT NULL, 'MORTALITY_SPIKE', 'Mortality spike', 'chicken', 'Unusual increase in daily mortality', 'critical'
WHERE NOT EXISTS (SELECT 1 FROM health_symptoms WHERE tenant_id IS NULL AND code = 'MORTALITY_SPIKE');

INSERT INTO health_symptoms (tenant_id, code, name, species, description, severity)
SELECT NULL, 'REDUCED_FEED', 'Reduced feed intake', 'chicken', 'Noticeable drop in consumption', 'medium'
WHERE NOT EXISTS (SELECT 1 FROM health_symptoms WHERE tenant_id IS NULL AND code = 'REDUCED_FEED');

INSERT INTO health_symptoms (tenant_id, code, name, species, description, severity)
SELECT NULL, 'WATERY_DROPPINGS', 'Watery droppings', 'chicken', 'Very wet litter, foamy or bloody', 'medium'
WHERE NOT EXISTS (SELECT 1 FROM health_symptoms WHERE tenant_id IS NULL AND code = 'WATERY_DROPPINGS');

INSERT INTO health_symptoms (tenant_id, code, name, species, description, severity)
SELECT NULL, 'RUFFLED_FEATHERS', 'Ruffled feathers', 'chicken', 'Fluffed up, poor plumage', 'low'
WHERE NOT EXISTS (SELECT 1 FROM health_symptoms WHERE tenant_id IS NULL AND code = 'RUFFLED_FEATHERS');

-- -------------------------
-- Health conditions (global: tenant_id NULL)
-- -------------------------
INSERT INTO health_conditions (tenant_id, code, name, species, description, risk_level)
SELECT NULL, 'NEWCASTLE', 'Newcastle disease', 'chicken', 'NDV; respiratory and/or nervous', 'critical'
WHERE NOT EXISTS (SELECT 1 FROM health_conditions WHERE tenant_id IS NULL AND code = 'NEWCASTLE');

INSERT INTO health_conditions (tenant_id, code, name, species, description, risk_level)
SELECT NULL, 'INFECTIOUS_BRONCHITIS', 'Infectious bronchitis', 'chicken', 'IBV; respiratory, egg quality', 'high'
WHERE NOT EXISTS (SELECT 1 FROM health_conditions WHERE tenant_id IS NULL AND code = 'INFECTIOUS_BRONCHITIS');

INSERT INTO health_conditions (tenant_id, code, name, species, description, risk_level)
SELECT NULL, 'GUMBORO', 'Infectious bursal disease (Gumboro)', 'chicken', 'IBD; immunosuppression', 'high'
WHERE NOT EXISTS (SELECT 1 FROM health_conditions WHERE tenant_id IS NULL AND code = 'GUMBORO');

INSERT INTO health_conditions (tenant_id, code, name, species, description, risk_level)
SELECT NULL, 'COCCIDIOSIS', 'Coccidiosis', 'chicken', 'Eimeria; gut, bloody droppings', 'medium'
WHERE NOT EXISTS (SELECT 1 FROM health_conditions WHERE tenant_id IS NULL AND code = 'COCCIDIOSIS');

INSERT INTO health_conditions (tenant_id, code, name, species, description, risk_level)
SELECT NULL, 'COLIBACILLOSIS', 'Colibacillosis (E. coli)', 'chicken', 'Bacterial septicaemia, respiratory', 'high'
WHERE NOT EXISTS (SELECT 1 FROM health_conditions WHERE tenant_id IS NULL AND code = 'COLIBACILLOSIS');

INSERT INTO health_conditions (tenant_id, code, name, species, description, risk_level)
SELECT NULL, 'MAREKS', 'Marek''s disease', 'chicken', 'Lymphoma, paralysis', 'high'
WHERE NOT EXISTS (SELECT 1 FROM health_conditions WHERE tenant_id IS NULL AND code = 'MAREKS');

INSERT INTO health_conditions (tenant_id, code, name, species, description, risk_level)
SELECT NULL, 'FOWL_CHOLERA', 'Fowl cholera', 'chicken', 'Pasteurella multocida', 'high'
WHERE NOT EXISTS (SELECT 1 FROM health_conditions WHERE tenant_id IS NULL AND code = 'FOWL_CHOLERA');

INSERT INTO health_conditions (tenant_id, code, name, species, description, risk_level)
SELECT NULL, 'MYCOPLASMA', 'Mycoplasma (MG/MS)', 'chicken', 'Chronic respiratory disease', 'medium'
WHERE NOT EXISTS (SELECT 1 FROM health_conditions WHERE tenant_id IS NULL AND code = 'MYCOPLASMA');

INSERT INTO health_conditions (tenant_id, code, name, species, description, risk_level)
SELECT NULL, 'NON_SPECIFIC', 'Non-specific / management', 'chicken', 'Stress, environment, other', 'low'
WHERE NOT EXISTS (SELECT 1 FROM health_conditions WHERE tenant_id IS NULL AND code = 'NON_SPECIFIC');

-- -------------------------
-- Symptom–condition links (rule-based suggestions)
-- -------------------------
INSERT INTO health_symptom_conditions (symptom_id, condition_id, weight)
SELECT s.id, c.id, 1.2
FROM health_symptoms s, health_conditions c
WHERE s.tenant_id IS NULL AND s.code = 'RESP_DISTRESS' AND c.tenant_id IS NULL AND c.code = 'NEWCASTLE'
  AND NOT EXISTS (SELECT 1 FROM health_symptom_conditions hsc WHERE hsc.symptom_id = s.id AND hsc.condition_id = c.id);

INSERT INTO health_symptom_conditions (symptom_id, condition_id, weight)
SELECT s.id, c.id, 1.0
FROM health_symptoms s, health_conditions c
WHERE s.tenant_id IS NULL AND s.code = 'RESP_DISTRESS' AND c.tenant_id IS NULL AND c.code = 'INFECTIOUS_BRONCHITIS'
  AND NOT EXISTS (SELECT 1 FROM health_symptom_conditions hsc WHERE hsc.symptom_id = s.id AND hsc.condition_id = c.id);

INSERT INTO health_symptom_conditions (symptom_id, condition_id, weight)
SELECT s.id, c.id, 1.0
FROM health_symptoms s, health_conditions c
WHERE s.tenant_id IS NULL AND s.code = 'NERVOUS_SIGNS' AND c.tenant_id IS NULL AND c.code = 'NEWCASTLE'
  AND NOT EXISTS (SELECT 1 FROM health_symptom_conditions hsc WHERE hsc.symptom_id = s.id AND hsc.condition_id = c.id);

INSERT INTO health_symptom_conditions (symptom_id, condition_id, weight)
SELECT s.id, c.id, 1.0
FROM health_symptoms s, health_conditions c
WHERE s.tenant_id IS NULL AND s.code = 'NERVOUS_SIGNS' AND c.tenant_id IS NULL AND c.code = 'MAREKS'
  AND NOT EXISTS (SELECT 1 FROM health_symptom_conditions hsc WHERE hsc.symptom_id = s.id AND hsc.condition_id = c.id);

INSERT INTO health_symptom_conditions (symptom_id, condition_id, weight)
SELECT s.id, c.id, 1.2
FROM health_symptoms s, health_conditions c
WHERE s.tenant_id IS NULL AND s.code = 'DIARRHEA' AND c.tenant_id IS NULL AND c.code = 'COCCIDIOSIS'
  AND NOT EXISTS (SELECT 1 FROM health_symptom_conditions hsc WHERE hsc.symptom_id = s.id AND hsc.condition_id = c.id);

INSERT INTO health_symptom_conditions (symptom_id, condition_id, weight)
SELECT s.id, c.id, 1.0
FROM health_symptoms s, health_conditions c
WHERE s.tenant_id IS NULL AND s.code = 'WATERY_DROPPINGS' AND c.tenant_id IS NULL AND c.code = 'COCCIDIOSIS'
  AND NOT EXISTS (SELECT 1 FROM health_symptom_conditions hsc WHERE hsc.symptom_id = s.id AND hsc.condition_id = c.id);

INSERT INTO health_symptom_conditions (symptom_id, condition_id, weight)
SELECT s.id, c.id, 1.0
FROM health_symptoms s, health_conditions c
WHERE s.tenant_id IS NULL AND s.code = 'SWELLING' AND c.tenant_id IS NULL AND c.code = 'FOWL_CHOLERA'
  AND NOT EXISTS (SELECT 1 FROM health_symptom_conditions hsc WHERE hsc.symptom_id = s.id AND hsc.condition_id = c.id);

INSERT INTO health_symptom_conditions (symptom_id, condition_id, weight)
SELECT s.id, c.id, 1.0
FROM health_symptoms s, health_conditions c
WHERE s.tenant_id IS NULL AND s.code = 'MORTALITY_SPIKE' AND c.tenant_id IS NULL AND c.code = 'NEWCASTLE'
  AND NOT EXISTS (SELECT 1 FROM health_symptom_conditions hsc WHERE hsc.symptom_id = s.id AND hsc.condition_id = c.id);

INSERT INTO health_symptom_conditions (symptom_id, condition_id, weight)
SELECT s.id, c.id, 1.0
FROM health_symptoms s, health_conditions c
WHERE s.tenant_id IS NULL AND s.code = 'MORTALITY_SPIKE' AND c.tenant_id IS NULL AND c.code = 'FOWL_CHOLERA'
  AND NOT EXISTS (SELECT 1 FROM health_symptom_conditions hsc WHERE hsc.symptom_id = s.id AND hsc.condition_id = c.id);

INSERT INTO health_symptom_conditions (symptom_id, condition_id, weight)
SELECT s.id, c.id, 1.0
FROM health_symptoms s, health_conditions c
WHERE s.tenant_id IS NULL AND s.code = 'MORTALITY_SPIKE' AND c.tenant_id IS NULL AND c.code = 'COLIBACILLOSIS'
  AND NOT EXISTS (SELECT 1 FROM health_symptom_conditions hsc WHERE hsc.symptom_id = s.id AND hsc.condition_id = c.id);

-- -------------------------
-- Vaccines (global reference list)
-- -------------------------
INSERT INTO vaccines (name, manufacturer, notes, withdrawal_days_meat, withdrawal_days_eggs)
VALUES
  ('Newcastle (live)', NULL, 'e.g. La Sota, Clone 30', 0, 0),
  ('Newcastle (killed)', NULL, 'Inactivated ND', 0, 0),
  ('IB (live)', NULL, 'Infectious bronchitis', 0, 0),
  ('IBD (live)', NULL, 'Gumboro live', 0, 0),
  ('IBD (killed)', NULL, 'Gumboro inactivated', 0, 0),
  ('Marek''s (HVT)', NULL, 'Herpesvirus of turkeys', 0, 0),
  ('Fowl pox', NULL, 'Pox vaccine', 0, 0),
  ('Coryza', NULL, 'Avibacterium paragallinarum', 0, 0)
ON CONFLICT (name) DO NOTHING;

-- -------------------------
-- Medicines (global reference list, withdrawal days for calculator)
-- -------------------------
INSERT INTO medicines (name, category, notes, withdrawal_days_meat, withdrawal_days_eggs)
VALUES
  ('Amoxicillin', 'antibiotic', NULL, 14, 14),
  ('Doxycycline', 'antibiotic', NULL, 5, 5),
  ('Tylosin', 'antibiotic', NULL, 2, 2),
  ('Sulfadimidine', 'antibiotic', NULL, 14, 14),
  ('Vitamin B complex', 'vitamin', NULL, 0, 0),
  ('Vitamin AD3E', 'vitamin', NULL, 0, 0),
  ('Amprolium', 'coccidiostat', NULL, 0, 0),
  ('Toltrazuril', 'coccidiostat', NULL, 14, 14)
ON CONFLICT (name) DO NOTHING;

-- -------------------------
-- Vaccination programs (per first tenant; skip if no tenant)
-- -------------------------
INSERT INTO vaccination_programs (tenant_id, species, bird_type, breed_id, name, active, notes)
SELECT t.id, 'chicken', 'broiler', NULL, 'Broiler standard', TRUE, 'Day 0 Marek; day 7–10 ND/IB; day 14 IBD'
FROM tenants t
ORDER BY t.created_at
LIMIT 1
ON CONFLICT (tenant_id, name) DO NOTHING;

INSERT INTO vaccination_program_steps (program_id, day_from_set, day_to_set, vaccine_id, route, dose, mandatory, notes)
SELECT p.id, 0, 0, v.id, 'injection', '1 dose/bird', TRUE, 'Marek''s at hatchery or on farm'
FROM vaccination_programs p
JOIN vaccines v ON v.name = 'Marek''s (HVT)'
WHERE p.name = 'Broiler standard' AND p.tenant_id = (SELECT id FROM tenants ORDER BY created_at LIMIT 1)
  AND NOT EXISTS (SELECT 1 FROM vaccination_program_steps WHERE program_id = p.id AND day_from_set = 0);

INSERT INTO vaccination_program_steps (program_id, day_from_set, day_to_set, vaccine_id, route, dose, mandatory, notes)
SELECT p.id, 7, 10, v.id, 'drinking_water', 'per label', TRUE, 'Newcastle + IB live'
FROM vaccination_programs p
JOIN vaccines v ON v.name = 'Newcastle (live)'
WHERE p.name = 'Broiler standard' AND p.tenant_id = (SELECT id FROM tenants ORDER BY created_at LIMIT 1)
  AND NOT EXISTS (SELECT 1 FROM vaccination_program_steps WHERE program_id = p.id AND day_from_set = 7);

INSERT INTO vaccination_program_steps (program_id, day_from_set, day_to_set, vaccine_id, route, dose, mandatory, notes)
SELECT p.id, 14, 18, v.id, 'drinking_water', 'per label', TRUE, 'IBD live'
FROM vaccination_programs p
JOIN vaccines v ON v.name = 'IBD (live)'
WHERE p.name = 'Broiler standard' AND p.tenant_id = (SELECT id FROM tenants ORDER BY created_at LIMIT 1)
  AND NOT EXISTS (SELECT 1 FROM vaccination_program_steps WHERE program_id = p.id AND day_from_set = 14);

-- Layer program
INSERT INTO vaccination_programs (tenant_id, species, bird_type, breed_id, name, active, notes)
SELECT t.id, 'chicken', 'layer', NULL, 'Layer standard', TRUE, 'Pullet + layer boosters'
FROM tenants t
ORDER BY t.created_at
LIMIT 1
ON CONFLICT (tenant_id, name) DO NOTHING;

INSERT INTO vaccination_program_steps (program_id, day_from_set, day_to_set, vaccine_id, route, dose, mandatory, notes)
SELECT p.id, 0, 0, v.id, 'injection', '1 dose/bird', TRUE, 'Marek''s'
FROM vaccination_programs p
JOIN vaccines v ON v.name = 'Marek''s (HVT)'
WHERE p.name = 'Layer standard' AND p.tenant_id = (SELECT id FROM tenants ORDER BY created_at LIMIT 1)
  AND NOT EXISTS (SELECT 1 FROM vaccination_program_steps WHERE program_id = p.id AND day_from_set = 0);

INSERT INTO vaccination_program_steps (program_id, day_from_set, day_to_set, vaccine_id, route, dose, mandatory, notes)
SELECT p.id, 7, 10, v.id, 'drinking_water', 'per label', TRUE, 'ND + IB'
FROM vaccination_programs p
JOIN vaccines v ON v.name = 'Newcastle (live)'
WHERE p.name = 'Layer standard' AND p.tenant_id = (SELECT id FROM tenants ORDER BY created_at LIMIT 1)
  AND NOT EXISTS (SELECT 1 FROM vaccination_program_steps WHERE program_id = p.id AND day_from_set = 7);

INSERT INTO vaccination_program_steps (program_id, day_from_set, day_to_set, vaccine_id, route, dose, mandatory, notes)
SELECT p.id, 14, 18, v.id, 'drinking_water', 'per label', TRUE, 'IBD'
FROM vaccination_programs p
JOIN vaccines v ON v.name = 'IBD (live)'
WHERE p.name = 'Layer standard' AND p.tenant_id = (SELECT id FROM tenants ORDER BY created_at LIMIT 1)
  AND NOT EXISTS (SELECT 1 FROM vaccination_program_steps WHERE program_id = p.id AND day_from_set = 14);

INSERT INTO vaccination_program_steps (program_id, day_from_set, day_to_set, vaccine_id, route, dose, mandatory, notes)
SELECT p.id, 42, 56, v.id, 'injection', 'per label', TRUE, 'ND + IB killed'
FROM vaccination_programs p
JOIN vaccines v ON v.name = 'Newcastle (killed)'
WHERE p.name = 'Layer standard' AND p.tenant_id = (SELECT id FROM tenants ORDER BY created_at LIMIT 1)
  AND NOT EXISTS (SELECT 1 FROM vaccination_program_steps WHERE program_id = p.id AND day_from_set = 42);

-- Breeder program
INSERT INTO vaccination_programs (tenant_id, species, bird_type, breed_id, name, active, notes)
SELECT t.id, 'chicken', 'breeder', NULL, 'Breeder standard', TRUE, 'Pullet + breeder boosters'
FROM tenants t
ORDER BY t.created_at
LIMIT 1
ON CONFLICT (tenant_id, name) DO NOTHING;

INSERT INTO vaccination_program_steps (program_id, day_from_set, day_to_set, vaccine_id, route, dose, mandatory, notes)
SELECT p.id, 0, 0, v.id, 'injection', '1 dose/bird', TRUE, 'Marek''s'
FROM vaccination_programs p
JOIN vaccines v ON v.name = 'Marek''s (HVT)'
WHERE p.name = 'Breeder standard' AND p.tenant_id = (SELECT id FROM tenants ORDER BY created_at LIMIT 1)
  AND NOT EXISTS (SELECT 1 FROM vaccination_program_steps WHERE program_id = p.id AND day_from_set = 0);

INSERT INTO vaccination_program_steps (program_id, day_from_set, day_to_set, vaccine_id, route, dose, mandatory, notes)
SELECT p.id, 7, 10, v.id, 'drinking_water', 'per label', TRUE, 'ND + IB'
FROM vaccination_programs p
JOIN vaccines v ON v.name = 'Newcastle (live)'
WHERE p.name = 'Breeder standard' AND p.tenant_id = (SELECT id FROM tenants ORDER BY created_at LIMIT 1)
  AND NOT EXISTS (SELECT 1 FROM vaccination_program_steps WHERE program_id = p.id AND day_from_set = 7);

INSERT INTO vaccination_program_steps (program_id, day_from_set, day_to_set, vaccine_id, route, dose, mandatory, notes)
SELECT p.id, 14, 18, v.id, 'drinking_water', 'per label', TRUE, 'IBD'
FROM vaccination_programs p
JOIN vaccines v ON v.name = 'IBD (live)'
WHERE p.name = 'Breeder standard' AND p.tenant_id = (SELECT id FROM tenants ORDER BY created_at LIMIT 1)
  AND NOT EXISTS (SELECT 1 FROM vaccination_program_steps WHERE program_id = p.id AND day_from_set = 14);

INSERT INTO vaccination_program_steps (program_id, day_from_set, day_to_set, vaccine_id, route, dose, mandatory, notes)
SELECT p.id, 70, 84, v.id, 'injection', 'per label', TRUE, 'ND + IB killed booster'
FROM vaccination_programs p
JOIN vaccines v ON v.name = 'Newcastle (killed)'
WHERE p.name = 'Breeder standard' AND p.tenant_id = (SELECT id FROM tenants ORDER BY created_at LIMIT 1)
  AND NOT EXISTS (SELECT 1 FROM vaccination_program_steps WHERE program_id = p.id AND day_from_set = 70);

INSERT INTO vaccination_program_steps (program_id, day_from_set, day_to_set, vaccine_id, route, dose, mandatory, notes)
SELECT p.id, 112, 126, v.id, 'injection', 'per label', TRUE, 'Coryza before lay'
FROM vaccination_programs p
JOIN vaccines v ON v.name = 'Coryza'
WHERE p.name = 'Breeder standard' AND p.tenant_id = (SELECT id FROM tenants ORDER BY created_at LIMIT 1)
  AND NOT EXISTS (SELECT 1 FROM vaccination_program_steps WHERE program_id = p.id AND day_from_set = 112);
