import asyncio

from app.ai.understanding.intent_classifier import IntentClassifier


async def main():
    classifier = IntentClassifier()

    questions = [
        "Show products with available stock below 5",
        "Which warehouse has the highest stock?",
        "What is FIFO inventory management?",
        "Adjust stock by 50 units",
    ]

    for question in questions:
        result = await classifier.classify(question)

        print(f"\nQuestion: {question}")
        print(f"Intent: {result.intent}")
        print(f"Confidence: {result.confidence}")


if __name__ == "__main__":
    asyncio.run(main())