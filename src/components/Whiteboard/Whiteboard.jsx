import React, { useRef, useEffect, useState, useCallback } from 'react';
import { WhiteboardToolbar } from './WhiteboardToolbar';
import { useWhiteboard } from '../../hooks/useWhiteboard';
import { VideoTile } from '../VideoTile';
import { useLanguage } from '../../i18n/useLanguage';
import { Users, X, Monitor, ChevronDown, ChevronUp, Sparkles } from 'lucide-react';

export function Whiteboard({
  isOpen,
  onClose,
  layoutMode = 'stage', // 'stage' | 'split'
  onToggleLayoutMode,
  localStream,
  userName = 'أنت',
  isAudioMuted = false,
  isVideoOff = false,
  isScreenSharing = false,
  audioLevel = 0,
  remotePeers = {},
  statsMap = {},
  isDarkTheme = true,
  isHost = false,
  roomConfig = {},
  registerWhiteboardListener,
  sendWhiteboardDraw,
  sendWhiteboardClear,
  sendWhiteboardCursor,
  sendWhiteboardSyncRequest,
  sendWhiteboardSyncResponse,
}) {
  const { t, locale } = useLanguage();
  const canvasRef = useRef(null);
  const laserCanvasRef = useRef(null);
  const containerRef = useRef(null);
  const screenVideoRef = useRef(null);

  // حالة الرسم على مشاركة الشاشة (Screen Annotation Mode)
  const hasActiveShareOnMount = isScreenSharing || Object.values(remotePeers).some((p) => p.isScreenSharing);
  const [isAnnotatingScreen, setIsAnnotatingScreen] = useState(hasActiveShareOnMount);
  const [selectedScreenPeerId, setSelectedScreenPeerId] = useState('auto'); // 'auto' | 'local' | peerId

  // مزامنة وضع الرسم على الشاشة إذا بدأت مشاركة الشاشة والسبورة مفتوحة
  useEffect(() => {
    if (isScreenSharing) {
      setIsAnnotatingScreen(true);
    }
  }, [isScreenSharing]);

  // حالة شريط الكاميرات العائم (Floating PiP Video Deck)
  const [isPiPExpanded, setIsPiPExpanded] = useState(false);

  // حالة النص المنبثق عند النقر بأداة النص
  const [textInputPos, setTextInputPos] = useState(null);
  const [currentTextValue, setCurrentTextValue] = useState('');
  const textInputRef = useRef(null);

  // هوك إدارة السبورة التفاعلية
  const {
    elements,
    activeTool,
    setActiveTool,
    selectedColor,
    setSelectedColor,
    strokeWidth,
    setStrokeWidth,
    isFilled,
    setIsFilled,
    gridPattern,
    setGridPattern,
    canvasBgTheme,
    setCanvasBgTheme,
    remoteCursors,
    laserTrailsRef,
    currentElementRef,
    canUndo,
    canRedo,
    startDrawing,
    drawMove,
    endDrawing,
    addTextElement,
    updateStickyNote,
    deleteElement,
    undo,
    redo,
    clearBoard,
    exportAsImage,
  } = useWhiteboard({
    registerWhiteboardListener,
    sendWhiteboardDraw,
    sendWhiteboardClear,
    sendWhiteboardCursor,
    sendWhiteboardSyncRequest,
    sendWhiteboardSyncResponse,
    userName,
  });

  const [canvasDimensions, setCanvasDimensions] = useState({ width: 1200, height: 700 });
  const remoteCursorsRef = useRef(remoteCursors);
  remoteCursorsRef.current = remoteCursors;

  // مراقبة حجم الحاوية وتحديث الكانفاس
  useEffect(() => {
    if (!containerRef.current) return;

    const updateSize = () => {
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        const width = Math.max(rect.width, 300);
        const height = Math.max(rect.height, 200);
        setCanvasDimensions({ width, height });
      }
    };

    updateSize();
    const resizeObserver = new ResizeObserver(updateSize);
    resizeObserver.observe(containerRef.current);

    return () => resizeObserver.disconnect();
  }, []);

  // التحقق من وجود مشاركة شاشة نشطة (محلية أو عن بُعد)
  const remotePeerEntries = Object.entries(remotePeers);
  const remoteScreenPeer = remotePeerEntries.find(([, p]) => p.isScreenSharing);
  const hasActiveScreenShare = isScreenSharing || !!remoteScreenPeer;

  // تحديد الـ Stream النشط للرسم على الشاشة
  let activeAnnotationStream = null;
  let activeScreenSharerName = '';

  if (isAnnotatingScreen) {
    if (selectedScreenPeerId === 'local' || (selectedScreenPeerId === 'auto' && isScreenSharing)) {
      activeAnnotationStream = localStream;
      activeScreenSharerName = `${userName} (${t('common.you')})`;
    } else if (selectedScreenPeerId !== 'auto' && remotePeers[selectedScreenPeerId]?.stream) {
      activeAnnotationStream = remotePeers[selectedScreenPeerId].stream;
      activeScreenSharerName = remotePeers[selectedScreenPeerId].userName || t('common.participant');
    } else if (remoteScreenPeer) {
      activeAnnotationStream = remoteScreenPeer[1].stream;
      activeScreenSharerName = remoteScreenPeer[1].userName || t('common.participant');
    } else if (localStream) {
      activeAnnotationStream = localStream;
      activeScreenSharerName = `${userName} (${t('common.you')})`;
    }
  }

  // ربط الفيديو الخاص بمشاركة الشاشة
  useEffect(() => {
    if (screenVideoRef.current && activeAnnotationStream) {
      screenVideoRef.current.srcObject = activeAnnotationStream;
    }
  }, [activeAnnotationStream, isAnnotatingScreen]);

  const handleToggleScreenAnnotation = () => {
    setIsAnnotatingScreen((prev) => !prev);
  };

  /**
   * تحويل إحداثيات الفأرة من بكسلات الشاشة إلى إحداثيات نسبية (0..1)
   */
  const getNormalizedCoordinates = useCallback((e) => {
    if (!canvasRef.current) return { nx: 0, ny: 0, px: 0, py: 0 };
    const rect = canvasRef.current.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const nx = Math.max(0, Math.min(1, px / rect.width));
    const ny = Math.max(0, Math.min(1, py / rect.height));
    return { nx, ny, px, py };
  }, []);

  /**
   * رسم عنصر سهم توجيهي على الكانفاس
   */
  const drawArrow = (ctx, fromX, fromY, toX, toY, color, width) => {
    const headlen = Math.max(width * 3.5, 12);
    const angle = Math.atan2(toY - fromY, toX - fromX);

    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.moveTo(fromX, fromY);
    ctx.lineTo(toX, toY);
    ctx.stroke();

    ctx.beginPath();
    ctx.fillStyle = color;
    ctx.moveTo(toX, toY);
    ctx.lineTo(
      toX - headlen * Math.cos(angle - Math.PI / 6),
      toY - headlen * Math.sin(angle - Math.PI / 6)
    );
    ctx.lineTo(
      toX - headlen * Math.cos(angle + Math.PI / 6),
      toY - headlen * Math.sin(angle + Math.PI / 6)
    );
    ctx.closePath();
    ctx.fill();
  };

  /**
   * رسم خلفية الشبكة (Grid Pattern)
   */
  const drawBackgroundGrid = useCallback((ctx, width, height) => {
    ctx.save();

    // في وضع الرسم على الشاشة نجعل الخلفية شفافة تماماً
    if (isAnnotatingScreen) {
      ctx.clearRect(0, 0, width, height);
      ctx.restore();
      return;
    }

    const isDark = canvasBgTheme === 'dark' || (canvasBgTheme === 'auto' && isDarkTheme);

    ctx.fillStyle = isDark ? '#0e0d0b' : '#f3eee4';
    ctx.fillRect(0, 0, width, height);

    if (gridPattern === 'blank') {
      ctx.restore();
      return;
    }

    const dotColor = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.08)';
    const lineColor = isDark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(0, 0, 0, 0.05)';
    const spacing = 32;

    if (gridPattern === 'dots') {
      ctx.fillStyle = dotColor;
      for (let x = spacing; x < width; x += spacing) {
        for (let y = spacing; y < height; y += spacing) {
          ctx.beginPath();
          ctx.arc(x, y, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (gridPattern === 'grid') {
      ctx.strokeStyle = lineColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = spacing; x < width; x += spacing) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = spacing; y < height; y += spacing) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();
    }

    ctx.restore();
  }, [gridPattern, canvasBgTheme, isDarkTheme, isAnnotatingScreen]);

  /**
   * إعادة رسم الكانفاس الرئيسي
   */
  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    const { width, height } = canvasDimensions;

    const dpr = window.devicePixelRatio || 1;
    const targetWidth = Math.round(width * dpr);
    const targetHeight = Math.round(height * dpr);
    if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
      canvas.width = targetWidth;
      canvas.height = targetHeight;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    drawBackgroundGrid(ctx, width, height);

    const allElements = [...elements];
    if (currentElementRef.current) {
      allElements.push(currentElementRef.current);
    }

    allElements.forEach((el) => {
      if (!el) return;

      if (el.type === 'pen' || el.type === 'highlighter' || el.type === 'eraser') {
        if (!el.points || el.points.length === 0) return;

        ctx.save();
        ctx.beginPath();

        if (el.type === 'highlighter') {
          ctx.globalAlpha = el.opacity || 0.38;
          ctx.strokeStyle = el.color;
          ctx.lineWidth = el.width * 2;
          ctx.lineCap = 'square';
          ctx.lineJoin = 'miter';
        } else if (el.type === 'eraser') {
          if (isAnnotatingScreen) {
            ctx.globalCompositeOperation = 'destination-out';
            ctx.lineWidth = el.width * 2;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
          } else {
            const isDark = canvasBgTheme === 'dark' || (canvasBgTheme === 'auto' && isDarkTheme);
            ctx.strokeStyle = isDark ? '#0e0d0b' : '#f3eee4';
            ctx.lineWidth = el.width * 2;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
          }
        } else {
          ctx.strokeStyle = el.color;
          ctx.lineWidth = el.width;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
        }

        const p0 = el.points[0];
        ctx.moveTo(p0.x * width, p0.y * height);

        for (let i = 1; i < el.points.length; i++) {
          const pt = el.points[i];
          ctx.lineTo(pt.x * width, pt.y * height);
        }

        ctx.stroke();
        ctx.restore();
      } else if (el.type === 'line') {
        ctx.save();
        ctx.beginPath();
        ctx.strokeStyle = el.color;
        ctx.lineWidth = el.width;
        ctx.lineCap = 'round';
        ctx.moveTo(el.startX * width, el.startY * height);
        ctx.lineTo(el.endX * width, el.endY * height);
        ctx.stroke();
        ctx.restore();
      } else if (el.type === 'arrow') {
        ctx.save();
        drawArrow(
          ctx,
          el.startX * width,
          el.startY * height,
          el.endX * width,
          el.endY * height,
          el.color,
          el.width
        );
        ctx.restore();
      } else if (el.type === 'rect') {
        ctx.save();
        const rx = Math.min(el.startX, el.endX) * width;
        const ry = Math.min(el.startY, el.endY) * height;
        const rw = Math.abs(el.endX - el.startX) * width;
        const rh = Math.abs(el.endY - el.startY) * height;

        ctx.beginPath();
        ctx.rect(rx, ry, rw, rh);
        if (el.isFilled) {
          ctx.fillStyle = el.color + '44';
          ctx.fill();
        }
        ctx.strokeStyle = el.color;
        ctx.lineWidth = el.width;
        ctx.stroke();
        ctx.restore();
      } else if (el.type === 'circle') {
        ctx.save();
        const cx = ((el.startX + el.endX) / 2) * width;
        const cy = ((el.startY + el.endY) / 2) * height;
        const rx = (Math.abs(el.endX - el.startX) / 2) * width;
        const ry = (Math.abs(el.endY - el.startY) / 2) * height;

        ctx.beginPath();
        ctx.ellipse(cx, cy, Math.max(rx, 1), Math.max(ry, 1), 0, 0, Math.PI * 2);
        if (el.isFilled) {
          ctx.fillStyle = el.color + '44';
          ctx.fill();
        }
        ctx.strokeStyle = el.color;
        ctx.lineWidth = el.width;
        ctx.stroke();
        ctx.restore();
      } else if (el.type === 'text') {
        ctx.save();
        ctx.fillStyle = el.color;
        ctx.font = `600 ${el.fontSize || 18}px Alexandria, sans-serif`;
        ctx.textBaseline = 'top';
        ctx.fillText(el.text, el.x * width, el.y * height);
        ctx.restore();
      }
    });
  }, [canvasDimensions, elements, drawBackgroundGrid, canvasBgTheme, isDarkTheme, currentElementRef, isAnnotatingScreen]);

  useEffect(() => {
    renderCanvas();
  }, [renderCanvas]);

  /**
   * مؤشر الليزر الحركي 60fps
   */
  useEffect(() => {
    if (!isOpen) return undefined;
    let animationFrameId;

    const renderLaserLayer = () => {
      const laserCanvas = laserCanvasRef.current;
      if (!laserCanvas) return;

      const ctx = laserCanvas.getContext('2d');
      const { width, height } = canvasDimensions;

      const dpr = window.devicePixelRatio || 1;
      const targetWidth = Math.round(width * dpr);
      const targetHeight = Math.round(height * dpr);
      if (laserCanvas.width !== targetWidth || laserCanvas.height !== targetHeight) {
        laserCanvas.width = targetWidth;
        laserCanvas.height = targetHeight;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      ctx.clearRect(0, 0, width, height);

      const now = Date.now();
      const trails = laserTrailsRef.current;

      trails.forEach((point) => {
        const age = now - point.timestamp;
        if (age < 1400) {
          const progress = age / 1400;
          const alpha = 1 - progress;
          const radius = (1 - progress * 0.5) * 9;

          ctx.save();
          ctx.beginPath();
          ctx.arc(point.x * width, point.y * height, radius, 0, Math.PI * 2);

          const gradient = ctx.createRadialGradient(
            point.x * width,
            point.y * height,
            0,
            point.x * width,
            point.y * height,
            radius * 2
          );
          gradient.addColorStop(0, point.color || '#f43f5e');
          gradient.addColorStop(0.5, point.color ? `${point.color}88` : '#f43f5e88');
          gradient.addColorStop(1, 'transparent');

          ctx.fillStyle = gradient;
          ctx.globalAlpha = alpha;
          ctx.fill();
          ctx.restore();
        }
      });

      Object.entries(remoteCursorsRef.current).forEach(([, cursor]) => {
        if (!cursor) return;
        const cx = cursor.x * width;
        const cy = cursor.y * height;

        ctx.save();

        if (cursor.isLaser) {
          ctx.beginPath();
          ctx.arc(cx, cy, 10, 0, Math.PI * 2);
          ctx.fillStyle = '#f43f5e';
          ctx.shadowColor = '#f43f5e';
          ctx.shadowBlur = 14;
          ctx.fill();
        }

        ctx.font = '500 11px Alexandria, sans-serif';
        const labelText = cursor.userName || t('common.participant');
        const textMetrics = ctx.measureText(labelText);
        const paddingX = 8;
        const pillWidth = textMetrics.width + paddingX * 2;
        const pillHeight = 22;

        ctx.fillStyle = cursor.color || '#06b6d4';
        ctx.beginPath();
        ctx.roundRect(cx + 12, cy + 8, pillWidth, pillHeight, 6);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.fillText(labelText, cx + 12 + paddingX, cy + 8 + 15);

        ctx.restore();
      });

      animationFrameId = requestAnimationFrame(renderLaserLayer);
    };

    animationFrameId = requestAnimationFrame(renderLaserLayer);

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [isOpen, canvasDimensions, laserTrailsRef, t]);

  /**
   * معالجة أحداث الرسم
   */
  const handlePointerDown = (e) => {
    const { nx, ny, px, py } = getNormalizedCoordinates(e);

    if (activeTool === 'text') {
      setTextInputPos({ nx, ny, px, py });
      setCurrentTextValue('');
      setTimeout(() => textInputRef.current?.focus(), 50);
      return;
    }

    startDrawing(nx, ny);
    renderCanvas();
  };

  const handlePointerMove = (e) => {
    const { nx, ny } = getNormalizedCoordinates(e);
    drawMove(nx, ny);
    renderCanvas();
  };

  const handlePointerUp = () => {
    endDrawing();
    renderCanvas();
  };

  const handleTextSubmit = (e) => {
    e?.preventDefault();
    if (textInputPos && currentTextValue.trim()) {
      addTextElement(textInputPos.nx, textInputPos.ny, currentTextValue.trim());
    }
    setTextInputPos(null);
    setCurrentTextValue('');
  };

  /**
   * اختصارات لوحة المفاتيح
   */
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if (e.key === 'Escape') {
        setTextInputPos(null);
      } else if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      } else if (e.key.toLowerCase() === 'p') {
        setActiveTool('pen');
      } else if (e.key.toLowerCase() === 'e') {
        setActiveTool('eraser');
      } else if (e.key.toLowerCase() === 'h') {
        setActiveTool('highlighter');
      } else if (e.key.toLowerCase() === 'l') {
        setActiveTool('laser');
      } else if (e.key.toLowerCase() === 't') {
        setActiveTool('text');
      } else if (e.key.toLowerCase() === 'n') {
        setActiveTool('sticky');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo, setActiveTool]);

  const stickyNotes = elements.filter((el) => el.type === 'stickyNote');

  if (!isOpen) return null;

  return (
    <div className={`whiteboard-stage-wrapper ${layoutMode === 'split' ? 'split-mode' : 'stage-mode'}`}>
      {/* شريط الأدوات العلوي العائم */}
      <WhiteboardToolbar
        activeTool={activeTool}
        setActiveTool={setActiveTool}
        selectedColor={selectedColor}
        setSelectedColor={setSelectedColor}
        strokeWidth={strokeWidth}
        setStrokeWidth={setStrokeWidth}
        isFilled={isFilled}
        setIsFilled={setIsFilled}
        gridPattern={gridPattern}
        setGridPattern={setGridPattern}
        canvasBgTheme={canvasBgTheme}
        setCanvasBgTheme={setCanvasBgTheme}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={undo}
        onRedo={redo}
        onClear={clearBoard}
        onExport={() => {
          const isBoardDark =
            canvasBgTheme === 'dark' || (canvasBgTheme === 'auto' && isDarkTheme);
          exportAsImage(canvasRef.current, isBoardDark, locale);
        }}
        layoutMode={layoutMode}
        onToggleLayoutMode={onToggleLayoutMode}
        onClose={onClose}
        isAnnotatingScreen={isAnnotatingScreen}
        onToggleScreenAnnotation={handleToggleScreenAnnotation}
        hasActiveScreenShare={hasActiveScreenShare}
      />

      {/* شارة وضع الرسم على الشاشة التفاعلي (Screen Annotation HUD) */}
      {isAnnotatingScreen && (
        <div className="screen-annotation-hud-bar">
          <div className="hud-pulse-dot" />
          <div className="flex items-center gap-2">
            <Monitor size={14} className="text-amber-400" />
            <span className="text-xs font-bold text-primary">
              {t('whiteboard.annotating', { name: activeScreenSharerName })}
            </span>

            {/* محدد مصدر الشاشة إذا توفرت مصادر متعددة */}
            {remotePeerEntries.length > 0 && (
              <select
                className="hud-source-select"
                value={selectedScreenPeerId}
                onChange={(e) => setSelectedScreenPeerId(e.target.value)}
              >
                <option value="auto">{t('whiteboard.sourceAuto')}</option>
                <option value="local">{t('whiteboard.sourceLocal')}</option>
                {remotePeerEntries.map(([peerId, peer]) => (
                  <option key={peerId} value={peerId}>
                    {peer.userName || t('common.participant')} {peer.isScreenSharing ? '· screen' : ''}
                  </option>
                ))}
              </select>
            )}
          </div>
          <button
            type="button"
            className="hud-exit-btn"
            onClick={() => setIsAnnotatingScreen(false)}
            title={t('whiteboard.endAnnotation')}
          >
            <X size={13} />
            <span>{t('whiteboard.endAnnotation')}</span>
          </button>
        </div>
      )}

      {/* شريط المشاركين العائم المطور (Top Presence Bar) */}
      <div className="whiteboard-presence-deck">
        <div className="presence-avatars-cluster">
          {/* المستخدم المحلي */}
          <div
            className={`presence-avatar-pill ${!isAudioMuted && audioLevel > 15 ? 'is-speaking' : ''}`}
            title={`${userName} (${t('common.you')})`}
          >
            <span>{userName ? userName.charAt(0).toUpperCase() : 'U'}</span>
          </div>

          {/* المشاركون عن بُعد */}
          {remotePeerEntries.slice(0, 4).map(([peerId, peer]) => (
            <div
              key={peerId}
              className={`presence-avatar-pill ${!peer.isAudioMuted ? 'is-speaking' : ''}`}
              title={peer.userName || t('common.participant')}
            >
              <span>{(peer.userName || 'P').charAt(0).toUpperCase()}</span>
            </div>
          ))}

          {remotePeerEntries.length > 4 && (
            <div className="presence-avatar-pill overflow-pill">
              <span>+{remotePeerEntries.length - 4}</span>
            </div>
          )}
        </div>

        {/* زر فتح وإغلاق شريط الكاميرات المصغر PiP */}
        <button
          type="button"
          className={`presence-pip-toggle-btn ${isPiPExpanded ? 'active' : ''}`}
          onClick={() => setIsPiPExpanded((prev) => !prev)}
          title={isPiPExpanded ? t('common.close') : t('whiteboard.cameras', { count: remotePeerEntries.length + 1 })}
        >
          <Users size={13} />
          <span>{t('whiteboard.cameras', { count: remotePeerEntries.length + 1 })}</span>
          {isPiPExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
        </button>
      </div>

      {/* لوحة الكاميرات المصغرة العائمة (Floating PiP Video Deck) */}
      {isPiPExpanded && (
        <div className="whiteboard-floating-pip-container">
          <div className="pip-header">
            <div className="flex items-center gap-2">
              <Sparkles size={13} className="text-cyan-400" />
              <span className="text-xs font-bold text-primary">{t('whiteboard.participants')}</span>
            </div>
            <button
              type="button"
              className="pip-close-btn"
              onClick={() => setIsPiPExpanded(false)}
              title={t('common.close')}
            >
              <X size={13} />
            </button>
          </div>

          <div className="pip-video-grid">
            {/* فيديو المستخدم المحلي (يُخفى للموظف في وضع التركيز) */}
            {(isHost || !roomConfig?.isSupervised || !roomConfig?.employeeFocusView) && (
              <div className="pip-video-slot">
                <VideoTile
                  stream={localStream}
                  userName={userName}
                  isLocal={true}
                  isAudioMuted={isAudioMuted}
                  isVideoOff={isVideoOff}
                  isScreenSharing={isScreenSharing}
                  audioLevel={audioLevel}
                  isHostTile={isHost}
                />
              </div>
            )}

            {/* فيديوهات المشاركين الآخرين (أو المشرف فقط في وضع التركيز) */}
            {remotePeerEntries
              .filter(([, peer]) =>
                isHost || !roomConfig?.isSupervised || !roomConfig?.employeeFocusView ? true : Boolean(peer.isHost)
              )
              .map(([peerId, peer]) => (
                <div key={peerId} className="pip-video-slot">
                  <VideoTile
                    stream={peer.stream}
                    userName={peer.userName}
                    isLocal={false}
                    isAudioMuted={peer.isAudioMuted}
                    isVideoOff={peer.isVideoOff}
                    isScreenSharing={peer.isScreenSharing}
                    audioLevel={0}
                    stats={statsMap[peerId]}
                    isHostTile={Boolean(peer.isHost)}
                  />
                </div>
              ))}
          </div>
        </div>
      )}

      {/* مساحة الكانفاس والطبقات */}
      <div className="whiteboard-canvas-container" ref={containerRef}>
        {/* طبقة الفيديو الخلفية عند الرسم على مشاركة الشاشة */}
        {isAnnotatingScreen && (
          <div className="screen-annotation-video-layer">
            <video
              ref={screenVideoRef}
              autoPlay
              playsInline
              muted
              className="screen-annotation-video-element"
            />
          </div>
        )}

        {/* كانفاس الرسم الأساسي */}
        <canvas
          ref={canvasRef}
          className="whiteboard-main-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        />

        {/* كانفاس المؤشر الليزري والمؤشرات الحية */}
        <canvas
          ref={laserCanvasRef}
          className="whiteboard-laser-canvas"
          style={{ pointerEvents: 'none' }}
        />

        {/* طبقة إدخال النص المنبثقة */}
        {textInputPos && (
          <div
            className="whiteboard-text-input-overlay"
            style={{
              left: `${textInputPos.px}px`,
              top: `${textInputPos.py}px`,
            }}
          >
            <input
              ref={textInputRef}
              type="text"
              className="whiteboard-floating-input"
              style={{
                color: selectedColor,
                fontSize: `${strokeWidth * 6 + 12}px`,
              }}
              placeholder={t('whiteboard.textPlaceholder')}
              value={currentTextValue}
              onChange={(e) => setCurrentTextValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleTextSubmit();
                if (e.key === 'Escape') setTextInputPos(null);
              }}
              onBlur={handleTextSubmit}
            />
          </div>
        )}

        {/* طبقة الملاحظات اللاصقة (Sticky Notes) */}
        {stickyNotes.map((note) => (
          <div
            key={note.id}
            className="whiteboard-sticky-note"
            style={{
              left: `${note.x * 100}%`,
              top: `${note.y * 100}%`,
              backgroundColor: note.color || '#fef08a',
            }}
          >
            <div className="sticky-header">
              <span className="sticky-author">{note.author || t('whiteboard.noteAuthor')}</span>
              <button
                type="button"
                className="sticky-delete-btn"
                onClick={() => deleteElement(note.id)}
                title={t('common.close')}
              >
                <X size={13} />
              </button>
            </div>
            <textarea
              className="sticky-textarea"
              value={note.text}
              onChange={(e) => updateStickyNote(note.id, { text: e.target.value })}
              placeholder={t('whiteboard.notePlaceholder')}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
