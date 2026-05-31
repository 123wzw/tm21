import React, { useEffect, useRef, useCallback, useState } from 'react';
import { fabric } from 'fabric';
import type { Score, Note, NoteType, AwarenessState, Pitch } from '@score-editor/shared';
import { createNote, addNoteToMeasure, yToPitch, snapToGrid, getNextNotePosition } from '../utils/scoreUtils';
import { NOTE_DURATIONS } from '@score-editor/shared';

interface ScoreEditorProps {
  score: Score;
  currentNoteType: NoteType;
  onScoreChange: (score: Score) => void;
  collaborators: Map<string, AwarenessState>;
  activeNoteId: string | null;
}

const STAFF_CONFIG = {
  lineSpacing: 14,
  lineColor: '#333',
  lineWidth: 1,
  staffStartX: 60,
  staffStartY: 100,
  staffWidth: 900,
  measureWidth: 180,
  padding: 40,
};

export const ScoreEditor: React.FC<ScoreEditorProps> = ({
  score,
  currentNoteType,
  onScoreChange,
  collaborators,
  activeNoteId,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fabricCanvasRef = useRef<fabric.Canvas | null>(null);
  const noteObjectsRef = useRef<Map<string, fabric.Object>>(new Map());
  const [hoverPosition, setHoverPosition] = useState<{ x: number; y: number; pitch: Pitch } | null>(null);

  const renderStaff = useCallback((canvas: fabric.Canvas) => {
    const { lineSpacing, lineColor, lineWidth, staffStartX, staffWidth, measureWidth, padding } = STAFF_CONFIG;

    let currentY = STAFF_CONFIG.staffStartY;
    const measuresPerLine = Math.floor((staffWidth - padding * 2) / measureWidth);

    score.measures.forEach((measure, measureIndex) => {
      const lineIndex = Math.floor(measureIndex / measuresPerLine);
      const positionInLine = measureIndex % measuresPerLine;

      if (positionInLine === 0) {
        currentY = STAFF_CONFIG.staffStartY + lineIndex * 120;

        for (let i = 0; i < 5; i++) {
          const y = currentY + i * lineSpacing;
          const line = new fabric.Line(
            [staffStartX, y, staffStartX + staffWidth, y],
            { stroke: lineColor, strokeWidth: lineWidth, selectable: false, evented: false }
          );
          canvas.add(line);
        }

        if (measureIndex === 0) {
          const clefText = new fabric.Text('𝄞', {
            left: staffStartX + 5,
            top: currentY - 12,
            fontSize: 60,
            fontFamily: 'serif',
            selectable: false,
            evented: false,
          });
          canvas.add(clefText);

          const timeSigTop = new fabric.Text(score.timeSignature.beats.toString(), {
            left: staffStartX + 55,
            top: currentY + 2,
            fontSize: 28,
            fontFamily: 'serif',
            selectable: false,
            evented: false,
          });
          const timeSigBottom = new fabric.Text(score.timeSignature.beatType.toString(), {
            left: staffStartX + 55,
            top: currentY + 32,
            fontSize: 28,
            fontFamily: 'serif',
            selectable: false,
            evented: false,
          });
          canvas.add(timeSigTop);
          canvas.add(timeSigBottom);
        }
      }

      const measureX = staffStartX + 80 + positionInLine * measureWidth;
      const barLine = new fabric.Line(
        [measureX, currentY, measureX, currentY + lineSpacing * 4],
        { stroke: lineColor, strokeWidth: lineWidth, selectable: false, evented: false }
      );
      canvas.add(barLine);

      if (positionInLine === measuresPerLine - 1 || measureIndex === score.measures.length - 1) {
        const endX = staffStartX + 80 + (positionInLine + 1) * measureWidth;
        const endBarLine = new fabric.Line(
          [endX, currentY, endX, currentY + lineSpacing * 4],
          { stroke: lineColor, strokeWidth: lineWidth, selectable: false, evented: false }
        );
        canvas.add(endBarLine);
      }

      const measureNumber = new fabric.Text(measure.number.toString(), {
        left: measureX + 5,
        top: currentY - 20,
        fontSize: 12,
        fill: '#888',
        selectable: false,
        evented: false,
      });
      canvas.add(measureNumber);
    });
  }, [score]);

  const drawNote = useCallback((
    canvas: fabric.Canvas,
    note: Note,
    measureIndex: number,
    staffY: number,
    measureX: number,
    isActive: boolean = false
  ) => {
    const { lineSpacing } = STAFF_CONFIG;

    const steps = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
    const stepIndex = steps.indexOf(note.pitch.step);

    const referenceY = staffY + lineSpacing * 4;
    const referenceStepIndex = 2;
    const referenceOctave = 4;

    const octaveDiff = note.pitch.octave - referenceOctave;
    const totalStepDiff = stepIndex - referenceStepIndex + octaveDiff * 7;
    const halfStepsPerLine = 0.5;
    const yOffset = -totalStepDiff * lineSpacing * halfStepsPerLine;
    const noteY = referenceY + yOffset;

    const positionX = measureX + 20 + note.position * 40;

    const activeColor = '#ff4444';
    const normalColor = '#000';

    const group = new fabric.Group([], {
      left: positionX,
      top: noteY - 20,
      selectable: true,
      hasControls: true,
      data: { noteId: note.id, type: 'note' },
    });

    switch (note.type) {
      case 'whole': {
        const head = new fabric.Ellipse({
          left: 0,
          top: 15,
          rx: 9,
          ry: 7,
          fill: isActive ? activeColor : 'white',
          stroke: isActive ? activeColor : normalColor,
          strokeWidth: 2,
          angle: -15,
        });
        group.add(head);
        break;
      }
      case 'half': {
        const head = new fabric.Ellipse({
          left: 0,
          top: 15,
          rx: 8,
          ry: 6,
          fill: isActive ? activeColor : 'white',
          stroke: isActive ? activeColor : normalColor,
          strokeWidth: 2,
          angle: -15,
        });
        const stem = new fabric.Line([14, 12, 14, -25], {
          stroke: isActive ? activeColor : normalColor,
          strokeWidth: 2,
        });
        group.add(head, stem);
        break;
      }
      case 'quarter': {
        const head = new fabric.Ellipse({
          left: 0,
          top: 15,
          rx: 8,
          ry: 6,
          fill: isActive ? activeColor : normalColor,
          angle: -15,
        });
        const stem = new fabric.Line([14, 12, 14, -25], {
          stroke: isActive ? activeColor : normalColor,
          strokeWidth: 2,
        });
        group.add(head, stem);
        break;
      }
      case 'eighth': {
        const head = new fabric.Ellipse({
          left: 0,
          top: 15,
          rx: 8,
          ry: 6,
          fill: isActive ? activeColor : normalColor,
          angle: -15,
        });
        const stem = new fabric.Line([14, 12, 14, -25], {
          stroke: isActive ? activeColor : normalColor,
          strokeWidth: 2,
        });
        const flag = new fabric.Path('M 14 -25 Q 24 -20 14 -10 Q 18 -15 14 -25', {
          fill: isActive ? activeColor : normalColor,
        });
        group.add(head, stem, flag);
        break;
      }
      case 'sixteenth': {
        const head = new fabric.Ellipse({
          left: 0,
          top: 15,
          rx: 8,
          ry: 6,
          fill: isActive ? activeColor : normalColor,
          angle: -15,
        });
        const stem = new fabric.Line([14, 12, 14, -25], {
          stroke: isActive ? activeColor : normalColor,
          strokeWidth: 2,
        });
        const flag1 = new fabric.Path('M 14 -25 Q 24 -20 14 -10 Q 18 -15 14 -25', {
          fill: isActive ? activeColor : normalColor,
        });
        const flag2 = new fabric.Path('M 14 -18 Q 24 -13 14 -3 Q 18 -8 14 -18', {
          fill: isActive ? activeColor : normalColor,
        });
        group.add(head, stem, flag1, flag2);
        break;
      }
    }

    if (note.pitch.accidental) {
      const accidentalSymbol = note.pitch.accidental === 'sharp' ? '♯' :
        note.pitch.accidental === 'flat' ? '♭' : '♮';
      const accidental = new fabric.Text(accidentalSymbol, {
        left: -18,
        top: 8,
        fontSize: 24,
        fontFamily: 'serif',
        fill: isActive ? activeColor : normalColor,
      });
      group.add(accidental);
    }

    canvas.add(group);
    noteObjectsRef.current.set(note.id, group);

    return group;
  }, []);

  const renderNotes = useCallback((canvas: fabric.Canvas, activeNoteId: string | null) => {
    noteObjectsRef.current.forEach(obj => canvas.remove(obj));
    noteObjectsRef.current.clear();

    const { lineSpacing, staffStartX, measureWidth } = STAFF_CONFIG;
    const measuresPerLine = Math.floor((STAFF_CONFIG.staffWidth - STAFF_CONFIG.padding * 2) / measureWidth);

    score.measures.forEach((measure, measureIndex) => {
      const lineIndex = Math.floor(measureIndex / measuresPerLine);
      const positionInLine = measureIndex % measuresPerLine;
      const staffY = STAFF_CONFIG.staffStartY + lineIndex * 120;
      const measureX = staffStartX + 80 + positionInLine * measureWidth;

      measure.notes.forEach(note => {
        const isActive = note.id === activeNoteId;
        drawNote(canvas, note, measureIndex, staffY, measureX, isActive);
      });
    });
  }, [score, drawNote]);

  const handleCanvasClick = useCallback((opt: any) => {
    if (!opt.pointer) return;

    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const { x: rawX, y: rawY } = opt.pointer;
    const zoom = canvas.getZoom();
    const vpt = canvas.viewportTransform;
    const x = (rawX - (vpt ? vpt[4] : 0)) / zoom;
    const y = (rawY - (vpt ? vpt[5] : 0)) / zoom;

    const { lineSpacing, staffStartX, staffStartY, measureWidth } = STAFF_CONFIG;
    const measuresPerLine = Math.floor((STAFF_CONFIG.staffWidth - STAFF_CONFIG.padding * 2) / measureWidth);

    const lineIndex = Math.floor((y - staffStartY + 40) / 120);
    const staffY = staffStartY + lineIndex * 120;

    if (y < staffY - 30 || y > staffY + lineSpacing * 4 + 30) return;

    const positionInLine = Math.floor((x - staffStartX - 80) / measureWidth);
    const measureIndex = lineIndex * measuresPerLine + positionInLine;

    if (measureIndex < 0 || measureIndex >= score.measures.length) return;

    const measure = score.measures[measureIndex];
    const measureX = staffStartX + 80 + positionInLine * measureWidth;

    const positionInMeasure = (x - measureX - 20) / 40;
    const snappedPosition = snapToGrid(Math.max(0, positionInMeasure), 0.25);

    const maxDuration = score.timeSignature.beats;
    if (snappedPosition >= maxDuration) return;

    const pitch = yToPitch(y, score.clef, staffY, lineSpacing);

    const existingNoteAtPosition = measure.notes.find(
      n => Math.abs(n.position - snappedPosition) < 0.125
    );

    if (existingNoteAtPosition) {
      return;
    }

    const note = createNote(pitch, currentNoteType, measureIndex, snappedPosition);
    const newScore = addNoteToMeasure(score, note, measureIndex);
    onScoreChange(newScore);
  }, [score, currentNoteType, onScoreChange]);

  const handleCanvasMouseMove = useCallback((opt: any) => {
    if (!opt.pointer) {
      setHoverPosition(null);
      return;
    }

    const canvas = fabricCanvasRef.current;
    if (!canvas) {
      setHoverPosition(null);
      return;
    }

    const { x: rawX, y: rawY } = opt.pointer;
    const zoom = canvas.getZoom();
    const vpt = canvas.viewportTransform;
    const x = (rawX - (vpt ? vpt[4] : 0)) / zoom;
    const y = (rawY - (vpt ? vpt[5] : 0)) / zoom;

    const { lineSpacing, staffStartY } = STAFF_CONFIG;
    const lineIndex = Math.floor((y - staffStartY + 40) / 120);
    const staffY = staffStartY + lineIndex * 120;

    const pitch = yToPitch(y, score.clef, staffY, lineSpacing);
    setHoverPosition({ x: rawX, y: rawY, pitch });
  }, [score.clef]);

  const handleNoteSelected = useCallback((opt: any) => {
    const { target } = opt;
    if (target && target.data && target.data.type === 'note') {
    }
  }, []);

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (!fabricCanvasRef.current) return;

    const activeObject = fabricCanvasRef.current.getActiveObject();
    if (!activeObject || !activeObject.data || activeObject.data.type !== 'note') return;

    if (e.key === 'Delete' || e.key === 'Backspace') {
      const noteId = activeObject.data.noteId;
      fabricCanvasRef.current.remove(activeObject);
      noteObjectsRef.current.delete(noteId);

      const newMeasures = score.measures.map(measure => ({
        ...measure,
        notes: measure.notes.filter(n => n.id !== noteId),
      }));

      onScoreChange({
        ...score,
        measures: newMeasures,
        updatedAt: Date.now() as any,
      });
    }
  }, [score, onScoreChange]);

  useEffect(() => {
    if (!canvasRef.current) return;

    const canvas = new fabric.Canvas(canvasRef.current, {
      width: 1000,
      height: Math.max(600, 200 + Math.ceil(score.measures.length / 5) * 120),
      selection: true,
    });

    fabricCanvasRef.current = canvas;

    canvas.on('mouse:down', handleCanvasClick);
    canvas.on('mouse:move', handleCanvasMouseMove);
    canvas.on('selection:created', handleNoteSelected);

    window.addEventListener('keydown', handleKeyDown);

    renderStaff(canvas);
    renderNotes(canvas, activeNoteId);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      canvas.dispose();
    };
  }, []);

  useEffect(() => {
    if (!fabricCanvasRef.current) return;

    const canvas = fabricCanvasRef.current;
    canvas.clear();
    renderStaff(canvas);
    renderNotes(canvas, activeNoteId);
  }, [score, renderStaff, renderNotes, activeNoteId]);

  return (
    <div className="editor-canvas-wrapper">
      <div style={{ position: 'relative' }}>
        <canvas ref={canvasRef} className="editor-canvas" />
        {hoverPosition && (
          <div
            style={{
              position: 'absolute',
              left: hoverPosition.x + 15,
              top: hoverPosition.y - 25,
              background: 'rgba(0, 0, 0, 0.75)',
              color: 'white',
              padding: '4px 8px',
              borderRadius: '4px',
              fontSize: '11px',
              pointerEvents: 'none',
              zIndex: 1000,
            }}
          >
            {hoverPosition.pitch.step}{hoverPosition.pitch.octave}
            {hoverPosition.pitch.alter ? (hoverPosition.pitch.alter > 0 ? '♯' : '♭') : ''}
          </div>
        )}
        {Array.from(collaborators.values()).map((collab) => (
          collab.cursor && (
            <div
              key={collab.userId}
              style={{
                position: 'absolute',
                pointerEvents: 'none',
                zIndex: 1001,
              }}
            >
              <div
                style={{
                  width: 2,
                  height: 20,
                  background: collab.color,
                }}
              />
              <div
                style={{
                  background: collab.color,
                  color: 'white',
                  fontSize: '10px',
                  padding: '2px 6px',
                  borderRadius: 3,
                  whiteSpace: 'nowrap',
                  marginTop: -1,
                }}
              >
                {collab.userName}
              </div>
            </div>
          )
        ))}
      </div>
    </div>
  );
};
