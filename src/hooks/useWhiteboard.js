import { useState, useRef, useEffect, useCallback } from 'react';

/**
 * دالة مساعدة لتوليد معرف فريد للعنصر
 */
function generateId() {
  return 'el_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36);
}

/**
 * الألوان الافتراضية المتاحة للوحة
 */
export const WHITEBOARD_COLORS = [
  '#000000', // أسود
  '#ffffff', // أبيض
  '#ef4444', // أحمر
  '#f97316', // برتقالي
  '#eab308', // أصفر
  '#10b981', // زمردي أخضر
  '#06b6d4', // سماوي نيون
  '#3b82f6', // أزرق
  '#8b5cf6', // بنفسجي
  '#ec4899', // وردي
];

/**
 * خيارات سماكة الخط
 */
export const STROKE_WIDTHS = [
  { label: 'رفيع', value: 2 },
  { label: 'متوسط', value: 4 },
  { label: 'عريض', value: 8 },
  { label: 'سميك جداً', value: 16 },
];

export function useWhiteboard({
  registerWhiteboardListener,
  sendWhiteboardDraw,
  sendWhiteboardClear,
  sendWhiteboardCursor,
  sendWhiteboardSyncRequest,
  sendWhiteboardSyncResponse,
  userName = 'Guest',
}) {
  const [elements, setElements] = useState([]);
  const [redoStack, setRedoStack] = useState([]);
  const [activeTool, setActiveTool] = useState('pen'); // 'pen' | 'highlighter' | 'eraser' | 'line' | 'arrow' | 'rect' | 'circle' | 'text' | 'laser' | 'sticky'
  const [selectedColor, setSelectedColor] = useState('#ff633e');
  const [strokeWidth, setStrokeWidth] = useState(4);
  const [isFilled, setIsFilled] = useState(false);
  const [gridPattern, setGridPattern] = useState('dots'); // 'dots' | 'grid' | 'blank'
  const [canvasBgTheme, setCanvasBgTheme] = useState('auto'); // 'auto' | 'dark' | 'light'

  // مراجع للرسم الحي
  const currentElementRef = useRef(null);
  const isDrawingRef = useRef(false);
  const elementsRef = useRef(elements);
  elementsRef.current = elements;

  // مؤشرات الليزر الحية للمشتركين
  const [remoteCursors, setRemoteCursors] = useState({});
  const laserTrailsRef = useRef([]); // { x, y, timestamp, color, userName, peerId }
  const lastCursorSentAtRef = useRef(0);
  const lastCursorDrawingRef = useRef(false);
  const stickyBroadcastTimersRef = useRef(new Map());

  useEffect(() => {
    const timers = stickyBroadcastTimersRef.current;
    return () => {
      timers.forEach((timerId) => clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  /**
   * إرسال حركة مؤشر الفأرة / الليزر (مع Throttling لتفادي إغراق الشبكة)
   */
  const broadcastCursor = useCallback((nx, ny, isDrawing) => {
    if (!sendWhiteboardCursor) return;

    const now = performance.now();
    const drawingStateChanged = lastCursorDrawingRef.current !== isDrawing;
    if (!drawingStateChanged && now - lastCursorSentAtRef.current < 33) {
      return;
    }

    lastCursorSentAtRef.current = now;
    lastCursorDrawingRef.current = isDrawing;
    sendWhiteboardCursor({
      x: nx,
      y: ny,
      userName,
      tool: activeTool,
      isLaser: activeTool === 'laser',
      isDrawing,
      color: selectedColor,
    });
  }, [sendWhiteboardCursor, userName, activeTool, selectedColor]);

  /**
   * الاستماع لأحداث السبورة من الأطراف الأخرى
   */
  useEffect(() => {
    if (!registerWhiteboardListener) return;

    const unregister = registerWhiteboardListener(({ type, payload }) => {
      switch (type) {
        case 'WHITEBOARD_DRAW': {
          const { action } = payload;
          if (!action) return;

          if (action.type === 'ADD_ELEMENT') {
            setElements((prev) => [...prev, action.element]);
          } else if (action.type === 'SET_ELEMENTS') {
            setElements(action.elements || []);
          } else if (action.type === 'UPDATE_STICKY') {
            setElements((prev) =>
              prev.map((el) => (el.id === action.element.id ? action.element : el))
            );
          } else if (action.type === 'DELETE_ELEMENT') {
            setElements((prev) => prev.filter((el) => el.id !== action.elementId));
          }
          break;
        }

        case 'WHITEBOARD_CLEAR': {
          setElements([]);
          setRedoStack([]);
          break;
        }

        case 'WHITEBOARD_CURSOR': {
          const { cursor, fromPeerId } = payload;
          if (!cursor) return;

          setRemoteCursors((prev) => ({
            ...prev,
            [fromPeerId]: {
              ...cursor,
              peerId: fromPeerId,
              timestamp: Date.now(),
            },
          }));

          if (cursor.isLaser) {
            laserTrailsRef.current.push({
              x: cursor.x,
              y: cursor.y,
              color: cursor.color || '#f43f5e',
              userName: cursor.userName || 'Presenter',
              peerId: fromPeerId,
              timestamp: Date.now(),
            });
          }
          break;
        }

        case 'WHITEBOARD_SYNC_REQUEST': {
          const { requesterPeerId } = payload;
          if (sendWhiteboardSyncResponse && requesterPeerId && elementsRef.current.length > 0) {
            sendWhiteboardSyncResponse(requesterPeerId, elementsRef.current);
          }
          break;
        }

        case 'WHITEBOARD_SYNC_RESPONSE': {
          const { history } = payload;
          if (history && Array.isArray(history)) {
            setElements(history);
          }
          break;
        }

        default:
          break;
      }
    });

    // طلب مزامنة أولية للحالة الحالية في الغرفة
    if (sendWhiteboardSyncRequest) {
      sendWhiteboardSyncRequest();
    }

    return () => {
      unregister();
    };
  }, [registerWhiteboardListener, sendWhiteboardSyncRequest, sendWhiteboardSyncResponse]);

  /**
   * تنظيف مؤشرات الليزر القديمة دورياً
   */
  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      // حذف مسارات الليزر الأقدم من 1.5 ثانية
      laserTrailsRef.current = laserTrailsRef.current.filter((item) => now - item.timestamp < 1500);

      // تنظيف المؤشرات البعيدة التي توقفت
      setRemoteCursors((prev) => {
        const next = {};
        let changed = false;
        Object.entries(prev).forEach(([key, val]) => {
          if (now - val.timestamp < 4000) {
            next[key] = val;
          } else {
            changed = true;
          }
        });
        return changed ? next : prev;
      });
    }, 100);

    return () => clearInterval(timer);
  }, []);

  /**
   * بدء الرسم (Pointer Down)
   */
  const startDrawing = useCallback((nx, ny) => {
    isDrawingRef.current = true;
    const id = generateId();

    if (activeTool === 'laser') {
      laserTrailsRef.current.push({
        x: nx,
        y: ny,
        color: selectedColor || '#f43f5e',
        userName,
        peerId: 'local',
        timestamp: Date.now(),
      });
      broadcastCursor(nx, ny, true);
      return;
    }

    if (activeTool === 'eraser') {
      // إزالة أي عناصر قريبة من نقطة النقر أو بدء مسح مساري
      currentElementRef.current = {
        id,
        type: 'eraser',
        points: [{ x: nx, y: ny }],
        width: strokeWidth * 2.5,
      };
      return;
    }

    if (activeTool === 'pen' || activeTool === 'highlighter') {
      currentElementRef.current = {
        id,
        type: activeTool,
        points: [{ x: nx, y: ny }],
        color: selectedColor,
        width: activeTool === 'highlighter' ? strokeWidth * 3 : strokeWidth,
        opacity: activeTool === 'highlighter' ? 0.35 : 1,
      };
    } else if (
      activeTool === 'line' ||
      activeTool === 'arrow' ||
      activeTool === 'rect' ||
      activeTool === 'circle'
    ) {
      currentElementRef.current = {
        id,
        type: activeTool,
        startX: nx,
        startY: ny,
        endX: nx,
        endY: ny,
        color: selectedColor,
        width: strokeWidth,
        isFilled: isFilled,
      };
    } else if (activeTool === 'sticky') {
      const stickyElement = {
        id,
        type: 'stickyNote',
        x: nx,
        y: ny,
        width: 0.18,
        height: 0.14,
        text: 'ملاحظة جديدة...',
        color: selectedColor === '#000000' || selectedColor === '#ffffff' ? '#fef08a' : selectedColor,
        author: userName,
      };
      setElements((prev) => [...prev, stickyElement]);
      setRedoStack([]);
      if (sendWhiteboardDraw) {
        sendWhiteboardDraw({ type: 'ADD_ELEMENT', element: stickyElement });
      }
      isDrawingRef.current = false;
      setActiveTool('pen');
    }

    broadcastCursor(nx, ny, true);
  }, [activeTool, selectedColor, strokeWidth, isFilled, userName, broadcastCursor, sendWhiteboardDraw]);

  /**
   * استمرار الرسم أثناء الحركة (Pointer Move)
   */
  const drawMove = useCallback((nx, ny) => {
    broadcastCursor(nx, ny, isDrawingRef.current);

    if (!isDrawingRef.current) return;

    if (activeTool === 'laser') {
      laserTrailsRef.current.push({
        x: nx,
        y: ny,
        color: selectedColor || '#f43f5e',
        userName,
        peerId: 'local',
        timestamp: Date.now(),
      });
      return;
    }

    if (!currentElementRef.current) return;

    if (activeTool === 'pen' || activeTool === 'highlighter' || activeTool === 'eraser') {
      currentElementRef.current.points.push({ x: nx, y: ny });
    } else if (
      activeTool === 'line' ||
      activeTool === 'arrow' ||
      activeTool === 'rect' ||
      activeTool === 'circle'
    ) {
      currentElementRef.current.endX = nx;
      currentElementRef.current.endY = ny;
    }
  }, [activeTool, selectedColor, userName, broadcastCursor]);

  /**
   * إنهاء الرسم (Pointer Up)
   */
  const endDrawing = useCallback(() => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;

    if (activeTool === 'laser') {
      return;
    }

    const currentEl = currentElementRef.current;
    if (currentEl) {
      if (currentEl.type === 'eraser') {
        // يمكن معالجة المسح الموضعي أو إضافة ضربة مسح
        // في هذا المحرك، المسح يضيف طبقة destination-out أو يزيل العناصر
        setElements((prev) => [...prev, currentEl]);
      } else {
        setElements((prev) => [...prev, currentEl]);
      }

      setRedoStack([]);

      // بث العنصر المكتمل لجميع أطراف الغرفة
      if (sendWhiteboardDraw) {
        sendWhiteboardDraw({ type: 'ADD_ELEMENT', element: currentEl });
      }
    }

    currentElementRef.current = null;
  }, [activeTool, sendWhiteboardDraw]);

  /**
   * إضافة نص إلى اللوحة
   */
  const addTextElement = useCallback((nx, ny, text) => {
    if (!text || !text.trim()) return;
    const textElement = {
      id: generateId(),
      type: 'text',
      x: nx,
      y: ny,
      text: text.trim(),
      color: selectedColor,
      fontSize: strokeWidth * 6 + 12,
      fontFamily: 'Cairo, sans-serif',
    };

    setElements((prev) => [...prev, textElement]);
    setRedoStack([]);
    if (sendWhiteboardDraw) {
      sendWhiteboardDraw({ type: 'ADD_ELEMENT', element: textElement });
    }
  }, [selectedColor, strokeWidth, sendWhiteboardDraw]);

  /**
   * تحديث بطاقة ملاحظة لاصقة (تحديث محلي فوري مع Debounce للبث عبر الشبكة)
   */
  const updateStickyNote = useCallback((id, updates) => {
    let updatedElement = null;
    setElements((prev) =>
      prev.map((el) => {
        if (el.id === id) {
          updatedElement = { ...el, ...updates };
          return updatedElement;
        }
        return el;
      })
    );

    if (!sendWhiteboardDraw) return;
    const existingTimer = stickyBroadcastTimersRef.current.get(id);
    if (existingTimer) {
      clearTimeout(existingTimer);
    }

    const timerId = setTimeout(() => {
      stickyBroadcastTimersRef.current.delete(id);
      const latest = elementsRef.current.find((el) => el.id === id) || updatedElement;
      if (latest) {
        sendWhiteboardDraw({ type: 'UPDATE_STICKY', element: latest });
      }
    }, 180);

    stickyBroadcastTimersRef.current.set(id, timerId);
  }, [sendWhiteboardDraw]);

  /**
   * حذف عنصر محدد (مثلاً ملاحظة لاصقة)
   */
  const deleteElement = useCallback((id) => {
    setElements((prev) => prev.filter((el) => el.id !== id));
    if (sendWhiteboardDraw) {
      sendWhiteboardDraw({ type: 'DELETE_ELEMENT', elementId: id });
    }
  }, [sendWhiteboardDraw]);

  /**
   * تراجع عن آخر خطوة (Undo)
   */
  const undo = useCallback(() => {
    if (elements.length === 0) return;
    const lastElement = elements[elements.length - 1];
    const newElements = elements.slice(0, -1);

    setElements(newElements);
    setRedoStack((prev) => [...prev, lastElement]);

    if (sendWhiteboardDraw) {
      sendWhiteboardDraw({ type: 'SET_ELEMENTS', elements: newElements });
    }
  }, [elements, sendWhiteboardDraw]);

  /**
   * إعادة الخطوة المتراجع عنها (Redo)
   */
  const redo = useCallback(() => {
    if (redoStack.length === 0) return;
    const nextElement = redoStack[redoStack.length - 1];
    const newRedo = redoStack.slice(0, -1);
    const newElements = [...elements, nextElement];

    setRedoStack(newRedo);
    setElements(newElements);

    if (sendWhiteboardDraw) {
      sendWhiteboardDraw({ type: 'ADD_ELEMENT', element: nextElement });
    }
  }, [redoStack, elements, sendWhiteboardDraw]);

  /**
   * مسح السبورة بالكامل
   */
  const clearBoard = useCallback(() => {
    setElements([]);
    setRedoStack([]);
    if (sendWhiteboardClear) {
      sendWhiteboardClear();
    }
  }, [sendWhiteboardClear]);

  /**
   * تصدير محتوى السبورة كصورة PNG عالية الدقة
   */
  const exportAsImage = useCallback((canvasElement, isDarkMode = false, locale = 'en-US') => {
    if (!canvasElement) return;

    // إنشاء كانفاس للتصدير بدقة ثابتة عالية (1920x1080)
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = 1920;
    exportCanvas.height = 1080;
    const ctx = exportCanvas.getContext('2d');

    // رسم الخلفية
    ctx.fillStyle = isDarkMode ? '#0e0d0b' : '#f3eee4';
    ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);

    // رسم المحتوى الحالي
    ctx.drawImage(canvasElement, 0, 0, exportCanvas.width, exportCanvas.height);

    // إضافة علامة مائية صغيرة أنيقة
    ctx.fillStyle = isDarkMode ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.4)';
    ctx.font = '14px Alexandria, sans-serif';
    ctx.fillText(
      'Lamma · WebRTC whiteboard · ' + new Date().toLocaleDateString(locale),
      24,
      exportCanvas.height - 24
    );

    const link = document.createElement('a');
    link.download = `whiteboard-${Date.now()}.png`;
    link.href = exportCanvas.toDataURL('image/png');
    link.click();
  }, []);

  return {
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
    canUndo: elements.length > 0,
    canRedo: redoStack.length > 0,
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
  };
}
