import os
import redis
from dotenv import load_dotenv

load_dotenv()
REDIS_URL = os.getenv("REDIS_URL")

r = redis.Redis.from_url(REDIS_URL)

pubsub = r.pubsub()
pubsub.psubscribe("task:*")  # escucha todos los canales task:<id>

print("Escuchando mensajes en Redis...")
for message in pubsub.listen():
    if message["type"] == "pmessage":
        channel = message["channel"].decode()
        data = message["data"].decode()
        print(f"[{channel}] {data}")
