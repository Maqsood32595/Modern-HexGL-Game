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
    // A finish never starts another race. Only the player's Next Race action can advance.
    const off = commands.handle('app.nextRace', () => {
      if (snap.phase !== 'RESULTS' || snap.pausedReasons.length) return;
      const target = followingRace(snap,session.getSaveData());
      if (!target) return;
      commands.dispatch('app.returnToMenu',{});
      if (target.career === undefined) commands.dispatch('app.selectTrack',{trackId:target.trackId});
      commands.dispatch('app.startRace',{career:target.career});
    });
    const panel = hud?.querySelector<HTMLElement>('[data-testid="screen-finish"] .glass-panel');
    const title = panel?.querySelector<HTMLElement>('.brand-title');
    if (!panel || !title) return {dispose:off};

    let pending = false;
    let button: HTMLButtonElement | undefined;
    const clear = () => {
      pending = false;
      button?.remove();
      button = undefined;
      panel.classList.remove('winner');
      title.textContent = 'RACE COMPLETE';
    };
    // Present after the finish listeners have saved stars and unlocked the next event.
    on('race.finished', () => { pending = true; });
    return {
      frame() {
        if (!pending || snap.phase !== 'RESULTS') return;
        pending = false;
        const next = followingRace(snap,session.getSaveData());
        if (!next) return;
        panel.scrollTop = 0;
        panel.classList.add('winner');
        title.textContent = '1ST PLACE';
        const doc = panel.ownerDocument;
        button = panel.querySelector<HTMLButtonElement>('[data-testid="career-next"]') ?? doc.createElement('button');
        button.type = 'button';
        button.dataset.testid ??= 'btn-next-race';
        button.className = 'btn-primary winner-next';
        button.setAttribute('aria-label','Next Race');
        button.textContent = 'NEXT RACE';
        const track = doc.createElement('small');
        track.textContent = getTrackConfig(next.trackId).name.toUpperCase();
        button.append(track);
        button.onclick = () => commands.dispatch('app.nextRace',{});
        panel.querySelector('.stat-grid')?.before(button);
      },
      reset:clear,
      dispose() { off(); clear(); },
    };
  },
} satisfies GameFeature;
