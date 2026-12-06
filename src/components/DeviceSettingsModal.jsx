import React, { useState, useEffect, useRef } from 'react';
import {
  Settings,
  Mic,
  Volume2,
  X,
  Play,
  Square,
  Camera,
  Headphones,
  Check,
} from 'lucide-react';
import { useLanguage } from '../i18n/useLanguage';

export function DeviceSettingsModal({
  isOpen,
  onClose,
  devices = { audioInputs: [], videoInputs: [], audioOutputs: [] },
  selectedAudioDevice,
  selectedVideoDevice,
  selectedAudioOutput = '',
  onDeviceChange,
}) {
  const { t } = useLanguage();
  const [isPlayingTestSound, setIsPlayingTestSound] = useState(false);
  const [micTestLevel, setMicTestLevel] = useState(0);
  const videoPreviewRef = useRef(null);
  const localPreviewStreamRef = useRef(null);
  const audioContextRef = useRef(null);
  const animFrameRef = useRef(null);

  useEffect(() => {
    if (!isOpen) {
      if (localPreviewStreamRef.current) {
        localPreviewStreamRef.current.getTracks().forEach((t) => t.stop());
        localPreviewStreamRef.current = null;
      }
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => {});
        audioContextRef.current = null;
      }
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
      return;
    }

    let isMounted = true;

    async function setupPreview() {
      try {
        const constraints = {
          audio: selectedAudioDevice ? { deviceId: { exact: selectedAudioDevice } } : true,
          video: selectedVideoDevice
            ? { deviceId: { exact: selectedVideoDevice }, width: { ideal: 640 }, height: { ideal: 360 } }
            : { width: { ideal: 640 }, height: { ideal: 360 } },
        };

        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (!isMounted) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        localPreviewStreamRef.current = stream;
        if (videoPreviewRef.current) {
          videoPreviewRef.current.srcObject = stream;
        }

        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx && stream.getAudioTracks().length > 0) {
          const audioCtx = new AudioCtx();
          audioContextRef.current = audioCtx;
          const source = audioCtx.createMediaStreamSource(stream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);

          const dataArray = new Uint8Array(analyser.frequencyBinCount);

          const checkVolume = () => {
            if (!isMounted) return;
            analyser.getByteFrequencyData(dataArray);
            let sum = 0;
            for (let i = 0; i < dataArray.length; i++) {
              sum += dataArray[i];
            }
            const avg = sum / dataArray.length;
            const normalized = Math.min(100, Math.round((avg / 128) * 100));
            setMicTestLevel(normalized);
            animFrameRef.current = requestAnimationFrame(checkVolume);
          };
          checkVolume();
        }
      } catch (err) {
        console.warn('Modal preview stream error:', err);
      }
    }

    setupPreview();

    return () => {
      isMounted = false;
      if (localPreviewStreamRef.current) {
        localPreviewStreamRef.current.getTracks().forEach((t) => t.stop());
        localPreviewStreamRef.current = null;
      }
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => {});
        audioContextRef.current = null;
      }
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, [isOpen, selectedAudioDevice, selectedVideoDevice]);

  const handleTestSpeaker = () => {
    if (isPlayingTestSound) return;
    setIsPlayingTestSound(true);

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      if (selectedAudioOutput && typeof ctx.setSinkId === 'function') {
        ctx.setSinkId(selectedAudioOutput).catch(() => {});
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.5);

      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.2);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 1.2);

      setTimeout(() => {
        setIsPlayingTestSound(false);
        ctx.close().catch(() => {});
      }, 1300);
    } catch {
      setIsPlayingTestSound(false);
    }
  };

  if (!isOpen) return null;

  const audioInputs = devices?.audioInputs || [];
  const videoInputs = devices?.videoInputs || [];
  const audioOutputs = devices?.audioOutputs || [];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        className="modal-sheet modal-sheet--devices"
        role="dialog"
        aria-modal="true"
        aria-labelledby="devices-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="modal-head">
          <div>
            <span className="eyebrow">
              <Settings size={13} />
              {t('common.settings')}
            </span>
            <h2 id="devices-title">{t('devices.title')}</h2>
            <p>{t('devices.subtitle')}</p>
          </div>
          <button type="button" className="round-button" onClick={onClose} aria-label={t('common.close')}>
            <X size={18} />
          </button>
        </header>

        <div className="device-layout">
          <div className="device-preview">
            <div className="preview-lens">
              <video
                ref={videoPreviewRef}
                autoPlay
                playsInline
                muted
                className="preview-lens__video is-mirrored"
              />
              <span className="preview-lens__tag">
                <Camera size={12} />
                {t('devices.livePreview')}
              </span>
            </div>

            <div className="mic-meter">
              <div className="mic-meter__head">
                <span>
                  <Mic size={14} />
                  {t('devices.micSensitivity')}
                </span>
                <em>{micTestLevel}%</em>
              </div>
              <div className="mic-meter__track">
                <span style={{ width: `${Math.min(100, micTestLevel * 1.6)}%` }} />
              </div>
            </div>
          </div>

          <div className="device-fields">
            <label className="device-row">
              <span className="device-row__icon">
                <Headphones size={15} />
              </span>
              <span className="device-row__body">
                <span className="device-row__label">{t('devices.microphone')}</span>
                <select
                  value={selectedAudioDevice || ''}
                  onChange={(e) => onDeviceChange && onDeviceChange('audioinput', e.target.value)}
                >
                  {audioInputs.length === 0 ? (
                    <option value="">{t('devices.defaultMic')}</option>
                  ) : (
                    audioInputs.map((d, index) => (
                      <option key={d.deviceId || index} value={d.deviceId}>
                        {d.label || t('common.micNumber', { n: index + 1 })}
                      </option>
                    ))
                  )}
                </select>
              </span>
            </label>

            <label className="device-row">
              <span className="device-row__icon">
                <Camera size={15} />
              </span>
              <span className="device-row__body">
                <span className="device-row__label">{t('devices.camera')}</span>
                <select
                  value={selectedVideoDevice || ''}
                  onChange={(e) => onDeviceChange && onDeviceChange('videoinput', e.target.value)}
                >
                  {videoInputs.length === 0 ? (
                    <option value="">{t('devices.defaultCamera')}</option>
                  ) : (
                    videoInputs.map((d, index) => (
                      <option key={d.deviceId || index} value={d.deviceId}>
                        {d.label || t('common.cameraNumber', { n: index + 1 })}
                      </option>
                    ))
                  )}
                </select>
              </span>
            </label>

            <div className="device-row">
              <span className="device-row__icon">
                <Volume2 size={15} />
              </span>
              <div className="device-row__body">
                <div className="device-row__head">
                  <span className="device-row__label">{t('common.speakers')}</span>
                  <button
                    type="button"
                    className="device-row__test"
                    onClick={handleTestSpeaker}
                    disabled={isPlayingTestSound}
                  >
                    {isPlayingTestSound ? <Square size={11} /> : <Play size={11} />}
                    {isPlayingTestSound ? t('devices.playing') : t('devices.testSound')}
                  </button>
                </div>
                <select
                  value={selectedAudioOutput || ''}
                  onChange={(e) => onDeviceChange && onDeviceChange('audiooutput', e.target.value)}
                >
                  {audioOutputs.length === 0 ? (
                    <option value="">{t('devices.defaultSpeaker')}</option>
                  ) : (
                    audioOutputs.map((d, index) => (
                      <option key={d.deviceId || index} value={d.deviceId}>
                        {d.label || t('common.speakerNumber', { n: index + 1 })}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>
          </div>
        </div>

        <footer className="modal-foot">
          <span>{t('devices.applyNote')}</span>
          <button type="button" className="join-submit join-submit--small" onClick={onClose}>
            <span>{t('common.done')}</span>
            <span className="join-submit__icon">
              <Check size={16} />
            </span>
          </button>
        </footer>
      </section>
    </div>
  );
}
