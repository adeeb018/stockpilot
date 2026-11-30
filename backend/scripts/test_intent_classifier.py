
import asyncio

from app.ai.understanding.intent_classifier import IntentClassifier


async def main():
    classifier = IntentClassifier()

    test_queries = [
        "Which products are below their reorder level?",
        "How many units of Product A are available?",
        "Show me the recent inventory movements.",
        "What is the total value of our inventory?",
        "Which orders are pending?",
        "Explain what inventory management means.",
        "Adjust Product A stock by 50 units.",
    ]

    for query in test_queries:
        result = await classifier.classify(query)

        print(f"\nQuestion: {query}")
        print(f"Intent: {result.intent}")
        print(f"Confidence: {result.confidence}")
        print(f"Needs clarification: {result.needs_clarification}")

        if result.clarification_question:
            print(f"Clarification: {result.clarification_question}")


if __name__ == "__main__":
    asyncio.run(main())
