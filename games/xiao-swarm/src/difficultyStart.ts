import { poki } from '@xiao/engine';
import { ptOn } from './config';
import { parseDifficultyLevel, type DifficultyLevel } from './data/difficultyLevels';

/**
 * Niveau de difficulté dans lequel la run solo démarre : `?difficulty=expert|impossible` (test, prioritaire), sinon `normal`.
 * La carte de progression (`ProgressMapScene`) a remplacé les trois boutons de difficulté du SoloScreen ; le lobby en ligne garde son choix
 * (`HostSession.setDifficulty`). `settings.difficulty` / `settings.unlocked` restent mémorisés pour un retour éventuel des niveaux.
 */
export function startDifficulty(_onboarding: boolean): DifficultyLevel {
  if (ptOn('forceNormal')) return 'normal'; // version test playtime : toujours Normal (même avec ?difficulty=)
  const url = poki.getURLParam('difficulty');
  return url ? parseDifficultyLevel(url) : 'normal';
}
