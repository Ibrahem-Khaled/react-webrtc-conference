import React from 'react';
import { Activity, X, ShieldCheck, Radio } from 'lucide-react';
import { useLanguage } from '../i18n/useLanguage';

export function StatsModal({ isOpen, onClose, statsMap, remotePeers, myPeerId, roomId }) {
  const { t } = useLanguage();
  if (!isOpen) return null;

  const peerCount = Object.keys(remotePeers).length;
  const peerEntries = Object.entries(remotePeers);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        className="modal-sheet modal-sheet--stats"
        role="dialog"
        aria-modal="true"
        aria-labelledby="stats-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="modal-head">
          <div>
            <span className="eyebrow">
              <Activity size={13} />
              {t('stats.eyebrow')}
            </span>
            <h2 id="stats-title">{t('stats.title')}</h2>
            <p>{t('stats.subtitle')}</p>
          </div>
          <button type="button" className="round-button" onClick={onClose} aria-label={t('common.close')}>
            <X size={18} />
          </button>
        </header>

        <div className="stats-overview">
          <div className="stat-block">
            <span>{t('stats.room')}</span>
            <strong className="is-mono">{roomId || '—'}</strong>
            <small>{t('stats.sessionId')}</small>
          </div>
          <div className="stat-block">
            <span>{t('stats.mode')}</span>
            <strong>
              <ShieldCheck size={16} />
              P2P Mesh
            </strong>
            <small>{t('stats.directEncrypted')}</small>
          </div>
          <div className="stat-block">
            <span>{t('stats.people')}</span>
            <strong>{peerCount + 1}</strong>
            <small>{t('stats.remoteConnections', { count: peerCount })}</small>
          </div>
        </div>

        <div className="stats-peer-id">
          <Radio size={14} />
          <span>{t('stats.localPeerId')}</span>
          <code>{myPeerId || t('stats.connecting')}</code>
        </div>

        <div className="modal-section-head">
          <h3>{t('stats.participants')}</h3>
          <span>{peerCount}</span>
        </div>

        {peerCount === 0 ? (
          <div className="modal-empty">
            <p>{t('stats.empty')}</p>
          </div>
        ) : (
          <div className="peer-list">
            {peerEntries.map(([peerId, peer]) => {
              const stat = statsMap[peerId] || {};
              return (
                <div key={peerId} className="peer-row">
                  <div className="peer-row__head">
                    <strong>{peer.userName || t('common.participant')}</strong>
                    <code>{peerId}</code>
                  </div>
                  <div className="peer-row__metrics">
                    <div>
                      <span>{t('stats.latency')}</span>
                      <strong className={stat.rtt != null && stat.rtt > 120 ? 'is-warn' : ''}>
                        {stat.rtt != null ? `${stat.rtt} ms` : '—'}
                      </strong>
                    </div>
                    <div>
                      <span>{t('stats.resolution')}</span>
                      <strong>{stat.resolution || '—'}</strong>
                    </div>
                    <div>
                      <span>{t('stats.fps')}</span>
                      <strong>{stat.fps != null ? `${stat.fps} fps` : '—'}</strong>
                    </div>
                    <div>
                      <span>{t('stats.packetsLost')}</span>
                      <strong className={stat.packetsLost > 0 ? 'is-warn' : ''}>
                        {stat.packetsLost != null ? stat.packetsLost : '—'}
                      </strong>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <footer className="modal-foot">
          <span>{t('stats.note')}</span>
          <button type="button" className="text-button" onClick={onClose}>
            {t('common.close')}
          </button>
        </footer>
      </section>
    </div>
  );
}
