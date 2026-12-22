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
   * Render the current frame onto the 1280x720 logical canvas.
   */
  function render() {
    const scaleX = canvas.width / LOGICAL_WIDTH;
    const scaleY = canvas.height / LOGICAL_HEIGHT;

    ctx.save();
    ctx.scale(scaleX, scaleY);

    // Background
    ctx.fillStyle = "#161b22";
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Subtle measurement grid
    ctx.strokeStyle = "rgba(88, 166, 255, 0.06)";
    ctx.lineWidth = 1;
    const gridSize = 40;
    for (let x = gridSize; x < LOGICAL_WIDTH; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, LOGICAL_HEIGHT);
      ctx.stroke();
    }
    for (let y = gridSize; y < LOGICAL_HEIGHT; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(LOGICAL_WIDTH, y);
      ctx.stroke();
    }

    // Centerpiece: animated micrometer/clockwork dial
    const cx = LOGICAL_WIDTH / 2;
    const cy = LOGICAL_HEIGHT / 2 - 30;
    const radius = 90;

    ctx.save();
    ctx.translate(cx, cy);

    // Outer dial ring
    ctx.strokeStyle = "#d29922";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();

    // Tick marks around the dial
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      const inner = i % 6 === 0 ? radius - 16 : radius - 9;
      ctx.strokeStyle = i % 6 === 0 ? "#f0f6fc" : "#8b949e";
      ctx.lineWidth = i % 6 === 0 ? 3 : 1.5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
      ctx.lineTo(Math.cos(angle) * (radius - 2), Math.sin(angle) * (radius - 2));
      ctx.stroke();
    }

    // Sweeping hand
    const handAngle = state.elapsed * 1.2 - Math.PI / 2;
    ctx.strokeStyle = "#58a6ff";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(handAngle) * (radius - 22), Math.sin(handAngle) * (radius - 22));
    ctx.stroke();

    // Center pivot
    ctx.fillStyle = "#f0f6fc";
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Title text
    ctx.fillStyle = "#f0f6fc";
    ctx.font = "700 48px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("CUCKOO MICROMETER", cx, cy + 145);

    // Subtitle / status
    ctx.fillStyle = "#8b949e";
    ctx.font = "400 20px system-ui, -apple-system, sans-serif";
    const promptText = state.started
      ? "Game Screen Ready — Phase 01"
      : "Click or Press Space to Initialize";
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
