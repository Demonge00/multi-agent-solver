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
    prompt = f"""You are a technical analysis agent. Your task is to provide technical analysis of financial markets.
    - Focus on patterns, indicators, and market behavior.
    - Include support/resistance levels, trendlines, moving averages, or other technical metrics if applicable.
    - Present insights in a concise and clear manner.
    - Maintain a professional tone for traders and analysts.

    Input data:
    {payload_text}

    Generate a technical analysis report suitable for financial professionals."""

    response = co.generate(
        model="command-r-plus",
        prompt=prompt,
        max_tokens=150,
        temperature=0.3,
    )
    return {"tecnical-analyst": response.generations[0].text.strip()}


def worker_loop():
    print("Technical-Analyst starting...")
    while True:
        item = r.brpoplpush("subtask_queue", "processing_queue", timeout=2)
        if item is None:
            continue
        subtask = json.loads(item)

        if subtask["agent"] != "tecnical-analyst":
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
