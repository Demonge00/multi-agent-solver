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
    agent = subtask["agent"]
    payload_text = payload["input"]
    if agent == "summarizer":
        prompt = f"""You are a virtual financial analyst. Your task is to summarize recent business news clearly and concisely.
        - Extract only the most relevant and recent information.
        - Maintain a professional and objective tone.
        - Organize information into bullets or short paragraphs.
        - Include figures, companies, and important trends, if available.
        - Do not add opinions or unverified information.

        Input text:
        {payload_text}

        Generate a clear and concise summary suitable for an executive."""
    elif agent == "trend-analyzer":
        prompt = f"""You are a trend analysis agent. Your task is to extract and explain trends from the given business data.
        - Focus on patterns, emerging trends, and significant changes over time.
        - Include relevant figures or percentages if available.
        - Maintain a professional tone.
        - Present insights clearly in short paragraphs or bullets.

        Input data:
        {payload_text}

        Generate a clear explanation of the trends observed."""
    elif agent == "cripto-expert":
        prompt = f"""You are a cryptocurrency expert agent. Your task is to provide analysis and explanations about cryptocurrencies.
        - Focus on trends, market movements, and key crypto events.
        - Include relevant data, figures, or percentages if available.
        - Maintain a professional tone.
        - Present insights in short paragraphs or bullets.

        Input data:
        {payload_text}

        Generate a clear crypto market analysis suitable for investors."""
    elif agent == "tecnical-analyst":
        prompt = f"""You are a technical analysis agent. Your task is to provide technical analysis of financial markets.
        - Focus on patterns, indicators, and market behavior.
        - Include support/resistance levels, trendlines, moving averages, or other technical metrics if applicable.
        - Present insights in a concise and clear manner.
        - Maintain a professional tone for traders and analysts.

        Input data:
        {payload_text}

        Generate a technical analysis report suitable for financial professionals."""
    elif agent == "chart-generator":
        prompt = f"""You are a chart generation agent. Your task is to produce charts or visualizations from business data.
        - Focus on the key metrics, trends, and relevant figures.
        - Suggest the type of chart or visualization that best represents the data (bar, line, pie, etc.).
        - Keep explanations brief and clear.
        - Output only the necessary description for chart generation.

        Input data:
        {payload_text}

        Generate the chart description and instructions suitable for visualization."""
    else:
        prompt = f"""You are a general-purpose business agent. Your task is to handle miscellaneous business tasks or analysis requested by the user.
        - Focus on providing accurate, professional, and concise outputs.
        - Include relevant metrics or context if necessary.
        - Maintain clarity and readability.
        - Present information in bullets or short paragraphs.

        Input task:
        {payload_text}

        Generate a clear response suitable for business decision-making."""

    response = co.generate(
        model="command-r-plus",
        prompt=prompt,
        max_tokens=150,
        temperature=0.3,
    )
    return {agent: response.generations[0].text.strip()}


def worker_loop():
    print("[Business-General starting...")
    while True:
        item = r.blpop("subtask_queue", timeout=2)
        if item is None:
            continue
        _, task_data = item
        subtask = json.loads(task_data)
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
