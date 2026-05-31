import type { Note, Score } from '@score-editor/shared';

export interface PlaybackNote {
  note: Note;
  startTime: number;
  endTime: number;
}

export class MidiPlayer {
  private output: MIDIOutput | null = null;
  private isPlaying = false;
  private currentTime = 0;
  private playbackNotes: PlaybackNote[] = [];
  private animationFrameId: number | null = null;
  private onNoteChange: ((noteId: string | null) => void) | null = null;
  private onComplete: (() => void) | null = null;
  private startTime = 0;
  private bpm = 120;

  async init(): Promise<boolean> {
    try {
      if (!navigator.requestMIDIAccess) {
        console.warn('Web MIDI API not supported');
        return false;
      }

      const access = await navigator.requestMIDIAccess();
      const outputs = Array.from(access.outputs.values());

      if (outputs.length === 0) {
        console.warn('No MIDI outputs available');
        return false;
      }

      this.output = outputs[0];
      console.log('MIDI output selected:', this.output.name);
      return true;
    } catch (error) {
      console.error('Failed to initialize MIDI:', error);
      return false;
    }
  }

  setBpm(bpm: number) {
    this.bpm = bpm;
  }

  setOnNoteChange(callback: (noteId: string | null) => void) {
    this.onNoteChange = callback;
  }

  setOnComplete(callback: () => void) {
    this.onComplete = callback;
  }

  prepareScore(score: Score): PlaybackNote[] {
    const notes: PlaybackNote[] = [];
    const beatsPerMeasure = score.timeSignature.beats;
    const beatUnit = score.timeSignature.beatType;

    score.measures.forEach((measure, measureIndex) => {
      measure.notes.forEach(note => {
        if (note.rest) return;

        const measureOffset = measureIndex * beatsPerMeasure;
        const startTime = (measureOffset + note.position) * (60 / this.bpm) * 1000;
        const duration = note.duration * (60 / this.bpm) * 1000;

        notes.push({
          note,
          startTime,
          endTime: startTime + duration,
        });
      });
    });

    return notes.sort((a, b) => a.startTime - b.startTime);
  }

  play(score: Score, fromPosition: number = 0) {
    if (this.isPlaying) {
      this.stop();
    }

    this.playbackNotes = this.prepareScore(score);
    const beatsPerMeasure = score.timeSignature.beats;
    this.currentTime = fromPosition * beatsPerMeasure * (60 / this.bpm) * 1000;
    this.startTime = performance.now() - this.currentTime;
    this.isPlaying = true;

    this.scheduleNotes();
    this.animate();
  }

  private scheduleNotes() {
    if (!this.output) return;

    const now = performance.now() - this.startTime;
    const lookahead = 500;

    this.playbackNotes.forEach(({ note, startTime, endTime }) => {
      if (startTime >= now && startTime < now + lookahead) {
        const midiNote = this.pitchToMidiNote(note.pitch.step, note.pitch.octave, note.pitch.alter || 0);
        const velocity = 100;

        const noteOnDelay = startTime - now;
        const noteOffDelay = endTime - now;

        setTimeout(() => {
          if (this.output && this.isPlaying) {
            this.output.send([0x90, midiNote, velocity]);
          }
        }, Math.max(0, noteOnDelay));

        setTimeout(() => {
          if (this.output && this.isPlaying) {
            this.output.send([0x80, midiNote, 0]);
          }
        }, Math.max(0, noteOffDelay));
      }
    });
  }

  private animate() {
    if (!this.isPlaying) return;

    const now = performance.now() - this.startTime;
    this.currentTime = now;

    let activeNoteId: string | null = null;
    for (const { note, startTime, endTime } of this.playbackNotes) {
      if (now >= startTime && now < endTime) {
        activeNoteId = note.id;
        break;
      }
    }

    if (this.onNoteChange) {
      this.onNoteChange(activeNoteId);
    }

    const totalDuration = this.playbackNotes.length > 0
      ? Math.max(...this.playbackNotes.map(n => n.endTime))
      : 0;

    if (now >= totalDuration + 100) {
      this.stop();
      if (this.onComplete) {
        this.onComplete();
      }
      return;
    }

    if (now % 100 < 20) {
      this.scheduleNotes();
    }

    this.animationFrameId = requestAnimationFrame(() => this.animate());
  }

  stop() {
    this.isPlaying = false;

    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }

    if (this.output) {
      for (let i = 0; i < 128; i++) {
        this.output.send([0x80, i, 0]);
      }
    }

    if (this.onNoteChange) {
      this.onNoteChange(null);
    }
  }

  pause() {
    this.isPlaying = false;

    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }

    if (this.output) {
      for (let i = 0; i < 128; i++) {
        this.output.send([0x80, i, 0]);
      }
    }
  }

  resume() {
    if (this.isPlaying) return;

    this.startTime = performance.now() - this.currentTime;
    this.isPlaying = true;
    this.scheduleNotes();
    this.animate();
  }

  seek(position: number, beatsPerMeasure: number) {
    this.currentTime = position * beatsPerMeasure * (60 / this.bpm) * 1000;
    this.startTime = performance.now() - this.currentTime;

    if (this.isPlaying) {
      this.scheduleNotes();
    }
  }

  getCurrentTime(): number {
    return this.currentTime;
  }

  getIsPlaying(): boolean {
    return this.isPlaying;
  }

  private pitchToMidiNote(step: string, octave: number, alter: number): number {
    const stepOffsets: Record<string, number> = {
      'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11,
    };

    const baseNote = stepOffsets[step] || 0;
    const midiNote = (octave + 1) * 12 + baseNote + alter;

    return Math.max(0, Math.min(127, midiNote));
  }

  destroy() {
    this.stop();
    this.output = null;
    this.onNoteChange = null;
    this.onComplete = null;
  }
}

export const midiPlayer = new MidiPlayer();
