import { expect, it } from 'vitest';
import { soundFor } from '../../src/utils/sound';

it('picks the sound from the move', () => {
  expect(['e4', 'Nxe5', 'O-O', 'Bxb5+', 'Qxf7#'].map(soundFor)).toEqual(['move', 'capture', 'castle', 'check', 'mate']);
});
