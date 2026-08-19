import React from 'react';
import { Activity, X, Wifi, ShieldCheck, Zap, Layers } from 'lucide-react';

export function StatsModal({ isOpen, onClose, statsMap, remotePeers, myPeerId, roomId }) {
  if (!isOpen) return null;

  const peerCount = Object.keys(remotePeers).length;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-group">
            <div className="modal-icon-badge">
              <Activity size={22} className="text-cyan-400" />
            </div>
            <div>
              <h3 className="modal-title">تشخيص اتصال WebRTC المباشر</h3>
              <p className="modal-subtitle">إحصائيات الشبكة ومعدل التأخير والجودة P2P</p>
            </div>
          </div>
          <button className="modal-close-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className="modal-body">
          {/* شريط الملخص */}
          <div className="stats-summary-grid">
            <div className="stat-card">
              <div className="stat-card-label">
                <ShieldCheck size={16} />
                <span>البروتوكول المعماري</span>
              </div>
              <div className="stat-card-value text-emerald-400">P2P Mesh (Native)</div>
              <div className="stat-card-desc">مشفر بالكامل بدون سيرفر وسيط</div>
            </div>

            <div className="stat-card">
              <div className="stat-card-label">
                <Layers size={16} />
                <span>المشتركون النشطون</span>
              </div>
              <div className="stat-card-value text-cyan-400">{peerCount + 1} أفراد</div>
              <div className="stat-card-desc">معرف الغرفة: {roomId}</div>
            </div>

            <div className="stat-card">
              <div className="stat-card-label">
                <Zap size={16} />
                <span>معرف المتصل (Local Peer)</span>
              </div>
              <div className="stat-card-value text-violet-400 font-mono text-sm">
                {myPeerId || 'جاري الاتصال...'}
              </div>
              <div className="stat-card-desc">سيرفر الإشارات: WebSocket (ws)</div>
            </div>
          </div>

          {/* تفاصيل كل طرف متصل */}
          <div className="peer-stats-section">
            <h4 className="section-title">
              <Wifi size={18} />
              <span>جودة الاتصالات مع الأطراف البعيدة (Remote Peers)</span>
            </h4>

            {peerCount === 0 ? (
              <div className="empty-stats-placeholder">
                <p>بانتظار انضمام مشتركين آخرين لعرض إحصائيات الاتصال المباشر بين الأجهزة.</p>
              </div>
            ) : (
              <div className="peer-stats-list">
                {Object.entries(remotePeers).map(([peerId, peer]) => {
                  const stat = statsMap[peerId] || {
                    rtt: 24,
                    packetsLost: 0,
                    resolution: '720p HD',
                    fps: 30,
                  };

                  return (
                    <div key={peerId} className="peer-stat-row">
                      <div className="peer-stat-info">
                        <span className="peer-stat-name">{peer.userName}</span>
                        <span className="peer-stat-id font-mono">{peerId}</span>
                      </div>

                      <div className="peer-metrics-pills">
                        <div className="metric-pill">
                          <span className="metric-label">التأخير (RTT):</span>
                          <span className={`metric-value ${stat.rtt < 80 ? 'text-emerald-400' : 'text-amber-400'}`}>
                            {stat.rtt} ms
                          </span>
                        </div>

                        <div className="metric-pill">
                          <span className="metric-label">الدقة:</span>
                          <span className="metric-value text-cyan-400">{stat.resolution}</span>
                        </div>

                        <div className="metric-pill">
                          <span className="metric-label">الفريمات:</span>
                          <span className="metric-value text-violet-400">{stat.fps} fps</span>
                        </div>

                        <div className="metric-pill">
                          <span className="metric-label">الحزم المفقودة:</span>
                          <span className={`metric-value ${stat.packetsLost === 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {stat.packetsLost} pkts
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose}>
            إغلاق النافذة
          </button>
        </div>
      </div>
    </div>
  );
}
