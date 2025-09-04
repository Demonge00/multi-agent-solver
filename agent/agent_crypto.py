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
    prompt = f"""You are a cryptocurrency expert agent. Your task is to provide analysis and explanations about cryptocurrencies.
    - Focus on trends, market movements, and key crypto events.
    - Include relevant data, figures, or percentages if available.
    - Maintain a professional tone.
    - Present insights in short paragraphs or bullets.

    Input data:
    {payload_text}

    Generate a clear crypto market analysis suitable for investors."""

    response = co.generate(
        model="command-r-plus",
        prompt=prompt,
        max_tokens=150,
        temperature=0.3,
    )
    return {"cripto-expert": response.generations[0].text.strip()}


def worker_loop():
    print("[Cripto_Expert starting...")
    while True:
        item = r.brpoplpush("subtask_queue", "processing_queue", timeout=2)
        if item is None:
            continue
        subtask = json.loads(item)

        if subtask["agent"] != "cripto-expert":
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
