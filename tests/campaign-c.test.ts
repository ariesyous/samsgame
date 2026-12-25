import { it } from 'vitest';
import { campaign } from './campaign';

it('can be played from the first morning to the last boss as everyone’s worst morning', () => { campaign('EMB2-ABCDE', true); }, 400000);
