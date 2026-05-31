import * as Y from 'yjs';
import type { Score, Note, Measure } from '@score-editor/shared';

export class ScoreYDoc {
  private doc: Y.Doc;
  private measuresArray: Y.Array<Y.Map<unknown>>;
  private titleText: Y.Text;
  private metadataMap: Y.Map<unknown>;
  private updateCallback?: (update: Uint8Array, origin: unknown) => void;

  constructor() {
    this.doc = new Y.Doc();
    this.measuresArray = this.doc.getArray('measures');
    this.titleText = this.doc.getText('title');
    this.metadataMap = this.doc.getMap('metadata');
  }

  initFromScore(score: Score) {
    this.doc.transact(() => {
      this.titleText.delete(0, this.titleText.length);
      this.titleText.insert(0, score.title);

      this.metadataMap.set('timeSignature', score.timeSignature);
      this.metadataMap.set('keySignature', score.keySignature);
      this.metadataMap.set('clef', score.clef);
      this.metadataMap.set('composer', score.composer || '');

      this.measuresArray.delete(0, this.measuresArray.length);

      score.measures.forEach(measure => {
        const measureMap = new Y.Map<unknown>();
        measureMap.set('id', measure.id);
        measureMap.set('number', measure.number);

        const notesArray = new Y.Array<Y.Map<unknown>>();
        measure.notes.forEach(note => {
          const noteMap = this.noteToYMap(note);
          notesArray.push([noteMap]);
        });
        measureMap.set('notes', notesArray);

        this.measuresArray.push([measureMap]);
      });
    });
  }

  private noteToYMap(note: Note): Y.Map<unknown> {
    const noteMap = new Y.Map<unknown>();
    noteMap.set('id', note.id);
    noteMap.set('type', note.type);
    noteMap.set('duration', note.duration);
    noteMap.set('voice', note.voice);
    noteMap.set('measure', note.measure);
    noteMap.set('position', note.position);
    noteMap.set('chord', note.chord || false);
    noteMap.set('rest', note.rest || false);

    const pitchMap = new Y.Map<unknown>();
    pitchMap.set('step', note.pitch.step);
    pitchMap.set('octave', note.pitch.octave);
    pitchMap.set('accidental', note.pitch.accidental || null);
    pitchMap.set('alter', note.pitch.alter || 0);
    noteMap.set('pitch', pitchMap);

    return noteMap;
  }

  private yMapToNote(noteMap: Y.Map<unknown>): Note {
    const pitchMap = noteMap.get('pitch') as Y.Map<unknown>;
    return {
      id: noteMap.get('id') as string,
      type: noteMap.get('type') as any,
      duration: noteMap.get('duration') as number,
      voice: noteMap.get('voice') as number,
      measure: noteMap.get('measure') as number,
      position: noteMap.get('position') as number,
      chord: noteMap.get('chord') as boolean,
      rest: noteMap.get('rest') as boolean,
      pitch: {
        step: pitchMap.get('step') as any,
        octave: pitchMap.get('octave') as number,
        accidental: pitchMap.get('accidental') as any,
        alter: pitchMap.get('alter') as number,
      },
    };
  }

  toScore(id: string): Score {
    const measures: Measure[] = [];

    this.measuresArray.forEach((measureMap, index) => {
      const notesArray = measureMap.get('notes') as Y.Array<Y.Map<unknown>>;
      const notes: Note[] = [];

      const seenPositions = new Map<number, Note>();

      notesArray.forEach(noteMap => {
        const note = this.yMapToNote(noteMap);
        const existing = seenPositions.get(note.position);
        if (!existing) {
          seenPositions.set(note.position, note);
        } else {
          const existingId = existing.id;
          const noteId = note.id;
          if (noteId < existingId) {
            seenPositions.set(note.position, note);
          }
        }
      });

      seenPositions.forEach(note => notes.push(note));

      measures.push({
        id: measureMap.get('id') as string,
        number: measureMap.get('number') as number,
        notes: notes.sort((a, b) => a.position - b.position),
      });
    });

    return {
      id,
      title: this.titleText.toString(),
      composer: (this.metadataMap.get('composer') as string) || undefined,
      measures,
      timeSignature: this.metadataMap.get('timeSignature') as any,
      keySignature: this.metadataMap.get('keySignature') as any,
      clef: this.metadataMap.get('clef') as any,
      createdAt: Date.now() as any,
      updatedAt: Date.now() as any,
    };
  }

  applyUpdate(update: Uint8Array) {
    Y.applyUpdate(this.doc, update);
  }

  getState(): Uint8Array {
    return Y.encodeStateAsUpdate(this.doc);
  }

  getStateVector(): Uint8Array {
    return Y.encodeStateVector(this.doc);
  }

  diff(stateVector: Uint8Array): Uint8Array {
    return Y.encodeStateAsUpdate(this.doc, stateVector);
  }

  onUpdate(callback: (update: Uint8Array, origin: unknown) => void) {
    this.updateCallback = callback;
    this.doc.on('update', callback);
  }

  destroy() {
    if (this.updateCallback) {
      this.doc.off('update', this.updateCallback);
    }
    this.doc.destroy();
  }

  getDoc(): Y.Doc {
    return this.doc;
  }

  addNote(measureIndex: number, note: Note) {
    const measureMap = this.measuresArray.get(measureIndex);
    if (!measureMap) return;

    const notesArray = measureMap.get('notes') as Y.Array<Y.Map<unknown>>;

    for (let i = 0; i < notesArray.length; i++) {
      const existingNote = notesArray.get(i);
      const existingPos = existingNote.get('position') as number;
      if (Math.abs(existingPos - note.position) < 0.01) {
        return;
      }
    }

    const noteMap = this.noteToYMap(note);

    let insertIndex = 0;
    for (let i = 0; i < notesArray.length; i++) {
      const existingNote = notesArray.get(i);
      const existingPos = existingNote.get('position') as number;
      if (existingPos < note.position) {
        insertIndex = i + 1;
      } else {
        break;
      }
    }

    notesArray.insert(insertIndex, [noteMap]);
  }

  removeNote(noteId: string) {
    for (let i = 0; i < this.measuresArray.length; i++) {
      const measureMap = this.measuresArray.get(i);
      const notesArray = measureMap.get('notes') as Y.Array<Y.Map<unknown>>;

      for (let j = 0; j < notesArray.length; j++) {
        const noteMap = notesArray.get(j);
        if (noteMap.get('id') === noteId) {
          notesArray.delete(j, 1);
          return;
        }
      }
    }
  }

  addMeasure(afterIndex?: number) {
    const newIndex = afterIndex !== undefined ? afterIndex + 1 : this.measuresArray.length;

    const measureMap = new Y.Map<unknown>();
    measureMap.set('id', Math.random().toString(36).substring(2, 11));
    measureMap.set('number', newIndex + 1);
    measureMap.set('notes', new Y.Array<Y.Map<unknown>>());

    this.measuresArray.insert(newIndex, [measureMap]);

    for (let i = newIndex + 1; i < this.measuresArray.length; i++) {
      const m = this.measuresArray.get(i);
      m.set('number', i + 1);
    }
  }
}

export function mergeUpdates(base: Uint8Array, update: Uint8Array): Uint8Array {
  const doc = new Y.Doc();
  if (base.length > 0) {
    Y.applyUpdate(doc, base);
  }
  if (update.length > 0) {
    Y.applyUpdate(doc, update);
  }
  return Y.encodeStateAsUpdate(doc);
}
