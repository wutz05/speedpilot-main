/**
 * SensorFusionEngine
 *
 * Combines GPS measurements with a dual-axis Kalman filter to produce
 * smooth, low-latency position estimates that include a velocity vector.
 *
 * The velocity vector (vx / vy in m/s) is the key output for the 60 fps
 * dead-reckoning loop running inside the WebView — it lets the map marker
 * extrapolate position between GPS updates without ever jumping.
 *
 * ─── Architecture ─────────────────────────────────────────────────────────
 *
 *   GPS (1–5 Hz)  ──► KalmanFilter1D (x = east, y = north)
 *   IMU (50 Hz)   ──► predict() acceleration  [optional, expo-sensors]
 *                                    │
 *                              FusedPosition
 *                             (lat, lon, vx, vy)
 *                                    │
 *                          TripContext callback
 *                          → WebView setFusedPosition()
 *
 * ─── Coordinate system ────────────────────────────────────────────────────
 *
 *   The filter works in a local metre-based coordinate system (east/north)
 *   anchored to the first GPS fix. This avoids floating-point noise from
 *   working directly in degrees and keeps distances comparable across axes.
 *
 * ─── Tunable parameters ───────────────────────────────────────────────────
 *
 *   Adjust the PARAMS object to trade off smoothness vs. responsiveness:
 *
 *   PROCESS_NOISE        Lower = smoother route, slower to adapt to turns.
 *   MEASUREMENT_NOISE    Higher = trust GPS less, trust motion model more.
 *   GPS_HEADING_BLEND    How strongly to pull velocity toward GPS heading.
 *   OUTLIER_THRESHOLD_M  GPS jumps beyond this distance get reduced weight.
 *   STOP_THRESHOLD_MS    Below this speed (m/s) the marker stays still.
 */

import { Platform } from 'react-native';
import { KalmanFilter1D } from './KalmanFilter1D';
import { RingBuffer } from './RingBuffer';

// ─── Tunable Parameters ───────────────────────────────────────────────────

/** Adjust these to tune the fusion behaviour without touching the math. */
export const FUSION_PARAMS = {
  /** Kalman process noise q (m²/s⁴). Lower = smoother, 0.1–2.0 typical. */
  PROCESS_NOISE: 0.5,

  /** Baseline GPS measurement noise (m²). Overridden by per-update accuracy. */
  MEASUREMENT_NOISE: 25,       // = (5 m)²

  /**
   * When a GPS update disagrees with the filter by more than this (m),
   * it is treated as an outlier and given less weight.
   */
  OUTLIER_THRESHOLD_M: 50,

  /**
   * Weight [0…1] for blending the GPS heading+speed into the Kalman
   * velocity estimate after each update.
   * 0 = trust only Kalman, 1 = trust only GPS heading.
   */
  GPS_HEADING_BLEND: 0.7,

  /** Below this speed (m/s) the filter forces velocity to zero (no jitter). */
  STOP_THRESHOLD_MS: 0.5,      // ≈ 1.8 km/h

  /** IMU accelerometer update interval (ms). Only used if expo-sensors installed. */
  IMU_INTERVAL_MS: 20,         // 50 Hz
} as const;

// ─── Types ────────────────────────────────────────────────────────────────

/** Input structure matching what expo-location provides. */
export interface GpsReading {
  latitude: number;
  longitude: number;
  /** Speed in km/h (convert from m/s before passing). */
  speed: number;
  /** Heading in degrees clockwise from North. -1 if unavailable. */
  heading: number;
  /** GPS horizontal accuracy in metres. */
  accuracy: number;
  /** Unix timestamp in milliseconds. */
  timestamp: number;
}

/** Smooth position estimate emitted by the engine after each GPS update. */
export interface FusedPosition {
  latitude: number;
  longitude: number;
  /** Speed in km/h. */
  speed: number;
  /** Heading in degrees clockwise from North. */
  heading: number;
  /** Velocity east (m/s) – used for dead reckoning in the WebView. */
  vx: number;
  /** Velocity north (m/s) – used for dead reckoning in the WebView. */
  vy: number;
  /** Mean position uncertainty 1σ (metres). */
  accuracy: number;
  timestamp: number;
}

export type FusedPositionCallback = (pos: FusedPosition) => void;

// ─── Coordinate helpers ───────────────────────────────────────────────────

const DEG_TO_RAD = Math.PI / 180;
const R_EARTH = 6378137; // WGS-84 equatorial radius in metres

/** WGS-84 lat/lon → local metres east/north from reference point. */
function geoToMeters(
  lat: number,
  lon: number,
  refLat: number,
  refLon: number,
): [number, number] {
  const cosLat = Math.cos(refLat * DEG_TO_RAD);
  const x = (lon - refLon) * DEG_TO_RAD * R_EARTH * cosLat; // east
  const y = (lat - refLat) * DEG_TO_RAD * R_EARTH;           // north
  return [x, y];
}

/** Local metres east/north → WGS-84 lat/lon. */
function metersToGeo(
  x: number,
  y: number,
  refLat: number,
  refLon: number,
): [number, number] {
  const cosLat = Math.cos(refLat * DEG_TO_RAD);
  const lat = refLat + y / R_EARTH / DEG_TO_RAD;
  const lon = refLon + x / (R_EARTH * cosLat) / DEG_TO_RAD;
  return [lat, lon];
}

/** Heading degrees + speed m/s → velocity vector [vx east, vy north]. */
function headingToVelocity(headingDeg: number, speedMs: number): [number, number] {
  const rad = headingDeg * DEG_TO_RAD;
  return [speedMs * Math.sin(rad), speedMs * Math.cos(rad)];
}

/** Velocity vector → heading degrees (0 = North, clockwise). */
function velocityToHeading(vx: number, vy: number): number {
  return ((Math.atan2(vx, vy) / DEG_TO_RAD) + 360) % 360;
}

// ─── Engine ───────────────────────────────────────────────────────────────

export class SensorFusionEngine {
  // Two 1-D Kalman filters: x = east metres, y = north metres
  private kfX: KalmanFilter1D;
  private kfY: KalmanFilter1D;

  // Recent IMU readings for prediction steps
  private imuBuf: RingBuffer<{ ax: number; ay: number }>;

  private initialized = false;
  private refLat = 0;
  private refLon = 0;
  private lastGpsTs = 0;

  // Optional IMU subscription handle
  private imuSub: { remove: () => void } | null = null;

  private readonly onPosition: FusedPositionCallback;

  constructor(onPosition: FusedPositionCallback) {
    this.onPosition = onPosition;
    this.kfX = new KalmanFilter1D(FUSION_PARAMS.PROCESS_NOISE, FUSION_PARAMS.MEASUREMENT_NOISE);
    this.kfY = new KalmanFilter1D(FUSION_PARAMS.PROCESS_NOISE, FUSION_PARAMS.MEASUREMENT_NOISE);
    this.imuBuf = new RingBuffer(20);
  }

  /**
   * Start the engine. Call once before the first GPS update.
   * Attaches IMU listeners if expo-sensors is installed.
   */
  start(): void {
    if (Platform.OS !== 'web') {
      this.tryAttachImu();
    }
  }

  /**
   * Stop the engine and release all resources.
   * The engine can be restarted by calling start() again.
   */
  stop(): void {
    this.detachImu();
    this.reset();
  }

  /**
   * Feed a GPS update into the engine.
   * Runs a Kalman predict+update step and emits a new FusedPosition
   * via the callback passed to the constructor.
   *
   * Call this from the expo-location watchPositionAsync callback.
   */
  onGpsUpdate(gps: GpsReading): void {
    const speedMs = gps.speed / 3.6; // km/h → m/s

    if (!this.initialized) {
      // Bootstrap: set reference origin and initialise filter with first fix
      this.refLat = gps.latitude;
      this.refLon = gps.longitude;

      const [vx, vy] = gps.heading >= 0
        ? headingToVelocity(gps.heading, speedMs)
        : [0, 0];

      this.kfX.init(0, vx);
      this.kfY.init(0, vy);
      this.initialized = true;
      this.lastGpsTs = gps.timestamp;
      this.emit(gps.timestamp);
      return;
    }

    // ── 1. Predict ─────────────────────────────────────────────────────────
    const dt = Math.min((gps.timestamp - this.lastGpsTs) / 1000, 2.0);
    if (dt > 0) {
      const imu = this.imuBuf.newest();
      this.kfX.predict(dt, imu?.ax ?? 0);
      this.kfY.predict(dt, imu?.ay ?? 0);
    }

    // ── 2. Update ──────────────────────────────────────────────────────────
    const [mx, my] = geoToMeters(gps.latitude, gps.longitude, this.refLat, this.refLon);

    // Outlier detection: large GPS jumps → heavily reduce measurement trust
    const dist = Math.hypot(mx - this.kfX.position, my - this.kfY.position);
    const measNoise = dist > FUSION_PARAMS.OUTLIER_THRESHOLD_M
      ? Math.pow(gps.accuracy * 4, 2)     // jump outlier → low trust
      : Math.pow(Math.max(2, gps.accuracy), 2); // normal → trust proportional to accuracy

    this.kfX.update(mx, measNoise);
    this.kfY.update(my, measNoise);

    // ── 3. Velocity blending ───────────────────────────────────────────────
    if (speedMs < FUSION_PARAMS.STOP_THRESHOLD_MS) {
      // Stopped: zero velocity → prevents marker drift at standstill
      this.kfX.setVelocity(0);
      this.kfY.setVelocity(0);
    } else if (gps.heading >= 0) {
      // Moving with valid heading: blend GPS direction into Kalman velocity
      const [gpsVx, gpsVy] = headingToVelocity(gps.heading, speedMs);
      const b = FUSION_PARAMS.GPS_HEADING_BLEND;
      this.kfX.setVelocity(this.kfX.velocity * (1 - b) + gpsVx * b);
      this.kfY.setVelocity(this.kfY.velocity * (1 - b) + gpsVy * b);
    }

    this.lastGpsTs = gps.timestamp;
    this.emit(gps.timestamp);
  }

  // ─── Private ─────────────────────────────────────────────────────────────

  private emit(ts: number): void {
    if (!this.initialized) return;

    const [lat, lon] = metersToGeo(
      this.kfX.position,
      this.kfY.position,
      this.refLat,
      this.refLon,
    );
    const vx = this.kfX.velocity;
    const vy = this.kfY.velocity;
    const speedMs = Math.hypot(vx, vy);

    this.onPosition({
      latitude: lat,
      longitude: lon,
      speed: speedMs * 3.6,
      heading: velocityToHeading(vx, vy),
      vx,
      vy,
      accuracy: (this.kfX.positionUncertainty + this.kfY.positionUncertainty) / 2,
      timestamp: ts,
    });
  }

  private reset(): void {
    this.initialized = false;
    this.lastGpsTs = 0;
    this.imuBuf.clear();
    // Re-create filters to reset covariance
    this.kfX = new KalmanFilter1D(FUSION_PARAMS.PROCESS_NOISE, FUSION_PARAMS.MEASUREMENT_NOISE);
    this.kfY = new KalmanFilter1D(FUSION_PARAMS.PROCESS_NOISE, FUSION_PARAMS.MEASUREMENT_NOISE);
  }

  /**
   * Attempt to attach expo-sensors Accelerometer.
   * Silently no-ops if expo-sensors is not installed — GPS-only mode.
   *
   * The accelerometer provides the ax/ay values used in predict() steps,
   * giving the Kalman filter better velocity estimates during rapid
   * acceleration/deceleration (most useful in drag mode).
   *
   * NOTE: Device axes when held flat:
   *   x ≈ east,  y ≈ north,  z ≈ up (gravity ≈ −9.81 on z)
   *   Values are in "g" units from expo-sensors — multiply by 9.81 for m/s².
   */
  private async tryAttachImu(): Promise<void> {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { Accelerometer } = require('expo-sensors') as {
        Accelerometer: {
          setUpdateInterval: (ms: number) => void;
          addListener: (cb: (v: { x: number; y: number; z: number }) => void) => { remove: () => void };
        };
      };
      Accelerometer.setUpdateInterval(FUSION_PARAMS.IMU_INTERVAL_MS);
      this.imuSub = Accelerometer.addListener(({ x, y }) => {
        // Convert from g to m/s² and push into ring buffer
        this.imuBuf.push({ ax: x * 9.81, ay: y * 9.81 });
      });
    } catch {
      // expo-sensors not installed — GPS-only mode, perfectly fine
    }
  }

  private detachImu(): void {
    if (this.imuSub) {
      try { this.imuSub.remove(); } catch { /* ignore */ }
      this.imuSub = null;
    }
    this.imuBuf.clear();
  }
}
