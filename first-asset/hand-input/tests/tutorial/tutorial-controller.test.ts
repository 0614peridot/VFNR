import { describe, expect, it } from 'vitest';
import { TutorialController } from '../../../src/tutorial/tutorial-controller';

const activate = (controller: TutorialController, action: string) => controller.activate(action);

describe('TutorialController', () => {
  it('follows the Figma tutorial order', () => {
    const controller = new TutorialController();
    expect(controller.snapshot().step.id).toBe('welcome');
    for (const [action, step] of [
      ['begin', 'about'],
      ['about-next', 'video'],
      ['video-next', 'knowledge'],
      ['knowledge-next', 'quiz'],
    ] as const) {
      activate(controller, action);
      expect(controller.snapshot().step.id).toBe(step);
    }
  });

  it('shows the hint for an incomplete answer and succeeds when all answers are selected', () => {
    const controller = new TutorialController();
    activate(controller, 'begin');
    activate(controller, 'about-next');
    activate(controller, 'video-next');
    activate(controller, 'knowledge-next');
    controller.toggleOption('dental-xray');
    activate(controller, 'submit');
    expect(controller.snapshot().showHint).toBe(true);
    for (const id of ['smoke-detectors', 'luggage-screening', 'food-safety']) controller.toggleOption(id);
    activate(controller, 'submit');
    expect(controller.snapshot().step.id).toBe('success');
  });

  it('supports show answer, skip, and finish actions', () => {
    const showAnswer = new TutorialController();
    for (const action of ['begin', 'about-next', 'video-next', 'knowledge-next']) activate(showAnswer, action);
    activate(showAnswer, 'show-answer');
    expect(showAnswer.snapshot().step.id).toBe('success');
    expect(showAnswer.snapshot().selected.size).toBe(4);
    activate(showAnswer, 'finish');
    expect(showAnswer.snapshot().active).toBe(false);

    const skip = new TutorialController();
    activate(skip, 'skip');
    expect(skip.snapshot().active).toBe(false);
  });
});
