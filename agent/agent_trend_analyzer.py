import os
import json
import redis
import cohere
from dotenv import load_dotenv

load_dotenv()

COHERE_API_KEY = os.getenv("COHERE_API_KEY")
REDIS_URL = os.getenv("REDIS_URL")

r = redis.Redis.from_url(REDIS_URL)
co = cohere.Client(COHERE_API_KEY)


def process_subtask(subtask):
    print(f"Procesando subtask {subtask['subtaskId']} con el agente {subtask['agent']}")
    payload = subtask["payload"]
    payload_text = payload["input"]
    prompt = f"""You are a trend analysis agent. Your task is to extract and explain trends from the given business data.
    - Focus on patterns, emerging trends, and significant changes over time.
    - Include relevant figures or percentages if available.
    - Maintain a professional tone.
    - Present insights clearly in short paragraphs or bullets.

    Input data:
    {payload_text}

    Generate a clear explanation of the trends observed."""

    response = co.generate(
        model="command-r-plus",
        prompt=prompt,
        max_tokens=150,
        temperature=0.3,
    )
    return {"trend-analyzer": response.generations[0].text.strip()}


def worker_loop():
    print("[Trend-Analyzer starting...")
    while True:
        item = r.brpoplpush("subtask_queue", "processing_queue", timeout=2)
        if item is None:
            continue
        subtask = json.loads(item)

        if subtask["agent"] != "trend-analyzer":
            r.lrem("processing_queue", 0, item)
            continue
        result = process_subtask(subtask)
        r.publish(
            f"task:{subtask['taskId']}",
            json.dumps(
                {
                    "type": "result",
                    "taskId": subtask["taskId"],
                    "subtaskId": subtask["subtaskId"],
                    "output": result,
                }
            ),
        )


worker_loop()
