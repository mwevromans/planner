import type { Goal } from '../types';

/** Voortgang naar de beloning waar een kind voor spaart. */
export function GoalBar({ goal }: { goal: Goal }) {
  const left = goal.cost - goal.saved;
  return (
    <div className="goal" role="img" aria-label={`Spaart voor ${goal.title}: ${goal.saved} van ${goal.cost} sterren`}>
      <span className="icon">{goal.icon}</span>
      <span className="body">
        <span className="text"><span>{goal.title}</span><span>{left > 0 ? `nog ${left} ⭐` : 'Gelukt! 🎉'}</span></span>
        <span className="bar"><span style={{ width: `${(goal.saved / goal.cost) * 100}%` }} /></span>
      </span>
    </div>
  );
}
