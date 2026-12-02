export type TutorialStepKind = 'welcome' | 'about' | 'video' | 'intro' | 'quiz' | 'success';
export type TutorialActionKind = 'next' | 'skip' | 'submit' | 'show-answer' | 'finish';

export interface TutorialAction {
  id: string;
  label: string;
  variant: 'primary' | 'secondary';
  icon: 'point' | 'check' | 'arrow-forward';
  kind: TutorialActionKind;
  next?: string;
}

export interface TutorialOption {
  id: string;
  label: string;
  correct: boolean;
}

export interface TutorialStep {
  id: string;
  kind: TutorialStepKind;
  title?: string;
  description?: string;
  asset?: string;
  assetAlt?: string;
  mediaLabel?: string;
  instruction?: string;
  actions: TutorialAction[];
  options?: TutorialOption[];
  hint?: { tag: string; message: string };
}

const runtimeBase = typeof document === 'undefined' ? 'http://localhost/' : document.baseURI;
const asset = (path: string) => new URL(`ui/tutorial/${path}`, runtimeBase).href;

export const tutorialAssets = {
  cutaway: asset('vfnr-cutaway.png'),
  history: asset('history-video.png'),
  selected: asset('check-selected.svg'),
  correct: asset('check-correct.svg'),
  check: asset('icon-check.svg'),
  arrowForward: asset('icon-arrow-forward.svg'),
  point: new URL('../../design-system/icons/gesture-point.svg', import.meta.url).href,
} as const;

const quizOptions: TutorialOption[] = [
  { id: 'smoke-detectors', label: 'Smoke Detectors', correct: true },
  { id: 'dental-xray', label: 'Getting a dental X-ray', correct: true },
  { id: 'luggage-screening', label: 'Airport luggage screening', correct: true },
  { id: 'food-safety', label: 'Keeping food safe from bacteria', correct: true },
];

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'welcome',
    kind: 'welcome',
    title: 'Welcome to VFNR!',
    description: 'Let me walk you through Virtual Ford Nuclear Reactor',
    actions: [
      { id: 'skip', label: 'Skip Tutorial', variant: 'secondary', icon: 'point', kind: 'skip' },
      { id: 'begin', label: 'Begin Tutorial', variant: 'primary', icon: 'point', kind: 'next', next: 'about' },
    ],
  },
  {
    id: 'about',
    kind: 'about',
    title: 'What is VFNR?',
    description: 'Virtual Ford Nuclear Reactor (VFNR) used to be in the University of Michigan, Ann Arbor, USA, named after president Ford ~. Currently demolished, yet we made the digital twin.',
    asset: tutorialAssets.cutaway,
    assetAlt: 'Cutaway illustration of the Ford Nuclear Reactor',
    actions: [{ id: 'about-next', label: 'Touch to Continue', variant: 'primary', icon: 'point', kind: 'next', next: 'video' }],
  },
  {
    id: 'video',
    kind: 'video',
    asset: tutorialAssets.history,
    assetAlt: 'Historic Ford Nuclear Reactor research footage poster',
    mediaLabel: 'Video',
    actions: [{ id: 'video-next', label: 'Touch to Continue', variant: 'primary', icon: 'point', kind: 'next', next: 'knowledge' }],
  },
  {
    id: 'knowledge',
    kind: 'intro',
    title: 'Before getting started...',
    description: 'Let’s check your knowledge how much do you know about nuclear engineering?',
    actions: [{ id: 'knowledge-next', label: 'Yes!', variant: 'primary', icon: 'point', kind: 'next', next: 'quiz' }],
  },
  {
    id: 'quiz',
    kind: 'quiz',
    title: 'Quiz',
    description: 'Which of the following everyday technologies use nuclear science or radioactive materials?',
    options: quizOptions,
    instruction: 'Select all that apply',
    hint: { tag: 'Try again!', message: 'Hint: nuclear engineering is related to ALL over our life.' },
    actions: [
      { id: 'show-answer', label: 'Show answer', variant: 'secondary', icon: 'point', kind: 'show-answer' },
      { id: 'submit', label: 'Submit answer', variant: 'primary', icon: 'check', kind: 'submit' },
    ],
  },
  {
    id: 'success',
    kind: 'success',
    title: 'Quiz',
    description: "That's right! Nuclear engineering plays a role in more aspects of our everyday lives than you might think.",
    options: quizOptions,
    instruction: 'Select all that apply',
    actions: [{ id: 'finish', label: 'Continue to tutorial', variant: 'primary', icon: 'arrow-forward', kind: 'finish' }],
  },
];

export const TUTORIAL_STEP_BY_ID = new Map(TUTORIAL_STEPS.map((step) => [step.id, step]));
