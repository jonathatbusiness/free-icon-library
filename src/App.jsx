import { useEffect, useMemo, useRef, useState } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { zipSync } from 'fflate'
import {
  ArrowUp, Check, ChevronDown, ChevronLeft, ChevronRight, Download, Filter, Layers, Search, X,
} from 'lucide-react'
import { FaGithub, FaLinkedinIn } from 'react-icons/fa'
import { iconCatalog, families } from './iconCatalog.js'
import { trackEvent } from './analytics.js'
import './App.css'

const swatches = ['#292d2c', '#ffffff', '#dca638', '#294a46', '#006298', '#008542', '#e11d48', '#f97316', '#facc15', '#14b8a6', '#3b82f6', '#8b5e3c']

const RECENT_COLORS_KEY = 'icon-library-manual-recent-colors'
const PNG_SIZES = [16, 32, 48, 64, 128, 192, 256, 512, 1024]
const COMMON_PNG_SIZES = [32, 48, 128, 192, 512]

function readRecentColors() {
  try {
    const stored = JSON.parse(window.localStorage.getItem(RECENT_COLORS_KEY) || '[]')
    return Array.isArray(stored) ? stored.filter((color) => typeof color === 'string' && /^#[\da-f]{6}$/i.test(color)).slice(0, 5) : []
  } catch {
    return []
  }
}

function ColorPicker({ label, value, onChange, recentColors }) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(value)
  const [hexEdited, setHexEdited] = useState(false)
  const [error, setError] = useState(false)

  useEffect(() => setDraft(value), [value])

  function confirm() {
    const nextColor = draft.toLowerCase() === 'transparent' ? 'transparent' : (draft.startsWith('#') ? draft : `#${draft}`)
    if (nextColor !== 'transparent' && !/^#[\da-f]{6}$/i.test(nextColor)) {
      setError(true)
      return
    }
    onChange(nextColor, hexEdited && nextColor !== 'transparent')
    setDraft(nextColor)
    setHexEdited(false)
    setError(false)
    setOpen(false)
  }

  return (
    <div className="color-picker-wrap">
      <button className={`color-trigger ${open ? 'is-open' : ''}`} type="button" onClick={() => setOpen(!open)} aria-label={label === 'background' ? 'Background color' : 'Icon color'} aria-expanded={open}>
        <span className={`color-sample ${value === 'transparent' ? 'is-transparent' : ''}`} style={{ backgroundColor: value }} />
        <span>{value === 'transparent' ? 'Transparent' : value.toUpperCase()}</span>
        <ChevronDown size={14} />
      </button>
      {open && <>
        <button className="popover-dismiss" aria-label="Close color palette" onClick={() => setOpen(false)} />
        <div className="color-popover">
          <div className="popover-title">Choose a color</div>
          <div className="swatches">
            <button type="button" aria-label="Transparent" title="Transparent" className={`swatch transparent-swatch ${draft === 'transparent' ? 'is-picked' : ''}`} onClick={() => { setDraft('transparent'); setHexEdited(false); setError(false) }} />
            {swatches.map((color) => <button key={color} type="button" aria-label={color} className={`swatch ${draft.toLowerCase() === color ? 'is-picked' : ''}`} style={{ backgroundColor: color }} onClick={() => { setDraft(color); setHexEdited(false); setError(false) }} />)}
          </div>
          <div className="recent-colors">
            <div className="recent-colors-title">Cores recentes</div>
            {recentColors.length ? <div className="recent-swatches">{recentColors.map((color) => <button key={color} type="button" aria-label={`Use recent color ${color}`} title={color} className={`swatch recent-swatch ${draft.toLowerCase() === color.toLowerCase() ? 'is-picked' : ''}`} style={{ backgroundColor: color }} onClick={() => { setDraft(color); setHexEdited(false); setError(false) }} />)}</div> : <span className="recent-empty">Colors you apply will appear here.</span>}
          </div>
          <label className="hex-label" htmlFor={`hex-${label}`}>Hex color</label>
          <div className={`hex-entry ${error ? 'has-error' : ''}`}>
            <span>#</span><input id={`hex-${label}`} value={draft === 'transparent' ? '' : draft.replace(/^#/, '')} placeholder={draft === 'transparent' ? 'transparent' : ''} maxLength={9} onChange={(event) => { const value = event.target.value.trim(); setDraft(value.toLowerCase() === 'transparent' ? 'transparent' : `#${value.replace(/[^\da-f]/gi, '')}`); setHexEdited(value.toLowerCase() !== 'transparent'); setError(false) }} onKeyDown={(event) => { if (event.key === 'Enter') confirm() }} />
            <button type="button" onClick={confirm}>OK</button>
          </div>
          {error && <span className="color-error">Enter a valid hex color.</span>}
        </div>
      </>}
    </div>
  )
}

function makeSvg(icon, { iconColor, backgroundColor, shape, radius, borderEnabled, borderWidth }) {
  const IconComponent = icon.component
  const inner = renderToStaticMarkup(<IconComponent size={290} color={iconColor} strokeWidth={1.8} />)
    .replace('<svg ', '<svg x="111" y="111" ')
  const fill = backgroundColor === 'transparent' ? 'none' : backgroundColor
  // The preview shape is 146 CSS pixels wide; SVG geometry uses a 512-unit viewBox.
  const svgBorderWidth = borderWidth * (512 / 146)
  const stroke = borderEnabled ? ` stroke="${iconColor}" stroke-width="${svgBorderWidth}"` : ''
  const background = shape === 'circle'
    ? `<circle cx="256" cy="256" r="224" fill="${fill}"${stroke}/>`
    : shape === 'square'
      ? `<rect x="32" y="32" width="448" height="448" rx="${radius}" fill="${fill}"${stroke}/>`
      : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 512 512">${background}${inner}</svg>`
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function renderPng(svg, size) {
  return new Promise((resolve, reject) => {
    const image = new window.Image()
    image.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      const context = canvas.getContext('2d')
      if (!context) { reject(new Error('Canvas is unavailable')); return }
      context.drawImage(image, 0, 0, size, size)
      canvas.toBlob(async (blob) => {
        if (!blob) { reject(new Error('PNG export failed')); return }
        try { resolve(new Uint8Array(await blob.arrayBuffer())) } catch (error) { reject(error) }
      }, 'image/png')
    }
    image.onerror = () => reject(new Error('Could not render SVG'))
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  })
}

function downloadIcon(icon, format, settings, sizes = [512]) {
  const svg = makeSvg(icon, settings)
  if (format === 'svg') {
    downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${icon.familyKey}-${icon.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.svg`)
    trackEvent('download_icon', {
      icon_name: icon.name,
      icon_family: icon.family,
      file_format: 'svg',
      background_shape: settings.shape,
      icon_color: settings.iconColor.toLowerCase(),
      ...(settings.shape !== 'none' ? { background_color: settings.backgroundColor.toLowerCase(), background_border: settings.borderEnabled, border_width: settings.borderEnabled ? settings.borderWidth : undefined } : {}),
    })
    return
  }
  const baseName = `${icon.familyKey}-${icon.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
  Promise.all([...sizes].sort((a, b) => a - b).map(async (size) => {
    const sizedSvg = svg.replace(/width="\d+" height="\d+"/, `width="${size}" height="${size}"`)
    const png = await renderPng(sizedSvg, size)
    return [size, png]
  })).then((files) => {
    if (files.length === 1) {
      const [size, data] = files[0]
      downloadBlob(new Blob([data], { type: 'image/png' }), `${baseName}-${size}x${size}.png`)
    } else {
      const archive = Object.fromEntries(files.map(([size, data]) => [`${baseName}-${size}x${size}.png`, data]))
      downloadBlob(new Blob([zipSync(archive)], { type: 'application/zip' }), `${baseName}-png.zip`)
    }
    trackEvent('download_icon', {
      icon_name: icon.name,
      icon_family: icon.family,
      file_format: files.length > 1 ? 'png_zip' : 'png',
      png_sizes: files.map(([size]) => size).join(','),
      background_shape: settings.shape,
      icon_color: settings.iconColor.toLowerCase(),
      ...(settings.shape !== 'none' ? { background_color: settings.backgroundColor.toLowerCase(), background_border: settings.borderEnabled, border_width: settings.borderEnabled ? settings.borderWidth : undefined } : {}),
    })
  }).catch((error) => console.error('PNG export failed:', error))
}

function App() {
  const [query, setQuery] = useState('')
  const [settledQuery, setSettledQuery] = useState('')
  const [selectedFamilies, setSelectedFamilies] = useState(families.map((family) => family.key))
  const [pageSize, setPageSize] = useState(20)
  const [page, setPage] = useState(1)
  const [activeIcon, setActiveIcon] = useState(iconCatalog[0])
  const [shape, setShape] = useState('none')
  const [radius, setRadius] = useState(28)
  const [borderEnabled, setBorderEnabled] = useState(false)
  const [borderWidth, setBorderWidth] = useState(8)
  const [iconColor, setIconColor] = useState('#292d2c')
  const [backgroundColor, setBackgroundColor] = useState('#faf0d8')
  const [pngSizes, setPngSizes] = useState([512])
  const [pngSizesOpen, setPngSizesOpen] = useState(false)
  const [recentColors, setRecentColors] = useState(readRecentColors)
  const [mobileEditorOpen, setMobileEditorOpen] = useState(false)
  const searchInputRef = useRef(null)
  const editorCloseRef = useRef(null)
  const activeCardRef = useRef(null)
  const lastSearchSignatureRef = useRef('')
  const lastRadiusEventRef = useRef(radius)
  const lastBorderWidthEventRef = useRef(8)
  useEffect(() => {
    try { window.localStorage.setItem(RECENT_COLORS_KEY, JSON.stringify(recentColors)) } catch { /* Storage may be unavailable in private browsing. */ }
  }, [recentColors])
  useEffect(() => {
    if (!mobileEditorOpen) return undefined
    const scrollY = window.scrollY
    const previousOverflow = document.body.style.overflow
    const previousPosition = document.body.style.position
    const previousTop = document.body.style.top
    const previousWidth = document.body.style.width
    document.body.style.overflow = 'hidden'
    document.body.style.position = 'fixed'
    document.body.style.top = `-${scrollY}px`
    document.body.style.width = '100%'
    editorCloseRef.current?.focus()
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setMobileEditorOpen(false)
      if (event.key === 'Tab') {
        const dialog = document.querySelector('.editor-panel[role="dialog"]')
        const focusable = dialog?.querySelectorAll('button:not([disabled]), input:not([disabled]), a[href], select:not([disabled])')
        if (!focusable?.length) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.body.style.position = previousPosition
      document.body.style.top = previousTop
      document.body.style.width = previousWidth
      window.removeEventListener('keydown', onKeyDown)
      window.scrollTo(0, scrollY)
      window.requestAnimationFrame(() => activeCardRef.current?.focus({ preventScroll: true }))
    }
  }, [mobileEditorOpen])

  useEffect(() => {
    const timer = window.setTimeout(() => setSettledQuery(query.trim().toLowerCase()), 280)
    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    function focusSearch(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        searchInputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', focusSearch)
    return () => window.removeEventListener('keydown', focusSearch)
  }, [])

  const filteredIcons = useMemo(() => iconCatalog.filter((icon) => {
    const matchesFamily = selectedFamilies.includes(icon.familyKey)
    const matchesQuery = !settledQuery || `${icon.name} ${icon.family} ${icon.exportName}`.toLowerCase().includes(settledQuery)
    return matchesFamily && matchesQuery
  }), [selectedFamilies, settledQuery])

  useEffect(() => {
    if (settledQuery.length < 2 || settledQuery.includes('@')) return
    const signature = `${settledQuery}|${[...selectedFamilies].sort().join(',')}`
    if (lastSearchSignatureRef.current === signature) return
    lastSearchSignatureRef.current = signature
    trackEvent('search', { search_term: settledQuery, results_count: filteredIcons.length })
  }, [settledQuery, selectedFamilies, filteredIcons.length])

  const pageCount = Math.max(1, Math.ceil(filteredIcons.length / pageSize))
  const visibleIcons = filteredIcons.slice((page - 1) * pageSize, page * pageSize)

  useEffect(() => setPage(1), [settledQuery, selectedFamilies, pageSize])

  function toggleFamily(key) {
    const selected = selectedFamilies.includes(key)
    const family = families.find((item) => item.key === key)
    trackEvent('filter_icon_set', {
      icon_family: family?.label,
      filter_action: selected ? 'deselect' : 'select',
    })
    setSelectedFamilies((current) => current.includes(key) ? current.filter((item) => item !== key) : [...current, key])
  }

  function setAllFamilies() {
    const clearAll = selectedFamilies.length === families.length
    trackEvent('filter_icon_set', {
      icon_family: 'All',
      filter_action: clearAll ? 'clear_all' : 'select_all',
    })
    setSelectedFamilies((current) => current.length === families.length ? [] : families.map((family) => family.key))
  }

  function changeShape(nextShape) {
    if (nextShape === shape) return
    setShape(nextShape)
    trackEvent('customize_icon', {
      icon_name: activeIcon.name,
      icon_family: activeIcon.family,
      customization_type: 'background_shape',
      customization_value: nextShape,
    })
  }

  function changeColor(type, nextColor, rememberManualColor = false) {
    const previousColor = type === 'icon_color' ? iconColor : backgroundColor
    if (type === 'icon_color') setIconColor(nextColor)
    else setBackgroundColor(nextColor)
    if (rememberManualColor) {
      setRecentColors((current) => {
        return [nextColor.toLowerCase(), ...current.filter((color) => color.toLowerCase() !== nextColor.toLowerCase())].slice(0, 5)
      })
    }
    if (previousColor.toLowerCase() === nextColor.toLowerCase()) return
    trackEvent('customize_icon', {
      icon_name: activeIcon.name,
      icon_family: activeIcon.family,
      customization_type: type,
      customization_value: nextColor.toLowerCase(),
    })
  }

  function commitRadius(input) {
    const value = Number(input.value)
    if (lastRadiusEventRef.current === value) return
    lastRadiusEventRef.current = value
    trackEvent('customize_icon', {
      icon_name: activeIcon.name,
      icon_family: activeIcon.family,
      customization_type: 'corner_radius',
      customization_value: String(value),
    })
  }

  const previewStyle = shape === 'none' ? {} : {
    backgroundColor: backgroundColor === 'transparent' ? 'transparent' : backgroundColor,
    borderRadius: shape === 'circle' ? '50%' : `${radius}px`,
    border: borderEnabled ? `${borderWidth}px solid ${iconColor}` : 'none',
  }
  const PreviewIcon = activeIcon.component
  function setPngSize(size, checked) {
    setPngSizes((current) => checked
      ? [...new Set([...current, size])].sort((a, b) => a - b)
      : current.filter((item) => item !== size))
  }

  return (
    <div className="app-shell" id="top">
      <header className="topbar">
        <a className="brand" href="#top"><span className="brand-mark"><Layers size={20} aria-hidden="true" /></span>Free Icon Library</a>
        <nav className="topbar-nav" aria-label="Main navigation">
          <a href="#library">Library</a>
          <a href="#licenses">Licenses</a>
        </nav>
      </header>

      <main>
      <section className="intro" aria-labelledby="page-title">
        <h1 id="page-title">Free SVG and PNG icons</h1>
        <p>Search {iconCatalog.length.toLocaleString('en-US')} open-source icons, customize colors and backgrounds, and download vector SVG or 512 × 512 px PNG files for courses, presentations, websites, and interfaces.</p>
      </section>

      <section className="toolbar" id="library" aria-label="Search and filters">
        <label className="search-box"><Search size={19} /><input ref={searchInputRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search icons (e.g. ship, check, user)" aria-label="Search icons" />{query && <button type="button" className="clear-search" onClick={() => setQuery('')} aria-label="Clear search"><X size={15} /></button>}<kbd>Ctrl / ⌘ K</kbd></label>
        <div className="filter-area">
          <div className="filter-heading"><span><Filter size={14} /> Icon sets</span><button type="button" onClick={setAllFamilies}>{selectedFamilies.length === families.length ? 'Clear all' : 'Select all'}</button></div>
          <div className="filter-chips">
            <button type="button" className={`filter-chip all-chip ${selectedFamilies.length === families.length ? 'selected' : ''}`} onClick={setAllFamilies} aria-pressed={selectedFamilies.length === families.length}><span className="chip-check">{selectedFamilies.length === families.length ? <Check size={12} /> : '+'}</span>All <span className="chip-count">{iconCatalog.length.toLocaleString('en-US')}</span></button>
            {families.map((family) => <button type="button" key={family.key} className={`filter-chip ${selectedFamilies.includes(family.key) ? 'selected' : ''}`} onClick={() => toggleFamily(family.key)} aria-pressed={selectedFamilies.includes(family.key)}><span className="chip-check">{selectedFamilies.includes(family.key) && <Check size={12} />}</span>{family.label}<span className="chip-count">{family.count.toLocaleString('en-US')}</span></button>)}
          </div>
        </div>
        <div className="results-tools"><span role="status" aria-live="polite"><strong>{filteredIcons.length.toLocaleString('en-US')}</strong> {filteredIcons.length === 1 ? 'icon found' : 'icons found'}</span><label>Show <select value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))}><option>10</option><option>20</option><option>50</option><option>100</option></select> per page</label></div>
      </section>

      <section className="workspace" aria-label="Icon library and customization">
        <div className="library-panel">
          <div className="panel-heading"><h2>Library</h2></div>
          {visibleIcons.length ? <div className="icon-grid">{visibleIcons.map((icon) => {
            const Icon = icon.component
            return <button type="button" key={icon.id} ref={activeIcon === icon ? activeCardRef : null} className={`icon-card ${activeIcon === icon ? 'active' : ''}`} onClick={() => { if (activeIcon !== icon) { setActiveIcon(icon); trackEvent('select_icon', { icon_name: icon.name, icon_family: icon.family }) }; if (window.matchMedia('(max-width: 860px)').matches) setMobileEditorOpen(true) }} aria-pressed={activeIcon === icon} aria-haspopup={window.matchMedia('(max-width: 860px)').matches ? 'dialog' : undefined}>
              <span className="icon-card-visual"><Icon size={25} strokeWidth={1.8} /></span><span className="icon-card-name">{icon.name}</span><span className="icon-card-family">{icon.family}</span>
            </button>
          })}</div> : <div className="empty-state"><span className="empty-icon"><Search size={22} /></span><strong>No icons found</strong><span>Try another search or adjust the filters.</span><button type="button" onClick={() => { setQuery(''); setSelectedFamilies(families.map((family) => family.key)) }}>Clear filters</button></div>}
          <div className="pagination"><span>{filteredIcons.length ? <>Showing <strong>{(page - 1) * pageSize + 1}–{Math.min(page * pageSize, filteredIcons.length)}</strong> of <strong>{filteredIcons.length}</strong></> : 'No results'}</span><div className="page-buttons"><button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={16} /></button><span>Page <strong>{page}</strong> of {pageCount}</span><button type="button" aria-label="Next page" disabled={page >= pageCount} onClick={() => setPage(page + 1)}><ChevronRight size={16} /></button></div></div>
        </div>

        <aside className={`editor-panel ${mobileEditorOpen ? 'mobile-editor-open' : ''}`} role={mobileEditorOpen ? 'dialog' : undefined} aria-modal={mobileEditorOpen ? 'true' : undefined} aria-labelledby={mobileEditorOpen ? 'mobile-editor-title' : undefined} aria-hidden={!mobileEditorOpen && typeof window !== 'undefined' && window.matchMedia('(max-width: 860px)').matches ? 'true' : undefined}>
          <div className="panel-heading editor-heading"><h2 id="mobile-editor-title">Customize icon</h2><button ref={editorCloseRef} type="button" className="editor-close" onClick={() => setMobileEditorOpen(false)} aria-label="Close customization and return to the library"><X size={20} /><span>Back to library</span></button></div>
          <div className="preview-stage"><div className={`preview-artboard ${shape === 'none' ? 'no-shape' : ''}`} style={previewStyle}><PreviewIcon size={shape === 'none' ? 104 : 92} color={iconColor} strokeWidth={1.65} /></div><span className="preview-caption">Icon preview</span></div>
          <div className="selected-name"><div className="selected-name-icon"><PreviewIcon size={17} /></div><div><strong>{activeIcon.name}</strong><span>{activeIcon.family} · <a href={activeIcon.licenseUrl} target="_blank" rel="noreferrer" title="Review copyright notices and license terms. Trademarks and logos may have additional restrictions.">{activeIcon.license}</a></span></div><span className="selected-check"><Check size={14} /></span></div>
          <div className="editor-controls">
            <div className="control-group"><div className="control-label">Background shape</div><div className="shape-options"><button type="button" className={shape === 'none' ? 'chosen' : ''} onClick={() => changeShape('none')} aria-pressed={shape === 'none'}><span className="shape-none" aria-hidden="true" />Transparent</button><button type="button" className={shape === 'square' ? 'chosen' : ''} onClick={() => changeShape('square')} aria-pressed={shape === 'square'}><span className="shape-square" aria-hidden="true" />Square</button><button type="button" className={shape === 'circle' ? 'chosen' : ''} onClick={() => changeShape('circle')} aria-pressed={shape === 'circle'}><span className="shape-circle" aria-hidden="true" />Circle</button></div></div>
            {shape === 'square' && <label className="radius-control"><span>Corner radius <strong>{radius}px</strong></span><input type="range" min="0" max="100" value={radius} onChange={(event) => setRadius(Number(event.target.value))} onPointerUp={(event) => commitRadius(event.currentTarget)} onKeyUp={(event) => commitRadius(event.currentTarget)} onBlur={(event) => commitRadius(event.currentTarget)} /></label>}
            {shape !== 'none' && <div className="border-controls"><label className="border-toggle"><input type="checkbox" checked={borderEnabled} onChange={(event) => { setBorderEnabled(event.target.checked); trackEvent('customize_icon', { icon_name: activeIcon.name, icon_family: activeIcon.family, customization_type: 'background_border', customization_value: event.target.checked ? 'enabled' : 'disabled' }) }} /><span>Border</span></label>{borderEnabled && <label className="radius-control"><span>Border width <strong>{borderWidth}px</strong></span><input type="range" min="1" max="32" value={borderWidth} onChange={(event) => setBorderWidth(Number(event.target.value))} onPointerUp={(event) => { const value = Number(event.currentTarget.value); if (lastBorderWidthEventRef.current !== value) { lastBorderWidthEventRef.current = value; trackEvent('customize_icon', { icon_name: activeIcon.name, icon_family: activeIcon.family, customization_type: 'border_width', customization_value: String(value) }) } }} onKeyUp={(event) => { const value = Number(event.currentTarget.value); if (lastBorderWidthEventRef.current !== value) { lastBorderWidthEventRef.current = value; trackEvent('customize_icon', { icon_name: activeIcon.name, icon_family: activeIcon.family, customization_type: 'border_width', customization_value: String(value) }) } }} /></label>}</div>}
            {shape !== 'none' && <div className="color-row"><div><span className="control-label">Background color</span><ColorPicker label="background" value={backgroundColor} onChange={(color, remember) => changeColor('background_color', color, remember)} recentColors={recentColors} /></div></div>}
            <div className="color-row icon-color-row"><div><span className="control-label">Icon color</span><ColorPicker label="icon" value={iconColor} onChange={(color, remember) => changeColor('icon_color', color, remember)} recentColors={recentColors} /></div></div>
          </div>
          <div className="export-area">
            <div className="export-title"><span>Export icon</span><span className="export-size">{pngSizes.length > 1 ? `${pngSizes.length} PNG sizes` : pngSizes.length === 1 ? `PNG: ${pngSizes[0]} × ${pngSizes[0]} px` : 'No PNG size'}</span></div>
            <p className="svg-size-note">SVG downloads as one scalable vector (24 × 24 px default). PNG sizes apply only to PNG downloads.</p>
            <div className="png-size-picker">
              <button type="button" className={`png-size-toggle ${pngSizesOpen ? 'is-open' : ''}`} aria-expanded={pngSizesOpen} onClick={() => setPngSizesOpen((open) => !open)}>PNG sizes <span>{pngSizes.length} selected</span><ChevronDown size={15} className="disclosure-chevron" /></button>
              <div className={`png-size-options ${pngSizesOpen ? 'is-open' : ''}`} aria-hidden={!pngSizesOpen} inert={!pngSizesOpen}>
                <div className="png-size-shortcuts"><button type="button" onClick={() => setPngSizes(COMMON_PNG_SIZES)}>Common</button><button type="button" onClick={() => setPngSizes(PNG_SIZES)}>All</button><button type="button" onClick={() => setPngSizes([])}>Clear</button></div>
                <div className="png-size-grid">{PNG_SIZES.map((size) => <label key={size}><input type="checkbox" checked={pngSizes.includes(size)} onChange={(event) => setPngSize(size, event.target.checked)} /><span>{size} px</span></label>)}</div>
              </div>
            </div>
            <div className="export-buttons"><button type="button" className="export-button secondary" onClick={() => downloadIcon(activeIcon, 'svg', { iconColor, backgroundColor, shape, radius, borderEnabled, borderWidth })}><span>Download SVG</span><Download size={16} /></button><button type="button" className="export-button primary" disabled={!pngSizes.length} onClick={() => downloadIcon(activeIcon, 'png', { iconColor, backgroundColor, shape, radius, borderEnabled, borderWidth }, pngSizes)}><span>{pngSizes.length > 1 ? `Download ${pngSizes.length} PNGs (.zip)` : 'Download PNG'}</span><Download size={16} /></button></div>
          </div>
        </aside>
      </section>
      </main>
      <footer className="footer">
        <div className="footer-info">
          <div className="footer-info-inner">
            <div>
              <h2>How to download free icons</h2>
              <p>Search by name or icon set, then choose the icon color and background. Download a scalable SVG or select one or more PNG sizes, from 16 to 1024 px.</p>
              <p>Keep the background transparent, or add a circle or rounded square in a custom color.</p>
            </div>
            <div>
              <h2>Icon sets and third-party licenses</h2>
              <p>Icons come from open-source sets under MIT or ISC licenses. Personal and commercial use is allowed when copyright notices and license terms are followed. Trademarks and logos may have additional restrictions.</p>
              <ul className="license-list">
                {families.map(family => <li key={family.key}><a className="license-item" href={family.licenseUrl} target="_blank" rel="noreferrer"><strong>{family.label}</strong><span>{family.license}</span></a></li>)}
                <li><a className="license-item" href="https://github.com/101arrowz/fflate" target="_blank" rel="noreferrer"><strong>fflate</strong><span>MIT, ZIP compression</span></a></li>
              </ul>
            </div>
          </div>
        </div>
        <div className="footer-bottom">
          <div className="footer-bottom-inner">
            <p className="footer-credit">{"\u00a9"} {new Date().getFullYear()} <strong>Jonatha L. Teixeira</strong></p>
            <nav className="footer-links" aria-label="Author links">
              <a className="footer-social" href="https://www.linkedin.com/in/jonatha-l-teixeira-jlt/" target="_blank" rel="noreferrer" aria-label="Jonatha L. Teixeira on LinkedIn"><FaLinkedinIn size={17} aria-hidden="true" /><span>LinkedIn</span></a>
              <a className="footer-social" href="https://github.com/jonathatbusiness/" target="_blank" rel="noreferrer" aria-label="Jonatha L. Teixeira on GitHub"><FaGithub size={17} aria-hidden="true" /><span>GitHub</span></a>
              <a href="#top" className="back-top" title="Back to top" aria-label="Back to top"><ArrowUp size={18} aria-hidden="true" /></a>
            </nav>
          </div>
        </div>
      </footer>
    </div>
  )
}

export default App
