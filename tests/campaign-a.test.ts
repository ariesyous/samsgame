import { it } from 'vitest';
import { campaign } from './campaign';

it('can be played from the first morning to the last boss as a friend to everyone', () => { campaign('EMB2-ABCDE', false); }, 400000);
