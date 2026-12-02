import type { TutorialController, TutorialSnapshot } from './tutorial-controller';
import { tutorialAssets, type TutorialAction } from './tutorial-data';
import './tutorial.css';

const iconFor = (action: TutorialAction) => ({
  point: tutorialAssets.point,
  check: tutorialAssets.check,
  'arrow-forward': tutorialAssets.arrowForward,
})[action.icon];

export class TutorialDesktopView {
  readonly element = document.createElement('section');
  private readonly status = document.createElement('p');
  private readonly previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  private enabled = true;

  constructor(private readonly controller: TutorialController, parent: HTMLElement) {
    this.element.className = 'tutorial-overlay';
    this.element.setAttribute('aria-label', 'VFNR tutorial');
    this.status.className = 'tutorial-sr-only';
    this.status.setAttribute('role', 'status');
    this.status.setAttribute('aria-live', 'polite');
    this.element.addEventListener('click', (event) => {
      const target = event.target as HTMLElement;
      const action = target.closest<HTMLElement>('[data-tutorial-action]')?.dataset.tutorialAction;
      const option = target.closest<HTMLElement>('[data-tutorial-option]')?.dataset.tutorialOption;
      if (action) this.controller.activate(action);
      else if (option) this.controller.toggleOption(option);
    });
    this.element.addEventListener('keydown', (event) => this.trapFocus(event));
    parent.append(this.element);
    controller.subscribe((snapshot) => this.render(snapshot));
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.element.hidden = !enabled || !this.controller.snapshot().active;
    if (this.element.hidden) this.previousFocus?.focus();
  }

  private render(snapshot: TutorialSnapshot): void {
    this.element.hidden = !this.enabled || !snapshot.active;
    if (!snapshot.active) return;
    const { step } = snapshot;
    const active = document.activeElement as HTMLElement | null;
    const activeKey = active?.dataset.tutorialAction ?? active?.dataset.tutorialOption;
    const panel = document.createElement('div');
    panel.className = `tutorial-popup tutorial-popup--${step.kind}`;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.tabIndex = -1;

    if (step.kind === 'video') {
      panel.append(this.media(step.asset!, step.assetAlt!));
      const videoLabel = document.createElement('span');
      videoLabel.className = 'tutorial-video-label';
      videoLabel.textContent = step.mediaLabel!;
      panel.append(videoLabel, this.actions(step.actions));
    } else if (step.kind === 'about') {
      const content = document.createElement('div');
      content.className = 'tutorial-about-content';
      content.append(this.header(step.title!, step.description!), this.actions(step.actions));
      panel.append(content, this.media(step.asset!, step.assetAlt!));
    } else {
      panel.append(this.header(step.title!, step.description));
      if (step.kind === 'quiz' || step.kind === 'success') {
        if (step.kind === 'quiz' && snapshot.showHint && step.hint) panel.append(this.hint(step.hint.tag, step.hint.message));
        panel.append(this.options(snapshot), this.actions(step.actions));
      } else {
        panel.append(this.actions(step.actions));
      }
    }
    const heading = panel.querySelector('h2');
    if (heading) {
      heading.id = `tutorial-title-${step.id}`;
      panel.setAttribute('aria-labelledby', heading.id);
    } else panel.setAttribute('aria-label', step.mediaLabel ?? 'Tutorial');
    this.status.textContent = snapshot.showHint ? step.hint?.message ?? '' : step.kind === 'success' ? step.description ?? '' : '';
    this.element.replaceChildren(panel, this.status);
    queueMicrotask(() => {
      const selector = activeKey
        ? `[data-tutorial-action="${activeKey}"], [data-tutorial-option="${activeKey}"]`
        : 'button';
      (panel.querySelector<HTMLElement>(selector) ?? panel).focus();
    });
  }

  private header(title: string, description?: string): HTMLElement {
    const header = document.createElement('header');
    header.className = 'tutorial-header';
    const heading = document.createElement('h2');
    heading.textContent = title;
    header.append(heading);
    if (description) {
      const lead = document.createElement('p');
      lead.textContent = description;
      header.append(lead);
    }
    return header;
  }

  private actions(actions: TutorialAction[]): HTMLElement {
    const row = document.createElement('div');
    row.className = 'tutorial-actions';
    for (const action of actions) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `tutorial-button tutorial-button--${action.variant}`;
      button.dataset.tutorialAction = action.id;
      const icon = document.createElement('span');
      icon.className = 'tutorial-button-icon';
      const image = document.createElement('img');
      image.src = iconFor(action);
      image.alt = '';
      icon.append(image);
      const label = document.createElement('span');
      label.textContent = action.label;
      button.append(icon, label);
      row.append(button);
    }
    return row;
  }

  private options(snapshot: TutorialSnapshot): HTMLElement {
    const group = document.createElement('div');
    group.className = 'tutorial-options';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', snapshot.step.instruction ?? 'Quiz options');
    const success = snapshot.step.kind === 'success';
    for (const option of snapshot.step.options ?? []) {
      const selected = snapshot.selected.has(option.id);
      const correct = (success && option.correct) || (snapshot.showHint && selected && option.correct);
      const wrong = snapshot.showHint && selected && !option.correct;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `tutorial-option${correct ? ' is-correct' : wrong ? ' is-wrong' : selected ? ' is-selected' : ''}`;
      button.dataset.tutorialOption = option.id;
      button.disabled = success;
      button.setAttribute('aria-pressed', String(selected));
      const check = document.createElement('span');
      check.className = 'tutorial-check';
      if (selected) {
        const image = document.createElement('img');
        image.src = correct ? tutorialAssets.correct : tutorialAssets.selected;
        image.alt = '';
        check.append(image);
      }
      const label = document.createElement('span');
      label.textContent = option.label;
      button.append(check, label);
      group.append(button);
    }
    const instruction = document.createElement('small');
    instruction.textContent = snapshot.step.instruction ?? '';
    group.append(instruction);
    return group;
  }

  private hint(tagText: string, message: string): HTMLElement {
    const hint = document.createElement('div');
    hint.className = 'tutorial-hint';
    const tag = document.createElement('span');
    tag.className = 'tutorial-hint-tag';
    tag.textContent = tagText;
    const text = document.createElement('span');
    text.textContent = message;
    hint.append(tag, text);
    return hint;
  }

  private media(src: string, alt: string): HTMLImageElement {
    const image = document.createElement('img');
    image.className = 'tutorial-media';
    image.src = src;
    image.alt = alt;
    return image;
  }

  private trapFocus(event: KeyboardEvent): void {
    if (event.key !== 'Tab') return;
    const focusable = [...this.element.querySelectorAll<HTMLElement>('button:not([disabled]), [tabindex="0"]')];
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable.at(-1)!;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
}
