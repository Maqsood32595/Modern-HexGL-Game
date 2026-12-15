import type { GameFeature } from '../../contracts/feature';
import type { RaceSnapshot } from '../../contracts/simulation';
import './totals.css';

export function totals(snap:RaceSnapshot, kind:'speed'|'health') {
  const c = snap.pickups;
  const speed = kind === 'speed';
  const perLap = speed ? c.speedPads : c.healthPads;
  const got = speed ? c.totalSpeed : c.totalHealth;
  return { perLap, race:got+'/'+(perLap*snap.totalLaps), missed:speed ? c.missedSpeed : c.missedHealth };
}

export default {
  mount({snap,hud,on}) {
    if (!hud) return;
    const bar = hud.querySelector<HTMLElement>('[data-testid="pickup-bar"]')!;
    const grid = hud.querySelector<HTMLElement>('[data-testid="screen-finish"] .stat-grid')!;
    const report = hud.ownerDocument.createElement('table');
    report.className = 'circuit-report';
    report.dataset.testid = 'circuit-report';
    grid.after(report);
    const fields = (['speed','health'] as const).map(kind => {
      const row = bar.querySelector<HTMLElement>('.'+kind+'-count')!;
      const detail = hud.ownerDocument.createElement('small');
      detail.className = 'race-pickups';
      detail.innerHTML = 'RACE <strong data-testid="race-'+kind+'"></strong><em data-testid="missed-'+kind+'"></em>';
      row.append(detail);
      return {kind, detail, total:detail.querySelector('strong')!, missed:detail.querySelector('em')!};
    });
    function refresh() {
      bar.classList.toggle('circuit-counts', !snap.endless);
      if (snap.endless) return;
      for (const {kind,total,missed} of fields) {
        const tally = totals(snap,kind);
        if (total.textContent !== tally.race) total.textContent = tally.race;
        const note = tally.missed+' missed';
        if (missed.textContent !== note) {
          missed.textContent = note;
          missed.classList.toggle('has-miss',tally.missed>0);
        }
      }
    }
    on('race.finished', () => {
      const laps = snap.pickups.completedLaps;
      report.innerHTML = '<thead><tr><th>PICKUPS</th>'+laps.map((_,i)=>'<th>L'+(i+1)+'</th>').join('')+
        '<th>RACE</th><th>MISSED</th></tr></thead><tbody>'+fields.map(({kind})=>{
          const t = totals(snap,kind);
          return '<tr data-testid="result-'+kind+'"><th class="'+kind+'-count">'+kind.toUpperCase()+'</th>'+
            laps.map(l=>'<td>'+l[kind]+'/'+t.perLap+'</td>').join('')+
            '<td><strong>'+t.race+'</strong></td><td>'+t.missed+'</td></tr>';
        }).join('')+'</tbody>';
    });
    return {
      reset() { report.replaceChildren(); refresh(); },
      frame() { if (!snap.endless && snap.phase === 'RACING') refresh(); },
      dispose() {
        bar.classList.remove('circuit-counts');
        for (const f of fields) f.detail.remove();
        report.remove();
      },
    };
  },
} satisfies GameFeature;
