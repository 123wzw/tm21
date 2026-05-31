import React from 'react';
import type { ScoreMeta } from '@score-editor/shared';
import { formatDate } from '../utils/scoreUtils';

interface ScoreListProps {
  scores: ScoreMeta[];
  currentScoreId: string | null;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
}

export const ScoreList: React.FC<ScoreListProps> = ({
  scores,
  currentScoreId,
  onSelect,
  onDelete,
}) => {
  if (scores.length === 0) {
    return (
      <div style={{ padding: '24px', textAlign: 'center', color: '#888' }}>
        <div style={{ fontSize: '32px', marginBottom: '8px' }}>📄</div>
        <div style={{ fontSize: '13px' }}>No scores yet</div>
        <div style={{ fontSize: '11px', marginTop: '4px' }}>Create one to get started</div>
      </div>
    );
  }

  return (
    <>
      {scores.map(score => (
        <div
          key={score.id}
          className={`score-list-item ${currentScoreId === score.id ? 'active' : ''}`}
          onClick={() => onSelect(score.id)}
        >
          <div className="score-list-title">{score.title}</div>
          <div className="score-list-date">
            Updated {formatDate(score.updatedAt as any)}
          </div>
          <div className="score-list-actions">
            <button
              className="btn btn-icon"
              style={{ padding: '4px 8px', fontSize: '11px' }}
              onClick={(e) => {
                e.stopPropagation();
                onDelete(score.id);
              }}
            >
              🗑️
            </button>
            {score.lastSyncedAt && (
              <span style={{ fontSize: '10px', color: '#68d391', alignSelf: 'center' }}>
                ☁️ Synced
              </span>
            )}
          </div>
        </div>
      ))}
    </>
  );
};
