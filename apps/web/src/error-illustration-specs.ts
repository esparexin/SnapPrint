import type { ErrorIllustrationKind } from './error-presentation';

export interface ScenarioVisualSpec {
  accent: string;
  badgeBg: string;
  badgeBorder: string;
  badgeStroke: string;
  badgeMark: string;
  trayType: 'empty' | 'jam' | 'lines' | 'maintenance';
}

export const SCENARIO_VISUALS: Record<ErrorIllustrationKind, ScenarioVisualSpec> = {
  'missing-paper': {
    accent: '#0284c7',
    badgeBg: '#e0f2fe',
    badgeBorder: '#0284c7',
    badgeStroke: '#0369a1',
    badgeMark: 'M131 28 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0 M140 32 L144 36',
    trayType: 'empty',
  },
  'paper-jam': {
    accent: '#d97706',
    badgeBg: '#fffbeb',
    badgeBorder: '#d97706',
    badgeStroke: '#b45309',
    badgeMark: 'M138 23 V31 M138 35.5 V36',
    trayType: 'jam',
  },
  'restricted-access': {
    accent: '#d97706',
    badgeBg: '#fef3c7',
    badgeBorder: '#d97706',
    badgeStroke: '#92400e',
    badgeMark: 'M131 30 H145 V38 H131 Z M134 30 V26 A4 4 0 0 1 142 26 V30',
    trayType: 'lines',
  },
  'connection-failure': {
    accent: '#0284c7',
    badgeBg: '#e0f2fe',
    badgeBorder: '#0284c7',
    badgeStroke: '#dc2626',
    badgeMark: 'M130 35 L146 25 M132 26 H144',
    trayType: 'lines',
  },
  maintenance: {
    accent: '#dc2626',
    badgeBg: '#fee2e2',
    badgeBorder: '#dc2626',
    badgeStroke: '#b91c1c',
    badgeMark: 'M133 35 L143 25 M133 25 L143 35',
    trayType: 'maintenance',
  },
};
