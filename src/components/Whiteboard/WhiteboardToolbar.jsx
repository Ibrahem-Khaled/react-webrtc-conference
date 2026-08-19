import React, { useState } from 'react';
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
} from 'lucide-react';
import { WHITEBOARD_COLORS, STROKE_WIDTHS } from '../../hooks/useWhiteboard';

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
}) {
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [showShapesMenu, setShowShapesMenu] = useState(false);

  const shapes = [
    { id: 'line', label: 'خط مستقيم', icon: <Minus size={18} /> },
    { id: 'arrow', label: 'سهم توجيهي', icon: <ArrowUpRight size={18} /> },
    { id: 'rect', label: 'مستطيل', icon: <Square size={18} /> },
    { id: 'circle', label: 'دائرة', icon: <Circle size={18} /> },
  ];

  const isShapeActive = shapes.some((s) => s.id === activeTool);
  const activeShape = shapes.find((s) => s.id === activeTool);

  return (
    <div className="whiteboard-toolbar-container">
      <div className="whiteboard-toolbar">
        {/* أزرار أدوات الرسم الرئيسية */}
        <div className="wb-tool-group">
          {/* القلم */}
          <button
            type="button"
            className={`wb-tool-btn ${activeTool === 'pen' ? 'active' : ''}`}
            onClick={() => setActiveTool('pen')}
            title="قلم حر فائق النعومة (P)"
          >
            <PenTool size={18} />
            <span className="wb-tooltip">القلم</span>
          </button>

          {/* قلم التمييز (Highlighter) */}
          <button
            type="button"
            className={`wb-tool-btn ${activeTool === 'highlighter' ? 'active' : ''}`}
            onClick={() => setActiveTool('highlighter')}
            title="قلم تمييز شفاف مضيء (H)"
          >
            <Highlighter size={18} />
            <span className="wb-tooltip">قلم تمييز</span>
          </button>

          {/* الممحاة */}
          <button
            type="button"
            className={`wb-tool-btn ${activeTool === 'eraser' ? 'active' : ''}`}
            onClick={() => setActiveTool('eraser')}
            title="ممحاة ذكية (E)"
          >
            <Eraser size={18} />
            <span className="wb-tooltip">ممحاة</span>
          </button>

          {/* قائمة الأشكال الهندسية */}
          <div className="wb-dropdown-wrapper">
            <button
              type="button"
              className={`wb-tool-btn ${isShapeActive ? 'active' : ''}`}
              onClick={() => setShowShapesMenu((prev) => !prev)}
              title="الأشكال الهندسية والأسهم"
            >
              {isShapeActive ? activeShape.icon : <Square size={18} />}
              <ChevronDown size={12} className="wb-dropdown-arrow" />
              <span className="wb-tooltip">الأشكال الهندسية</span>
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
                  <span>تعبئة الشكل بالألوان</span>
                </label>
              </div>
            )}
          </div>

          {/* أداة النص */}
          <button
            type="button"
            className={`wb-tool-btn ${activeTool === 'text' ? 'active' : ''}`}
            onClick={() => setActiveTool('text')}
            title="إضافة نص توضيحي (T)"
          >
            <Type size={18} />
            <span className="wb-tooltip">نص</span>
          </button>

          {/* الملاحظات اللاصقة */}
          <button
            type="button"
            className={`wb-tool-btn ${activeTool === 'sticky' ? 'active' : ''}`}
            onClick={() => setActiveTool('sticky')}
            title="بطاقة ملاحظة لاصقة (N)"
          >
            <StickyNote size={18} />
            <span className="wb-tooltip">ملاحظة لاصقة</span>
          </button>

          {/* مؤشر الليزر التفاعلي */}
          <button
            type="button"
            className={`wb-tool-btn wb-laser-btn ${activeTool === 'laser' ? 'active' : ''}`}
            onClick={() => setActiveTool('laser')}
            title="مؤشر ليزري مضيء للعروض التقديمية (L)"
          >
            <Zap size={18} />
            <span className="wb-tooltip">مؤشر ليزري للعرض</span>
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
              onClick={() => setShowColorPicker((prev) => !prev)}
              title="اختيار اللون"
            >
              <span className="sr-only">اختر اللون</span>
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
                  <span>لون مخصص:</span>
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
                title={sw.label}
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
            title="تراجع (Ctrl+Z)"
          >
            <Undo2 size={17} />
            <span className="wb-tooltip">تراجع</span>
          </button>

          <button
            type="button"
            className="wb-tool-btn"
            onClick={onRedo}
            disabled={!canRedo}
            title="إعادة (Ctrl+Y)"
          >
            <Redo2 size={17} />
            <span className="wb-tooltip">إعادة</span>
          </button>

          {/* تبديل الشبكة */}
          <button
            type="button"
            className={`wb-tool-btn ${gridPattern !== 'blank' ? 'active-subtle' : ''}`}
            onClick={() => {
              setGridPattern((prev) => (prev === 'dots' ? 'grid' : prev === 'grid' ? 'blank' : 'dots'));
            }}
            title={`نمط الشبكة: ${gridPattern === 'dots' ? 'نقاط' : gridPattern === 'grid' ? 'مربعات' : 'فارغ'}`}
          >
            <Grid size={17} />
            <span className="wb-tooltip">تبديل الشبكة</span>
          </button>

          {/* تبديل خلفية اللوحة */}
          <button
            type="button"
            className={`wb-tool-btn ${canvasBgTheme !== 'auto' ? 'active-subtle' : ''}`}
            onClick={() => {
              setCanvasBgTheme((prev) => (prev === 'auto' ? 'dark' : prev === 'dark' ? 'light' : 'auto'));
            }}
            title={`خلفية اللوحة: ${canvasBgTheme === 'auto' ? 'تلقائي' : canvasBgTheme === 'dark' ? 'داكنة' : 'فاتحة'}`}
          >
            {canvasBgTheme === 'dark' ? <Moon size={17} className="text-violet-400" /> : <Sun size={17} className="text-amber-400" />}
            <span className="wb-tooltip">خلفية اللوحة</span>
          </button>

          {/* مسح اللوحة */}
          <button
            type="button"
            className="wb-tool-btn wb-btn-danger"
            onClick={onClear}
            title="مسح السبورة بالكامل"
          >
            <Trash2 size={17} />
            <span className="wb-tooltip">مسح الكل</span>
          </button>

          {/* تصدير كصورة */}
          <button
            type="button"
            className="wb-tool-btn"
            onClick={onExport}
            title="تصدير كصورة PNG عالية الدقة"
          >
            <Download size={17} />
            <span className="wb-tooltip">تصدير PNG</span>
          </button>
        </div>

        <div className="wb-divider" />

        {/* أزرار التخطيط وإغلاق السبورة */}
        <div className="wb-tool-group">
          <button
            type="button"
            className="wb-tool-btn"
            onClick={onToggleLayoutMode}
            title={layoutMode === 'stage' ? 'تقسيم الشاشة مع الفيديو (Split View)' : 'عرض السبورة بالكامل (Stage)'}
          >
            {layoutMode === 'stage' ? <Columns2 size={17} /> : <Maximize2 size={17} />}
            <span className="wb-tooltip">
              {layoutMode === 'stage' ? 'شاشة مقسومة' : 'شاشة كاملة'}
            </span>
          </button>

          <button
            type="button"
            className="wb-tool-btn wb-btn-close"
            onClick={onClose}
            title="إغلاق السبورة الذكية"
          >
            <X size={18} />
            <span className="wb-tooltip">إغلاق السبورة</span>
          </button>
        </div>
      </div>
    </div>
  );
}
