/**
 * KalmanFilter1D – 1-D Kalman filter with state = [position, velocity].
 *
 * Models a particle moving with constant velocity plus Gaussian acceleration
 * noise (the "constant-velocity with process noise" model).
 *
 * Run two instances – one for the east (x) axis and one for the north (y)
 * axis – to get a full 2-D position + velocity estimate. The axes are
 * independent, which makes the math clean and fast.
 *
 * ─── Tunable constructor parameters ───────────────────────────────────────
 *
 *   processNoise (q)      [m²/s⁴]  Variance of the unknown acceleration.
 *                                   Higher → adapts faster, noisier output.
 *                                   Typical: 0.1 (highway) – 2.0 (city)
 *
 *   measurementNoise (R)  [m²]     Variance of the GPS position measurement.
 *                                   = (expected GPS accuracy in metres)²
 *                                   Typical: 16 (4 m) – 100 (10 m)
 *
 * The update() method accepts a per-call measurementNoise override so the
 * caller can supply the actual GPS horizontal-accuracy value.
 *
 * ─── State-space equations ────────────────────────────────────────────────
 *
 *   x̂ = F x̂ + B u   (predict)     x̂  – state vector [pos, vel]
 *   P = F P Fᵀ + Q   (covariance)  F  – [[1, dt], [0, 1]]
 *   K = P Hᵀ (H P Hᵀ + R)⁻¹       B  – [[dt²/2], [dt]]   (optional accel input)
 *   x̂ = x̂ + K (z − H x̂)           H  – [1, 0]   (observe position only)
 *   P = (I − K H) P                Q  – q · [[dt⁴/4, dt³/2], [dt³/2, dt²]]
 */
export class KalmanFilter1D {
  private pos = 0;
  private vel = 0;

  // Covariance matrix stored flat: [P(0,0), P(0,1), P(1,0), P(1,1)]
  private P = [1000, 0, 0, 1000];

  constructor(
    /** Acceleration variance q (m²/s⁴). Controls adaptation speed. */
    private readonly q = 0.5,
    /** GPS measurement variance R (m²). Default = (5 m)². */
    private readonly R = 25,
  ) {}

  /** Initialise with a known position (m from reference) and velocity (m/s). */
  init(pos: number, vel: number): void {
    this.pos = pos;
    this.vel = vel;
    // Moderate initial uncertainty: 3 m position, 2 m/s velocity
    this.P = [9, 0, 0, 4];
  }

  /**
   * Prediction step – advance the state forward by dt seconds.
   *
   * @param dt     Elapsed time in seconds since last call.
   * @param accel  Optional IMU acceleration (m/s²). Improves accuracy when
   *               expo-sensors is available; defaults to 0 (GPS-only mode).
   */
  predict(dt: number, accel = 0): void {
    // State transition: constant velocity + optional acceleration input
    this.pos = this.pos + this.vel * dt + 0.5 * accel * dt * dt;
    this.vel = this.vel + accel * dt;

    // Covariance update: P = F P Fᵀ + Q
    // F = [[1, dt], [0, 1]]
    // Q = q · [[dt⁴/4, dt³/2], [dt³/2, dt²]]
    const [p00, p01, p10, p11] = this.P;
    const dt2 = dt * dt;
    this.P = [
      p00 + dt * (p10 + p01) + dt2 * p11 + this.q * dt2 * dt2 / 4,
      p01 + dt * p11                      + this.q * dt2 * dt  / 2,
      p10 + dt * p11                      + this.q * dt2 * dt  / 2,
      p11                                 + this.q * dt2,
    ];
  }

  /**
   * Update step – incorporate a GPS position measurement.
   *
   * @param measuredPos  GPS position in metres from the reference origin.
   * @param measNoise    Optional per-call measurement variance (m²).
   *                     Pass gpsAccuracy² for adaptive noise.
   */
  update(measuredPos: number, measNoise?: number): void {
    const R = measNoise ?? this.R;

    // Innovation: z − H x̂  (scalar, since H = [1, 0])
    const innovation = measuredPos - this.pos;

    // Innovation covariance: S = P(0,0) + R
    const S = this.P[0] + R;
    if (S < 1e-10) return; // numerical guard

    // Kalman gain: K = P Hᵀ / S  →  [P(0,0)/S, P(1,0)/S]
    const k0 = this.P[0] / S; // gain for position state
    const k1 = this.P[2] / S; // gain for velocity state

    // State update
    this.pos += k0 * innovation;
    this.vel += k1 * innovation;

    // Covariance update: P = (I − K H) P
    // I − KH = [[1−k0, 0], [−k1, 1]]
    const [p00, p01, p10, p11] = this.P;
    this.P = [
      (1 - k0) * p00,
      (1 - k0) * p01,
      p10 - k1 * p00,
      p11 - k1 * p01,
    ];
  }

  /**
   * Directly override the velocity estimate.
   * Used to blend GPS speed+heading into the Kalman velocity after an update.
   */
  setVelocity(vel: number): void {
    this.vel = vel;
  }

  get position(): number { return this.pos; }
  get velocity(): number { return this.vel; }

  /** 1σ position uncertainty in metres (square root of P(0,0)). */
  get positionUncertainty(): number {
    return Math.sqrt(Math.max(0, this.P[0]));
  }
}
