import type { Main } from './assess';

/** Whether this result calls for the duties of the Act, or only for the supplier basics. */
export const needsDuties = (result: Main): boolean => result !== 'not-covered' && result !== 'outside-kit';
