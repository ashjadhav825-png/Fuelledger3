import { DistanceUnit } from '../types/vehicle';
import { metersToDistanceUnit } from './weatherRouteUtils';

export type VoiceNavCommand =
  | 'next-turn'
  | 'prev-turn'
  | 'repeat-turn'
  | 'find-stations'
  | 'start-gps'
  | 'stop-gps'
  | 'mute-voice'
  | null;

export function formatVoiceTurnAnnouncement(
  instruction: string,
  distanceMeters: number,
  stepIndex: number,
  totalSteps: number,
  distanceUnit: DistanceUnit
): string {
  const cleanInst = instruction.replace(/\s+/g, ' ').trim();
  if (!cleanInst) return '';

  let distPhrase = '';
  if (distanceUnit === 'mi') {
    const miles = metersToDistanceUnit(distanceMeters, 'mi');
    distPhrase =
      miles >= 0.2
        ? `for ${miles.toFixed(1)} miles`
        : `for ${Math.round(distanceMeters * 3.28084)} feet`;
  } else {
    distPhrase =
      distanceMeters >= 1000
        ? `for ${(Math.round((distanceMeters / 1000) * 10) / 10).toFixed(1)} kilometers`
        : `for ${Math.round(distanceMeters)} meters`;
  }

  return `Turn ${stepIndex + 1} of ${totalSteps}. ${cleanInst}, ${distPhrase}.`;
}

export function parseVoiceNavCommand(transcript: string): VoiceNavCommand {
  const text = transcript.toLowerCase().trim();
  if (!text) return null;

  if (text.includes('next') || text.includes('forward')) return 'next-turn';
  if (text.includes('previous') || text.includes('prev') || text.includes('back')) {
    return 'prev-turn';
  }
  if (text.includes('repeat') || text.includes('again') || text.includes('read')) {
    return 'repeat-turn';
  }
  if (
    text.includes('station') ||
    text.includes('fuel') ||
    text.includes('petrol') ||
    text.includes('charger') ||
    text.includes('ev')
  ) {
    return 'find-stations';
  }
  if (text.includes('stop gps') || text.includes('pause gps')) {
    return 'stop-gps';
  }
  if (text.includes('start gps') || text.includes('live gps')) {
    return 'start-gps';
  }
  if (text.includes('mute') || text.includes('quiet') || text.includes('silence')) {
    return 'mute-voice';
  }
  return null;
}
