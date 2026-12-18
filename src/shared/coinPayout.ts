// Pay whole coins on every action. Spread the extra coins evenly over a run.
// Integer units avoid rounding up every pickup or losing small increases.
export function coinPayout(award:(coins:number)=>void) {
  let remainder=0;
  return {
    pay(coinsPer20:number) {
      const units=remainder+coinsPer20;
      remainder=units%20;
      award(Math.floor(units/20));
    },
    reset(){remainder=0;},
  };
}
