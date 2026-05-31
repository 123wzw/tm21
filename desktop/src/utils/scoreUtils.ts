import type { Score, Note, Measure, TimeSignature, NoteType, Pitch } from '@score-editor/shared';
import { NOTE_DURATIONS, generateId } from '@score-editor/shared';

export function createNewScore(
  title: string,
  timeSignature: TimeSignature = { beats: 4, beatType: 4 },
  measureCount: number = 4
): Score {
  const measures: Measure[] = [];
  for (let i = 0; i < measureCount; i++) {
    measures.push({
      id: `measure_${i}_${Date.now()}`,
      number: i + 1,
      notes: [],
      width: undefined,
    });
  }

  return {
    id: '',
    title,
    composer: undefined,
    measures,
    timeSignature,
    keySignature: { fifths: 0, mode: 'major' },
    clef: 'treble',
    createdAt: Date.now() as any,
    updatedAt: Date.now() as any,
  };
}

export function createNote(
  pitch: Pitch,
  noteType: NoteType,
  measureIndex: number,
  position: number,
  voice: number = 1
): Note {
  return {
    id: generateId(),
    pitch,
    type: noteType,
    duration: NOTE_DURATIONS[noteType],
    voice,
    measure: measureIndex,
    position,
  };
}

export function addNoteToMeasure(
  score: Score,
  note: Note,
  measureIndex: number
): Score {
  const newMeasures = [...score.measures];
  const measure = { ...newMeasures[measureIndex] };

  const existingNote = measure.notes.find(
    n => Math.abs(n.position - note.position) < 0.01
  );
  if (existingNote) return score;

  measure.notes = [...measure.notes, note].sort((a, b) => a.position - b.position);
  newMeasures[measureIndex] = measure;

  return {
    ...score,
    measures: newMeasures,
    updatedAt: Date.now() as any,
  };
}

export function removeNote(score: Score, noteId: string): Score {
  const newMeasures = score.measures.map(measure => ({
    ...measure,
    notes: measure.notes.filter(n => n.id !== noteId),
  }));

  return {
    ...score,
    measures: newMeasures,
    updatedAt: Date.now() as any,
  };
}

export function addMeasure(score: Score, atIndex?: number): Score {
  const newMeasure: Measure = {
    id: generateId(),
    number: score.measures.length + 1,
    notes: [],
  };

  let newMeasures: Measure[];
  if (atIndex !== undefined) {
    newMeasures = [
      ...score.measures.slice(0, atIndex + 1),
      newMeasure,
      ...score.measures.slice(atIndex + 1),
    ];
    newMeasures = newMeasures.map((m, i) => ({ ...m, number: i + 1 }));
  } else {
    newMeasures = [...score.measures, newMeasure];
  }

  return {
    ...score,
    measures: newMeasures,
    updatedAt: Date.now() as any,
  };
}

export function removeMeasure(score: Score, measureIndex: number): Score {
  if (score.measures.length <= 1) return score;

  const newMeasures = score.measures.filter((_, i) => i !== measureIndex)
    .map((m, i) => ({ ...m, number: i + 1 }));

  return {
    ...score,
    measures: newMeasures,
    updatedAt: Date.now() as any,
  };
}

export function getNextNotePosition(
  measure: Measure,
  timeSignature: TimeSignature
): number {
  if (measure.notes.length === 0) return 0;

  const sortedNotes = [...measure.notes].sort((a, b) => a.position - b.position);
  const lastNote = sortedNotes[sortedNotes.length - 1];
  const nextPos = lastNote.position + lastNote.duration;

  const maxDuration = timeSignature.beats;
  if (nextPos >= maxDuration) return -1;

  return nextPos;
}

export function snapToGrid(position: number, gridSize: number = 0.25): number {
  return Math.round(position / gridSize) * gridSize;
}

export function yToPitch(y: number, clef: string, staffY: number, lineSpacing: number): Pitch {
  const steps = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];

  let referenceY: number;
  let referenceStepIndex: number;
  let referenceOctave: number;

  switch (clef) {
    case 'treble':
      referenceY = staffY + lineSpacing * 4;
      referenceStepIndex = 2;
      referenceOctave = 4;
      break;
    case 'bass':
      referenceY = staffY + lineSpacing * 4;
      referenceStepIndex = 6;
      referenceOctave = 2;
      break;
    case 'alto':
      referenceY = staffY + lineSpacing * 3;
      referenceStepIndex = 0;
      referenceOctave = 4;
      break;
    default:
      referenceY = staffY + lineSpacing * 4;
      referenceStepIndex = 2;
      referenceOctave = 4;
  }

  const halfStepsPerLine = 0.5;
  const distanceFromReference = referenceY - y;
  const halfStepCount = Math.round(distanceFromReference / (lineSpacing * halfStepsPerLine));

  let totalSteps = referenceStepIndex + halfStepCount;
  let octave = referenceOctave;

  while (totalSteps >= 7) {
    totalSteps -= 7;
    octave++;
  }
  while (totalSteps < 0) {
    totalSteps += 7;
    octave--;
  }

  const step = steps[totalSteps] as any;

  return {
    step,
    octave,
  };
}

export function pitchToY(pitch: Pitch, clef: string, staffY: number, lineSpacing: number): number {
  const steps = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];

  let referenceY: number;
  let referenceStepIndex: number;
  let referenceOctave: number;

  switch (clef) {
    case 'treble':
      referenceY = staffY + lineSpacing * 4;
      referenceStepIndex = 2;
      referenceOctave = 4;
      break;
    case 'bass':
      referenceY = staffY + lineSpacing * 4;
      referenceStepIndex = 6;
      referenceOctave = 2;
      break;
    case 'alto':
      referenceY = staffY + lineSpacing * 3;
      referenceStepIndex = 0;
      referenceOctave = 4;
      break;
    default:
      referenceY = staffY + lineSpacing * 4;
      referenceStepIndex = 2;
      referenceOctave = 4;
  }

  const pitchStepIndex = steps.indexOf(pitch.step);
  const octaveDiff = pitch.octave - referenceOctave;
  const stepDiff = pitchStepIndex - referenceStepIndex + octaveDiff * 7;

  const halfStepsPerLine = 0.5;
  const yOffset = -stepDiff * lineSpacing * halfStepsPerLine;

  return referenceY + yOffset;
}

export function formatDate(date: Date | string | number): string {
  const d = new Date(date);
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
