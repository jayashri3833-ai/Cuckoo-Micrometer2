(() => {
  "use strict";

  const LOGICAL_WIDTH = 1280;
  const LOGICAL_HEIGHT = 720;

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const state = {
    lastTime: 0,
    elapsed: 0,
    dpr: 1,
    started: false,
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
   * Update game logic for the current frame.
   * @param {number} dt - Delta time in seconds.
   */
  function update(dt) {
    state.elapsed += dt;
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
   * Render the current frame onto the 1280x720 logical canvas.
   */
  function render() {
    const scaleX = canvas.width / LOGICAL_WIDTH;
    const scaleY = canvas.height / LOGICAL_HEIGHT;

    ctx.save();
    ctx.scale(scaleX, scaleY);

    // Clockmaker attic background
    drawAtticBackground(state.elapsed);

    // Centerpiece: animated micrometer/clockwork dial
    const cx = LOGICAL_WIDTH / 2;
    const cy = LOGICAL_HEIGHT / 2 - 30;
    const radius = 90;

    ctx.save();
    ctx.translate(cx, cy);

    // Backdrop badge behind dial for crisp arcade readability
    ctx.fillStyle = "rgba(22, 16, 12, 0.72)";
    ctx.strokeStyle = "#ffb703";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, radius + 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Outer dial ring
    ctx.strokeStyle = "#ffd166";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();

    // Tick marks around the dial
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      const inner = i % 6 === 0 ? radius - 16 : radius - 9;
      ctx.strokeStyle = i % 6 === 0 ? "#fff8e7" : "#d4a373";
      ctx.lineWidth = i % 6 === 0 ? 3 : 1.5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
      ctx.lineTo(Math.cos(angle) * (radius - 2), Math.sin(angle) * (radius - 2));
      ctx.stroke();
    }

    // Sweeping hand
    const handAngle = state.elapsed * 1.2 - Math.PI / 2;
    ctx.strokeStyle = "#2ec4b6";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(handAngle) * (radius - 22), Math.sin(handAngle) * (radius - 22));
    ctx.stroke();

    // Center pivot
    ctx.fillStyle = "#fff8e7";
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Title text with arcade outline
    ctx.font = "800 48px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#1f0f05";
    ctx.strokeText("CUCKOO MICROMETER", cx, cy + 145);
    ctx.fillStyle = "#ffd166";
    ctx.fillText("CUCKOO MICROMETER", cx, cy + 145);

    // Subtitle / status
    ctx.font = "600 20px system-ui, -apple-system, sans-serif";
    const promptText = state.started
      ? "Clockmaker Attic Ready — Phase 02"
      : "Click or Press Space to Initialize";
    ctx.lineWidth = 4;
    ctx.strokeText(promptText, cx, cy + 192);
    ctx.fillStyle = "#fff8e7";
    ctx.fillText(promptText, cx, cy + 192);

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

  function handleStartInput() {
    state.started = true;
  }

  window.addEventListener("resize", resizeCanvas);
  window.addEventListener("keydown", (e) => {
    if (e.code === "Space" || e.code === "Enter") {
      handleStartInput();
    }
  });
  canvas.addEventListener("pointerdown", handleStartInput);

  resizeCanvas();
  requestAnimationFrame(gameLoop);
})();
