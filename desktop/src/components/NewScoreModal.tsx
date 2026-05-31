import React, { useState } from 'react';

interface NewScoreModalProps {
  onClose: () => void;
  onCreate: (title: string, timeSig: { beats: number; beatType: number }) => void;
}

export const NewScoreModal: React.FC<NewScoreModalProps> = ({ onClose, onCreate }) => {
  const [title, setTitle] = useState('Untitled Score');
  const [beats, setBeats] = useState(4);
  const [beatType, setBeatType] = useState(4);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onCreate(title.trim() || 'Untitled Score', { beats, beatType });
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h2 className="modal-title">Create New Score</h2>
        <form className="modal-form" onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Title</label>
            <input
              className="form-input"
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              autoFocus
            />
          </div>
          <div className="form-row">
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Beats per measure</label>
              <input
                className="form-input"
                type="number"
                min="1"
                max="16"
                value={beats}
                onChange={e => setBeats(parseInt(e.target.value) || 4)}
              />
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Beat type</label>
              <select
                className="form-input"
                value={beatType}
                onChange={e => setBeatType(parseInt(e.target.value))}
              >
                <option value="2">2 (half note)</option>
                <option value="4">4 (quarter note)</option>
                <option value="8">8 (eighth note)</option>
                <option value="16">16 (sixteenth note)</option>
              </select>
            </div>
          </div>
          <div className="modal-actions">
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Create
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
