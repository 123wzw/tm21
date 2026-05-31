import type { NoteName, NoteType, Accidental, Clef } from './constants';

export type { NoteName, NoteType, Accidental, Clef };

export interface Pitch {
  step: NoteName;
  octave: number;
  accidental?: Accidental;
  alter?: number;
}

export interface Note {
  id: string;
  pitch: Pitch;
  type: NoteType;
  duration: number;
  voice: number;
  measure: number;
  position: number;
  chord?: boolean;
  rest?: boolean;
}

export interface Measure {
  id: string;
  number: number;
  notes: Note[];
  width?: number;
}

export interface TimeSignature {
  beats: number;
  beatType: number;
}

export interface KeySignature {
  fifths: number;
  mode: 'major' | 'minor';
}

export interface Score {
  id: string;
  title: string;
  composer?: string;
  measures: Measure[];
  timeSignature: TimeSignature;
  keySignature: KeySignature;
  clef: Clef;
  createdAt: number;
  updatedAt: number;
}

export interface AwarenessState {
  userId: string;
  userName: string;
  color: string;
  cursor?: {
    measure: number;
    position: number;
  };
  selection?: {
    start: { measure: number; position: number };
    end: { measure: number; position: number };
  };
}

export interface SyncMessage {
  type: 'sync' | 'awareness' | 'hello';
  docId: string;
  userId: string;
  payload: unknown;
  timestamp: number;
}

export interface ScoreMeta {
  id: string;
  title: string;
  updatedAt: number;
  lastSyncedAt?: number;
}

export interface ScoreVersion {
  id: string;
  scoreId: string;
  title: string;
  data: string;
  yjsUpdate: number[];
  parentVersionId?: string;
  createdAt: number;
  description?: string;
}
