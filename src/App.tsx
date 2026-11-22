import { createClient } from "@supabase/supabase-js"
import {
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"

type Measurement = { value: number time: string timestamp: number }
type SerialPortLike = {
  readable: ReadableStream<Uint8Array> | null
  open(options: { baudRate: number }): Promise<void>
  close(): Promise<void>
}
type SerialApi = { requestPort(): Promise<SerialPortLike> }
type PressureState = "ORDER" | "DISPLACEMENT" | "DISORDER" | "COLLAPSE"

const SENSOR_MAX = 1023
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
const supabase =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey)
    : null

const clamp = (value: number, min = 0, max = 1) =>
  Math.min(Math.max(value, min), max)

function getPressureState(pressure: number): PressureState {
  if (pressure < 0.2) return "ORDER"
  if (pressure < 0.5) return "DISPLACEMENT"
  if (pressure < 0.8) return "DISORDER"
  return "COLLAPSE"
}

function useSpringValue(target: number) {
  const [value, setValue] = useState(target)
  const current = useRef(target)
  const velocity = useRef(0)
  const frame = useRef<number | null>(null)

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      current.current = target
      velocity.current = 0
      setValue(target)
      return
    }
    const animate = () => {
      const displacement = target - current.current
      velocity.current = (velocity.current + displacement * 0.075) * 0.8
      current.current += velocity.current
      if (
        Math.abs(displacement) < 0.0004 &&
        Math.abs(velocity.current) < 0.0004
      ) {
        current.current = target
        velocity.current = 0
        setValue(target)
        frame.current = null
        return
      }
      setValue(current.current)
      frame.current = requestAnimationFrame(animate)
    }
    if (frame.current !== null) cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(animate)
    return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current)
    }
  }, [target])
  return clamp(value)
}

function SplitWord({
  children,
  className = "",
  seed = 0,
}: {
  children: string
  className?: string
  seed?: number
}) {
  return (
    <span className={`split-word ${className}`} aria-label={children}>
      {children.split("").map((letter, index) => {
        const direction = (index + seed) % 2 ? 1 : -1
        const x = direction * (18 + ((index * 31 + seed * 13) % 92))
        const y = -direction * (12 + ((index * 23 + seed * 7) % 74))
        const r = direction * (2 + ((index * 7 + seed) % 12))
        return (
          <span
            aria-hidden="true"
            className="kinetic-letter"
            key={`${letter}-${index}`}
            style={{ "--x": x, "--y": y, "--r": r } as CSSProperties}
          >
            {letter === " " ? "\u00A0" : letter}
          </span>
        )
      })}
    </span>
  )
}

const microCopy = [
  "DIGITAL EXPERIMENT / 001",
  "FSR402",
  "INPUT SIGNAL",
  "PHYSICAL INTERACTION",
  "GRID COORDINATE",
  "TYPOGRAPHIC SYSTEM",
  "FORCE / MOTION",
  "STATE 001",
  "SENSOR DATA",
  "EXPERIMENT 2026",
  "001",
  "026",
  "100",
  "2026",
  "078",
  "12.04",
  "0.00",
  "ORDER / DISORDER",
  "APPLIED FORCE",
  "RETURN TO ORIGIN",
  "X 04 / Y 09",
  "SIGNAL ACTIVE",
  "MATTER / TYPE",
  "BAUD 115200",
]

function MicroField({ count = 64 }: { count?: number }) {
  return (
    <div className="micro-field" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => {
        const direction = index % 2 ? 1 : -1
        return (
          <span
            key={index}
            style={
              {
                "--i": index,
                "--x": direction * (14 + ((index * 37) % 150)),
                "--y": -direction * (10 + ((index * 53) % 110)),
                "--r": direction * ((index * 7) % 19),
              } as CSSProperties
            }
          >
            {microCopy[index % microCopy.length]}
          </span>
        )
      })}
    </div>
  )
}

function GridLines() {
  return <div className="grid-lines" aria-hidden="true" />
}

function EditorialImage({
  crop,
  className = "",
  label,
}: {
  crop: "hand" | "face" | "plastic" | "fabric"
  className?: string
  label: string
}) {
  return (
    <figure className={`editorial-image ${className}`}>
      <div
        className={`image-crop crop-${crop}`}
        role="img"
        aria-label={label}
      />
      <figcaption>
        <span>{label}</span>
        <span>IMG / {crop.toUpperCase()}</span>
      </figcaption>
    </figure>
  )
}

function PressureTrace({ values }: { values: number[] }) {
  const source = values.length > 1 ? values.slice(-32) : [0, values[0] ?? 0]
  const points = source
    .map(
      (value, index) =>
        `${(index / (source.length - 1)) * 100},${100 - clamp(value) * 100}`,
    )
    .join(" ")
  return (
    <svg
      className="pressure-trace"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-label="Recent pressure signal"
    >
      <polyline points={points} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

function SystemNode({
  index,
  title,
  children,
}: {
  index: string
  title: string
  children: ReactNode
}) {
  return (
    <div className="system-node">
      <span>{index}</span>
      <strong>{title}</strong>
      <p>{children}</p>
    </div>
  )
}

export default function App() {
  const [serialMeasurements, setSerialMeasurements] = useState<Measurement[]>(
    [],
  )
  const [supabaseMeasurements, setSupabaseMeasurements] =
    useState<Measurement[]>([])
  const [supabaseStatus, setSupabaseStatus] =
    useState<"Connecting" | "Connected" | "Not configured" | "Error" | "Disconnected">(
      "Connecting",
    )
  const [supabaseError, setSupabaseError] = useState("")
  const [serialConnected, setSerialConnected] = useState(false)
  const [serialError, setSerialError] = useState("")
  const [previewPressure, setPreviewPressure] = useState(0)
  const [pointerPressure, setPointerPressure] = useState<number | null>(null)
  const [previewHistory, setPreviewHistory] = useState<number[]>([0])
  const portRef = useRef<SerialPortLike | null>(null)
  const readerRef = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null)
  const readTaskRef = useRef<Promise<void> | null>(null)
  const disconnectRequestedRef = useRef(false)
  const pointerReleaseRef = useRef<number | null>(null)

  useEffect(() => {
    if (!supabase) {
      setSupabaseStatus("Not configured")
      setSupabaseError("Supabase environment variables are not configured.")
      return
    }
    let active = true
    setSupabaseStatus("Connecting")
    setSupabaseError("")
    async function loadRecentReadings() {
      const { data, error } = await supabase!
        .from("readings")
        .select("value, created_at")
        .order("created_at", { ascending: false })
        .limit(100)
      if (!active) return
      if (error) {
        setSupabaseStatus("Error")
        setSupabaseError(error.message)
        return
      }
      const readings = (data ?? [])
        .map((row) => {
          const timestamp = Date.parse(row.created_at)
          const value = Number(row.value)
          return Number.isFinite(timestamp) &&
            Number.isFinite(value) &&
            value >= 0 &&
            value <= SENSOR_MAX
            ? {
                time: new Date(timestamp).toLocaleTimeString(),
                value,
                timestamp,
              }
            : null
        })
        .filter((reading): reading is Measurement => reading !== null)
        .reverse()
      setSupabaseMeasurements(readings)
    }
    void loadRecentReadings()
    const channel = supabase
      .channel("readings-insert-feed")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "readings" },
        (payload) => {
          const row = payload.new as {
            value?: unknown
            created_at?: unknown
          }
          const value = Number(row.value)
          const timestamp =
            typeof row.created_at === "string"
              ? Date.parse(row.created_at)
              : Date.now()
          if (
            !Number.isFinite(value) ||
            value < 0 ||
            value > SENSOR_MAX ||
            !Number.isFinite(timestamp)
          )
            return
          setSupabaseMeasurements((current) =>
            [
              ...current,
              {
                time: new Date(timestamp).toLocaleTimeString(),
                value,
                timestamp,
              },
            ]
              .sort((a, b) => a.timestamp - b.timestamp)
              .slice(-100),
          )
        },
      )
      .subscribe((status, error) => {
        if (!active) return
        if (status === "SUBSCRIBED") setSupabaseStatus("Connected")
        else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setSupabaseStatus("Error")
          setSupabaseError(
            error?.message ?? "Could not connect to the realtime channel.",
          )
        } else if (status === "CLOSED") setSupabaseStatus("Disconnected")
      })
    return () => {
      active = false
      void supabase.removeChannel(channel)
    }
  }, [])

  const activeMeasurements =
    serialConnected && serialMeasurements.length > 0
      ? serialMeasurements
      : supabaseMeasurements
  const hasSensorData = activeMeasurements.length > 0
  const latestMeasurement = hasSensorData ? activeMeasurements.at(-1)! : null
  const latestSensorValue = latestMeasurement?.value ?? null
  const dataSource =
    serialConnected && serialMeasurements.length > 0
      ? "WEB SERIAL"
      : hasSensorData
        ? "SUPABASE"
        : "PREVIEW"
  const targetPressure = hasSensorData
    ? clamp(latestSensorValue! / SENSOR_MAX)
    : (pointerPressure ?? previewPressure)
  const smoothPressure = useSpringValue(targetPressure)
  const state = getPressureState(smoothPressure)
  const activeValues = useMemo(
    () =>
      hasSensorData
        ? activeMeasurements.map((reading) => clamp(reading.value / SENSOR_MAX))
        : previewHistory,
    [activeMeasurements, hasSensorData, previewHistory],
  )

  const updatePreview = (nextValue: number) => {
    const normalized = clamp(nextValue / 100)
    setPreviewPressure(normalized)
    setPreviewHistory((history) => [...history.slice(-31), normalized])
  }

  const startPointerPreview = (event: ReactPointerEvent<HTMLElement>) => {
    if (hasSensorData) return
    const target = event.target as HTMLElement
    if (target.closest("button, a, input, label")) return
    if (pointerReleaseRef.current !== null) {
      window.clearTimeout(pointerReleaseRef.current)
      pointerReleaseRef.current = null
    }
    setPointerPressure(event.pointerType === "mouse" ? 0.92 : 1)
  }

  const endPointerPreview = () => {
    if (hasSensorData) return
    if (pointerReleaseRef.current !== null) {
      window.clearTimeout(pointerReleaseRef.current)
    }
    pointerReleaseRef.current = window.setTimeout(() => {
      setPointerPressure(null)
      pointerReleaseRef.current = null
    }, 220)
  }

  useEffect(
    () => () => {
      if (pointerReleaseRef.current !== null) {
        window.clearTimeout(pointerReleaseRef.current)
      }
    },
    [],
  )

  async function readSerialData(
    port: SerialPortLike,
    reader: ReadableStreamDefaultReader<Uint8Array>,
  ) {
    const decoder = new TextDecoder()
    let buffer = ""
    try {
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        if (!value) continue
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split(/\r?\n/)
        buffer = lines.pop() ?? ""
        for (const line of lines) {
          const trimmed = line.trim()
          if (!/^\d+$/.test(trimmed)) continue
          const sensorValue = Number(trimmed)
          if (sensorValue < 0 || sensorValue > SENSOR_MAX) continue
          const timestamp = Date.now()
          setSerialMeasurements((current) =>
            [
              ...current,
              {
                time: new Date(timestamp).toLocaleTimeString(),
                value: sensorValue,
                timestamp,
              },
            ].slice(-100),
          )
        }
      }
    } catch (error) {
      if (!disconnectRequestedRef.current) {
        setSerialError(
          error instanceof Error
            ? error.message
            : "Could not read sensor data.",
        )
      }
    } finally {
      reader.releaseLock()
      if (readerRef.current === reader) readerRef.current = null
      if (portRef.current === port) {
        portRef.current = null
        try {
          await port.close()
        } catch {
          // The browser may already have closed the port.
        }
        setSerialConnected(false)
      }
    }
  }

  async function connectSerial() {
    const serial = (navigator as Navigator & { serial?: SerialApi }).serial
    if (!serial) {
      setSerialError(
        "Web Serial requires Chrome on localhost or a secure HTTPS connection.",
      )
      return
    }
    setSerialError("")
    disconnectRequestedRef.current = false
    try {
      const port = await serial.requestPort()
      portRef.current = port
      await port.open({ baudRate: 115200 })
      if (!port.readable) throw new Error("The serial port is not readable.")
      const reader = port.readable.getReader()
      readerRef.current = reader
      setSerialConnected(true)
      readTaskRef.current = readSerialData(port, reader)
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "NotFoundError")) {
        setSerialError(
          error instanceof Error
            ? error.message
            : "Could not connect the sensor.",
        )
      }
      const port = portRef.current
      portRef.current = null
      if (port) {
        try {
          await port.close()
        } catch {
          // The port may not have opened successfully.
        }
      }
      setSerialConnected(false)
    }
  }

  async function disconnectSerial() {
    disconnectRequestedRef.current = true
    const reader = readerRef.current
    const port = portRef.current
    if (reader) {
      try {
        await reader.cancel()
      } catch {
        // The reader may already be closed.
      }
    }
    if (readTaskRef.current) {
      await readTaskRef.current
      readTaskRef.current = null
    } else if (port) {
      portRef.current = null
      try {
        await port.close()
      } catch {
        // The port may already be closed.
      }
      setSerialConnected(false)
    }
  }

  const pressureStyle = {
    "--p": smoothPressure,
    "--pressure-percent": `${smoothPressure * 100}%`,
  } as CSSProperties

  return (
    <div className="site-shell" style={pressureStyle}>
      <header className="site-header">
        <a className="monogram" href="#top" aria-label="Break the Grid home">
          B/T/G
        </a>
        <nav aria-label="Main navigation">
          <a href="#experiment">Experiment</a>
          <a href="#process">Process</a>
          <a href="#about">About</a>
        </nav>
        <a className="status-link" href="#sensor">
          <i className={hasSensorData ? "is-live" : ""} />
          {dataSource} / {hasSensorData ? "ACTIVE" : "MODE"}
        </a>
      </header>

      <main
        id="top"
        className={!hasSensorData ? "is-pointer-preview" : ""}
        onPointerDown={startPointerPreview}
        onPointerUp={endPointerPreview}
        onPointerCancel={endPointerPreview}
        onPointerLeave={endPointerPreview}
      >
        <section className="hero" id="experiment">
          <GridLines />
          <div className="hero-index micro-move">EXP—001 / 2026</div>
          <div className="hero-note micro-move">
            ORDER BREAKS
            <br />
            UNDER PRESSURE.
          </div>
          <EditorialImage
            crop="face"
            className="hero-face"
            label="FIGURE UNDER FORCE"
          />
          <EditorialImage
            crop="hand"
            className="hero-hand"
            label="PHYSICAL INPUT"
          />
          <h1>
            <SplitWord seed={1}>BREAK</SplitWord>
            <SplitWord seed={7}>THE GRID</SplitWord>
          </h1>
          <div className="vertical-type micro-move">PRESSURE / TYPOGRAPHY</div>
          <div className="hero-pressure" aria-live="polite">
            <span>INPUT</span>
            <strong>
              {String(Math.round(smoothPressure * 100)).padStart(3, "0")}
            </strong>
            <span>% / {state}</span>
          </div>
          <div className="hero-caption micro-move">
            AN INTERACTIVE TYPOGRAPHIC
            <br />
            SYSTEM CONTROLLED BY FORCE.
          </div>
          <div className="hero-scroll">SCROLL ↓</div>
          {!hasSensorData && (
            <div className="pointer-hint">
              <i />
              CLICK + HOLD TO APPLY FORCE
            </div>
          )}
        </section>

        <section className="control-strip" id="sensor">
          <div className="control-status">
            <span className="section-index">SENSOR / 01</span>
            <strong>
              {hasSensorData ? "SIGNAL RECEIVED" : "PREVIEW MODE"}
            </strong>
            <small>
              {dataSource} · {latestMeasurement?.time ?? supabaseStatus}
            </small>
          </div>
          <button
            className="sensor-button"
            type="button"
            onClick={serialConnected ? disconnectSerial : connectSerial}
          >
            <span>
              {serialConnected ? "DISCONNECT SENSOR" : "CONNECT SENSOR"}
            </span>
            <b>{serialConnected ? "×" : "+"}</b>
          </button>
          {!hasSensorData && (
            <label className="pressure-control">
              <span>
                SIMULATE PRESSURE
                <output>{Math.round(previewPressure * 100)}%</output>
              </span>
              <input
                type="range"
                min="0"
                max="100"
                value={Math.round(previewPressure * 100)}
                onChange={(event) => updatePreview(Number(event.target.value))}
                aria-label="Preview pressure"
              />
            </label>
          )}
          {(serialError || supabaseError) && (
            <p className="sensor-error" role="alert">
              {serialError || supabaseError}
            </p>
          )}
        </section>

        <section className="type-field" id="process">
          <GridLines />
          <div className="section-heading">
            <span className="section-index">02 / TYPOGRAPHIC FIELD</span>
            <p>
              64 INDEPENDENT UNITS
              <br />
              ONE INPUT SIGNAL
            </p>
          </div>
          <div className="field-title">
            <SplitWord seed={12}>ORDER</SplitWord>
            <span className="slash">/</span>
            <SplitWord seed={18}>DISORDER</SplitWord>
          </div>
          <MicroField />
          <div className="field-axis axis-x">X / DISPLACEMENT</div>
          <div className="field-axis axis-y">Y / FORCE</div>
        </section>

        <section className="image-type">
          <GridLines />
          <EditorialImage
            crop="plastic"
            className="plastic-image"
            label="MATERIAL STUDY 02"
          />
          <EditorialImage
            crop="fabric"
            className="fabric-image"
            label="FOLD / COMPRESSION"
          />
          <div className="image-type-copy">
            <span className="section-index">03 / IMAGE + TYPE</span>
            <h2>
              <SplitWord seed={4}>EVERYTHING</SplitWord>
              <SplitWord seed={15}>IS IN PLACE.</SplitWord>
            </h2>
            <p className="micro-move">
              UNTIL IT ISN&apos;T.
              <br />
              FORCE REWRITES THE COMPOSITION.
            </p>
          </div>
          <div className="huge-number micro-move">078</div>
        </section>

        <section className="system-section">
          <div className="system-heading">
            <span className="section-index">04 / THE SYSTEM</span>
            <h2>
              PHYSICAL FORCE
              <br />
              BECOMES MOTION.
            </h2>
          </div>
          <div className="system-flow">
            <SystemNode index="01" title="FSR402">
              PRESSURE CHANGES THE SENSOR&apos;S RESISTANCE.
            </SystemNode>
            <SystemNode index="02" title="INPUT">
              SERIAL 115200 BAUD OR SUPABASE REALTIME.
            </SystemNode>
            <SystemNode index="03" title="NORMALIZE">
              ADC 0—1023 IS MAPPED TO A 0—100% SIGNAL.
            </SystemNode>
            <SystemNode index="04" title="COMPOSE">
              TYPE AND IMAGE MOVE; LETTERFORMS REMAIN INTACT.
            </SystemNode>
          </div>
          <div className="signal-panel">
            <div>
              <span>LIVE SIGNAL / {dataSource}</span>
              <strong>{Math.round(smoothPressure * 100)}%</strong>
            </div>
            <PressureTrace values={activeValues} />
          </div>
        </section>

        <section className="design-system" id="about">
          <div className="design-title">
            <span className="section-index">05 / DESIGN SYSTEM</span>
            <h2>
              RULES FOR
              <br />
              BREAKING RULES.
            </h2>
          </div>
          <div className="design-grid">
            <article>
              <span>PRINCIPLES</span>
              <strong>
                ORDER FIRST
                <br />
                FORCE SECOND
                <br />
                RETURN ALWAYS
              </strong>
            </article>
            <article>
              <span>COLOR TOKENS</span>
              <div className="swatches">
                <i />
                <i />
                <i />
                <i />
              </div>
              <small>#F0F0EE / #101010 / #777777 / #2448E5</small>
            </article>
            <article>
              <span>TYPE SCALE</span>
              <b>Aa</b>
              <small>12 / 16 / 32 / 96 / 240</small>
            </article>
            <article>
              <span>GRID + SPACE</span>
              <strong>
                12 COLUMNS
                <br />
                8PX BASE UNIT
              </strong>
            </article>
            <article>
              <span>MOTION</span>
              <strong>
                HEAVY / 800MS
                <br />
                LIGHT / 240MS
              </strong>
            </article>
            <article>
              <span>STATES</span>
              <strong>
                ORDER → DISPLACE
                <br />→ DISORDER → COLLAPSE
              </strong>
            </article>
          </div>
        </section>
      </main>

      <footer>
        <span>BREAK THE GRID © {new Date().getFullYear()}</span>
        <span>FSR402 / INTERACTIVE TYPOGRAPHY</span>
        <a href="#top">BACK TO ORDER ↑</a>
      </footer>
    </div>
  )
}
