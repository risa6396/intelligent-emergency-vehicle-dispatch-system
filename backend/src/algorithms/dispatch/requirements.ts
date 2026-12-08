import { Severity } from './DispatchEngine';

export type IncidentType = 'MEDICAL' | 'CARDIAC' | 'ACCIDENT' | 'FIRE' | 'POLICE' | 'RESCUE' | 'DISASTER';
export type ServiceType = 'AMBULANCE' | 'FIRE_TRUCK' | 'POLICE' | 'RESCUE' | 'MEDICAL_RESPONSE';

export interface Requirement {
  service: ServiceType;
  count: number;
  capabilities: string[];
}

export interface DerivedNeed {
  suggestedSeverity: Severity;
  requiredService: ServiceType;
  requiredCapabilities: string[];
  requirements: Requirement[];
}

const SEVERITY_RANK: Record<Severity, number> = { ROUTINE: 1, LOW: 2, MEDIUM: 3, HIGH: 4, CRITICAL: 5 };
export const severityValue = (s: Severity) => SEVERITY_RANK[s];

export function suggestSeverity(type: IncidentType, peopleAffected: number): Severity {
  switch (type) {
    case 'CARDIAC':
    case 'DISASTER':
      return 'CRITICAL';
    case 'FIRE':
      return peopleAffected > 0 ? 'CRITICAL' : 'HIGH';
    case 'ACCIDENT':
      return peopleAffected > 0 ? 'HIGH' : 'MEDIUM';
    case 'RESCUE':
      return 'HIGH';
    case 'MEDICAL':
      return peopleAffected > 2 ? 'HIGH' : 'MEDIUM';
    case 'POLICE':
      return 'MEDIUM';
  }
}

/** Capabilities that make a vehicle a better fit, but do not disqualify the others. */
export function preferredCapabilities(type: IncidentType, severity: Severity): string[] {
  const urgent = severityValue(severity) >= 4;
  switch (type) {
    case 'CARDIAC':
      return ['ADVANCED_LIFE_SUPPORT', 'DEFIBRILLATOR'];
    case 'MEDICAL':
      return urgent ? ['ADVANCED_LIFE_SUPPORT', 'OXYGEN'] : ['OXYGEN'];
    case 'ACCIDENT':
      return urgent ? ['ADVANCED_LIFE_SUPPORT'] : [];
    case 'FIRE':
      return ['LADDER'];
    default:
      return [];
  }
}

/** Derives the service type, mandatory capabilities and multi-vehicle needs for an incident. */
export function deriveNeed(type: IncidentType, severity: Severity, peopleAffected: number): DerivedNeed {
  const urgent = severityValue(severity) >= 4;
  const suggestedSeverity = suggestSeverity(type, peopleAffected);
  const req: Requirement[] = [];
  const ambulances = (n: number, caps: string[]) =>
    req.push({ service: 'AMBULANCE', count: Math.max(1, Math.min(4, n)), capabilities: caps });

  switch (type) {
    case 'CARDIAC':
      ambulances(1, [urgent ? 'ADVANCED_LIFE_SUPPORT' : 'BASIC_LIFE_SUPPORT']);
      break;
    case 'MEDICAL':
      ambulances(Math.ceil(peopleAffected / 3), ['BASIC_LIFE_SUPPORT']);
      break;
    case 'ACCIDENT':
      ambulances(Math.ceil(peopleAffected / 2), ['BASIC_LIFE_SUPPORT']);
      if (urgent && peopleAffected >= 3) req.push({ service: 'RESCUE', count: 1, capabilities: ['EXTRICATION'] });
      break;
    case 'FIRE':
      req.push({ service: 'FIRE_TRUCK', count: severity === 'CRITICAL' ? 2 : 1, capabilities: ['WATER_TANK'] });
      if (urgent && peopleAffected > 0) {
        ambulances(1, ['BASIC_LIFE_SUPPORT']);
        req.push({ service: 'RESCUE', count: 1, capabilities: ['HEAVY_RESCUE'] });
      }
      break;
    case 'POLICE':
      req.push({ service: 'POLICE', count: severity === 'CRITICAL' ? 2 : 1, capabilities: [] });
      break;
    case 'RESCUE':
      req.push({ service: 'RESCUE', count: 1, capabilities: ['EXTRICATION'] });
      if (peopleAffected > 0) ambulances(Math.ceil(peopleAffected / 3), ['BASIC_LIFE_SUPPORT']);
      break;
    case 'DISASTER':
      req.push({ service: 'RESCUE', count: 2, capabilities: ['DISASTER_EQUIPMENT'] });
      req.push({ service: 'FIRE_TRUCK', count: 1, capabilities: ['WATER_TANK'] });
      ambulances(Math.ceil(peopleAffected / 5), ['BASIC_LIFE_SUPPORT']);
      break;
  }
  return {
    suggestedSeverity,
    requiredService: req[0].service,
    requiredCapabilities: req[0].capabilities,
    requirements: req,
  };
}
