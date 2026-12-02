import { TUTORIAL_STEP_BY_ID, TUTORIAL_STEPS, type TutorialAction, type TutorialStep } from './tutorial-data';

export interface TutorialSnapshot {
  active: boolean;
  step: TutorialStep;
  selected: ReadonlySet<string>;
  showHint: boolean;
}

type Listener = (snapshot: TutorialSnapshot) => void;

export class TutorialController {
  private step = TUTORIAL_STEPS[0];
  private selected = new Set<string>();
  private showHint = false;
  private active = true;
  private readonly listeners = new Set<Listener>();

  snapshot(): TutorialSnapshot {
    return { active: this.active, step: this.step, selected: new Set(this.selected), showHint: this.showHint };
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot());
    return () => this.listeners.delete(listener);
  }

  activate(actionId: string): void {
    const action = this.step.actions.find((candidate) => candidate.id === actionId);
    if (!action) return;
    this.run(action);
  }

  toggleOption(optionId: string): void {
    if (!this.active || this.step.kind !== 'quiz' || !this.step.options?.some((option) => option.id === optionId)) return;
    if (this.selected.has(optionId)) this.selected.delete(optionId);
    else this.selected.add(optionId);
    this.showHint = false;
    this.emit();
  }

  private run(action: TutorialAction): void {
    if (action.kind === 'skip' || action.kind === 'finish') {
      this.active = false;
    } else if (action.kind === 'next' && action.next) {
      const next = TUTORIAL_STEP_BY_ID.get(action.next);
      if (next) this.setStep(next);
    } else if (action.kind === 'show-answer') {
      this.selectCorrect();
      this.setStep(TUTORIAL_STEP_BY_ID.get('success')!);
    } else if (action.kind === 'submit') {
      const correct = this.step.options?.filter((option) => option.correct).map((option) => option.id) ?? [];
      const isCorrect = correct.length === this.selected.size && correct.every((id) => this.selected.has(id));
      if (isCorrect) this.setStep(TUTORIAL_STEP_BY_ID.get('success')!);
      else this.showHint = true;
    }
    this.emit();
  }

  private selectCorrect(): void {
    this.selected = new Set(this.step.options?.filter((option) => option.correct).map((option) => option.id));
  }

  private setStep(step: TutorialStep): void {
    this.step = step;
    this.showHint = false;
    if (step.kind === 'success') this.selectCorrect();
  }

  private emit(): void {
    const snapshot = this.snapshot();
    for (const listener of this.listeners) listener(snapshot);
  }
}
