import asyncio

from app.ai.understanding.entity_extractor import EntityExtractor


async def main():
    extractor = EntityExtractor()

    questions = [
        "Show products with available stock",
        "Which warehouse has the highest total available stock?",
        "Show stock for MacBook Pro",
        "Show products with more than 10 units",
    ]

    for question in questions:
        result = await extractor.extract(question)

        print("\nQuestion:", question)
        print("Products:", result.product_names)
        print("Warehouses:", result.warehouse_names)
        print("Categories:", result.category_names)
        print("Quantity:", result.quantity_value)
        print("Operator:", result.quantity_operator)
        print("Needs clarification:", result.needs_clarification)


if __name__ == "__main__":
    asyncio.run(main())