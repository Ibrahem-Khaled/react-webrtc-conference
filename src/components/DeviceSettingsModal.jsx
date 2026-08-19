import React from 'react';
import { Settings, Mic, Video, X } from 'lucide-react';

export function DeviceSettingsModal({
  isOpen,
  onClose,
  devices,
  selectedAudioDevice,
  selectedVideoDevice,
  onDeviceChange,
}) {
  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-card-sm" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-group">
            <div className="modal-icon-badge">
              <Settings size={22} className="text-violet-400" />
            </div>
            <div>
              <h3 className="modal-title">إعدادات الكاميرا والمايكروفون</h3>
              <p className="modal-subtitle">اختر أجهزة الإدخال المفضلة لديك</p>
            </div>
          </div>
          <button className="modal-close-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className="modal-body space-y-6">
          {/* اختيار المايكروفون */}
          <div className="form-group">
            <label className="form-label">
              <Mic size={16} className="text-cyan-400" />
              <span>الميكروفون (Audio Input)</span>
            </label>
            <select
              className="select-input"
              value={selectedAudioDevice}
              onChange={(e) => onDeviceChange('audioinput', e.target.value)}
            >
              {devices.audioInputs.length === 0 ? (
                <option value="">الميكروفون الافتراضي</option>
              ) : (
                devices.audioInputs.map((d, index) => (
                  <option key={d.deviceId || index} value={d.deviceId}>
                    {d.label || `الميكروفون ${index + 1}`}
                  </option>
                ))
              )}
            </select>
          </div>

          {/* اختيار الكاميرا */}
          <div className="form-group">
            <label className="form-label">
              <Video size={16} className="text-violet-400" />
              <span>الكاميرا (Video Input)</span>
            </label>
            <select
              className="select-input"
              value={selectedVideoDevice}
              onChange={(e) => onDeviceChange('videoinput', e.target.value)}
            >
              {devices.videoInputs.length === 0 ? (
                <option value="">الكاميرا الافتراضية</option>
              ) : (
                devices.videoInputs.map((d, index) => (
                  <option key={d.deviceId || index} value={d.deviceId}>
                    {d.label || `الكاميرا ${index + 1}`}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn btn-primary w-full" onClick={onClose}>
            حفظ وإغلاق
          </button>
        </div>
      </div>
    </div>
  );
}
