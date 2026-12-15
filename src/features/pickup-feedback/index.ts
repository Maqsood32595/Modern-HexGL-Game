import type { GameFeature } from '../../contracts/feature';
export default {
  mount({snap,on,hud,reducedMotion}) {
    if (!hud) return;
    const el = hud.ownerDocument.createElement('div');
    el.dataset.testid = 'coin-feedback';
    el.style.cssText = 'position:absolute;right:5%;top:31%;color:#ffdd74;background:#151422dc;padding:5px 12px;border-right:3px solid currentColor;font:800 19px var(--display);pointer-events:none';
    el.hidden = true;
    hud.append(el);
    let coins = 0, until = 0;
    on('pickup.paid',({amount}) => {
      if (snap.elapsedTimeSec >= until) coins = 0;
      coins += amount;
      until = snap.elapsedTimeSec + 1;
      el.textContent = '+' + coins + (coins === 1 ? ' COIN' : ' COINS');
    });
    return {
      frame() {
        const remaining = until - snap.elapsedTimeSec;
        el.hidden = remaining <= 0 || snap.phase !== 'RACING';
        if (!el.hidden && !reducedMotion()) el.style.transform = 'translateY('+Math.round((remaining-1)*20)+'px)';
      },
      reset() { coins = until = 0; el.hidden = true; },
      dispose() { el.remove(); },
    };
  },
} satisfies GameFeature;
