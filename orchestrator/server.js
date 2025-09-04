import { CohereClient } from "cohere-ai";
import { v4 as uuidv4 } from "uuid";
import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import http from "http";
import { Server } from "socket.io";
import Redis from "ioredis";

dotenv.config();

const cohere = new CohereClient({
  token: process.env.COHERE_API_KEY,
});

const REDIS_URL = process.env.REDIS_URL || "redis://localhost:6379";
const PORT = process.env.PORT || 4000;

const app = express();
app.use(cors({ origin: "*" }));
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

const redis = new Redis(REDIS_URL);
const sub = new Redis(REDIS_URL);

async function enqueueSubtask(subtask) {
  await redis.lpush("subtask_queue", JSON.stringify(subtask));
}

async function planTasks(input) {
  const prompt = `
You are a task planner for a multi-agent system.
The available agents are:
- summarizer: summarises the topics,trendings and other features of business in a period of time
- chart-generator: produces charts or visualizations
- trend-analyzer: extracts and explains trends from data
- tecnical-analyst: provides technical analysis of financial markets
- cripto-expert: provides analysis and explanations about cryptocurrencies
- business-general: general purpose agent for other tasks of business

The user request is:
"${input}"

Divide the request into up to 2 subtasks and make each one of those disjoint of each other. For each subtask, 
assign the most suitable agent from the list above.

Return ONLY valid JSON in this format:

{
  "plan": [
    { "agent": "summarizer", "subtask": "..." },
    { "agent": "chart-generator", "subtask": "..." },
    { "agent": "trend-analyzer", "subtask": "..." },
    { "agent": "tecnical-analyst", "subtask": "..." },
    { "agent": "cripto-expert", "subtask": "..." },
    { "agent": "business-general", "subtask": "..." }
  ]
}
`;

  const response = await cohere.generate({
    model: "command-r-plus",
    prompt: prompt,
    max_tokens: 300,
    temperature: 0.3,
  });

  const text = response.generations[0].text.trim();
  console.log("Respuesta cruda Cohere:", text);

  try {
    const parsed = JSON.parse(text);
    return parsed.plan;
  } catch (err) {
    console.error("❌ Error parseando JSON:", text);
    return [];
  }
}
async function planTask(input, taskId) {
  const subtasks = [];
  const tasks = await planTasks(input);
  tasks.forEach((plan) => {
    subtasks.push({
      subtaskId: uuidv4(),
      taskId,
      agent: plan.agent,
      payload: { text: plan.subtask },
    });
  });

  if (subtasks.length === 0) {
    subtasks.push({
      subtaskId: uuidv4(),
      taskId,
      agent: "generic-agent",
      payload: { text: input },
    });
  }

  return subtasks;
}

io.on("connection", (socket) => {
  console.log("Cliente conectado:", socket.id);

  socket.on("join", ({ taskId }) => {
    socket.join(taskId);
  });

  socket.on("disconnect", () => {
    console.log("Cliente desconectado:", socket.id);
  });
});

// --- Suscripción a pub/sub de Redis para reemitir a UI y agregar ---
sub.psubscribe("task:*", (err) => {
  if (err) console.error("psub error", err);
});

sub.on("pmessage", async (_pattern, channel, raw) => {
  let msg;
  try {
    msg = JSON.parse(raw);
  } catch {
    return;
  }
  console.log(`[DEBUG] Reenviando a room ${msg.taskId}`, msg);
  io.to(msg.taskId).emit("agent:event", msg);

  // Reenvía a clientes del taskId
  io.to(msg.taskId).emit("agent:event", msg);
  // Si es un resultado, guárdalo y verifica si ya terminó todo el plan
  if (msg.type === "result") {
    const taskKey = `task:${msg.taskId}`;
    const resultsKey = `${taskKey}:results`;
    const metaRaw = await redis.hget(taskKey, "meta");
    if (!metaRaw) return; // tarea no conocida (edge case)
    const meta = JSON.parse(metaRaw);
    // Guarda el resultado si no existía
    const exists = await redis.hget(resultsKey, msg.subtaskId);
    if (!exists) {
      await redis.hset(
        resultsKey,
        msg.subtaskId,
        JSON.stringify(msg.output || {})
      );
    }
    // ¿ya tenemos resultados de todas las subtareas previstas?
    const currentResults = await redis.hlen(resultsKey);
    if (currentResults >= meta.plan.length) {
      // Agregación sencilla: combinar outputs en un objeto final
      const all = await redis.hgetall(resultsKey);
      const outputs = Object.values(all).map((v) => {
        try {
          return JSON.parse(v);
        } catch {
          return v;
        }
      });
      const final = {
        taskId: msg.taskId,
        input: meta.input,
        createdAt: meta.createdAt,
        completedAt: new Date().toISOString(),
        summary: "Aggregated outputs from agents.",
        outputs,
      };
      await redis.hset(
        taskKey,
        "final",
        JSON.stringify(final),
        "status",
        "completed"
      );
      // Notifica finalización
      await redis.publish(
        `task:${msg.taskId}`,
        JSON.stringify({ type: "task:completed", taskId: msg.taskId, final })
      );
    }
  }
});

// --- REST: crear tarea ---
app.post("/tasks", async (req, res) => {
  const { input, userId } = req.body || {};
  if (!input) return res.status(400).json({ error: "input required" });

  const taskId = uuidv4();
  const plan = await planTask(input);
  const meta = {
    taskId,
    userId,
    input,
    plan,
    createdAt: new Date().toISOString(),
  };

  const taskKey = `task:${taskId}`;
  await redis.hset(taskKey, "meta", JSON.stringify(meta), "status", "planned");

  for (const step of plan) {
    const subtask = {
      subtaskId: step.subtaskId,
      taskId,
      agent: step.agent,
      payload: { input, role: step.role },
      attempt: 0,
      timeoutSec: 120,
    };
    await enqueueSubtask(subtask);
  }

  await redis.publish(
    `task:${taskId}`,
    JSON.stringify({ type: "task:started", taskId, plan })
  );
  res.json({ taskId, plan });
});

// --- REST: obtener resultados parciales/finales ---
app.get("/tasks/:taskId", async (req, res) => {
  const taskKey = `task:${req.params.taskId}`;
  const meta = await redis.hget(taskKey, "meta");
  const final = await redis.hget(taskKey, "final");
  const results = await redis.hgetall(`${taskKey}:results`);
  res.json({
    meta: meta ? JSON.parse(meta) : null,
    final: final ? JSON.parse(final) : null,
    results,
  });
});

server.listen(PORT, () =>
  console.log(`Orchestrator on http://localhost:${PORT}`)
);
