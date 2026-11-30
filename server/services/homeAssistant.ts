import type { VehicleOverview } from '../../shared/types.js';

export interface HomeAssistantVehicleSensors {
  vehicle_id: string;
  slug: string;
  name: string;
  make: string;
  model: string;
  license_plate: string | null;
  hsn: string | null;
  tsn: string | null;
  vin: string | null;
  current_mileage_km: number;
  health_score: number;
  overall_status: string;
  assistant_summary: string;
  urgent_alerts_count: number;
  warning_alerts_count: number;
  total_alerts_count: number;
  next_due_action: string;
  days_until_tuv: number | null;
  tuv_due_date: string | null;
  tuv_plakette_color: string;
  days_until_oil_service: number | null;
  km_until_oil_service: number | null;
  oil_service_due_date: string | null;
  days_until_inspection: number | null;
  km_until_inspection: number | null;
  days_until_brake_fluid: number | null;
  front_brake_pads_wear_percent: number;
  rear_brake_pads_wear_percent: number;
  mounted_tire_season: string | null;
  mounted_tire_age_years: number | null;
  oldest_tire_age_years: number | null;
  lowest_tire_tread_mm: number | null;
  service_needed: boolean;
  tuv_due_soon: boolean;
  tire_replacement_recommended: boolean;
  insurance_provider: string | null;
  insurance_coverage: string | null;
  insurance_annual_cost_eur: number | null;
  insurance_km_remaining: number | null;
  total_maintenance_cost_eur: number;
  updated_at: string;
}

export function slugifyForHa(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/ä/g, 'ae')
      .replace(/ö/g, 'oe')
      .replace(/ü/g, 'ue')
      .replace(/ß/g, 'ss')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 36) || 'fahrzeug'
  );
}

export function buildHomeAssistantSensors(overview: VehicleOverview): HomeAssistantVehicleSensors {
  const { vehicle, intervals, tuvStatus, brakes, tireAnalyses, alerts } = overview;
  const oil = intervals.find((i) => i.category === 'oil_service');
  const inspection = intervals.find((i) => i.category === 'inspection');
  const brakeFluid = intervals.find((i) => i.category === 'brake_fluid');

  const mountedTire = tireAnalyses.find((t) => t.isMounted) ?? null;
  const ages = tireAnalyses
    .map((t) => t.ageYears)
    .filter((v): v is number => v != null);
  const treads = tireAnalyses
    .map((t) => t.minTreadMm)
    .filter((v): v is number => v != null);

  const urgentCount = alerts.filter((a) => a.severity === 'urgent').length;
  const warningCount = alerts.filter((a) => a.severity === 'warning').length;
  const displayName = vehicle.nickname || `${vehicle.make} ${vehicle.model}`;

  const oldestTireAge = ages.length > 0 ? Math.max(...ages) : null;
  const lowestTread = treads.length > 0 ? Math.min(...treads) : null;

  return {
    vehicle_id: vehicle.id,
    slug: slugifyForHa(vehicle.licensePlate || displayName),
    name: displayName,
    make: vehicle.make,
    model: vehicle.model,
    license_plate: vehicle.licensePlate,
    hsn: vehicle.hsn,
    tsn: vehicle.tsn,
    vin: vehicle.vin,
    current_mileage_km: vehicle.currentMileageKm,
    health_score: overview.healthScore,
    overall_status: overview.overallSeverity,
    assistant_summary: overview.assistantSummary,
    urgent_alerts_count: urgentCount,
    warning_alerts_count: warningCount,
    total_alerts_count: alerts.length,
    next_due_action: alerts[0]?.title ?? 'Keine anstehenden Aufgaben',
    days_until_tuv: tuvStatus.daysRemaining,
    tuv_due_date: tuvStatus.nextDueDate,
    tuv_plakette_color: tuvStatus.plaketteColorName,
    days_until_oil_service: oil?.effectiveDaysRemaining ?? null,
    km_until_oil_service: oil?.kmRemaining ?? null,
    oil_service_due_date: oil?.nextDueDate ?? null,
    days_until_inspection: inspection?.effectiveDaysRemaining ?? null,
    km_until_inspection: inspection?.kmRemaining ?? null,
    days_until_brake_fluid: brakeFluid?.effectiveDaysRemaining ?? null,
    front_brake_pads_wear_percent: brakes.front.padsWearPercent,
    rear_brake_pads_wear_percent: brakes.rear.padsWearPercent,
    mounted_tire_season: mountedTire?.season ?? null,
    mounted_tire_age_years: mountedTire?.ageYears ?? null,
    oldest_tire_age_years: oldestTireAge,
    lowest_tire_tread_mm: lowestTread,
    service_needed: urgentCount > 0 || warningCount > 0,
    tuv_due_soon: tuvStatus.daysRemaining != null && tuvStatus.daysRemaining <= 60,
    tire_replacement_recommended:
      (oldestTireAge != null && oldestTireAge >= 8) ||
      (lowestTread != null && lowestTread < 3.0),
    insurance_provider: overview.insuranceStatus.providerName,
    insurance_coverage: overview.insuranceStatus.coverageType,
    insurance_annual_cost_eur: overview.insuranceStatus.annualCostEur,
    insurance_km_remaining: overview.insuranceStatus.kmRemainingInPeriod,
    total_maintenance_cost_eur: overview.totalMaintenanceCostEur,
    updated_at: new Date().toISOString(),
  };
}

export function generateHomeAssistantYaml(
  overview: VehicleOverview,
  baseUrl: string,
  apiToken?: string
): { yaml: string; dashboardYaml: string; endpointUrl: string } {
  const sensors = buildHomeAssistantSensors(overview);
  const slug = sensors.slug;
  const endpointUrl = `${baseUrl.replace(/\/$/, '')}/api/ha/vehicles/${overview.vehicle.id}/sensors`;
  const authHeader = apiToken
    ? `    headers:\n      Authorization: "Bearer ${apiToken}"\n`
    : '';

  const yaml = `# Autowerk Home Assistant Integration — ${sensors.name}
# In deiner Home Assistant configuration.yaml einfügen:

rest:
  - resource: "${endpointUrl}"
    scan_interval: 1800
${authHeader}    sensor:
      - name: "Autowerk ${sensors.name} Zustand"
        unique_id: "autowerk_${slug}_health"
        value_template: "{{ value_json.health_score }}"
        unit_of_measurement: "%"
        icon: "mdi:car-wrench"
        json_attributes:
          - overall_status
          - assistant_summary
          - next_due_action
          - urgent_alerts_count
          - warning_alerts_count
          - hsn
          - tsn
          - vin

      - name: "Autowerk ${sensors.name} Kilometerstand"
        unique_id: "autowerk_${slug}_mileage"
        value_template: "{{ value_json.current_mileage_km }}"
        unit_of_measurement: "km"
        state_class: total_increasing
        icon: "mdi:counter"

      - name: "Autowerk ${sensors.name} Tage bis TÜV"
        unique_id: "autowerk_${slug}_tuv_days"
        value_template: "{{ value_json.days_until_tuv }}"
        unit_of_measurement: "d"
        icon: "mdi:car-estate"
        json_attributes:
          - tuv_due_date
          - tuv_plakette_color

      - name: "Autowerk ${sensors.name} Tage bis Ölservice"
        unique_id: "autowerk_${slug}_oil_days"
        value_template: "{{ value_json.days_until_oil_service }}"
        unit_of_measurement: "d"
        icon: "mdi:oil"
        json_attributes:
          - km_until_oil_service
          - oil_service_due_date

      - name: "Autowerk ${sensors.name} Älteste Reifen"
        unique_id: "autowerk_${slug}_tire_age"
        value_template: "{{ value_json.oldest_tire_age_years }}"
        unit_of_measurement: "Jahre"
        icon: "mdi:tire"
        json_attributes:
          - mounted_tire_season
          - lowest_tire_tread_mm

    binary_sensor:
      - name: "Autowerk ${sensors.name} Wartung fällig"
        unique_id: "autowerk_${slug}_service_needed"
        device_class: problem
        value_template: "{{ value_json.service_needed }}"
      - name: "Autowerk ${sensors.name} TÜV bald fällig"
        unique_id: "autowerk_${slug}_tuv_due"
        device_class: problem
        value_template: "{{ value_json.tuv_due_soon }}"
      - name: "Autowerk ${sensors.name} Reifen ersetzen"
        unique_id: "autowerk_${slug}_tire_replace"
        device_class: problem
        value_template: "{{ value_json.tire_replacement_recommended }}"
`;

  const dashboardYaml = `# Lovelace Dashboard Karte für ${sensors.name}
type: entities
title: "🚗 ${sensors.name} (${sensors.license_plate ?? 'Autowerk'})"
show_header_toggle: false
entities:
  - entity: sensor.autowerk_${slug}_zustand
    name: Fahrzeug-Gesundheit
  - entity: sensor.autowerk_${slug}_kilometerstand
    name: Kilometerstand
  - entity: sensor.autowerk_${slug}_tage_bis_tuv
    name: TÜV / HU Countdown
  - entity: sensor.autowerk_${slug}_tage_bis_olservice
    name: Ölservice Countdown
  - entity: sensor.autowerk_${slug}_alteste_reifen
    name: Reifenalter
  - entity: binary_sensor.autowerk_${slug}_wartung_fallig
    name: Wartung erforderlich
`;

  return { yaml, dashboardYaml, endpointUrl };
}

export async function pushSensorsToHomeAssistant(
  overviews: VehicleOverview[],
  haUrl: string,
  haToken: string
): Promise<Array<{ entityId: string; ok: boolean; status?: number; error?: string }>> {
  const base = haUrl.replace(/\/$/, '');
  const results: Array<{ entityId: string; ok: boolean; status?: number; error?: string }> = [];

  for (const ov of overviews) {
    const s = buildHomeAssistantSensors(ov);
    const entityId = `sensor.autowerk_${s.slug}`;
    try {
      const res = await fetch(`${base}/api/states/${entityId}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${haToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          state: s.health_score,
          attributes: {
            unit_of_measurement: '%',
            friendly_name: `Autowerk ${s.name}`,
            icon: 'mdi:car-wrench',
            ...s,
          },
        }),
        signal: AbortSignal.timeout(8000),
      });
      results.push({ entityId, ok: res.ok, status: res.status });
    } catch (err) {
      results.push({
        entityId,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
  return results;
}
