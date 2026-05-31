import React, { useState, useEffect, useCallback } from 'react';
import { invoke } from '@tauri-apps/api';
import type { ScoreVersion, Score } from '@score-editor/shared';

interface VersionTimelineProps {
  scoreId: string | null;
  onRestore: (score: Score) => void;
}

export const VersionTimeline: React.FC<VersionTimelineProps> = ({ scoreId, onRestore }) => {
  const [versions, setVersions] = useState<ScoreVersion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [expanded, setExpanded] = useState(true);

  const loadVersions = useCallback(async () => {
    if (!scoreId) {
      setVersions([]);
      return;
    }

    setIsLoading(true);
    try {
      const versionList = await invoke('list_versions', { score_id: scoreId }) as ScoreVersion[];
      setVersions(versionList);
    } catch (error) {
      console.error('Failed to load versions:', error);
    } finally {
      setIsLoading(false);
    }
  }, [scoreId]);

  useEffect(() => {
    loadVersions();
  }, [loadVersions]);

  const handleRestore = async (versionId: string) => {
    if (!confirm('确定要恢复到此版本吗？当前编辑将丢失。')) {
      return;
    }

    try {
      const restoredScore = await invoke('restore_version', { version_id: versionId }) as Score;
      onRestore(restoredScore);
      await loadVersions();
    } catch (error) {
      console.error('Failed to restore version:', error);
      alert('恢复版本失败');
    }
  };

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleString('zh-CN', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (!scoreId) {
    return null;
  }

  return (
    <div className="version-timeline" style={{
      borderTop: '1px solid #e0e0e0',
      background: '#fafafa',
    }}>
      <div
        className="version-timeline-header"
        onClick={() => setExpanded(!expanded)}
        style={{
          padding: '12px 16px',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          userSelect: 'none',
        }}
      >
        <span style={{ fontWeight: 600, fontSize: '13px' }}>
          📜 版本历史 ({versions.length})
        </span>
        <span style={{ fontSize: '12px', color: '#666' }}>
          {expanded ? '▲' : '▼'}
        </span>
      </div>

      {expanded && (
        <div className="version-timeline-list" style={{
          maxHeight: '300px',
          overflowY: 'auto',
          padding: '0 8px 8px',
        }}>
          {isLoading ? (
            <div style={{ padding: '20px', textAlign: 'center', color: '#999', fontSize: '13px' }}>
              加载中...
            </div>
          ) : versions.length === 0 ? (
            <div style={{ padding: '20px', textAlign: 'center', color: '#999', fontSize: '13px' }}>
              暂无版本历史
            </div>
          ) : (
            versions.map((version, index) => (
              <div
                key={version.id}
                className="version-item"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '10px 8px',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  transition: 'background 0.15s',
                }}
                onMouseEnter={(e) => e.currentTarget.style.background = '#f0f0f0'}
                onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                onClick={() => handleRestore(version.id)}
              >
                <div style={{
                  width: '10px',
                  height: '10px',
                  borderRadius: '50%',
                  background: index === 0 ? '#4a90d9' : '#ccc',
                  flexShrink: 0,
                }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{
                    fontSize: '12px',
                    fontWeight: 500,
                    color: '#333',
                  }}>
                    {version.description || `版本 ${versions.length - index}`}
                  </div>
                  <div style={{
                    fontSize: '11px',
                    color: '#888',
                    marginTop: '2px',
                  }}>
                    {formatDate(version.createdAt)}
                  </div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRestore(version.id);
                  }}
                  style={{
                    padding: '4px 10px',
                    fontSize: '11px',
                    background: '#4a90d9',
                    color: 'white',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: 'pointer',
                  }}
                >
                  恢复
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
