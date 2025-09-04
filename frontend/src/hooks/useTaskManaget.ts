/* eslint-disable @typescript-eslint/no-explicit-any */
import { useMutation } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { io, Socket } from "socket.io-client";

interface AgentEvent {
  type: string;
  taskId: string;
  subtaskId?: string;
  output: any;
}

const ORCH_URL = import.meta.env.VITE_ORCH_URL || "";

export function useTaskManager() {
  const [input, setInput] = useState<string>(
    "Summarize the last 3 quarters’ financial trends and create a chart"
  );
  const [taskId, setTaskId] = useState<string>("");
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [socket, setSocket] = useState<Socket | null>(null);
  const { mutateAsync: createTasks, isPending } = useMutation({
    mutationFn: async (input: string) => {
      const res = await fetch(`${ORCH_URL}/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input, userId: "demo" }),
      });
      if (!res.ok) throw new Error("Failed to create task");
      const data: { taskId: string } = await res.json();
      return data;
    },
  });

  useEffect(() => {
    if (!taskId) return;

    const newSocket: Socket = io(ORCH_URL);
    setSocket(newSocket);

    // Unirse a la sala específica del taskId
    newSocket.emit("join", { taskId });

    // Escuchar eventos de los agentes
    const handleAgentEvent = (msg: AgentEvent) => {
      setEvents((prev) => [msg, ...prev]);
    };

    newSocket.on("agent:event", handleAgentEvent);

    return () => {
      newSocket.off("agent:event", handleAgentEvent);
      newSocket.disconnect();
      setSocket(null);
    };
  }, [taskId]);

  async function createTask(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setEvents([]);
    const data = await createTasks(input);
    setTaskId(data.taskId);
  }

  return {
    input,
    setInput,
    taskId,
    events,
    createTask,
    isSubmitting: isPending,
  };
}
