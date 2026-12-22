(() => {
  "use strict";

  const LOGICAL_WIDTH = 1280;
  const LOGICAL_HEIGHT = 720;

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  /**
   * Lightweight Web Audio API synthesizer for clockwork music and mechanical SFX.
   */
  const audio = {
    ctx: null,
    musicTimer: 0,
    rollTimer: 0,
    step: 0,

    unlock() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume();
      }
    },

    playTone(freq, duration, type = "sine", vol = 0.08, slideTo = null) {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    },

    playClick() {
      this.playTone(520, 0.06, "triangle", 0.1, 280);
    },

    playVictory() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, i) => {
        setTimeout(() => this.playTone(n, 0.22, "triangle", 0.12), i * 90);
      });
    },

    playGameOver() {
      this.playTone(300, 0.45, "sawtooth", 0.08, 110);
    },

    updateMusic(dt, isPlaying, marbleSpeed, onGround) {
      if (!this.ctx) return;
      // Gentle clockwork tick-tock & music-box pulse
      this.musicTimer += dt;
      if (this.musicTimer >= 0.45) {
        this.musicTimer = 0;
        const tickFreq = this.step % 2 === 0 ? 880 : 660;
        this.playTone(tickFreq, 0.03, "sine", 0.025);
        if (isPlaying && this.step % 2 === 0) {
          const melody = [392, 440, 493.88, 587.33];
          this.playTone(melody[(this.step / 2) % melody.length], 0.18, "triangle", 0.03);
        }
        this.step++;
      }

      // Subtle marble rolling sound when moving on ground
      if (isPlaying && onGround && Math.abs(marbleSpeed) > 35) {
        this.rollTimer += dt;
        const interval = Math.max(0.06, 0.22 - Math.abs(marbleSpeed) * 0.0004);
        if (this.rollTimer >= interval) {
          this.rollTimer = 0;
          this.playTone(180 + Math.abs(marbleSpeed) * 0.2, 0.035, "sine", 0.02);
        }
      }
    },
  };

  const state = {
    lastTime: 0,
    elapsed: 0,
    dpr: 1,
    screen: "TITLE", // "TITLE" | "LEVEL_SELECT" | "PLAYING" | "INSTRUCTIONS" | "EXIT" | "VICTORY" | "GAME_OVER"
    unlockedLevel: 1,
    pointer: { x: -1, y: -1 },
    hud: {
      level: 1,
      score: 0,
      timer: 60,
      gauge: 0.5, // 0.0 to 1.0
    },
    keys: {},
    marble: {
      x: 200,
      y: 360,
      vx: 140,
      vy: 0,
      radius: 18,
      angle: 0,
      onGround: false,
      hitCooldown: 0,
    },
    platforms: [
      { x: 90, y: 460, w: 260, h: 24, type: "platform" },
      { id: "leftBridge", x: 435, y: 355, w: 150, h: 12, type: "mechBridge" },
      { id: "rightBridge", x: 695, y: 355, w: 150, h: 12, type: "mechBridge" },
      { x: 820, y: 390, w: 240, h: 24, type: "platform" },
      { x: 60, y: 580, w: 1160, h: 32, type: "floor" },
    ],
    micrometer: {
      x: 640,
      y: 355,
      gap: 110,      // Distance between left & right nodes (36..180)
      minGap: 36,
      maxGap: 180,
      thimbleAngle: 0,
      mouseTightening: false,
      calibratedRewarded: false,
    },
    feedback: {
      text: "",
      color: "#ffd166",
      timer: 0,
    },
    pendulums: [
      { pivotX: 410, pivotY: 110, length: 215, speed: 2.0, phase: 0, maxAngle: 0.42, bobR: 20, x: 410, y: 325 },
      { pivotX: 840, pivotY: 110, length: 215, speed: 2.0, phase: Math.PI, maxAngle: 0.42, bobR: 20, x: 840, y: 325 },
    ],
    cuckooWeights: [
      { x: 495, baseY: 315, amp: 55, speed: 2.1, phase: 0.0, w: 26, h: 46, y: 315 },
      { x: 640, baseY: 300, amp: 65, speed: 2.7, phase: 1.9, w: 26, h: 46, y: 300 },
      { x: 785, baseY: 315, amp: 55, speed: 1.8, phase: 3.7, w: 26, h: 46, y: 315 },
    ],
  };

  const titleButtons = [
    { id: "play", label: "PLAY", x: LOGICAL_WIDTH / 2, y: 435, w: 260, h: 58, hover: 0, color: "#2ec4b6", hoverColor: "#48cae4" },
    { id: "instructions", label: "INSTRUCTIONS", x: LOGICAL_WIDTH / 2, y: 510, w: 260, h: 58, hover: 0, color: "#ffb703", hoverColor: "#ffd166" },
    { id: "exit", label: "EXIT", x: LOGICAL_WIDTH / 2, y: 585, w: 260, h: 58, hover: 0, color: "#e76f51", hoverColor: "#f4a261" },
  ];

  const backButton = {
    id: "back",
    label: "BACK TO TITLE",
    x: LOGICAL_WIDTH / 2,
    y: 590,
    w: 250,
    h: 54,
    hover: 0,
    color: "#ffb703",
    hoverColor: "#ffd166",
  };

  const nextLevelButton = {
    id: "nextLevel",
    label: "CONTINUE TO LEVEL 2",
    x: LOGICAL_WIDTH / 2,
    y: 520,
    w: 310,
    h: 58,
    hover: 0,
    color: "#2ec4b6",
    hoverColor: "#48cae4",
  };

  const levelButtons = [
    { level: 1, name: "Clockmaker's Beginning", x: 240, y: 270, w: 230, h: 115, hover: 0 },
    { level: 2, name: "Pendulum Passage", x: 505, y: 270, w: 230, h: 115, hover: 0 },
    { level: 3, name: "Cuckoo Challenge", x: 770, y: 270, w: 230, h: 115, hover: 0 },
    { level: 4, name: "Pressure Chamber", x: 1035, y: 270, w: 230, h: 115, hover: 0 },
    { level: 5, name: "Grand Clock Finale", x: 640, y: 420, w: 280, h: 115, hover: 0 },
  ];
    id: "restart",
    label: "RESTART",
    x: LOGICAL_WIDTH / 2 - 145,
    y: 560,
    w: 240,
    h: 54,
    hover: 0,
    color: "#2ec4b6",
    hoverColor: "#48cae4",
  };

  /**
   * Resize the canvas backing store to match the display size and devicePixelRatio
   * while keeping a fixed 1280x720 logical coordinate space.
   */
  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.dpr = dpr;

    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
  }

  /**
   * Check if a logical point (px, py) is inside a centered button.
   */
  function isPointInButton(px, py, btn) {
    return (
      px >= btn.x - btn.w / 2 &&
      px <= btn.x + btn.w / 2 &&
      py >= btn.y - btn.h / 2 &&
      py <= btn.y + btn.h / 2
    );
  }

  const GRAVITY = 980;
  const MOVE_ACCEL = 950;
  const MAX_SPEED = 360;
  const JUMP_VEL = -460;

  /**
   * Update marble 2D movement, gravity, rolling rotation, and platform/bridge collisions.
   */
  function updateMarble(dt) {
    const m = state.marble;

    // Horizontal input
    let moveDir = 0;
    if (state.keys["ArrowLeft"] || state.keys["KeyA"]) moveDir -= 1;
    if (state.keys["ArrowRight"] || state.keys["KeyD"]) moveDir += 1;

    if (moveDir !== 0) {
      m.vx += moveDir * MOVE_ACCEL * dt;
      m.vx = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, m.vx));
    } else {
      // Ground / air friction
      const friction = m.onGround ? 0.88 : 0.98;
      m.vx *= Math.pow(friction, dt * 60);
      if (Math.abs(m.vx) < 2) m.vx = 0;
    }

    // Jump
    if ((state.keys["Space"] || state.keys["ArrowUp"] || state.keys["KeyW"]) && m.onGround) {
      m.vy = JUMP_VEL;
      m.onGround = false;
    }

    // Apply gravity and integrate in 2 sub-steps to prevent tunneling through narrow bridges
    const subSteps = 2;
    const subDt = dt / subSteps;
    m.onGround = false;

    for (let s = 0; s < subSteps; s++) {
      m.vy += GRAVITY * subDt;
      m.x += m.vx * subDt;
      m.y += m.vy * subDt;

      // Screen side bounds
      if (m.x - m.radius < 20) {
        m.x = 20 + m.radius;
        m.vx = Math.abs(m.vx) * 0.5;
      } else if (m.x + m.radius > LOGICAL_WIDTH - 20) {
        m.x = LOGICAL_WIDTH - 20 - m.radius;
        m.vx = -Math.abs(m.vx) * 0.5;
      }

      // Collision with platforms & bridges (circle vs AABB)
      for (const p of state.platforms) {
        const closestX = Math.max(p.x, Math.min(m.x, p.x + p.w));
        const closestY = Math.max(p.y, Math.min(m.y, p.y + p.h));
        const dx = m.x - closestX;
        const dy = m.y - closestY;
        const distSq = dx * dx + dy * dy;

        if (distSq < m.radius * m.radius) {
          let nx = 0;
          let ny = -1;
          let overlap = m.radius;

          if (distSq > 0.0001) {
            const dist = Math.sqrt(distSq);
            overlap = m.radius - dist;
            nx = dx / dist;
            ny = dy / dist;
          }

          m.x += nx * overlap;
          m.y += ny * overlap;

          // Landing on top (only when above platform center)
          if (ny < -0.5 && m.vy >= 0) {
            m.vy = m.vy > 140 ? -m.vy * 0.3 : 0;
            m.onGround = true;
          } else if (ny > 0.5 && m.vy < 0) {
            m.vy = 0;
          } else if (Math.abs(nx) > 0.5) {
            m.vx = -m.vx * 0.4;
          }
        }
      }
    }

    // Update rolling angle based on horizontal velocity
    m.angle += (m.vx * dt) / m.radius;
    if (m.hitCooldown > 0) m.hitCooldown = Math.max(0, m.hitCooldown - dt);

    // Level 2+: Update & check swinging pendulum obstacles (scaled by level)
    if (state.hud.level >= 2) {
      const levelSpeedScale = 0.82 + Math.min(state.hud.level - 2, 3) * 0.09;
      for (const p of state.pendulums) {
        const a = Math.sin(state.elapsed * p.speed * levelSpeedScale + p.phase) * p.maxAngle;
        p.x = p.pivotX + Math.sin(a) * p.length;
        p.y = p.pivotY + Math.cos(a) * p.length;

        const dx = m.x - p.x;
        const dy = m.y - p.y;
        const fairHitR = m.radius + p.bobR - 3; // Forgiving outer-edge hitbox
        if (m.hitCooldown <= 0 && dx * dx + dy * dy < fairHitR * fairHitR) {
          m.hitCooldown = 0.45;
          m.vx = (dx >= 0 ? 1 : -1) * 260;
          m.vy = -190;
          state.feedback = { text: "TIMING! WATCH THE SWING", color: "#e76f51", timer: 1.2 };
          break;
        }
      }
    }

    // Level 3+: Update & check unsynchronized cuckoo weights (scaled by level)
    if (state.hud.level >= 3) {
      const weightScale = 0.80 + Math.min(state.hud.level - 3, 2) * 0.10;
      for (const cw of state.cuckooWeights) {
        cw.y = cw.baseY + Math.sin(state.elapsed * cw.speed * weightScale + cw.phase) * cw.amp;

        const closestX = Math.max(cw.x - cw.w / 2, Math.min(m.x, cw.x + cw.w / 2));
        const closestY = Math.max(cw.y - cw.h / 2, Math.min(m.y, cw.y + cw.h / 2));
        const dx = m.x - closestX;
        const dy = m.y - closestY;
        const fairR = m.radius - 2;
        if (m.hitCooldown <= 0 && dx * dx + dy * dy < fairR * fairR) {
          m.hitCooldown = 0.45;
          m.vx = (m.x >= cw.x ? 1 : -1) * 250;
          m.vy = -180;
          state.feedback = { text: "DODGE THE CUCKOO WEIGHTS!", color: "#e76f51", timer: 1.2 };
          break;
        }
      }
    }

    // Check accurate bridge calibration when marble crosses the micrometer center
    const mic = state.micrometer;
    const isCalibrated = mic.gap <= 58;
    if (isCalibrated && !mic.calibratedRewarded && Math.abs(m.x - mic.x) < 40 && m.y < mic.y) {
      mic.calibratedRewarded = true;
      state.hud.score += 100;
      state.feedback = { text: "+100 ACCURATE CALIBRATION!", color: "#2ec4b6", timer: 1.6 };
    }

    // Goal pad on the right platform: marble delivery & level completion
    if (m.x >= 960 && m.y <= 395 && m.onGround) {
      const timeBonus = Math.round(state.hud.timer * 5);
      const pressureBonus = Math.round((1 - state.hud.gauge) * 150);
      const deliveryBonus = 250;
      state.hud.score += deliveryBonus + timeBonus + pressureBonus;
      state.levelSummary = { deliveryBonus, timeBonus, pressureBonus };
      state.unlockedLevel = Math.max(state.unlockedLevel, Math.min(5, state.hud.level + 1));
      state.hud.timer = Math.min(99, state.hud.timer + 15);
      nextLevelButton.label = `CONTINUE TO LEVEL ${state.hud.level + 1}`;
      audio.playVictory();
      state.screen = "VICTORY";
    }

    // Prevent marble from staying fallen on the floor: respawn on start platform
    if (m.y > 540) {
      state.feedback = { text: "MIND THE GAP! ADJUST BRIDGES", color: "#e76f51", timer: 1.5 };
      resetMarble();
    }
  }

  /**
   * Reset the marble to the starting platform for the next run.
   */
  function resetMarble() {
    state.marble.x = 160;
    state.marble.y = 360;
    state.marble.vx = 120;
    state.marble.vy = 0;
    state.marble.onGround = false;
    state.micrometer.calibratedRewarded = false;
  }

  /**
   * Update the two-node micrometer screw-thimbles via keyboard & mouse,
   * and sync the central pressure gauge.
   */
  function updateMicrometer(dt) {
    const mic = state.micrometer;
    const adjustSpeed = 120; // px per second
    let deltaGap = 0;

    // Keyboard: W/Up opens, S/Down closes
    if (state.keys["KeyW"] || state.keys["ArrowUp"]) deltaGap += adjustSpeed * dt;
    if (state.keys["KeyS"] || state.keys["ArrowDown"]) deltaGap -= adjustSpeed * dt;

    // Mouse: Left-click hold tightens (closes)
    if (mic.mouseTightening) deltaGap -= adjustSpeed * 1.15 * dt;

    if (deltaGap !== 0) {
      mic.gap = Math.max(mic.minGap, Math.min(mic.maxGap, mic.gap + deltaGap));
      mic.thimbleAngle += deltaGap * 0.12;
      // Gradual pressure increase during micrometer operations
      const buildRate = deltaGap < 0 ? 0.22 : 0.08;
      state.hud.gauge = Math.min(1, state.hud.gauge + buildRate * dt);
    } else {
      // Smooth pressure recovery when idle; gentle chamber pressure in Level 4+ when tight
      let ventRate = mic.gap < 50 ? -0.10 : -0.28;
      if (state.hud.level >= 4) {
        ventRate = mic.gap < 75 ? 0.02 : -0.28;
      }
      state.hud.gauge = Math.max(0.05, Math.min(1, state.hud.gauge + ventRate * dt));
    }

    // Excessive pressure in the critical red zone causes game failure
    if (state.hud.gauge >= 1.0) {
      state.feedback.text = "OVERPRESSURE! MICROMETER CRACKED";
      audio.playGameOver();
      state.screen = "GAME_OVER";
    }
  }
    const leftX = mic.x - mic.gap / 2;
    const rightX = mic.x + mic.gap / 2;
    for (const p of state.platforms) {
      if (p.id === "leftBridge") {
        p.x = leftX - p.w;
        p.y = mic.y - 6;
      } else if (p.id === "rightBridge") {
        p.x = rightX;
        p.y = mic.y - 6;
      }
    }
  }

  /**
   * Update game logic for the current frame.
   * @param {number} dt - Delta time in seconds.
   */
  function update(dt) {
    state.elapsed += dt;

    const lerpSpeed = Math.min(1, dt * 12);
    let hoveringAny = false;

    if (state.screen === "TITLE") {
      for (const btn of titleButtons) {
        const isHover = isPointInButton(state.pointer.x, state.pointer.y, btn);
        if (isHover) hoveringAny = true;
        btn.hover += ((isHover ? 1 : 0) - btn.hover) * lerpSpeed;
      }
    } else if (state.screen === "LEVEL_SELECT") {
      for (const lb of levelButtons) {
        const unlocked = lb.level <= state.unlockedLevel;
        const isHover = unlocked && isPointInButton(state.pointer.x, state.pointer.y, lb);
        if (isHover) hoveringAny = true;
        lb.hover += ((isHover ? 1 : 0) - lb.hover) * lerpSpeed;
      }
      const hoverBack = isPointInButton(state.pointer.x, state.pointer.y, backButton);
      if (hoverBack) hoveringAny = true;
      backButton.hover += ((hoverBack ? 1 : 0) - backButton.hover) * lerpSpeed;
    } else if (state.screen === "LEVEL_SELECT") {
      for (const lb of levelButtons) {
        if (lb.level <= state.unlockedLevel && isPointInButton(x, y, lb)) {
          audio.playClick();
          state.hud.level = lb.level;
          state.hud.score = 0;
          state.hud.timer = 60;
          state.hud.gauge = 0.25;
          state.micrometer.gap = 110;
          resetMarble();
          state.screen = "PLAYING";
          break;
        }
      }
      if (isPointInButton(x, y, backButton)) {
        audio.playClick();
        state.screen = "TITLE";
      }
    } else if (state.screen === "PLAYING") {
      state.micrometer.mouseTightening = true;
    } else if (state.screen === "VICTORY") {
      if (isPointInButton(x, y, nextLevelButton)) {
        audio.playClick();
        state.hud.level += 1;
        state.micrometer.gap = 125;
        state.hud.gauge = 0.2;
        resetMarble();
        state.screen = "PLAYING";
      }
    } else if (state.screen === "GAME_OVER") {
      const hoverRestart = isPointInButton(state.pointer.x, state.pointer.y, restartButton);
      const hoverBack = isPointInButton(state.pointer.x, state.pointer.y, backButton);
      if (hoverRestart || hoverBack) hoveringAny = true;
      restartButton.hover += ((hoverRestart ? 1 : 0) - restartButton.hover) * lerpSpeed;
      backButton.hover += ((hoverBack ? 1 : 0) - backButton.hover) * lerpSpeed;
    } else if (state.screen === "INSTRUCTIONS" || state.screen === "EXIT") {
      const isHover = isPointInButton(state.pointer.x, state.pointer.y, backButton);
      if (isHover) hoveringAny = true;
      backButton.hover += ((isHover ? 1 : 0) - backButton.hover) * lerpSpeed;
    } else if (state.screen === "LEVEL_SELECT") {
      for (const lb of levelButtons) {
        if (lb.level <= state.unlockedLevel && isPointInButton(x, y, lb)) {
          audio.playClick();
          state.hud.level = lb.level;
          state.hud.score = 0;
          state.hud.timer = 60;
          state.hud.gauge = 0.25;
          state.micrometer.gap = 110;
          resetMarble();
          state.screen = "PLAYING";
          break;
        }
      }
      if (isPointInButton(x, y, backButton)) {
        audio.playClick();
        state.screen = "TITLE";
      }
    } else if (state.screen === "PLAYING") {
      state.hud.timer = Math.max(0, state.hud.timer - dt);
      if (state.hud.timer <= 0) {
        state.feedback.text = "TIME'S UP!";
        state.screen = "GAME_OVER";
        return;
      }
      if (state.feedback.timer > 0) {
        state.feedback.timer = Math.max(0, state.feedback.timer - dt);
      }
      updateMarble(dt);
      updateMicrometer(dt);
    }

    if (state.screen === "PLAYING") {
      audio.updateMusic(dt, true, state.marble.vx, state.marble.onGround);
    } else {
      audio.updateMusic(dt, false, 0, false);
    }

    canvas.style.cursor = hoveringAny ? "pointer" : "default";
  }

  /**
   * Draw a cartoon-arcade gear with bold outlines and metallic shading.
   */
  function drawGear(x, y, outerR, innerR, teeth, angle, fill, stroke) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    ctx.beginPath();
    const step = (Math.PI * 2) / teeth;
    for (let i = 0; i < teeth; i++) {
      const a0 = i * step;
      const a1 = a0 + step * 0.22;
      const a2 = a0 + step * 0.5;
      const a3 = a0 + step * 0.72;
      if (i === 0) {
        ctx.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      } else {
        ctx.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      }
      ctx.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
      ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
      ctx.lineTo(Math.cos(a3) * innerR, Math.sin(a3) * innerR);
    }
    ctx.closePath();

    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = stroke;
    ctx.stroke();

    // Inner hub
    ctx.beginPath();
    ctx.arc(0, 0, innerR * 0.45, 0, Math.PI * 2);
    ctx.fillStyle = "#3a2314";
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, innerR * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = "#ffd166";
    ctx.fill();

    ctx.restore();
  }

  /**
   * Draw the wooden attic walls, sloped ceiling, rafters, and floorboards.
   */
  function drawWoodenAttic() {
    // Base warm wood wall
    const wallGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    wallGrad.addColorStop(0, "#5c3317");
    wallGrad.addColorStop(0.65, "#7c4722");
    wallGrad.addColorStop(1, "#4a2810");
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Horizontal wood planks on back wall
    ctx.strokeStyle = "#3a1e0b";
    ctx.lineWidth = 3;
    for (let y = 70; y < 580; y += 56) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(LOGICAL_WIDTH, y);
      ctx.stroke();

      // Subtle highlight under each plank seam
      ctx.strokeStyle = "rgba(255, 198, 130, 0.14)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, y + 3);
      ctx.lineTo(LOGICAL_WIDTH, y + 3);
      ctx.stroke();

      ctx.strokeStyle = "#3a1e0b";
      ctx.lineWidth = 3;
    }

    // Sloped attic ceiling beams (left & right)
    ctx.fillStyle = "#3d200d";
    ctx.strokeStyle = "#1f0f05";
    ctx.lineWidth = 4;

    // Left roof slope
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(380, 0);
    ctx.lineTo(0, 230);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Right roof slope
    ctx.beginPath();
    ctx.moveTo(LOGICAL_WIDTH, 0);
    ctx.lineTo(LOGICAL_WIDTH - 380, 0);
    ctx.lineTo(LOGICAL_WIDTH, 230);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Top horizontal beam
    ctx.fillStyle = "#4b2812";
    ctx.fillRect(0, 0, LOGICAL_WIDTH, 34);
    ctx.strokeRect(0, 0, LOGICAL_WIDTH, 34);

    // Wooden floorboards at bottom
    ctx.fillStyle = "#613619";
    ctx.fillRect(0, 580, LOGICAL_WIDTH, 140);
    ctx.strokeRect(0, 580, LOGICAL_WIDTH, 140);

    for (let x = 0; x < LOGICAL_WIDTH; x += 120) {
      ctx.beginPath();
      ctx.moveTo(x, 580);
      ctx.lineTo(x - 40, LOGICAL_HEIGHT);
      ctx.stroke();
    }
  }

  /**
   * Draw an arched attic window with a warm sunbeam and floating dust motes.
   */
  function drawAtticWindow(elapsed) {
    const wx = 250;
    const wy = 210;
    const wr = 72;

    // Window frame & night/twilight sky
    ctx.save();
    ctx.beginPath();
    ctx.arc(wx, wy, wr, Math.PI, 0);
    ctx.lineTo(wx + wr, wy + 75);
    ctx.lineTo(wx - wr, wy + 75);
    ctx.closePath();

    const skyGrad = ctx.createLinearGradient(wx, wy - wr, wx, wy + 75);
    skyGrad.addColorStop(0, "#3a86ff");
    skyGrad.addColorStop(1, "#ffbe0b");
    ctx.fillStyle = skyGrad;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#2b1608";
    ctx.stroke();

    // Window muntins (crossbars)
    ctx.beginPath();
    ctx.moveTo(wx, wy - wr);
    ctx.lineTo(wx, wy + 75);
    ctx.moveTo(wx - wr, wy);
    ctx.lineTo(wx + wr, wy);
    ctx.lineWidth = 4;
    ctx.stroke();

    // Diagonal sunbeam
    ctx.beginPath();
    ctx.moveTo(wx - wr, wy + 75);
    ctx.lineTo(wx + wr, wy + 75);
    ctx.lineTo(wx + 290, 580);
    ctx.lineTo(wx + 20, 580);
    ctx.closePath();
    const beamGrad = ctx.createLinearGradient(wx, wy, wx + 180, 580);
    beamGrad.addColorStop(0, "rgba(255, 224, 130, 0.25)");
    beamGrad.addColorStop(1, "rgba(255, 224, 130, 0.0)");
    ctx.fillStyle = beamGrad;
    ctx.fill();

    // Floating dust motes in the sunbeam
    ctx.fillStyle = "rgba(255, 243, 176, 0.75)";
    for (let i = 0; i < 12; i++) {
      const mx = wx + 20 + ((i * 37 + elapsed * 12) % 210);
      const my = wy + 60 + ((i * 53 + Math.sin(elapsed + i) * 18) % 260);
      ctx.beginPath();
      ctx.arc(mx, my, 2 + (i % 2), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Draw a tall cartoon grandfather clock on the left side.
   */
  function drawGrandfatherClock(elapsed) {
    const x = 92;
    const y = 260;

    ctx.save();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = "#1f0f05";

    // Main cabinet
    ctx.fillStyle = "#8d491e";
    ctx.fillRect(x - 42, y, 84, 320);
    ctx.strokeRect(x - 42, y, 84, 320);

    // Pediment / crown
    ctx.fillStyle = "#a85a28";
    ctx.beginPath();
    ctx.arc(x, y, 46, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glass pendulum window
    ctx.fillStyle = "#24160e";
    ctx.fillRect(x - 24, y + 85, 48, 170);
    ctx.strokeRect(x - 24, y + 85, 48, 170);

    // Swinging brass pendulum
    const swing = Math.sin(elapsed * 2.4) * 0.22;
    ctx.save();
    ctx.translate(x, y + 95);
    ctx.rotate(swing);
    ctx.strokeStyle = "#ffd166";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 120);
    ctx.stroke();
    ctx.fillStyle = "#ffb703";
    ctx.strokeStyle = "#1f0f05";
    ctx.beginPath();
    ctx.arc(0, 125, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Clock face
    ctx.fillStyle = "#fff8e7";
    ctx.beginPath();
    ctx.arc(x, y + 32, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Clock hands
    ctx.strokeStyle = "#1f0f05";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y + 32);
    ctx.lineTo(x + Math.cos(elapsed * 0.5) * 18, y + 32 + Math.sin(elapsed * 0.5) * 18);
    ctx.moveTo(x, y + 32);
    ctx.lineTo(x + Math.cos(elapsed * 2.0) * 22, y + 32 + Math.sin(elapsed * 2.0) * 22);
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Draw a colourful cuckoo clock & wall clocks on the right side.
   */
  function drawWallClocks(elapsed) {
    ctx.save();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = "#1f0f05";

    // Cuckoo clock house (right-center)
    const cx = 1045;
    const cy = 225;

    // Hanging chains & weights
    ctx.strokeStyle = "#d9a441";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - 18, cy + 75);
    ctx.lineTo(cx - 18, cy + 165);
    ctx.moveTo(cx + 18, cy + 75);
    ctx.lineTo(cx + 18, cy + 165);
    ctx.stroke();

    ctx.fillStyle = "#b5651d";
    ctx.strokeStyle = "#1f0f05";
    ctx.lineWidth = 3;
    ctx.fillRect(cx - 24, cy + 160, 12, 26);
    ctx.strokeRect(cx - 24, cy + 160, 12, 26);
    ctx.fillRect(cx + 12, cy + 145, 12, 26);
    ctx.strokeRect(cx + 12, cy + 145, 12, 26);

    // House body
    ctx.fillStyle = "#c86d32";
    ctx.fillRect(cx - 48, cy, 96, 85);
    ctx.strokeRect(cx - 48, cy, 96, 85);

    // Teal cartoon roof
    ctx.fillStyle = "#2ec4b6";
    ctx.beginPath();
    ctx.moveTo(cx - 64, cy + 4);
    ctx.lineTo(cx, cy - 52);
    ctx.lineTo(cx + 64, cy + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cuckoo door
    ctx.fillStyle = "#3a1e0b";
    ctx.fillRect(cx - 12, cy - 22, 24, 22);
    ctx.strokeRect(cx - 12, cy - 22, 24, 22);

    // Cuckoo clock dial
    ctx.fillStyle = "#fff8e7";
    ctx.beginPath();
    ctx.arc(cx, cy + 44, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = "#e63946";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy + 44);
    ctx.lineTo(cx + Math.cos(elapsed * 1.5) * 16, cy + 44 + Math.sin(elapsed * 1.5) * 16);
    ctx.stroke();

    // Round brass pocket-watch wall clock (far right)
    const px = 1175;
    const py = 330;
    ctx.fillStyle = "#ffb703";
    ctx.strokeStyle = "#1f0f05";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(px, py, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#fdf0d5";
    ctx.beginPath();
    ctx.arc(px, py, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = "#1f0f05";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + Math.cos(-elapsed * 0.9) * 20, py + Math.sin(-elapsed * 0.9) * 20);
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Draw the full clockmaker attic background with mechanical decorations.
   */
  function drawAtticBackground(elapsed) {
    drawWoodenAttic();
    drawAtticWindow(elapsed);

    // Interlocking spinning brass & copper gears on the wall
    drawGear(470, 155, 54, 42, 12, elapsed * 0.45, "#ffb703", "#1f0f05");
    drawGear(552, 198, 38, 28, 10, -elapsed * 0.54 + 0.3, "#fb8500", "#1f0f05");
    drawGear(880, 160, 48, 36, 12, -elapsed * 0.4, "#ffd166", "#1f0f05");
    drawGear(945, 118, 28, 20, 8, elapsed * 0.6, "#e76f51", "#1f0f05");

    drawGrandfatherClock(elapsed);
    drawWallClocks(elapsed);

    // Subtle arcade vignette at edges to keep focus on the center
    const vig = ctx.createRadialGradient(
      LOGICAL_WIDTH / 2,
      LOGICAL_HEIGHT / 2,
      300,
      LOGICAL_WIDTH / 2,
      LOGICAL_HEIGHT / 2,
      780
    );
    vig.addColorStop(0, "rgba(0, 0, 0, 0)");
    vig.addColorStop(1, "rgba(15, 8, 4, 0.42)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  }

  /**
   * Draw a cartoon-arcade button with smooth hover scale, lift, and glow.
   */
  function drawArcadeButton(btn) {
    const scale = 1 + btn.hover * 0.06;
    const liftY = -btn.hover * 3;

    ctx.save();
    ctx.translate(btn.x, btn.y + liftY);
    ctx.scale(scale, scale);

    // Drop shadow
    ctx.fillStyle = "rgba(15, 8, 4, 0.55)";
    ctx.beginPath();
    ctx.roundRect(-btn.w / 2, -btn.h / 2 + 6, btn.w, btn.h, 14);
    ctx.fill();

    // Button body
    ctx.fillStyle = btn.hover > 0.35 ? btn.hoverColor : btn.color;
    ctx.strokeStyle = "#1f0f05";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(-btn.w / 2, -btn.h / 2, btn.w, btn.h, 14);
    ctx.fill();
    ctx.stroke();

    // Top highlight strip
    ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
    ctx.beginPath();
    ctx.roundRect(-btn.w / 2 + 8, -btn.h / 2 + 5, btn.w - 16, 12, 6);
    ctx.fill();

    // Hover glow ring
    if (btn.hover > 0.02) {
      ctx.strokeStyle = `rgba(255, 248, 231, ${btn.hover * 0.85})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-btn.w / 2 - 4, -btn.h / 2 - 4, btn.w + 8, btn.h + 8, 17);
      ctx.stroke();
    }

    // Label
    ctx.font = "800 24px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#1f0f05";
    ctx.strokeText(btn.label, 0, 1);
    ctx.fillStyle = "#fff8e7";
    ctx.fillText(btn.label, 0, 1);

    ctx.restore();
  }

  /**
   * Draw the Title Screen with animated micrometer emblem, game title, and buttons.
   */
  function drawTitleScreen() {
    const cx = LOGICAL_WIDTH / 2;
    const dialY = 175 + Math.sin(state.elapsed * 1.8) * 5;
    const radius = 78;

    // Animated micrometer/clockwork emblem
    ctx.save();
    ctx.translate(cx, dialY);

    ctx.fillStyle = "rgba(22, 16, 12, 0.78)";
    ctx.strokeStyle = "#ffb703";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, radius + 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = "#ffd166";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      const inner = i % 6 === 0 ? radius - 14 : radius - 8;
      ctx.strokeStyle = i % 6 === 0 ? "#fff8e7" : "#d4a373";
      ctx.lineWidth = i % 6 === 0 ? 3 : 1.5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
      ctx.lineTo(Math.cos(angle) * (radius - 2), Math.sin(angle) * (radius - 2));
      ctx.stroke();
    }

    const handAngle = state.elapsed * 1.2 - Math.PI / 2;
    ctx.strokeStyle = "#2ec4b6";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(handAngle) * (radius - 18), Math.sin(handAngle) * (radius - 18));
    ctx.stroke();

    ctx.fillStyle = "#fff8e7";
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Game Title Banner
    const titleY = 315;
    ctx.save();
    ctx.font = "900 62px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 10;
    ctx.strokeStyle = "#1f0f05";
    ctx.strokeText("CUCKOO MICROMETER", cx, titleY);

    const titleGrad = ctx.createLinearGradient(0, titleY - 30, 0, titleY + 30);
    titleGrad.addColorStop(0, "#fff3b0");
    titleGrad.addColorStop(0.5, "#ffd166");
    titleGrad.addColorStop(1, "#fb8500");
    ctx.fillStyle = titleGrad;
    ctx.fillText("CUCKOO MICROMETER", cx, titleY);
    ctx.restore();

    // Subtitle
    ctx.font = "700 18px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#1f0f05";
    ctx.strokeText("PRECISION CLOCKWORK ARCADE", cx, 365);
    ctx.fillStyle = "#a8dadc";
    ctx.fillText("PRECISION CLOCKWORK ARCADE", cx, 365);

    // Title buttons
    for (const btn of titleButtons) {
      drawArcadeButton(btn);
    }
  }

  /**
   * Draw a small rounded key/control badge for the instructions screen.
   */
  function drawControlBadge(text, x, y, bgColor) {
    ctx.save();
    ctx.font = "700 15px system-ui, -apple-system, sans-serif";
    const padX = 12;
    const w = ctx.measureText(text).width + padX * 2;
    const h = 28;

    ctx.fillStyle = bgColor;
    ctx.strokeStyle = "#1f0f05";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(x, y - h / 2, w, h, 7);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#fff8e7";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x + w / 2, y + 1);
    ctx.restore();
    return w;
  }

  /**
   * Draw the 5-level selection screen with locked and unlocked indicators.
   */
  function drawLevelSelectScreen() {
    const cx = LOGICAL_WIDTH / 2;

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "900 44px system-ui, -apple-system, sans-serif";
    ctx.lineWidth = 7;
    ctx.strokeStyle = "#1f0f05";
    ctx.strokeText("SELECT LEVEL", cx, 125);
    ctx.fillStyle = "#ffd166";
    ctx.fillText("SELECT LEVEL", cx, 125);

    for (const lb of levelButtons) {
      const unlocked = lb.level <= state.unlockedLevel;
      const scale = 1 + lb.hover * 0.05;

      ctx.save();
      ctx.translate(lb.x, lb.y - lb.hover * 3);
      ctx.scale(scale, scale);

      ctx.fillStyle = unlocked ? "rgba(31, 18, 10, 0.92)" : "rgba(20, 14, 10, 0.72)";
      ctx.strokeStyle = unlocked ? (lb.hover > 0.3 ? "#48cae4" : "#2ec4b6") : "#5c4738";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(-lb.w / 2, -lb.h / 2, lb.w, lb.h, 14);
      ctx.fill();
      ctx.stroke();

      ctx.font = "800 22px system-ui, -apple-system, sans-serif";
      ctx.fillStyle = unlocked ? "#ffd166" : "#8b7868";
      ctx.fillText(`LEVEL ${lb.level}`, 0, -24);

      ctx.font = "600 15px system-ui, -apple-system, sans-serif";
      ctx.fillStyle = unlocked ? "#fff8e7" : "#6e5d4f";
      ctx.fillText(lb.name, 0, 6);

      ctx.font = "700 13px system-ui, -apple-system, sans-serif";
      ctx.fillStyle = unlocked ? "#2ec4b6" : "#e76f51";
      ctx.fillText(unlocked ? "UNLOCKED • CLICK TO PLAY" : "🔒 LOCKED", 0, 34);

      ctx.restore();
    }

    ctx.restore();
    backButton.x = cx;
    backButton.y = 585;
    drawArcadeButton(backButton);
  }

  /**
   * Draw the Instructions panel explaining micrometer controls, marble movement,
   * pressure gauge, and simple keyboard/mouse controls.
   */
  function drawInstructionsScreen() {
    const cx = LOGICAL_WIDTH / 2;
    const panelW = 860;
    const panelH = 470;
    const px = cx - panelW / 2;
    const py = 75;

    ctx.save();
    // Panel backdrop
    ctx.fillStyle = "rgba(31, 18, 10, 0.93)";
    ctx.strokeStyle = "#ffb703";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(px, py, panelW, panelH, 20);
    ctx.fill();
    ctx.stroke();

    // Header
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "800 36px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "#ffd166";
    ctx.fillText("HOW TO PLAY", cx, py + 42);

    // Three core mechanics cards
    const cards = [
      {
        title: "MICROMETER CONTROLS",
        color: "#2ec4b6",
        lines: [
          "Open and close the brass",
          "jaws to match each marble's",
          "exact size before locking it in.",
        ],
      },
      {
        title: "MARBLE MOVEMENT",
        color: "#ffb703",
        lines: [
          "Marbles roll and bounce",
          "across the attic tracks.",
          "Guide them into the jaws!",
        ],
      },
      {
        title: "PRESSURE GAUGE",
        color: "#e76f51",
        lines: [
          "Keep pressure in the green",
          "zone! Too loose = it slips.",
          "Too tight = it cracks!",
        ],
      },
    ];

    const cardW = 248;
    const cardH = 165;
    const gap = 24;
    const startX = cx - (cardW * 3 + gap * 2) / 2;
    const cardY = py + 76;

    cards.forEach((card, i) => {
      const x = startX + i * (cardW + gap);
      ctx.fillStyle = "rgba(255, 248, 231, 0.06)";
      ctx.strokeStyle = card.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(x, cardY, cardW, cardH, 12);
      ctx.fill();
      ctx.stroke();

      ctx.font = "800 16px system-ui, -apple-system, sans-serif";
      ctx.fillStyle = card.color;
      ctx.textAlign = "center";
      ctx.fillText(card.title, x + cardW / 2, cardY + 26);

      ctx.font = "500 16px system-ui, -apple-system, sans-serif";
      ctx.fillStyle = "#fff8e7";
      card.lines.forEach((line, li) => {
        ctx.fillText(line, x + cardW / 2, cardY + 62 + li * 26);
      });
    });

    // Keyboard & Mouse Controls section
    const ctrlY = cardY + cardH + 26;
    ctx.fillStyle = "rgba(255, 209, 102, 0.08)";
    ctx.strokeStyle = "#8d5b2d";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(px + 34, ctrlY, panelW - 68, 165, 12);
    ctx.fill();
    ctx.stroke();

    ctx.font = "800 18px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "#ffd166";
    ctx.textAlign = "center";
    ctx.fillText("KEYBOARD & MOUSE CONTROLS", cx, ctrlY + 26);

    // Row 1: Mouse
    const leftX = px + 64;
    let curX = leftX;
    curX += drawControlBadge("MOUSE MOVE", curX, ctrlY + 68, "#2ec4b6") + 10;
    ctx.font = "500 16px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "#fff8e7";
    ctx.textAlign = "left";
    ctx.fillText("Aim / position", curX, ctrlY + 68);

    curX = cx + 20;
    curX += drawControlBadge("LEFT CLICK / HOLD", curX, ctrlY + 68, "#2ec4b6") + 10;
    ctx.fillText("Tighten micrometer", curX, ctrlY + 68);

    // Row 2: Keyboard
    curX = leftX;
    curX += drawControlBadge("A / D  or  ← / →", curX, ctrlY + 114, "#fb8500") + 10;
    ctx.fillText("Move", curX, ctrlY + 114);

    curX = leftX + 235;
    curX += drawControlBadge("W / S  or  ↑ / ↓", curX, ctrlY + 114, "#fb8500") + 10;
    ctx.fillText("Adjust jaws", curX, ctrlY + 114);

    curX = leftX + 495;
    curX += drawControlBadge("SPACE", curX, ctrlY + 114, "#e76f51") + 10;
    ctx.fillText("Lock / Release", curX, ctrlY + 114);

    ctx.restore();
    backButton.y = 605;
    drawArcadeButton(backButton);
  }

  /**
   * Draw a high-contrast arcade HUD pill.
   */
  function drawHudPill(x, y, w, h, label, value, accentColor) {
    ctx.save();
    ctx.fillStyle = "rgba(22, 13, 8, 0.88)";
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 14);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "700 13px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = accentColor;
    ctx.fillText(label, x + w / 2, y + 17);

    ctx.font = "800 26px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "#fff8e7";
    ctx.fillText(value, x + w / 2, y + 44);
    ctx.restore();
  }

  /**
   * Draw the gameplay HUD: level number, timer, score, and central pressure gauge.
   */
  function drawHUD() {
    // Top-left: Level
    const lvlStr = String(state.hud.level).padStart(2, "0");
    drawHudPill(28, 22, 150, 66, "LEVEL", lvlStr, "#2ec4b6");

    // Top-center: Timer
    const secs = Math.ceil(state.hud.timer);
    const timerColor = secs <= 10 ? "#e76f51" : "#ffd166";
    drawHudPill(LOGICAL_WIDTH / 2 - 80, 22, 160, 66, "TIME", `${secs}s`, timerColor);

    // Top-right: Score
    const scoreStr = String(state.hud.score).padStart(4, "0");
    drawHudPill(LOGICAL_WIDTH - 198, 22, 170, 66, "SCORE", scoreStr, "#ffb703");

    // Central Pressure Gauge
    const gx = LOGICAL_WIDTH / 2;
    const gy = 215;
    const gr = 92;

    ctx.save();
    // Dark backing disc for clear visibility
    ctx.fillStyle = "rgba(22, 13, 8, 0.88)";
    ctx.strokeStyle = "#ffb703";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(gx, gy, gr + 16, Math.PI * 0.85, Math.PI * 2.15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Coloured gauge arc (Red -> Green -> Red)
    const startA = Math.PI * 0.9;
    const endA = Math.PI * 2.1;
    const span = endA - startA;

    const zones = [
      { from: 0, to: 0.3, color: "#e76f51" },
      { from: 0.3, to: 0.7, color: "#2ec4b6" },
      { from: 0.7, to: 1.0, color: "#e76f51" },
    ];
    for (const z of zones) {
      ctx.strokeStyle = z.color;
      ctx.lineWidth = 14;
      ctx.lineCap = "butt";
      ctx.beginPath();
      ctx.arc(gx, gy, gr - 6, startA + span * z.from, startA + span * z.to);
      ctx.stroke();
    }

    // Needle
    const needleAngle = startA + span * state.hud.gauge;
    ctx.strokeStyle = "#fff8e7";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + Math.cos(needleAngle) * (gr - 16), gy + Math.sin(needleAngle) * (gr - 16));
    ctx.stroke();

    // Center hub
    ctx.fillStyle = "#ffd166";
    ctx.strokeStyle = "#1f0f05";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(gx, gy, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Gauge label (pulses red in critical zone >= 0.8)
    const isCritical = state.hud.gauge >= 0.8;
    ctx.font = "800 15px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = isCritical ? "#e76f51" : "#ffd166";
    ctx.fillText(isCritical ? "CRITICAL PRESSURE!" : "PRESSURE GAUGE", gx, gy + 30);
    ctx.restore();
  }

  /**
   * Draw wooden platforms and clockwork bridges.
   */
  function drawPlatforms() {
    for (const p of state.platforms) {
      if (p.type === "floor") continue; // Floorboards already drawn in attic background

      ctx.save();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = "#1f0f05";

      if (p.type === "mechBridge") {
        const isSafe = state.micrometer.gap <= 58;
        // Subtle calibrated glow when bridges are in the safe crossing zone
        if (isSafe) {
          ctx.shadowColor = "#2ec4b6";
          ctx.shadowBlur = 12;
        }
        // Narrow mechanical bridge connected to micrometer node
        ctx.fillStyle = isSafe ? "#4a6fa5" : "#5c677d";
        ctx.beginPath();
        ctx.roundRect(p.x, p.y, p.w, p.h, 4);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.stroke();

        // Brass rail & rivets
        ctx.fillStyle = "#ffd166";
        ctx.fillRect(p.x + 6, p.y + 3, p.w - 12, 3);
        ctx.fillStyle = "#1f0f05";
        ctx.beginPath();
        ctx.arc(p.x + 10, p.y + p.h / 2, 2.5, 0, Math.PI * 2);
        ctx.arc(p.x + p.w - 10, p.y + p.h / 2, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === "bridge") {
        // Brass-rimmed suspension bridge
        ctx.fillStyle = "#b5651d";
        ctx.beginPath();
        ctx.roundRect(p.x, p.y, p.w, p.h, 6);
        ctx.fill();
        ctx.stroke();

        // Bridge planks
        ctx.strokeStyle = "#5c3317";
        ctx.lineWidth = 2;
        for (let bx = p.x + 22; bx < p.x + p.w - 10; bx += 22) {
          ctx.beginPath();
          ctx.moveTo(bx, p.y + 2);
          ctx.lineTo(bx, p.y + p.h - 2);
          ctx.stroke();
        }
      } else {
        // Wooden platform with brass end-caps
        ctx.fillStyle = "#8d491e";
        ctx.beginPath();
        ctx.roundRect(p.x, p.y, p.w, p.h, 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#ffb703";
        ctx.fillRect(p.x + 4, p.y + 3, 10, p.h - 6);
        ctx.fillRect(p.x + p.w - 14, p.y + 3, 10, p.h - 6);
      }
      ctx.restore();
    }
  }

  /**
   * Draw the rolling 2D cartoon-arcade marble with rotating swirl & specular shine.
   */
  function drawMarble() {
    const m = state.marble;
    ctx.save();
    ctx.translate(m.x, m.y);

    // Subtle shadow
    ctx.fillStyle = "rgba(15, 8, 4, 0.35)";
    ctx.beginPath();
    ctx.arc(2, 4, m.radius, 0, Math.PI * 2);
    ctx.fill();

    // Rotating body
    ctx.save();
    ctx.rotate(m.angle);

    const grad = ctx.createRadialGradient(-5, -5, 2, 0, 0, m.radius);
    grad.addColorStop(0, "#90e0ef");
    grad.addColorStop(0.55, "#00b4d8");
    grad.addColorStop(1, "#0077b6");

    ctx.fillStyle = grad;
    ctx.strokeStyle = "#1f0f05";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, m.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner rolling swirl stripe
    ctx.strokeStyle = "#ffd166";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 0, m.radius * 0.55, -0.6, 1.4);
    ctx.stroke();

    ctx.restore();

    // Fixed top-left specular highlight
    ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
    ctx.beginPath();
    ctx.ellipse(-6, -6, 5, 3, -0.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  /**
   * Draw the two-node micrometer with adjustable brass screw-thimbles.
   */
  function drawMicrometer() {
    const mic = state.micrometer;
    const halfGap = mic.gap / 2;
    const leftX = mic.x - halfGap;
    const rightX = mic.x + halfGap;
    const y = mic.y;

    ctx.save();
    ctx.strokeStyle = "#1f0f05";
    ctx.lineWidth = 3.5;

    // Connecting brass U-frame / rail underneath the two nodes
    ctx.strokeStyle = "#b5651d";
    ctx.lineWidth = 10;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(mic.x - 160, y);
    ctx.lineTo(mic.x - 160, y + 68);
    ctx.lineTo(mic.x + 160, y + 68);
    ctx.lineTo(mic.x + 160, y);
    ctx.stroke();

    ctx.strokeStyle = "#1f0f05";
    ctx.lineWidth = 3;
    ctx.stroke();

    // Helper to draw each node + screw-thimble
    function drawNode(nodeX, dir) {
      // dir = -1 for left node, +1 for right node
      ctx.save();

      // Threaded spindle rod
      ctx.fillStyle = "#adb5bd";
      ctx.strokeStyle = "#1f0f05";
      ctx.lineWidth = 3;
      const rodX = dir < 0 ? nodeX - 70 : nodeX;
      ctx.fillRect(rodX, y - 9, 70, 18);
      ctx.strokeRect(rodX, y - 9, 70, 18);

      // Node anvil / jaw face
      ctx.fillStyle = "#ffd166";
      const jawX = dir < 0 ? nodeX - 16 : nodeX;
      ctx.beginPath();
      ctx.roundRect(jawX, y - 24, 16, 48, 4);
      ctx.fill();
      ctx.stroke();

      // Knurled screw-thimble
      const thimbleX = dir < 0 ? nodeX - 130 : nodeX + 60;
      ctx.fillStyle = "#fb8500";
      ctx.beginPath();
      ctx.roundRect(thimbleX, y - 20, 70, 40, 8);
      ctx.fill();
      ctx.stroke();

      // Animated knurl lines on thimble
      ctx.strokeStyle = "#1f0f05";
      ctx.lineWidth = 2;
      const offset = ((mic.thimbleAngle * 8) % 10 + 10) % 10;
      for (let kx = thimbleX + 8 + offset; kx < thimbleX + 64; kx += 10) {
        ctx.beginPath();
        ctx.moveTo(kx, y - 16);
        ctx.lineTo(kx, y + 16);
        ctx.stroke();
      }

      ctx.restore();
    }

    drawNode(leftX, -1);
    drawNode(rightX, 1);

    // Gap readout label above micrometer
    ctx.font = "700 14px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffd166";
    ctx.fillText(`JAW GAP: ${Math.round(mic.gap)}px`, mic.x, y - 38);

    ctx.restore();
  }

  /**
   * Draw the goal pad on the right platform and any active floating feedback.
   */
  function drawGoalAndFeedback() {
    // Goal pad on right platform
    ctx.save();
    ctx.fillStyle = "#2ec4b6";
    ctx.strokeStyle = "#1f0f05";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(965, 376, 70, 14, 6);
    ctx.fill();
    ctx.stroke();

    ctx.font = "800 13px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd166";
    ctx.fillText("GOAL", 1000, 364);
    ctx.restore();

    // Floating feedback banner
    if (state.feedback.timer > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, state.feedback.timer);
      ctx.font = "800 28px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#1f0f05";
      ctx.strokeText(state.feedback.text, LOGICAL_WIDTH / 2, 305);
      ctx.fillStyle = state.feedback.color;
      ctx.fillText(state.feedback.text, LOGICAL_WIDTH / 2, 305);
      ctx.restore();
    }
  }

  /**
   * Draw Level 1: Clockmaker's Beginning introductory challenge guide.
   */
  function drawLevel1Guide() {
    if (state.hud.level !== 1) return;

    const mic = state.micrometer;
    const m = state.marble;
    let tip = "STEP 1: Hold S / ↓ or Left-Click to close the micrometer bridges!";
    if (mic.gap <= 58 && m.x < mic.x + 40) {
      tip = "STEP 2: Great! Now roll right (D / →) across the bridges!";
    } else if (m.x >= mic.x + 40) {
      tip = "STEP 3: Roll onto the teal GOAL pad to clear Level 1!";
    }

    ctx.save();
    ctx.fillStyle = "rgba(22, 13, 8, 0.85)";
    ctx.strokeStyle = "#2ec4b6";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(LOGICAL_WIDTH / 2 - 310, 96, 620, 40, 12);
    ctx.fill();
    ctx.stroke();

    ctx.font = "700 16px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffd166";
    ctx.fillText(`LEVEL 1: CLOCKMAKER'S BEGINNING  —  ${tip}`, LOGICAL_WIDTH / 2, 116);
    ctx.restore();
  }

  /**
   * Draw swinging brass pendulum obstacles for Level 2+.
   */
  function drawPendulums() {
    if (state.hud.level < 2) return;

    for (const p of state.pendulums) {
      ctx.save();
      // Predictable swing-arc guide
      ctx.strokeStyle = "rgba(255, 209, 102, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(p.pivotX, p.pivotY, p.length, Math.PI / 2 - p.maxAngle, Math.PI / 2 + p.maxAngle);
      ctx.stroke();
      ctx.setLineDash([]);

      // Pivot bracket
      ctx.fillStyle = "#8d491e";
      ctx.strokeStyle = "#1f0f05";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.pivotX, p.pivotY, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Brass rod
      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(p.pivotX, p.pivotY);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();

      // Pendulum bob
      ctx.fillStyle = "#e76f51";
      ctx.strokeStyle = "#1f0f05";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.bobR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner brass ring on bob
      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.bobR * 0.55, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  /**
   * Draw Level 2: Pendulum Passage banner.
   */
  function drawLevel2Banner() {
    if (state.hud.level !== 2) return;

    ctx.save();
    ctx.fillStyle = "rgba(22, 13, 8, 0.85)";
    ctx.strokeStyle = "#e76f51";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(LOGICAL_WIDTH / 2 - 310, 96, 620, 40, 12);
    ctx.fill();
    ctx.stroke();

    ctx.font = "700 16px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffd166";
    ctx.fillText("LEVEL 2: PENDULUM PASSAGE  —  Time your roll past the swinging pendulums!", LOGICAL_WIDTH / 2, 116);
    ctx.restore();
  }

  /**
   * Draw unsynchronized moving cuckoo weights for Level 3+ with travel-lane
   * indicators and clear visual warnings before/during movement.
   */
  function drawCuckooWeights() {
    if (state.hud.level < 3) return;

    for (const cw of state.cuckooWeights) {
      const cosVal = Math.cos(state.elapsed * cw.speed + cw.phase);
      const movingDown = cosVal >= 0;
      const nearRoute = Math.abs(cw.y - 355) < 55;

      ctx.save();
      // Vertical travel-lane warning guide
      ctx.strokeStyle = nearRoute ? "rgba(231, 111, 81, 0.45)" : "rgba(255, 209, 102, 0.18)";
      ctx.lineWidth = nearRoute ? 3 : 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(cw.x, cw.baseY - cw.amp - cw.h / 2);
      ctx.lineTo(cw.x, cw.baseY + cw.amp + cw.h / 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Hanging brass chain
      ctx.strokeStyle = "#d9a441";
      ctx.lineWidth = 3;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(cw.x, 34);
      ctx.lineTo(cw.x, cw.y - cw.h / 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Pulsing warning halo when crossing the bridge route
      if (nearRoute) {
        const pulse = 0.5 + 0.5 * Math.sin(state.elapsed * 14);
        ctx.strokeStyle = `rgba(231, 111, 81, ${0.45 + pulse * 0.45})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.roundRect(cw.x - cw.w / 2 - 5, cw.y - cw.h / 2 - 5, cw.w + 10, cw.h + 10, 11);
        ctx.stroke();
      }

      // Cuckoo weight body
      ctx.fillStyle = "#b5651d";
      ctx.strokeStyle = "#1f0f05";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.roundRect(cw.x - cw.w / 2, cw.y - cw.h / 2, cw.w, cw.h, 8);
      ctx.fill();
      ctx.stroke();

      // Brass cap & band
      ctx.fillStyle = "#ffd166";
      ctx.fillRect(cw.x - cw.w / 2 + 3, cw.y - cw.h / 2 + 4, cw.w - 6, 7);

      // Directional warning arrow above/below weight
      ctx.font = "800 14px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = nearRoute ? "#e76f51" : "#ffd166";
      ctx.fillText(movingDown ? "▼" : "▲", cw.x, movingDown ? cw.y + cw.h / 2 + 12 : cw.y - cw.h / 2 - 12);

      ctx.restore();
    }
  }

  /**
   * Draw Level 3: Cuckoo Challenge banner.
   */
  function drawLevel3Banner() {
    if (state.hud.level < 3) return;

    ctx.save();
    ctx.fillStyle = "rgba(22, 13, 8, 0.85)";
    ctx.strokeStyle = "#ffd166";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(LOGICAL_WIDTH / 2 - 310, 96, 620, 40, 12);
    ctx.fill();
    ctx.stroke();

    ctx.font = "700 16px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffd166";
    ctx.fillText("LEVEL 3: CUCKOO CHALLENGE  —  Dodge the unsynchronized cuckoo weights!", LOGICAL_WIDTH / 2, 116);
    ctx.restore();
  }

  /**
   * Draw Level 4+: Pressure Chamber banner.
   */
  function drawLevel4Banner() {
    if (state.hud.level < 4) return;

    ctx.save();
    ctx.fillStyle = "rgba(22, 13, 8, 0.85)";
    ctx.strokeStyle = "#e76f51";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(LOGICAL_WIDTH / 2 - 310, 96, 620, 40, 12);
    ctx.fill();
    ctx.stroke();

    ctx.font = "700 16px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffd166";
    ctx.fillText("LEVEL 4: PRESSURE CHAMBER  —  Open jaws (W/↑) to vent pressure between crossings!", LOGICAL_WIDTH / 2, 116);
    ctx.restore();
  }

  /**
   * Draw Level 5: Grand Clock Finale banner.
   */
  function drawLevel5Banner() {
    if (state.hud.level < 5) return;

    ctx.save();
    ctx.fillStyle = "rgba(22, 13, 8, 0.88)";
    ctx.strokeStyle = "#ffd166";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(LOGICAL_WIDTH / 2 - 330, 96, 660, 40, 12);
    ctx.fill();
    ctx.stroke();

    ctx.font = "800 16px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffd166";
    ctx.fillText("LEVEL 5: GRAND CLOCK FINALE  —  Master bridges, pendulums, weights & pressure!", LOGICAL_WIDTH / 2, 116);
    ctx.restore();
  }

  /**
   * Draw the active gameplay screen with HUD, platforms, bridges, and marble.
   */
  function drawPlayingScreen() {
    drawPlatforms();
    drawMicrometer();
    drawPendulums();
    drawCuckooWeights();
    drawMarble();
    drawGoalAndFeedback();
    drawHUD();
    drawLevel1Guide();
    drawLevel2Banner();
    drawLevel3Banner();
    drawLevel4Banner();
    drawLevel5Banner();

    // Subtle bottom hint
    ctx.save();
    ctx.font = "600 16px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(255, 248, 231, 0.75)";
    ctx.fillText(
      "A/D or ←/→ Roll • W/S or ↑/↓ or Wheel: Thimbles • Click/Hold: Tighten • ESC: Title",
      LOGICAL_WIDTH / 2,
      LOGICAL_HEIGHT - 24
    );
    ctx.restore();
  }

  /**
   * Draw the Exit screen.
   */
  function drawExitScreen() {
    const cx = LOGICAL_WIDTH / 2;
    const cy = LOGICAL_HEIGHT / 2 - 40;

    ctx.save();
    ctx.fillStyle = "rgba(31, 18, 10, 0.9)";
    ctx.strokeStyle = "#e76f51";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(cx - 300, cy - 90, 600, 180, 20);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "800 36px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "#ffd166";
    ctx.fillText("THANKS FOR PLAYING!", cx, cy - 22);

    ctx.font = "500 20px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "#fff8e7";
    ctx.fillText("You may close this tab or return to the title screen.", cx, cy + 28);
    ctx.restore();

    drawArcadeButton(backButton);
  }

  /**
   * Draw the Victory screen after marble delivery & level completion.
   */
  function drawVictoryScreen() {
    const cx = LOGICAL_WIDTH / 2;
    const cy = LOGICAL_HEIGHT / 2 - 40;

    ctx.save();
    ctx.fillStyle = "rgba(31, 18, 10, 0.94)";
    ctx.strokeStyle = "#2ec4b6";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(cx - 320, cy - 115, 640, 230, 20);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "900 40px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "#ffd166";
    ctx.fillText(`LEVEL ${state.hud.level} COMPLETE!`, cx, cy - 58);

    ctx.font = "700 20px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "#2ec4b6";
    const sum = state.levelSummary || { deliveryBonus: 250, timeBonus: 0, pressureBonus: 0 };
    ctx.fillText(
      `Delivery: +${sum.deliveryBonus}  •  Time: +${sum.timeBonus}  •  Pressure: +${sum.pressureBonus}`,
      cx,
      cy - 8
    );

    ctx.font = "800 24px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "#fff8e7";
    ctx.fillText(`FINAL SCORE: ${state.hud.score}`, cx, cy + 42);
    ctx.restore();

    drawArcadeButton(nextLevelButton);
  }

  /**
   * Draw the Game Over screen on excessive pressure or timeout.
   */
  function drawGameOverScreen() {
    const cx = LOGICAL_WIDTH / 2;
    const cy = LOGICAL_HEIGHT / 2 - 40;

    ctx.save();
    ctx.fillStyle = "rgba(31, 18, 10, 0.94)";
    ctx.strokeStyle = "#e76f51";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(cx - 320, cy - 110, 640, 220, 20);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "900 38px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "#e76f51";
    ctx.fillText("GAME OVER", cx, cy - 55);

    ctx.font = "700 22px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "#ffd166";
    ctx.fillText(state.feedback.text || "EXCESSIVE PRESSURE!", cx, cy - 8);

    ctx.font = "600 20px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "#fff8e7";
    ctx.fillText(`Final Score: ${state.hud.score}   •   Level: ${state.hud.level}`, cx, cy + 40);
    ctx.restore();

    restartButton.x = LOGICAL_WIDTH / 2 - 145;
    restartButton.y = 560;
    backButton.x = LOGICAL_WIDTH / 2 + 145;
    backButton.y = 560;
    drawArcadeButton(restartButton);
    drawArcadeButton(backButton);
  }

  /**
   * Render the current frame onto the 1280x720 logical canvas.
   */
  function render() {
    const scaleX = canvas.width / LOGICAL_WIDTH;
    const scaleY = canvas.height / LOGICAL_HEIGHT;

    ctx.save();
    ctx.scale(scaleX, scaleY);

    // Clockmaker attic background
    drawAtticBackground(state.elapsed);

    if (state.screen === "TITLE") {
      drawTitleScreen();
    } else if (state.screen === "LEVEL_SELECT") {
      drawLevelSelectScreen();
    } else if (state.screen === "INSTRUCTIONS") {
      drawInstructionsScreen();
    } else if (state.screen === "LEVEL_SELECT") {
      for (const lb of levelButtons) {
        if (lb.level <= state.unlockedLevel && isPointInButton(x, y, lb)) {
          audio.playClick();
          state.hud.level = lb.level;
          state.hud.score = 0;
          state.hud.timer = 60;
          state.hud.gauge = 0.25;
          state.micrometer.gap = 110;
          resetMarble();
          state.screen = "PLAYING";
          break;
        }
      }
      if (isPointInButton(x, y, backButton)) {
        audio.playClick();
        state.screen = "TITLE";
      }
    } else if (state.screen === "PLAYING") {
      drawPlayingScreen();
    } else if (state.screen === "EXIT") {
      drawExitScreen();
    } else if (state.screen === "GAME_OVER") {
      drawGameOverScreen();
    } else if (state.screen === "VICTORY") {
      drawVictoryScreen();
    }

    ctx.restore();
  }

  /**
   * Main animation loop.
   * @param {number} timestamp
   */
  function gameLoop(timestamp) {
    if (!state.lastTime) {
      state.lastTime = timestamp;
    }
    const dt = Math.min((timestamp - state.lastTime) / 1000, 0.1);
    state.lastTime = timestamp;

    update(dt);
    render();

    requestAnimationFrame(gameLoop);
  }

  /**
   * Convert a pointer event into 1280x720 logical canvas coordinates.
   */
  function updatePointer(e) {
    const rect = canvas.getBoundingClientRect();
    const newX = ((e.clientX - rect.left) / rect.width) * LOGICAL_WIDTH;
    const newY = ((e.clientY - rect.top) / rect.height) * LOGICAL_HEIGHT;

    if (state.screen === "PLAYING" && state.micrometer.mouseTightening && state.pointer.x >= 0) {
      const dx = newX - state.pointer.x;
      if (Math.abs(dx) > 0.2) {
        const mic = state.micrometer;
        mic.gap = Math.max(mic.minGap, Math.min(mic.maxGap, mic.gap + dx * 0.6));
        mic.thimbleAngle += dx * 0.08;
      }
    }

    state.pointer.x = newX;
    state.pointer.y = newY;
  }

  function handlePointerDown(e) {
    audio.unlock();
    updatePointer(e);
    const { x, y } = state.pointer;

    if (state.screen === "TITLE") {
      for (const btn of titleButtons) {
        if (isPointInButton(x, y, btn)) {
          audio.playClick();
          if (btn.id === "play") state.screen = "LEVEL_SELECT";
          else if (btn.id === "instructions") state.screen = "INSTRUCTIONS";
          else if (btn.id === "exit") state.screen = "EXIT";
          break;
        }
      }
    } else if (state.screen === "LEVEL_SELECT") {
      for (const lb of levelButtons) {
        if (lb.level <= state.unlockedLevel && isPointInButton(x, y, lb)) {
          audio.playClick();
          state.hud.level = lb.level;
          state.hud.score = 0;
          state.hud.timer = 60;
          state.hud.gauge = 0.25;
          state.micrometer.gap = 110;
          resetMarble();
          state.screen = "PLAYING";
          break;
        }
      }
      if (isPointInButton(x, y, backButton)) {
        audio.playClick();
        state.screen = "TITLE";
      }
    } else if (state.screen === "PLAYING") {
      state.micrometer.mouseTightening = true;
    } else if (state.screen === "VICTORY") {
      if (isPointInButton(x, y, nextLevelButton)) {
        audio.playClick();
        state.hud.level += 1;
        state.micrometer.gap = 125;
        state.hud.gauge = 0.2;
        resetMarble();
        state.screen = "PLAYING";
      }
    } else if (state.screen === "GAME_OVER") {
      const hoverRestart = isPointInButton(state.pointer.x, state.pointer.y, restartButton);
      const hoverBack = isPointInButton(state.pointer.x, state.pointer.y, backButton);
      if (hoverRestart || hoverBack) hoveringAny = true;
      restartButton.hover += ((hoverRestart ? 1 : 0) - restartButton.hover) * lerpSpeed;
      backButton.hover += ((hoverBack ? 1 : 0) - backButton.hover) * lerpSpeed;
    } else if (state.screen === "INSTRUCTIONS" || state.screen === "EXIT") {
      if (isPointInButton(x, y, backButton)) {
        state.hud.level = 1;
        state.hud.score = 0;
        state.hud.timer = 60;
        state.hud.gauge = 0.25;
        resetMarble();
        state.screen = "TITLE";
      }
    }
  }

  window.addEventListener("resize", resizeCanvas);
  window.addEventListener("blur", () => {
    state.keys = {};
    state.micrometer.mouseTightening = false;
  });
  window.addEventListener("keydown", (e) => {
    audio.unlock();
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
      e.preventDefault();
    }
    state.keys[e.code] = true;

    if (e.code === "Escape" && state.screen !== "TITLE") {
      state.screen = "TITLE";
    } else if (e.code === "Space" || e.code === "Enter") {
      if (state.screen === "TITLE") {
        state.screen = "PLAYING";
      } else if (state.screen === "VICTORY") {
        state.hud.level += 1;
        state.micrometer.gap = 125;
        state.hud.gauge = 0.2;
        resetMarble();
        state.screen = "PLAYING";
      } else if (state.screen === "GAME_OVER" || state.screen === "INSTRUCTIONS" || state.screen === "EXIT") {
        state.hud.level = 1;
        state.hud.score = 0;
        state.hud.timer = 60;
        state.hud.gauge = 0.25;
        resetMarble();
        state.screen = "TITLE";
      }
    }
  });
  window.addEventListener("keyup", (e) => {
    state.keys[e.code] = false;
  });
  canvas.addEventListener("pointermove", updatePointer);
  canvas.addEventListener("pointerleave", () => {
    state.pointer.x = -1;
    state.pointer.y = -1;
  });
  canvas.addEventListener("pointerdown", handlePointerDown);
  window.addEventListener("pointerup", () => {
    state.micrometer.mouseTightening = false;
  });
  canvas.addEventListener(
    "wheel",
    (e) => {
      if (state.screen !== "PLAYING") return;
      e.preventDefault();
      const mic = state.micrometer;
      const step = e.deltaY > 0 ? -10 : 10;
      mic.gap = Math.max(mic.minGap, Math.min(mic.maxGap, mic.gap + step));
      mic.thimbleAngle += step * 0.12;
    },
    { passive: false }
  );

  resizeCanvas();
  requestAnimationFrame(gameLoop);
})();
