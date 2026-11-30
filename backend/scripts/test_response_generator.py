
import asyncio

from app.ai.response.generator import ResponseGenerator


async def main():
    generator = ResponseGenerator()

    tool_result = {
        "tool": "get_low_stock_products",
        "threshold": 10,
        "count": 2,
        "items": [
            {
                "product_name": "Wireless Mouse",
                "sku": "WM-001",
                "warehouse_name": "Main Warehouse",
                "quantity_on_hand": 5,
                "quantity_reserved": 2,
                "available_quantity": 3,
                "threshold": 10,
            },
            {
                "product_name": "Keyboard",
                "sku": "KB-001",
                "warehouse_name": "Main Warehouse",
                "quantity_on_hand": 8,
                "quantity_reserved": 1,
                "available_quantity": 7,
                "threshold": 10,
            },
        ],
    }

    answer = await generator.generate(
        user_query="Which products are running low on stock?",
        intent="LOW_STOCK",
        tool_result=tool_result,
    )

    print("\nStockPilot AI:")
    print(answer)


if __name__ == "__main__":
    asyncio.run(main())
