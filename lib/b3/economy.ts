/** Economy hook of the founding market. INC-02 ships only "free": no money, no salaries, no payroll cap (decision of 16/12/2026).
 *  "budget" (provisional configurable budget, TTT-INC-02 option B) is reserved: wiring it later means filling economyProblem(), not refactoring the market. */
export type EconomyMode='free'|'budget';
export const ECONOMY:{mode:EconomyMode}={mode:'free'};
/** Extra roster rule of the active economy mode, or null when the roster is allowed. */
export function economyProblem(_picks:readonly string[],mode:EconomyMode=ECONOMY.mode):string|null{
 if(mode==='free')return null;
 return 'O modo de orçamento ainda não está disponível nesta versão.';
}
