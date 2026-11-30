
import asyncio

from app.ai.understanding.entity_extractor import EntityExtractor


async def main():
    extractor = EntityExtractor()

    test_queries = [
        (
            "Show low-stock products in Main Warehouse "
            "from last month."
        ),
        (
            "Show Product A and Product B stock "
            "in Warehouse 1."
        ),
        (
            "Show confirmed orders created yesterday."
        ),
        (
            "Show inventory movements of Product A "
            "during the past 7 days."
        ),
        (
            "Show products with more than 20 units."
        ),
        (
            "Show products below their reorder level."
        ),
    ]

    for query in test_queries:
        result = await extractor.extract(query)

        print("\nQuestion:", query)
        print(result.model_dump_json(indent=2))


if __name__ == "__main__":
    asyncio.run(main())
