import React, { useState, useEffect, useRef } from 'react';
import {
  PenTool,
  Highlighter,
  Eraser,
  Minus,
  ArrowUpRight,
  Square,
  Circle,
  Type,
  StickyNote,
  Zap,
  Undo2,
  Redo2,
  Trash2,
  Download,
  Grid,
  Sun,
  Moon,
  ChevronDown,
  Maximize2,
  Columns2,
  X,
  Palette,
  Monitor,
  MonitorOff,
} from 'lucide-react';
import { WHITEBOARD_COLORS, STROKE_WIDTHS } from '../../hooks/useWhiteboard';
import { useLanguage } from '../../i18n/useLanguage';

export function WhiteboardToolbar({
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
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onClear,
  onExport,
  layoutMode,
  onToggleLayoutMode,
  onClose,
  isAnnotatingScreen,
  onToggleScreenAnnotation,
  hasActiveScreenShare,
}) {
  const { t } = useLanguage();
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [showShapesMenu, setShowShapesMenu] = useState(false);
  const toolbarRef = useRef(null);

  // إغلاق القوائم المنبثقة عند النقر خارج شريط الأدوات
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target)) {
        setShowColorPicker(false);
        setShowShapesMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const shapes = [
    { id: 'line', label: t('whiteboard.line'), icon: <Minus size={17} /> },
    { id: 'arrow', label: t('whiteboard.arrow'), icon: <ArrowUpRight size={17} /> },
    { id: 'rect', label: t('whiteboard.rect'), icon: <Square size={17} /> },
    { id: 'circle', label: t('whiteboard.circle'), icon: <Circle size={17} /> },
  ];

  const isShapeActive = shapes.some((s) => s.id === activeTool);
  const activeShape = shapes.find((s) => s.id === activeTool);

  const strokeLabel = (value) => {
    if (value === 2) return t('whiteboard.strokeThin');
    if (value === 4) return t('whiteboard.strokeMedium');
    if (value === 8) return t('whiteboard.strokeBold');
    return t('whiteboard.strokeHeavy');
  };

  const gridLabel =
    gridPattern === 'dots'
      ? t('whiteboard.gridDots')
      : gridPattern === 'grid'
        ? t('whiteboard.gridLines')
        : t('whiteboard.gridBlank');

  const backgroundLabel =
    canvasBgTheme === 'auto'
      ? t('whiteboard.bgAuto')
      : canvasBgTheme === 'dark'
        ? t('whiteboard.bgDark')
        : t('whiteboard.bgLight');

  return (
    <div className="whiteboard-toolbar-container" ref={toolbarRef}>
      <div className="whiteboard-toolbar">
        {/* أزرار أدوات الرسم الرئيسية */}
        <div className="wb-tool-group">
          {/* القلم */}
          <button
            type="button"
            className={`wb-tool-btn ${activeTool === 'pen' ? 'active' : ''}`}
            onClick={() => setActiveTool('pen')}
            title={`${t('whiteboard.pen')} (P)`}
          >
            <PenTool size={17} />
            <span className="wb-tooltip">{t('whiteboard.pen')}</span>
          </button>

          {/* قلم التمييز (Highlighter) */}
          <button
            type="button"
            className={`wb-tool-btn ${activeTool === 'highlighter' ? 'active' : ''}`}
            onClick={() => setActiveTool('highlighter')}
            title={`${t('whiteboard.highlighter')} (H)`}
          >
            <Highlighter size={17} />
            <span className="wb-tooltip">{t('whiteboard.highlighter')}</span>
          </button>

          {/* الممحاة */}
          <button
            type="button"
            className={`wb-tool-btn ${activeTool === 'eraser' ? 'active' : ''}`}
            onClick={() => setActiveTool('eraser')}
            title={`${t('whiteboard.eraser')} (E)`}
          >
            <Eraser size={17} />
            <span className="wb-tooltip">{t('whiteboard.eraser')}</span>
          </button>

          {/* قائمة الأشكال الهندسية */}
          <div className="wb-dropdown-wrapper">
            <button
              type="button"
              className={`wb-tool-btn ${isShapeActive ? 'active' : ''}`}
              onClick={() => {
                setShowShapesMenu((prev) => !prev);
                setShowColorPicker(false);
              }}
              title={t('whiteboard.shapes')}
            >
              {isShapeActive ? activeShape.icon : <Square size={17} />}
              <ChevronDown size={11} className="wb-dropdown-arrow" />
              <span className="wb-tooltip">{t('whiteboard.shapes')}</span>
            </button>

            {showShapesMenu && (
              <div className="wb-dropdown-menu">
                {shapes.map((shape) => (
                  <button
                    key={shape.id}
                    type="button"
                    className={`wb-menu-item ${activeTool === shape.id ? 'active' : ''}`}
                    onClick={() => {
                      setActiveTool(shape.id);
                      setShowShapesMenu(false);
                    }}
                  >
                    {shape.icon}
                    <span>{shape.label}</span>
                  </button>
                ))}
                <div className="wb-menu-divider" />
                <label className="wb-checkbox-label">
                  <input
                    type="checkbox"
                    checked={isFilled}
                    onChange={(e) => setIsFilled(e.target.checked)}
                  />
                  <span>{t('whiteboard.fillShape')}</span>
                </label>
              </div>
            )}
          </div>

          {/* أداة النص */}
          <button
            type="button"
            className={`wb-tool-btn ${activeTool === 'text' ? 'active' : ''}`}
            onClick={() => setActiveTool('text')}
            title={`${t('whiteboard.text')} (T)`}
          >
            <Type size={17} />
            <span className="wb-tooltip">{t('whiteboard.text')}</span>
          </button>

          {/* الملاحظات اللاصقة */}
          <button
            type="button"
            className={`wb-tool-btn ${activeTool === 'sticky' ? 'active' : ''}`}
            onClick={() => setActiveTool('sticky')}
            title={`${t('whiteboard.sticky')} (N)`}
          >
            <StickyNote size={17} />
            <span className="wb-tooltip">{t('whiteboard.sticky')}</span>
          </button>

          {/* مؤشر الليزر التفاعلي */}
          <button
            type="button"
            className={`wb-tool-btn wb-laser-btn ${activeTool === 'laser' ? 'active' : ''}`}
            onClick={() => setActiveTool('laser')}
            title={`${t('whiteboard.laser')} (L)`}
          >
            <Zap size={17} />
            <span className="wb-tooltip">{t('whiteboard.laser')}</span>
          </button>
        </div>

        <div className="wb-divider" />

        {/* ميزة الرسم على مشاركة الشاشة (Screen Annotation) */}
        <div className="wb-tool-group">
          <button
            type="button"
            className={`wb-tool-btn ${isAnnotatingScreen ? 'active-annotation' : ''}`}
            onClick={onToggleScreenAnnotation}
            title={
              isAnnotatingScreen
                ? t('whiteboard.stopAnnotation')
                : hasActiveScreenShare
                  ? t('whiteboard.annotateScreen')
                  : t('whiteboard.noShare')
            }
          >
            {isAnnotatingScreen ? (
              <MonitorOff size={17} className="text-rose-400" />
            ) : (
              <Monitor size={17} className={hasActiveScreenShare ? 'text-amber-400' : ''} />
            )}
            <span className="wb-tooltip">
              {isAnnotatingScreen ? t('whiteboard.stopAnnotation') : t('whiteboard.annotateScreen')}
            </span>
          </button>
        </div>

        <div className="wb-divider" />

        {/* محدد الألوان وسماكة الخط */}
        <div className="wb-tool-group">
          {/* لوحة الألوان */}
          <div className="wb-color-picker-trigger">
            <button
              type="button"
              className="wb-color-btn"
              style={{ backgroundColor: selectedColor }}
              onClick={() => {
                setShowColorPicker((prev) => !prev);
                setShowShapesMenu(false);
              }}
              title={t('whiteboard.color')}
            >
              <span className="sr-only">{t('whiteboard.color')}</span>
            </button>

            {showColorPicker && (
              <div className="wb-palette-popover">
                <div className="wb-swatches-grid">
                  {WHITEBOARD_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`wb-color-swatch ${selectedColor === c ? 'selected' : ''}`}
                      style={{ backgroundColor: c }}
                      onClick={() => {
                        setSelectedColor(c);
                        setShowColorPicker(false);
                      }}
                    />
                  ))}
                </div>
                <div className="wb-custom-color-row">
                  <Palette size={14} />
                  <span>{t('whiteboard.customColor')}</span>
                  <input
                    type="color"
                    value={selectedColor}
                    onChange={(e) => setSelectedColor(e.target.value)}
                    className="wb-native-color-input"
                  />
                </div>
              </div>
            )}
          </div>

          {/* محدد سماكة الخط */}
          <div className="wb-stroke-selector">
            {STROKE_WIDTHS.map((sw) => (
              <button
                key={sw.value}
                type="button"
                className={`wb-stroke-btn ${strokeWidth === sw.value ? 'active' : ''}`}
                onClick={() => setStrokeWidth(sw.value)}
                title={strokeLabel(sw.value)}
              >
                <span
                  className="wb-stroke-dot"
                  style={{ width: `${Math.min(sw.value, 10)}px`, height: `${Math.min(sw.value, 10)}px` }}
                />
              </button>
            ))}
          </div>
        </div>

        <div className="wb-divider" />

        {/* أزرار التراجع والإعادة والمسح والتصدير */}
        <div className="wb-tool-group">
          <button
            type="button"
            className="wb-tool-btn"
            onClick={onUndo}
            disabled={!canUndo}
            title={`${t('whiteboard.undo')} (Ctrl+Z)`}
          >
            <Undo2 size={16} />
            <span className="wb-tooltip">{t('whiteboard.undo')}</span>
          </button>

          <button
            type="button"
            className="wb-tool-btn"
            onClick={onRedo}
            disabled={!canRedo}
            title={`${t('whiteboard.redo')} (Ctrl+Y)`}
          >
            <Redo2 size={16} />
            <span className="wb-tooltip">{t('whiteboard.redo')}</span>
          </button>

          {/* تبديل الشبكة */}
          {!isAnnotatingScreen && (
            <button
              type="button"
              className={`wb-tool-btn ${gridPattern !== 'blank' ? 'active-subtle' : ''}`}
              onClick={() => {
                setGridPattern((prev) => (prev === 'dots' ? 'grid' : prev === 'grid' ? 'blank' : 'dots'));
              }}
              title={`${t('whiteboard.grid')}: ${gridLabel}`}
            >
              <Grid size={16} />
              <span className="wb-tooltip">{t('whiteboard.grid')}</span>
            </button>
          )}

          {/* تبديل خلفية اللوحة */}
          {!isAnnotatingScreen && (
            <button
              type="button"
              className={`wb-tool-btn ${canvasBgTheme !== 'auto' ? 'active-subtle' : ''}`}
              onClick={() => {
                setCanvasBgTheme((prev) => (prev === 'auto' ? 'dark' : prev === 'dark' ? 'light' : 'auto'));
              }}
              title={`${t('whiteboard.background')}: ${backgroundLabel}`}
            >
              {canvasBgTheme === 'dark' ? <Moon size={16} className="text-violet-400" /> : <Sun size={16} className="text-amber-400" />}
              <span className="wb-tooltip">{t('whiteboard.background')}</span>
            </button>
          )}

          {/* مسح اللوحة */}
          <button
            type="button"
            className="wb-tool-btn wb-btn-danger"
            onClick={onClear}
            title={t('whiteboard.clear')}
          >
            <Trash2 size={16} />
            <span className="wb-tooltip">{t('whiteboard.clear')}</span>
          </button>

          {/* تصدير كصورة */}
          <button
            type="button"
            className="wb-tool-btn"
            onClick={onExport}
            title={t('whiteboard.export')}
          >
            <Download size={16} />
            <span className="wb-tooltip">{t('whiteboard.export')}</span>
          </button>
        </div>

        <div className="wb-divider" />

        {/* أزرار التخطيط وإغلاق السبورة */}
        <div className="wb-tool-group">
          <button
            type="button"
            className="wb-tool-btn"
            onClick={onToggleLayoutMode}
            title={layoutMode === 'stage' ? t('whiteboard.split') : t('whiteboard.full')}
          >
            {layoutMode === 'stage' ? <Columns2 size={16} /> : <Maximize2 size={16} />}
            <span className="wb-tooltip">
              {layoutMode === 'stage' ? t('whiteboard.split') : t('whiteboard.full')}
            </span>
          </button>

          <button
            type="button"
            className="wb-tool-btn wb-btn-close"
            onClick={onClose}
            title={t('whiteboard.close')}
          >
            <X size={17} />
            <span className="wb-tooltip">{t('whiteboard.close')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
