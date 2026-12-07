import { createGroup, createLeaf, createTemplate } from '../models/factory';
import type { AlarmConfig, TimerTemplate } from '../models/types';
import { DEFAULT_ALARM } from './alarms';

export interface PresetDefinition {
  id: string;
  label: string;
  tagline: string;
  durationMinutes: number;
  build: (defaultAlarm?: AlarmConfig) => TimerTemplate;
}

const MIN = 60_000;

export const TIMER_PRESETS: PresetDefinition[] = [
  {
    id: 'preset-presentation-20',
    label: '20-Minute Presentation',
    tagline: 'Intro, deep-dive main topic with Q&A, and crisp closing',
    durationMinutes: 20,
    build: (alarm = DEFAULT_ALARM) =>
      createTemplate({
        name: '20-Minute Presentation',
        description: 'Structured talk with introduction, two-part core section, and closing Q&A.',
        defaultAlarm: alarm,
        root: createGroup('20-Minute Presentation', [
          createLeaf('Introduction & Hook', 4 * MIN, alarm),
          createGroup('Core Presentation', [
            createLeaf('Problem & Context', 5 * MIN, alarm),
            createLeaf('Solution & Demo', 7 * MIN, alarm),
          ]),
          createLeaf('Summary & Q&A', 4 * MIN, alarm),
        ]),
      }),
  },
  {
    id: 'preset-study-30',
    label: '30-Minute Study Session',
    tagline: 'Review, active recall blocks, and quick consolidation',
    durationMinutes: 30,
    build: (alarm = DEFAULT_ALARM) =>
      createTemplate({
        name: '30-Minute Study Session',
        description: 'Focused study block divided into warm-up, deep practice, and recall.',
        defaultAlarm: alarm,
        root: createGroup('30-Minute Study Session', [
          createLeaf('Quick Review', 5 * MIN, alarm),
          createGroup('Deep Study', [
            createLeaf('Concept Reading', 10 * MIN, alarm),
            createLeaf('Practice Problems', 10 * MIN, alarm),
          ]),
          createLeaf('Active Recall Summary', 5 * MIN, alarm),
        ]),
      }),
  },
  {
    id: 'preset-meeting-60',
    label: '60-Minute Meeting',
    tagline: 'Agenda alignment, two discussion tracks, and action items',
    durationMinutes: 60,
    build: (alarm = DEFAULT_ALARM) =>
      createTemplate({
        name: '60-Minute Meeting',
        description: 'Time-boxed team meeting with clear checkpoints and wrap-up.',
        defaultAlarm: alarm,
        root: createGroup('60-Minute Meeting', [
          createLeaf('Check-in & Agenda', 10 * MIN, alarm),
          createGroup('Main Discussion', [
            createLeaf('Topic 1: Status & Blockers', 20 * MIN, alarm),
            createLeaf('Topic 2: Decisions & Planning', 20 * MIN, alarm),
          ]),
          createLeaf('Action Items & Owners', 10 * MIN, alarm),
        ]),
      }),
  },
  {
    id: 'preset-focus-25',
    label: '25-Minute Focus Session',
    tagline: 'Pomodoro sprint with setup, deep work, and log',
    durationMinutes: 25,
    build: (alarm = DEFAULT_ALARM) =>
      createTemplate({
        name: '25-Minute Focus Session',
        description: 'Classic 25-minute sprint broken into goal-setting, focus, and reflection.',
        defaultAlarm: alarm,
        root: createGroup('25-Minute Focus Session', [
          createLeaf('Define Goal', 2 * MIN, alarm),
          createLeaf('Deep Work Sprint', 20 * MIN, alarm),
          createLeaf('Capture Next Steps', 3 * MIN, alarm),
        ]),
      }),
  },
  {
    id: 'preset-speech-15',
    label: '15-Minute Speech',
    tagline: 'Opening, three key points, and memorable call to action',
    durationMinutes: 15,
    build: (alarm = DEFAULT_ALARM) =>
      createTemplate({
        name: '15-Minute Speech',
        description: 'Paced keynote or lightning talk with balanced middle segments.',
        defaultAlarm: alarm,
        root: createGroup('15-Minute Speech', [
          createLeaf('Opening Story', 3 * MIN, alarm),
          createGroup('Key Arguments', [
            createLeaf('Point 1', 3 * MIN, alarm),
            createLeaf('Point 2', 3 * MIN, alarm),
            createLeaf('Point 3', 3 * MIN, alarm),
          ]),
          createLeaf('Closing & Call to Action', 3 * MIN, alarm),
        ]),
      }),
  },
  {
    id: 'preset-custom',
    label: 'Custom Timer',
    tagline: 'Start from a clean 20-minute timer and divide as you like',
    durationMinutes: 20,
    build: (alarm = DEFAULT_ALARM) =>
      createTemplate({
        name: 'New Sequence Timer',
        description: '',
        defaultAlarm: alarm,
        root: createLeaf('New Sequence Timer', 20 * MIN, alarm),
      }),
  },
];
