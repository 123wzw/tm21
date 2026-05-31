export const NOTE_NAMES = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;

export const NOTE_TYPES = [
  'whole',
  'half',
  'quarter',
  'eighth',
  'sixteenth'
] as const;

export const ACCIDENTALS = ['sharp', 'flat', 'natural'] as const;

export const CLEFS = ['treble', 'bass', 'alto', 'tenor'] as const;

export const NOTE_DURATIONS: Record<NoteType, number> = {
  whole: 4,
  half: 2,
  quarter: 1,
  eighth: 0.5,
  sixteenth: 0.25
};

export const PITCH_TO_MIDI: Record<string, number> = {
  'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11
};

export type NoteName = typeof NOTE_NAMES[number];
export type NoteType = typeof NOTE_TYPES[number];
export type Accidental = typeof ACCIDENTALS[number];
export type Clef = typeof CLEFS[number];
