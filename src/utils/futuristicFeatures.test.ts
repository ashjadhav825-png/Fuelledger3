import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatVoiceTurnAnnouncement,
  parseVoiceNavCommand,
} from './futuristicFeatures';

test('formatVoiceTurnAnnouncement and parseVoiceNavCommand produce crisp spoken navigation', () => {
  const spoken = formatVoiceTurnAnnouncement(
    'Merge onto Mumbai-Pune Expressway',
    1450,
    1,
    12,
    'km'
  );
  assert.equal(
    spoken,
    'Turn 2 of 12. Merge onto Mumbai-Pune Expressway, for 1.5 kilometers.'
  );

  assert.equal(parseVoiceNavCommand('Go to next turn please'), 'next-turn');
  assert.equal(parseVoiceNavCommand('Find EV charger stations'), 'find-stations');
  assert.equal(parseVoiceNavCommand('Mute voice'), 'mute-voice');
  assert.equal(parseVoiceNavCommand('random chatter'), null);
});
