import type { Score, Note, Measure, NoteType, Clef, AwarenessState, ScoreMeta } from '@score-editor/shared';

export interface AppState {
  scores: ScoreMeta[];
  currentScore: Score | null;
  currentNoteType: NoteType;
  isSaving: boolean;
  syncStatus: 'connected' | 'disconnected' | 'syncing';
  collaborators: Map<string, AwarenessState>;
}

export type Action =
  | { type: 'SET_SCORES'; payload: ScoreMeta[] }
  | { type: 'SET_CURRENT_SCORE'; payload: Score | null }
  | { type: 'ADD_SCORE'; payload: Score }
  | { type: 'UPDATE_SCORE'; payload: Score }
  | { type: 'DELETE_SCORE'; payload: string }
  | { type: 'SET_NOTE_TYPE'; payload: NoteType }
  | { type: 'SET_SAVING'; payload: boolean }
  | { type: 'SET_SYNC_STATUS'; payload: 'connected' | 'disconnected' | 'syncing' }
  | { type: 'ADD_COLLABORATOR'; payload: AwarenessState }
  | { type: 'REMOVE_COLLABORATOR'; payload: string }
  | { type: 'UPDATE_COLLABORATOR'; payload: AwarenessState };

export interface NotePosition {
  measureIndex: number;
  position: number;
  y: number;
  pitch: {
    step: string;
    octave: number;
    alter?: number;
  };
}
