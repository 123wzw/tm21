import type { Score, Note, Measure, Pitch, NoteType } from './types';
import { NOTE_DURATIONS, PITCH_TO_MIDI } from './constants';

const NOTE_TYPE_TO_XML: Record<NoteType, string> = {
  whole: 'whole',
  half: 'half',
  quarter: 'quarter',
  eighth: 'eighth',
  sixteenth: 'sixteenth'
};

const XML_TO_NOTE_TYPE: Record<string, NoteType> = {
  'whole': 'whole',
  'half': 'half',
  'quarter': 'quarter',
  'eighth': 'eighth',
  'sixteenth': 'sixteenth'
};

export function generateId(): string {
  return Math.random().toString(36).substring(2, 11);
}

export function scoreToMusicXML(score: Score): string {
  const xmlHeader = '<?xml version="1.0" encoding="UTF-8"?>\n';
  const doctype = '<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">\n';

  let xml = xmlHeader + doctype;
  xml += `<score-partwise version="4.0">\n`;

  xml += `  <work>\n`;
  xml += `    <work-number>1</work-number>\n`;
  xml += `    <work-title>${escapeXml(score.title)}</work-title>\n`;
  xml += `  </work>\n`;

  if (score.composer) {
    xml += `  <identification>\n`;
    xml += `    <creator type="composer">${escapeXml(score.composer)}</creator>\n`;
    xml += `  </identification>\n`;
  }

  xml += `  <part-list>\n`;
  xml += `    <score-part id="P1">\n`;
  xml += `      <part-name>Music</part-name>\n`;
  xml += `      <score-instrument id="P1-I1">\n`;
  xml += `        <instrument-name>Piano</instrument-name>\n`;
  xml += `      </score-instrument>\n`;
  xml += `      <midi-device id="P1-I1" port="1"></midi-device>\n`;
  xml += `      <midi-instrument id="P1-I1">\n`;
  xml += `        <midi-channel>1</midi-channel>\n`;
  xml += `        <midi-program>1</midi-program>\n`;
  xml += `        <volume>80</volume>\n`;
  xml += `        <pan>0</pan>\n`;
  xml += `      </midi-instrument>\n`;
  xml += `    </score-part>\n`;
  xml += `  </part-list>\n`;

  xml += `  <part id="P1">\n`;

  score.measures.forEach((measure, measureIndex) => {
    xml += measureToXml(measure, measureIndex, score);
  });

  xml += `  </part>\n`;
  xml += `</score-partwise>\n`;

  return xml;
}

function measureToXml(measure: Measure, index: number, score: Score): string {
  let xml = `    <measure number="${index + 1}">\n`;

  if (index === 0) {
    xml += `      <attributes>\n`;
    xml += `        <divisions>4</divisions>\n`;
    xml += `        <key>\n`;
    xml += `          <fifths>${score.keySignature.fifths}</fifths>\n`;
    xml += `          <mode>${score.keySignature.mode}</mode>\n`;
    xml += `        </key>\n`;
    xml += `        <time>\n`;
    xml += `          <beats>${score.timeSignature.beats}</beats>\n`;
    xml += `          <beat-type>${score.timeSignature.beatType}</beat-type>\n`;
    xml += `        </time>\n`;
    xml += `        <clef>\n`;
    xml += `          <sign>${clefToSign(score.clef)}</sign>\n`;
    xml += `          <line>${clefToLine(score.clef)}</line>\n`;
    xml += `        </clef>\n`;
    xml += `      </attributes>\n`;
  }

  let currentDuration = 0;
  const totalDuration = score.timeSignature.beats * 4;

  const sortedNotes = [...measure.notes].sort((a, b) => a.position - b.position);

  sortedNotes.forEach((note) => {
    const gap = note.position - currentDuration;
    if (gap > 0) {
      xml += durationToRests(gap).map(r => restToXml(r)).join('');
    }
    xml += noteToXml(note);
    currentDuration = note.position + note.duration;
  });

  const remaining = totalDuration - currentDuration;
  if (remaining > 0) {
    xml += durationToRests(remaining).map(r => restToXml(r)).join('');
  }

  xml += `    </measure>\n`;
  return xml;
}

function noteToXml(note: Note): string {
  let xml = `      <note>\n`;

  if (note.chord) {
    xml += `        <chord/>\n`;
  }

  if (note.rest) {
    xml += `        <rest/>\n`;
  } else {
    xml += `        <pitch>\n`;
    xml += `          <step>${note.pitch.step}</step>\n`;
    if (note.pitch.alter) {
      xml += `          <alter>${note.pitch.alter}</alter>\n`;
    }
    if (note.pitch.accidental) {
      xml += `          <accidental>${note.pitch.accidental}</accidental>\n`;
    }
    xml += `          <octave>${note.pitch.octave}</octave>\n`;
    xml += `        </pitch>\n`;
  }

  xml += `        <duration>${note.duration * 4}</duration>\n`;
  xml += `        <voice>${note.voice}</voice>\n`;
  xml += `        <type>${NOTE_TYPE_TO_XML[note.type]}</type>\n`;
  xml += `      </note>\n`;
  return xml;
}

function restToXml(rest: { type: NoteType; duration: number }): string {
  let xml = `      <note>\n`;
  xml += `        <rest/>\n`;
  xml += `        <duration>${rest.duration * 4}</duration>\n`;
  xml += `        <voice>1</voice>\n`;
  xml += `        <type>${NOTE_TYPE_TO_XML[rest.type]}</type>\n`;
  xml += `      </note>\n`;
  return xml;
}

function durationToRests(duration: number): Array<{ type: NoteType; duration: number }> {
  const rests: Array<{ type: NoteType; duration: number }> = [];
  let remaining = duration;

  const types: NoteType[] = ['whole', 'half', 'quarter', 'eighth', 'sixteenth'];

  for (const type of types) {
    const typeDuration = NOTE_DURATIONS[type as keyof typeof NOTE_DURATIONS];
    while (remaining >= typeDuration - 0.001) {
      rests.push({ type, duration: typeDuration });
      remaining -= typeDuration;
    }
  }

  return rests;
}

function clefToSign(clef: string): string {
  switch (clef) {
    case 'treble': return 'G';
    case 'bass': return 'F';
    case 'alto': return 'C';
    case 'tenor': return 'C';
    default: return 'G';
  }
}

function clefToLine(clef: string): number {
  switch (clef) {
    case 'treble': return 2;
    case 'bass': return 4;
    case 'alto': return 3;
    case 'tenor': return 4;
    default: return 2;
  }
}

export function musicXMLToScore(xml: string): Score {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, 'application/xml');

  const title = doc.querySelector('work-title')?.textContent || 'Untitled';
  const composer = doc.querySelector('creator[type="composer"]')?.textContent || undefined;

  const attributes = doc.querySelector('attributes');
  const divisions = parseInt(attributes?.querySelector('divisions')?.textContent || '4', 10);

  const keyEl = attributes?.querySelector('key');
  const keySignature = {
    fifths: parseInt(keyEl?.querySelector('fifths')?.textContent || '0', 10),
    mode: (keyEl?.querySelector('mode')?.textContent || 'major') as 'major' | 'minor'
  };

  const timeEl = attributes?.querySelector('time');
  const timeSignature = {
    beats: parseInt(timeEl?.querySelector('beats')?.textContent || '4', 10),
    beatType: parseInt(timeEl?.querySelector('beat-type')?.textContent || '4', 10)
  };

  const clefEl = attributes?.querySelector('clef');
  const clefSign = clefEl?.querySelector('sign')?.textContent || 'G';
  const clefLine = parseInt(clefEl?.querySelector('line')?.textContent || '2', 10);
  const clef = xmlClefToClef(clefSign, clefLine);

  const measures: Measure[] = [];
  const measureElements = doc.querySelectorAll('part > measure');

  let positionCounter = 0;

  measureElements.forEach((measureEl, measureIndex) => {
    const notes: Note[] = [];
    let measurePosition = 0;

    const noteElements = measureEl.querySelectorAll('note');

    noteElements.forEach((noteEl) => {
      const isRest = !!noteEl.querySelector('rest');
      const isChord = !!noteEl.querySelector('chord');
      const duration = parseInt(noteEl.querySelector('duration')?.textContent || '4', 10) / divisions;
      const voice = parseInt(noteEl.querySelector('voice')?.textContent || '1', 10);
      const typeStr = noteEl.querySelector('type')?.textContent || 'quarter';
      const type = XML_TO_NOTE_TYPE[typeStr] || 'quarter';

      if (!isChord) {
        measurePosition += 0;
      }

      if (!isRest) {
        const pitchEl = noteEl.querySelector('pitch');
        const step = pitchEl?.querySelector('step')?.textContent || 'C';
        const octave = parseInt(pitchEl?.querySelector('octave')?.textContent || '4', 10);
        const alterStr = pitchEl?.querySelector('alter')?.textContent;
        const alter = alterStr ? parseInt(alterStr, 10) : undefined;
        const accidental = pitchEl?.querySelector('accidental')?.textContent as any;

        const pitch: Pitch = {
          step: step as any,
          octave,
          alter,
          accidental
        };

        const note: Note = {
          id: `note_${positionCounter++}`,
          pitch,
          type,
          duration,
          voice,
          measure: measureIndex,
          position: isChord ? notes[notes.length - 1]?.position || 0 : measurePosition,
          chord: isChord
        };

        notes.push(note);
      }

      if (!isChord) {
        measurePosition += duration;
      }
    });

    measures.push({
      id: `measure_${measureIndex}`,
      number: measureIndex + 1,
      notes
    });
  });

  return {
    id: generateId(),
    title,
    composer,
    measures,
    timeSignature,
    keySignature,
    clef,
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
}

function xmlClefToClef(sign: string, line: number): import('./types').Clef {
  if (sign === 'G' && line === 2) return 'treble';
  if (sign === 'F' && line === 4) return 'bass';
  if (sign === 'C' && line === 3) return 'alto';
  if (sign === 'C' && line === 4) return 'tenor';
  return 'treble';
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function pitchToMidi(pitch: Pitch): number {
  const base = PITCH_TO_MIDI[pitch.step] || 0;
  const octaveOffset = (pitch.octave + 1) * 12;
  const alter = pitch.alter || 0;
  return base + octaveOffset + alter;
}

export function midiToPitch(midi: number): Pitch {
  const octave = Math.floor(midi / 12) - 1;
  const semitone = midi % 12;

  const reverseMap: Record<number, { step: string; alter?: number }> = {
    0: { step: 'C' },
    1: { step: 'C', alter: 1 },
    2: { step: 'D' },
    3: { step: 'D', alter: 1 },
    4: { step: 'E' },
    5: { step: 'F' },
    6: { step: 'F', alter: 1 },
    7: { step: 'G' },
    8: { step: 'G', alter: 1 },
    9: { step: 'A' },
    10: { step: 'A', alter: 1 },
    11: { step: 'B' }
  };

  const mapping = reverseMap[semitone] || { step: 'C' };

  return {
    step: mapping.step as any,
    octave,
    alter: mapping.alter,
    accidental: mapping.alter === 1 ? 'sharp' : mapping.alter === -1 ? 'flat' : undefined
  };
}
