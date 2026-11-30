export function nextPlacementPhase(phase, action, position, target, radius) {
  if (action === 'reset') return 'ready';
  if (phase === 'ready' && action === 'pick') return 'holding';
  if (phase === 'holding' && action === 'drop' &&
      Math.hypot(position.x - target.x, position.z - target.z) <= radius) {
    return 'placed';
  }
  return phase;
}
