import React from 'react';
import type { NoteType } from '@score-editor/shared';

interface ToolbarProps {
  currentNoteType: NoteType;
  onNoteTypeChange: (type: NoteType) => void;
  onExportMusicXML: () => void;
  onExportPDF: () => void;
  isSaving: boolean;
}

const noteTypes: { type: NoteType; icon: string; label: string }[] = [
  { type: 'whole', icon: '𝅝', label: 'Whole' },
  { type: 'half', icon: '𝅗𝅥', label: 'Half' },
  { type: 'quarter', icon: '♩', label: 'Quarter' },
  { type: 'eighth', icon: '♪', label: 'Eighth' },
  { type: 'sixteenth', icon: '𝅘𝅥𝅯', label: '16th' },
];

export const Toolbar: React.FC<ToolbarProps> = ({
  currentNoteType,
  onNoteTypeChange,
  onExportMusicXML,
  onExportPDF,
  isSaving,
}) => {
  return (
    <div className="toolbar">
      <div className="toolbar-group">
        <span style={{ fontSize: '12px', color: '#666', marginRight: '8px' }}>Note:</span>
        {noteTypes.map(({ type, icon, label }) => (
          <button
            key={type}
            className={`btn note-tool ${currentNoteType === type ? 'btn-active' : ''}`}
            onClick={() => onNoteTypeChange(type)}
            title={label}
          >
            <span className="note-tool-icon">{icon}</span>
            <span className="note-tool-label">{label}</span>
          </button>
        ))}
      </div>

      <div className="toolbar-group">
        <button className="btn btn-icon" title="Add measure">
          ➕ Measure
        </button>
        <button className="btn btn-icon" title="Delete selected">
          🗑️ Delete
        </button>
      </div>

      <div className="toolbar-group">
        <button className="btn" onClick={onExportMusicXML}>
          📤 Export MusicXML
        </button>
        <button className="btn" onClick={onExportPDF}>
          📄 Export PDF
        </button>
      </div>

      <div className="toolbar-group">
        {isSaving && (
          <span style={{ fontSize: '12px', color: '#4a6cf7' }}>
            💾 Saving...
          </span>
        )}
      </div>
    </div>
  );
};
