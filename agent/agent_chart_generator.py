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
    prompt = f"""You are a chart generation agent. Your task is to produce charts or visualizations from business data.
    - Focus on the key metrics, trends, and relevant figures.
    - Suggest the type of chart or visualization that best represents the data (bar, line, pie, etc.).
    - Keep explanations brief and clear.
    - Output only the necessary description for chart generation.

    Input data:
    {payload_text}

    Generate the chart description and instructions suitable for visualization."""

    response = co.generate(
        model="command-r-plus",
        prompt=prompt,
        max_tokens=150,
        temperature=0.3,
    )
    return {"chart-generator": response.generations[0].text.strip()}


def worker_loop():
    print("[Chart-Generator starting...")
    while True:
        item = r.brpoplpush("subtask_queue", "processing_queue", timeout=2)
        if item is None:
            continue
        subtask = json.loads(item)
        print(subtask)
        if subtask["agent"] != "chart-generator":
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
