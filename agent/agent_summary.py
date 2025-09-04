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
    prompt = f"""You are a virtual financial analyst. Your task is to summarize recent business news clearly and concisely.
    - Extract only the most relevant and recent information.
    - Maintain a professional and objective tone.
    - Organize information into bullets or short paragraphs.
    - Include figures, companies, and important trends, if available.
    - Do not add opinions or unverified information.

    Input text:
    {payload_text}

    Generate a clear and concise summary suitable for an executive."""

    response = co.generate(
        model="command-r-plus",
        prompt=prompt,
        max_tokens=150,
        temperature=0.3,
    )
    return {"summary": response.generations[0].text.strip()}


def worker_loop():
    print("[Business-Summary starting...")
    while True:
        item = r.brpoplpush("subtask_queue", "processing_queue", timeout=2)
        if item is None:
            continue
        subtask = json.loads(item)

        if subtask["agent"] != "summarizer":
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
