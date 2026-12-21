import type { GameFeature } from '../../contracts/feature';
import type { RaceSnapshot, SaveData, TrackId } from '../../contracts/simulation';
import { circuits, getTrackConfig } from '../../config/trackLayoutConfig';
import './winner.css';

type NextRace = {trackId:TrackId; career?:number};

function followingRace(s: RaceSnapshot, save: Readonly<SaveData>): NextRace | undefined {
  if (s.position !== 1 || s.endless || s.solo) return;
  if (s.career !== undefined) {
    const career = s.career + 1;
    const next = s.rules.event?.(career, save, s.rules);
    if (next) return {career,trackId:next.trackId};
    return;
  }
  const tracks = circuits(s.rules);
  const current = tracks.findIndex(t => t.id === s.trackId);
  if (current >= 0 && tracks.length > 1) return {trackId:tracks[(current + 1) % tracks.length]!.id};
}

export default {
  mount({snap,session,commands,on,hud}) {
    let pending = false;
    let next: NextRace | undefined;
    let remaining = 0;
    let strip: HTMLElement | undefined;
    let timer: HTMLElement | undefined;
    const panel = hud?.querySelector<HTMLElement>('[data-testid="screen-finish"] .glass-panel');
    const title = panel?.querySelector<HTMLElement>('.brand-title');

    function clear() {
      pending = false;
      next = undefined;
      remaining = 0;
      strip?.remove();
      strip = timer = undefined;
      panel?.classList.remove('winner');
      if (title) title.textContent = 'RACE COMPLETE';
    }
    function advance() {
      if (!next || snap.phase !== 'RESULTS' || snap.pausedReasons.length) return;
      const target = next;
      commands.dispatch('app.returnToMenu',{});
      if (target.career === undefined) commands.dispatch('app.selectTrack',{trackId:target.trackId});
      commands.dispatch('app.startRace',{career:target.career});
    }
    function showResult() {
      pending = false;
      next = followingRace(snap,session.getSaveData());
      if (!next) return;
      remaining = 7;
      if (!panel || !title) return;
      panel.scrollTop = 0;
      panel.classList.add('winner');
      title.textContent = '1ST PLACE';
      const doc = panel.ownerDocument;
      strip = doc.createElement('div');
      strip.className = 'winner-actions';
      const go = panel.querySelector<HTMLButtonElement>('[data-testid="career-next"]') ?? doc.createElement('button');
      go.type = 'button';
      go.dataset.testid ??= 'btn-next-race';
      go.className = 'btn-primary';
      go.textContent = 'NEXT · ' + getTrackConfig(next.trackId).name.toUpperCase();
      go.onclick = advance;
      timer = doc.createElement('b');
      timer.dataset.testid = 'next-seconds';
      timer.textContent = '7s';
      go.append(timer);
      const stay = doc.createElement('button');
      stay.type = 'button';
      stay.className = 'btn-secondary';
      stay.dataset.testid = 'btn-stay';
      stay.textContent = 'STAY';
      stay.onclick = () => { remaining = 0; timer?.remove(); stay.remove(); go.focus(); };
      strip.append(go,stay);
      panel.querySelector('.stat-grid')?.before(strip);
    }
    // Wait until every finish listener has saved its rewards and unlocked the next event.
    on('race.finished', () => { pending = true; });
    return {
      resultsStep(dt) {
        if (pending) showResult();
        if (remaining <= 0) return;
        const seconds = Math.ceil(remaining);
        remaining -= dt;
        if (remaining <= 1e-8) advance();
        else if (timer && seconds !== Math.ceil(remaining)) timer.textContent = Math.ceil(remaining) + 's';
      },
      reset:clear, dispose:clear,
    };
  },
} satisfies GameFeature;
