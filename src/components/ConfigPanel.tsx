import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Ic } from './Icono'
import { useSimuladorStore } from '../store'
import { useUIStore, type Densidad, type ZoomLevel } from '../uiStore'
import { MenuPersonas } from './MenuPersonas'

const DENSIDAD_OPTS: { value: Densidad; label: string }[] = [
  { value: 'compacta', label: 'S' },
  { value: 'comoda',   label: 'M' },
  { value: 'amplia',   label: 'L' },
]

const ZOOM_OPTS: { value: ZoomLevel; label: string }[] = [
  { value: 'dias',       label: 'Días' },
  { value: 'semanas',    label: 'Semanas' },
  { value: 'meses',      label: 'Meses' },
  { value: 'trimestres', label: 'Trimestres' },
]

/**
 * Controles de vista de la app: SOLO los que se tocan durante una reunión mirando el tablero
 * (zoom, por cuenta o por persona, Hoy, alto de fila, expandir). Todo lo demás —Personas,
 * Equipo, Agregar cuenta, Deshacer, Replanificar, Importar, Exportar, Resumen PDF, el
 * planificador, vaciar y reset— vive en "···" (spec 2026-09-22, §1). Nada se borró: un control
 * escondido sigue siendo un control, y los atajos (Ctrl+Z) siguen funcionando igual.
 *
 * Desde el 22/09/2026 (pedido de Willy) esto NO es una franja propia: devuelve los controles
 * sueltos y el header los pone en la misma fila que las pestañas. Eran dos barras apiladas de
 * 56 + 45 px antes de que empezara el contenido; ahora es una sola. Por eso acá no hay
 * contenedor, ni fondo, ni borde: los pone quien lo usa.
 */
export function ConfigPanel() {
  const {
    violaciones, resetToSeed, exportarJSON, exportOmiteConfidencial, importarJSON,
    clearAsignaciones, asignaciones, historial, undo, autoPlanificarPendientes, replanificarDesdeElCorte, replanificarRespetandoCapacidad,
    iniciarEscenario,
  } = useSimuladorStore()
  const {
    vista, mostrarCarga, mostrarDep, mostrarConflictos, toggleCarga, toggleDep, toggleConflictos,
    setResumen, timelineFull, toggleTimelineFull, zoom, setZoom, irHoy, modoMovimiento, setModoMovimiento, densidad, setDensidad,
    ocultarPersonasSinCarga, modoFilas, setModoFilas, abrirComoSeArmo, mostrarRail, toggleRail, abrirModal,
    panelEscenario, setPanelEscenario, setVista,
  } = useUIStore()
  const [masAbierto, setMasAbierto] = useState(false)
  const [zoomAbierto, setZoomAbierto] = useState(false)
  const masRef = useRef<HTMLDivElement>(null)
  const zoomRef = useRef<HTMLDivElement>(null)

  const enTimeline = vista === 'timeline'
  const rojos = violaciones.filter(v => v.severidad === 'rojo').length
  const ambar = violaciones.filter(v => v.severidad === 'ambar').length

  // Cierra los menús desplegables al hacer click afuera.
  useEffect(() => {
    if (!masAbierto && !zoomAbierto) return
    function onClick(e: MouseEvent) {
      if (masRef.current && !masRef.current.contains(e.target as Node)) setMasAbierto(false)
      if (zoomRef.current && !zoomRef.current.contains(e.target as Node)) setZoomAbierto(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [masAbierto, zoomAbierto])

  function handleAutoPlanificar() {
    setMasAbierto(false)
    const { creadas } = autoPlanificarPendientes()
    if (creadas === 0) alert('No hay fases pendientes: todas las cuentas ya tienen Relevamiento, Configuración y Pruebas.')
  }

  function handleReplanificar() {
    const r = replanificarDesdeElCorte()
    const partes = [`${r.replanificadas} cuenta${r.replanificadas !== 1 ? 's' : ''} rearmada${r.replanificadas !== 1 ? 's' : ''} desde su corte.`]
    if (r.sinCorte.length) partes.push(`Sin corte de novedades (no se tocaron): ${r.sinCorte.join(', ')}.`)
    if (r.sinLugar.length) partes.push(`Sin lugar antes del corte (no se tocaron): ${r.sinLugar.join(', ')}.`)
    alert(partes.join('\n'))
  }

  function handleReplanificarCapacidad() {
    const r = replanificarRespetandoCapacidad()
    const partes = [`${r.replanificadas.length} cuenta${r.replanificadas.length !== 1 ? 's' : ''} rearmada${r.replanificadas.length !== 1 ? 's' : ''} respetando capacidad.`]
    if (r.noEntran.length) partes.push(`No entran en su mes (quedaron como estaban):\n${r.noEntran.map(n => `· ${n.nombre}: ${n.motivo}`).join('\n')}`)
    if (r.enCurso.length) partes.push(`Ya arrancaron, no se tocaron: ${r.enCurso.join(', ')}.`)
    alert(partes.join('\n\n'))
  }

  function handleImport() {
    const input = document.createElement('input')
    input.type = 'file'; input.accept = '.json'
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0]
      if (!file) return
      const reader = new FileReader()
      reader.onload = (ev) => {
        const r = importarJSON(ev.target?.result as string)
        const L: string[] = []
        if (!r.ok) {
          L.push(`No se importó "${file.name}". El archivo tiene problemas de forma:`, '')
          for (const e of r.errores) L.push(`• ${e}`)
          L.push('', 'El plan que estaba cargado sigue igual.')
        } else {
          // Se guarda el nombre del archivo para poder decir de qué plan es el video
          // del resumen ejecutivo ("Plan v3 · 10 de septiembre de 2026").
          useUIStore.getState().setNombrePlan(file.name.replace(/\.json$/i, ''))
          // Un plan nuevo cierra el escenario (el store suelta la base): que el panel no abra otro solo.
          useUIStore.getState().setPanelEscenario(false)
          L.push(`Importado "${file.name}": ${r.resumen.personas} personas, ${r.resumen.proyectos} cuentas, ${r.resumen.asignaciones} fases.`)
          if (r.resumen.sinAsignar) L.push(`${r.resumen.sinAsignar} fase${r.resumen.sinAsignar !== 1 ? 's' : ''} quedan en la fila "Sin asignar".`)
          if (r.avisos.length) { L.push('', 'Para mirar:'); for (const a of r.avisos.slice(0, 10)) L.push(`• ${a}`); if (r.avisos.length > 10) L.push(`• … y ${r.avisos.length - 10} más`) }
          // Las filas sin carga arrancan ocultas (se vuelven a ver con "Personas → Ver todas").
          const { personas, asignaciones: asig } = useSimuladorStore.getState()
          ocultarPersonasSinCarga(personas.filter(p => !asig.some(a => a.persona_id === p.id && !a.es_bloqueo)).map(p => p.id))
        }
        alert(L.join('\n'))
      }
      reader.readAsText(file)
    }
    input.click()
  }

  function handleExport() {
    if (exportOmiteConfidencial()) {
      alert('El plan se exporta SIN el bloque confidencial (equipo_confidencial): la pestaña "Disponibilidad" está bloqueada en esta sesión. Desbloqueala antes de exportar si lo necesitás en el archivo.')
    }
    const blob = new Blob([exportarJSON()], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = 'plan-migracion.json'; a.click()
    URL.revokeObjectURL(url)
  }

  const zoomLabel = ZOOM_OPTS.find(z => z.value === zoom)?.label ?? 'Zoom'

  return (
    <>
        {enTimeline && (
          <>
            {/* Zoom como desplegable: se toca una vez por reunión, no merece cuatro botones. */}
            <div ref={zoomRef} style={{ position: 'relative', flexShrink: 0 }}>
              <button onClick={() => setZoomAbierto(v => !v)} style={{ ...pillBtn, display: 'flex', alignItems: 'center', gap: 5, ...(zoomAbierto ? activePill : {}) }} title="Escala de tiempo del timeline">
                {zoomLabel} <span style={{ fontSize: 12 }}>▾</span>
              </button>
              {zoomAbierto && (
                <div style={menuStyle}>
                  {ZOOM_OPTS.map(z => (
                    <MenuItem key={z.value} onClick={() => { setZoom(z.value); setZoomAbierto(false) }}>
                      <span style={{ width: 14, display: 'inline-block', color: 'var(--celeste-dark)' }}>{zoom === z.value ? '✓' : ''}</span>{z.label}
                    </MenuItem>
                  ))}
                </div>
              )}
            </div>

            {/* Qué es cada fila: una cuenta con sus fases y la carga del equipo debajo, o una persona (vista original) */}
            <div style={{ display: 'flex', border: '1.5px solid var(--line)', borderRadius: 9999, overflow: 'hidden', flexShrink: 0 }}
              title="Por cuenta: una fila por cuenta con sus fases y la carga semanal del equipo debajo. Por persona: una fila por persona.">
              {([['cuenta', 'Cuenta'], ['persona', 'Persona']] as const).map(([v, l]) => (
                <button key={v} onClick={() => setModoFilas(v)}
                  style={{ padding: '4px 10px', border: 'none', background: modoFilas === v ? 'var(--accion)' : 'var(--white)', color: modoFilas === v ? 'var(--accion-tx)' : 'var(--t2)', fontSize: 12, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                  {l}
                </button>
              ))}
            </div>

            <button onClick={irHoy} style={{ ...pillBtn, display: 'flex', alignItems: 'center', gap: 5, borderColor: 'var(--celeste-border)', color: 'var(--celeste-dark)', flexShrink: 0 }} title="Centrar el timeline en el día de hoy">
              <Ic n="hoy" /> Hoy
            </button>

            {/* Alto de fila y Expandir suben a la barra: son los dos controles de vista que
                Willy toca en la reunión para que entren más filas en pantalla. */}
            <Segmentos>
              {DENSIDAD_OPTS.map(d => (
                <Seg key={d.value} activo={densidad === d.value} onClick={() => setDensidad(d.value)} title={`Alto de fila ${d.value}`}>{d.label}</Seg>
              ))}
            </Segmentos>

            {/* Escenario (23/10/2026): abre el panel de palancas arriba del Timeline y guarda una
                copia del plan para comparar. El plan no cambia hasta que se aplica. */}
            <button onClick={() => { if (!panelEscenario) iniciarEscenario(); setPanelEscenario(!panelEscenario) }}
              style={{ ...pillBtn, flexShrink: 0, ...(panelEscenario ? activePill : {}) }}
              title="Probar un escenario: subir el tope de cuentas abiertas, darle más horas a alguien o dejarlo llegar al 120 %, rearmar el calendario y compararlo con el plan">
              Escenario
            </button>

            <button onClick={toggleTimelineFull} style={{ ...pillBtn, flexShrink: 0, padding: '4px 8px', ...(timelineFull ? activePill : {}) }}
              title={timelineFull ? 'Expandir timeline: volver a mostrar el panel de la cuenta' : 'Expandir timeline: usar todo el ancho para el calendario'}>
              <Ic n="ampliar" />
            </button>

            <Divider />
          </>
        )}

        {/* Menú "···": todo lo que no es un control de vista. Nada se borró. */}
        <div ref={masRef} style={{ position: 'relative', flexShrink: 0 }}>
          <button onClick={() => setMasAbierto(v => !v)} style={{ ...actionBtn, padding: '5px 10px', ...(masAbierto ? activePill : {}) }} title="Más opciones: personas, plan, archivo, planificador, vaciar o resetear">
            ···
          </button>
          {masAbierto && (
            <div style={{ ...menuStyle, minWidth: 250 }}>
              {enTimeline && (
                <>
                  <MenuTitulo>Timeline</MenuTitulo>
                  <MenuFila label="Personas"><MenuPersonas /></MenuFila>
                  <MenuFila label="Al mover">
                    <Segmentos>
                      <Seg activo={modoMovimiento === 'flexible'} onClick={() => setModoMovimiento('flexible')} title="Arrastrar mueve solo la tarea (Shift = esta fase y las siguientes)"><Ic n="rayo" /> Flexible</Seg>
                      <Seg activo={modoMovimiento === 'estricto'} onClick={() => setModoMovimiento('estricto')} title="Arrastrar mueve esta fase y las siguientes de la cuenta (Shift = solo esta tarea)"><Ic n="enlace" /> Estricto</Seg>
                    </Segmentos>
                  </MenuFila>
                  <MenuCheck checked={mostrarConflictos} onClick={toggleConflictos}>Resaltar conflictos</MenuCheck>
                  <MenuCheck checked={mostrarCarga} onClick={toggleCarga}>Carga semanal</MenuCheck>
                  <MenuCheck checked={mostrarDep} onClick={toggleDep}>Dependencias</MenuCheck>
                  <MenuCheck checked={mostrarRail} onClick={toggleRail}>Columna de cuentas</MenuCheck>
                  <MenuDivider />
                </>
              )}
              <MenuTitulo>Plan</MenuTitulo>
              <MenuItem onClick={() => { setMasAbierto(false); abrirModal('equipo') }} title="Personas, jornada, disponibilidad y vacaciones"><Ic n="personas" /> Equipo</MenuItem>
              <MenuItem onClick={() => { setMasAbierto(false); abrirModal('cuenta') }} title="Agregar una cuenta al plan">+ Agregar cuenta</MenuItem>
              <MenuItem onClick={undo} disabled={!historial.length} title="Deshacer el último cambio (Ctrl+Z)">↩ Deshacer</MenuItem>
              <MenuItem onClick={() => { setMasAbierto(false); handleReplanificar() }}
                title="Rearma las fechas de cada cuenta hacia atrás desde el corte de novedades de su mes de salida: margen mínimo, blackout, lunes y feriados. No cambia quién hace qué ni cuánto dura cada fase.">
                <Ic n="brujula" /> Replanificar desde el corte
              </MenuItem>
              <MenuItem onClick={() => { setMasAbierto(false); handleReplanificarCapacidad() }}
                title="Rearma cada cuenta que todavía no arrancó con el mes que tiene, buscando dónde entra cada tarea: nadie por encima del 100 % en ningún día, vacaciones, blackout, tope de cuentas en paralelo y máximo de meses abierta. Las que salen antes eligen primero. Avisa cuáles no entran.">
                <Ic n="personas" /> Replanificar respetando capacidad
              </MenuItem>
              <MenuItem onClick={() => { setMasAbierto(false); iniciarEscenario(); setPanelEscenario(true); setVista('timeline') }}
                title="Guarda una copia del plan y abre las palancas: tope de cuentas abiertas, jornada y hasta cuánto puede cargarse cada persona. Nada cambia en el plan hasta que lo aplicás.">
                <Ic n="prueba" /> Probar un escenario
              </MenuItem>
              <MenuItem onClick={handleAutoPlanificar} title="Encadena Relevamiento → Configuración → Pruebas para las cuentas sin fases, buscando hueco libre."><Ic n="auto" /> Planificar pendientes</MenuItem>
              <MenuItem
                onClick={() => { setMasAbierto(false); if (asignaciones.length && confirm(`¿Eliminar las ${asignaciones.length} asignaciones? Las cuentas y el equipo se mantienen, pero quedan sin planificar.`)) clearAsignaciones() }}
                disabled={!asignaciones.length} tono="error" title="Eliminar todas las asignaciones del plan">
                <Ic n="borrar" /> Vaciar asignaciones
              </MenuItem>
              <MenuItem
                onClick={() => { setMasAbierto(false); if (confirm('¿Resetear al plan original del seed?')) resetToSeed() }}
                tono="error" title="Volver al seed original">
                ↺ Reset
              </MenuItem>

              <MenuDivider />
              <MenuTitulo>Archivo</MenuTitulo>
              <MenuItem onClick={() => { setMasAbierto(false); handleImport() }} title="Importar plan desde JSON (valida el archivo antes de cargarlo)">↑ Importar</MenuItem>
              <MenuItem onClick={() => { setMasAbierto(false); handleExport() }} title="Exportar plan como JSON">↓ Exportar</MenuItem>
              <MenuItem onClick={() => { setMasAbierto(false); setResumen(true) }} title="Resumen ejecutivo imprimible, para llevarse de la reunión"><Ic n="hoja" /> Resumen PDF</MenuItem>
            </div>
          )}
        </div>

        {/* El acceso al modal explicativo (antes vivía al final de la IntroBar, que se sacó).
            Con todo en una fila el texto no entraba: queda como "?" con su title. */}
        <button onClick={abrirComoSeArmo} style={{ width: 26, height: 26, borderRadius: 9999, border: '1.5px solid var(--celeste-border)', background: 'var(--white)', color: 'var(--celeste-dark)', fontSize: 13, fontWeight: 700, cursor: 'pointer', flexShrink: 0, lineHeight: 1, padding: 0 }}
          title="Cómo se armó este plan: de dónde salen las horas, los tiers, los cortes y las reglas">
          ?
        </button>

        {/* Estado del plan. Al fondo de la barra, contra el borde derecho: en una sola fila
            el número es lo último que se lee y lo primero que se busca. */}
        <div style={{ display: 'flex', gap: 6, marginLeft: 'auto', flexShrink: 0 }}>
          {rojos > 0 && <span style={chip('var(--error-bg)', 'var(--error-tx)', 'var(--error-bd)')} title={`${rojos} conflicto${rojos !== 1 ? 's' : ''} en el plan`}>⚠ {rojos}</span>}
          {ambar > 0 && <span style={chip('var(--warn-bg)', 'var(--warn-tx)', 'var(--warn-bd)')} title={`${ambar} aviso${ambar !== 1 ? 's' : ''} en el plan`}><Ic n="rayo" /> {ambar}</span>}
          {rojos === 0 && ambar === 0 && <span style={chip('var(--ok-bg)', 'var(--ok-tx)', 'var(--ok-bd)')} title="Ninguna regla del plan está en rojo ni en ámbar">✓</span>}
        </div>
    </>
  )
}

/** Separador vertical fino entre grupos de controles. */
function Divider() {
  return <div style={{ width: 1, height: 20, background: 'var(--line)', flexShrink: 0 }} />
}

function MenuDivider() {
  return <div style={{ height: 1, background: 'var(--line-soft)', margin: '4px 2px' }} />
}

function MenuTitulo({ children }: { children: ReactNode }) {
  return <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--t3)', padding: '4px 10px 0' }}>{children}</div>
}

function MenuFila({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '4px 10px' }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--t2)', whiteSpace: 'nowrap' }}>{label}</span>
      {children}
    </div>
  )
}

function Segmentos({ children }: { children: ReactNode }) {
  return <div style={{ display: 'flex', border: '1.5px solid var(--line)', borderRadius: 9999, overflow: 'hidden', flexShrink: 0 }}>{children}</div>
}

function Seg({ activo, onClick, title, children }: { activo: boolean; onClick: () => void; title?: string; children: ReactNode }) {
  return (
    <button onClick={onClick} title={title}
      style={{ padding: '3px 10px', border: 'none', background: activo ? 'var(--accion)' : 'var(--white)', color: activo ? 'var(--accion-tx)' : 'var(--t2)', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
      {children}
    </button>
  )
}

function MenuCheck({ checked, onClick, children }: { checked: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} style={{
      display: 'flex', alignItems: 'center', gap: 8, textAlign: 'left', width: '100%',
      padding: '6px 10px', border: 'none', borderRadius: 8, background: 'transparent',
      color: 'var(--t1)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
    }}
      onMouseEnter={e => { e.currentTarget.style.background = 'var(--paper)' }}
      onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}>
      <span style={{ width: 14, height: 14, borderRadius: 4, border: `1.5px solid ${checked ? 'var(--celeste)' : 'var(--line)'}`, background: checked ? 'var(--accion)' : 'transparent', color: 'var(--accion-tx)', fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        {checked ? '✓' : ''}
      </span>
      {children}
    </button>
  )
}

function MenuItem({ children, onClick, disabled, tono, title }: {
  children: ReactNode; onClick: () => void; disabled?: boolean; tono?: 'error'; title?: string
}) {
  return (
    <button onClick={onClick} disabled={disabled} title={title} style={{
      display: 'flex', alignItems: 'center', gap: 7, textAlign: 'left', width: '100%',
      padding: '7px 10px', border: 'none', borderRadius: 8, background: 'transparent',
      color: disabled ? 'var(--t3)' : tono === 'error' ? 'var(--error-tx)' : 'var(--t1)',
      fontSize: 12.5, fontWeight: 600, cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.5 : 1,
    }}
      onMouseEnter={e => { if (!disabled) e.currentTarget.style.background = 'var(--paper)' }}
      onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}>
      {children}
    </button>
  )
}

const menuStyle: CSSProperties = {
  position: 'absolute', top: 'calc(100% + 6px)', left: 0, zIndex: 100, minWidth: 150,
  background: 'var(--white)', border: '1px solid var(--line)', borderRadius: 12, boxShadow: 'var(--sh)',
  padding: 8, display: 'flex', flexDirection: 'column', gap: 4,
}
const pillBtn: CSSProperties = {
  padding: '4px 10px', borderWidth: 1.5, borderStyle: 'solid', borderColor: 'var(--line)', borderRadius: 9999, background: 'var(--white)',
  cursor: 'pointer', fontSize: 12, fontWeight: 600, color: 'var(--t2)', whiteSpace: 'nowrap',
}
const activePill: CSSProperties = { background: 'var(--accion)', color: 'var(--accion-tx)', borderColor: 'var(--celeste)' }
const actionBtn: CSSProperties = {
  padding: '5px 12px', borderWidth: 1.5, borderStyle: 'solid', borderColor: 'var(--line)', borderRadius: 9999, background: 'var(--white)',
  cursor: 'pointer', fontSize: 12, fontWeight: 600, color: 'var(--t1)', whiteSpace: 'nowrap', flexShrink: 0,
}
function chip(bg: string, tx: string, bd: string): CSSProperties {
  return { background: bg, color: tx, border: `1px solid ${bd}`, borderRadius: 9999, padding: '3px 9px', fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }
}
