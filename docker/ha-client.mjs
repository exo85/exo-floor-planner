/** Small Home Assistant client for the test system: log in, REST and websocket. */
const CLIENT_ID = "http://exo-floor-planner.test/";

export async function connect(url, { username = "demo", password = "demo" } = {}) {
  const post = async (path, body, token) => {
    const form = body instanceof URLSearchParams;
    const response = await fetch(url + path, {
      method: "POST",
      headers: {
        ...(form ? {} : { "Content-Type": "application/json" }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: form ? body : JSON.stringify(body),
    });
    if (!response.ok) throw new Error(`${path}: ${response.status} ${await response.text()}`);
    return response.json();
  };
  const exchange = async (code) =>
    (
      await post(
        "/auth/token",
        new URLSearchParams({ grant_type: "authorization_code", code, client_id: CLIENT_ID }),
      )
    ).access_token;

  // This address disappears after the first restart, when everything is set up.
  const response = await fetch(`${url}/api/onboarding`);
  const steps = response.ok ? await response.json() : [];
  const open = (name) => steps.some((s) => s.step === name && !s.done);

  let token;
  if (open("user")) {
    const { auth_code } = await post("/api/onboarding/users", {
      client_id: CLIENT_ID,
      name: "Demo",
      username,
      password,
      language: "en",
    });
    token = await exchange(auth_code);
  } else {
    const flow = await post("/auth/login_flow", {
      client_id: CLIENT_ID,
      handler: ["homeassistant", null],
      redirect_uri: CLIENT_ID,
    });
    const result = await post(`/auth/login_flow/${flow.flow_id}`, {
      client_id: CLIENT_ID,
      username,
      password,
    });
    if (!result.result) throw new Error("Can not log in to the test system");
    token = await exchange(result.result);
  }
  if (open("core_config")) await post("/api/onboarding/core_config", {}, token);
  if (open("analytics")) await post("/api/onboarding/analytics", {}, token);
  if (open("integration")) {
    await post(
      "/api/onboarding/integration",
      { client_id: CLIENT_ID, redirect_uri: CLIENT_ID },
      token,
    );
  }

  const socket = new WebSocket(`${url.replace(/^http/, "ws")}/api/websocket`);
  const waiting = new Map();
  let nextId = 1;
  await new Promise((ready, failed) => {
    socket.addEventListener("error", () => failed(new Error("Websocket failed")));
    socket.addEventListener("message", ({ data }) => {
      const message = JSON.parse(data);
      if (message.type === "auth_required") {
        socket.send(JSON.stringify({ type: "auth", access_token: token }));
      } else if (message.type === "auth_ok") {
        ready();
      } else if (message.type === "result") {
        const { resolve, reject } = waiting.get(message.id);
        waiting.delete(message.id);
        if (message.success) resolve(message.result);
        else reject(Object.assign(new Error(message.error.message), message.error));
      }
    });
  });

  const ws = (message) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      waiting.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, ...message }));
    });
  // The web server answers before all integrations are ready.
  for (let i = 0; i < 120 && (await ws({ type: "get_config" })).state !== "RUNNING"; i++) {
    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  return {
    token,
    post: (path, body) => post(path, body, token),
    ws,
    close: () => socket.close(),
  };
}
