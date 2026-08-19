import React, { useRef, useEffect, useState, useCallback } from 'react';
import { WhiteboardToolbar } from './WhiteboardToolbar';
import { useWhiteboard } from '../../hooks/useWhiteboard';
import { VideoTile } from '../VideoTile';
import { Users, X } from 'lucide-react';

export function Whiteboard({
  isOpen,
  onClose,
  layoutMode = 'stage', // 'stage' | 'split'
  onToggleLayoutMode,
  localStream,
  userName,
  isAudioMuted,
  isVideoOff,
  isScreenSharing,
  audioLevel,
  remotePeers,
  statsMap,
  isDarkTheme,
  registerWhiteboardListener,
  sendWhiteboardDraw,
  sendWhiteboardClear,
  sendWhiteboardCursor,
  sendWhiteboardSyncRequest,
  sendWhiteboardSyncResponse,
}) {
  const canvasRef = useRef(null);
  const laserCanvasRef = useRef(null);
  const containerRef = useRef(null);

  // حالة النص المنبثق عند النقر بأداة النص
  const [textInputPos, setTextInputPos] = useState(null); // { nx, ny, px, py }
  const [currentTextValue, setCurrentTextValue] = useState('');
  const textInputRef = useRef(null);

  // إظهار/إخفاء شريط الفيديوهات المصغر في العرض الكامل
  const [showVideoRibbon, setShowVideoRibbon] = useState(true);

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

  // حساب أبعاد الكانفاس الفعلية
  const [canvasDimensions, setCanvasDimensions] = useState({ width: 1200, height: 700 });

  // مراقبة حجم الحاوية وتحديث حجم الكانفاس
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

    // رأس السهم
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
    const isDark = canvasBgTheme === 'dark' || (canvasBgTheme === 'auto' && isDarkTheme);

    // لون الخلفية
    ctx.fillStyle = isDark ? '#090d18' : '#f8fafc';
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
  }, [gridPattern, canvasBgTheme, isDarkTheme]);

  /**
   * إعادة رسم اللوحة الرئيسية (Main Canvas Render Loop)
   */
  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    const { width, height } = canvasDimensions;

    // ضبط دقة الشاشة العالية (Retina / HiDPI support)
    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    // رسم الخلفية والشبكة
    drawBackgroundGrid(ctx, width, height);

    // تجميع العناصر المراد رسمها
    const allElements = [...elements];
    if (currentElementRef.current) {
      allElements.push(currentElementRef.current);
    }

    // رسم كل عنصر
    allElements.forEach((el) => {
      if (!el) return;

      if (el.type === 'pen' || el.type === 'highlighter' || el.type === 'eraser') {
        if (!el.points || el.points.length === 0) return;

        ctx.save();
        ctx.beginPath();

        if (el.type === 'highlighter') {
          ctx.globalAlpha = el.opacity || 0.35;
          ctx.strokeStyle = el.color;
          ctx.lineWidth = el.width;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
        } else if (el.type === 'eraser') {
          const isDark = canvasBgTheme === 'dark' || (canvasBgTheme === 'auto' && isDarkTheme);
          ctx.strokeStyle = isDark ? '#090d18' : '#f8fafc';
          ctx.lineWidth = el.width;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
        } else {
          ctx.strokeStyle = el.color;
          ctx.lineWidth = el.width;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
        }

        const p0 = el.points[0];
        ctx.moveTo(p0.x * width, p0.y * height);

        if (el.points.length === 1) {
          ctx.lineTo(p0.x * width + 0.1, p0.y * height + 0.1);
        } else {
          // تنعيم المنحنيات بطريقة Quadratic Bezier Curve interpolation
          for (let i = 1; i < el.points.length - 1; i++) {
            const p1 = el.points[i];
            const p2 = el.points[i + 1];
            const midX = ((p1.x + p2.x) / 2) * width;
            const midY = ((p1.y + p2.y) / 2) * height;
            ctx.quadraticCurveTo(p1.x * width, p1.y * height, midX, midY);
          }
          const lastPoint = el.points[el.points.length - 1];
          ctx.lineTo(lastPoint.x * width, lastPoint.y * height);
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
        drawArrow(
          ctx,
          el.startX * width,
          el.startY * height,
          el.endX * width,
          el.endY * height,
          el.color,
          el.width
        );
      } else if (el.type === 'rect') {
        ctx.save();
        const rx = Math.min(el.startX, el.endX) * width;
        const ry = Math.min(el.startY, el.endY) * height;
        const rw = Math.abs(el.endX - el.startX) * width;
        const rh = Math.abs(el.endY - el.startY) * height;

        ctx.beginPath();
        ctx.roundRect(rx, ry, rw, rh, 8);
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
        ctx.font = `600 ${el.fontSize || 18}px ${el.fontFamily || 'Cairo, sans-serif'}`;
        ctx.textBaseline = 'top';
        ctx.fillText(el.text, el.x * width, el.y * height);
        ctx.restore();
      }
    });
  }, [canvasDimensions, elements, drawBackgroundGrid, canvasBgTheme, isDarkTheme, currentElementRef]);

  // تشغيل إعادة الرسم عند تغير العناصر أو الحجم
  useEffect(() => {
    renderCanvas();
  }, [renderCanvas]);

  /**
   * حلقة الرسوم المتحركة لمؤشر الليزر والمؤشرات الحية (Laser Pointer 60fps Loop)
   */
  useEffect(() => {
    let animationFrameId;

    const renderLaserLayer = () => {
      const laserCanvas = laserCanvasRef.current;
      if (!laserCanvas) return;

      const ctx = laserCanvas.getContext('2d');
      const { width, height } = canvasDimensions;

      const dpr = window.devicePixelRatio || 1;
      laserCanvas.width = width * dpr;
      laserCanvas.height = height * dpr;
      ctx.scale(dpr, dpr);

      ctx.clearRect(0, 0, width, height);

      const now = Date.now();
      const trails = laserTrailsRef.current;

      // رسم ذيل الليزر المضيء مع التلاشي التدريجي
      trails.forEach((point) => {
        const age = now - point.timestamp;
        if (age < 1500) {
          const progress = age / 1500;
          const alpha = 1 - progress;
          const radius = (1 - progress * 0.5) * 8;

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

      // رسم مؤشرات المشاركين الآخرين (Remote Cursors)
      Object.entries(remoteCursors).forEach(([, cursor]) => {
        if (!cursor) return;
        const cx = cursor.x * width;
        const cy = cursor.y * height;

        ctx.save();

        if (cursor.isLaser) {
          // هالة الليزر النابضة
          ctx.beginPath();
          ctx.arc(cx, cy, 10, 0, Math.PI * 2);
          ctx.fillStyle = '#f43f5e';
          ctx.shadowColor = '#f43f5e';
          ctx.shadowBlur = 12;
          ctx.fill();
        }

        // شارة اسم العضو
        ctx.font = '500 12px Cairo, sans-serif';
        const labelText = cursor.userName || 'مشارك';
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
  }, [canvasDimensions, remoteCursors, laserTrailsRef]);

  /**
   * معالجة أحداث الفأرة / اللمس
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

  /**
   * تأكيد إدخال النص
   */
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
      // تجنب التقاط الاختصارات أثناء الكتابة في حقول النصوص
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
      } else if (e.key.toLowerCase() === 's') {
        setActiveTool('sticky');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo, setActiveTool]);

  const remotePeerEntries = Object.entries(remotePeers);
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
        onExport={() => exportAsImage(canvasRef.current, isDarkTheme)}
        layoutMode={layoutMode}
        onToggleLayoutMode={onToggleLayoutMode}
        onClose={onClose}
      />

      {/* مساحة الكانفاس والطبقات */}
      <div className="whiteboard-canvas-container" ref={containerRef}>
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
              placeholder="اكتب النص واضغط Enter..."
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

        {/* طبقة الملاحظات اللاصقة (Sticky Notes Overlay) */}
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
              <span className="sticky-author">{note.author || 'ملاحظة'}</span>
              <button
                type="button"
                className="sticky-delete-btn"
                onClick={() => deleteElement(note.id)}
                title="حذف الملاحظة"
              >
                <X size={13} />
              </button>
            </div>
            <textarea
              className="sticky-textarea"
              value={note.text}
              onChange={(e) => updateStickyNote(note.id, { text: e.target.value })}
              placeholder="اكتب ملاحظتك..."
            />
          </div>
        ))}
      </div>

      {/* شريط الفيديوهات المصغر العائم عند وضع العرض الكامل */}
      {layoutMode === 'stage' && showVideoRibbon && (
        <div className="whiteboard-floating-video-ribbon">
          <div className="ribbon-header">
            <div className="ribbon-title">
              <Users size={14} className="text-cyan-400" />
              <span>المشاركون ({remotePeerEntries.length + 1})</span>
            </div>
            <button
              className="ribbon-toggle-btn"
              onClick={() => setShowVideoRibbon(false)}
              title="إخفاء شريط الفيديو"
            >
              <X size={13} />
            </button>
          </div>

          <div className="ribbon-tiles-row">
            {/* الفيديو المحلي */}
            <div className="ribbon-tile-item">
              <VideoTile
                stream={localStream}
                userName={userName}
                isLocal={true}
                isAudioMuted={isAudioMuted}
                isVideoOff={isVideoOff}
                isScreenSharing={isScreenSharing}
                audioLevel={audioLevel}
                isCompact={true}
              />
            </div>

            {/* فيديوهات المشتركين الآخرين */}
            {remotePeerEntries.map(([peerId, peer]) => (
              <div key={peerId} className="ribbon-tile-item">
                <VideoTile
                  stream={peer.stream}
                  userName={peer.userName}
                  isLocal={false}
                  isAudioMuted={peer.isAudioMuted}
                  isVideoOff={peer.isVideoOff}
                  isScreenSharing={peer.isScreenSharing}
                  audioLevel={0}
                  stats={statsMap[peerId]}
                  isCompact={true}
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
